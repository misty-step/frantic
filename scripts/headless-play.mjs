#!/usr/bin/env node
// Zero-DOM Headless-by-Default proof for Frantic across all 4 modes:
// Classic Solo, Daily Puzzle, Tour Roguelike, and 2-Player Party Room.
//
// Usage:
//   node scripts/headless-play.mjs                        # in-process against real router.js + SQLite
//   node scripts/headless-play.mjs http://127.0.0.1:8787  # live HTTP against local wrangler dev
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { handleRequest } from "../router.js";
import { newRoom, move, availability } from "../game.js";
import { initialize, records, profile } from "../records.js";
import { initIdentity, link, legacyPasskey, resolveOwner } from "../identity.js";
import { initReminders, reminder, reminderHealth, schedule } from "../reminders.js";
import { soloSession, tourSession } from "../headless-sessions.js";
import { replayDaily } from "../daily-replay.js";
import { replaySolo } from "../solo-engine.js";
import { RuleError } from "../public/round.js";
import { paths, score, solve } from "../public/rules.js";
import { verifyTourReplay } from "../public/tour-engine.js";
import { tourCode } from "../public/tour-code.js";

const UA = "MistyStep-QA/1.0 FranticHeadlessProof";

export function createLocalWorkerHarness({ startTime = Date.UTC(2026, 5, 10, 14, 0, 0) } = {}) {
  let clock = startTime;
  const db = new DatabaseSync(":memory:");
  const sql = {
    exec(query, ...values) {
      if (query.includes("CREATE TABLE") || query.startsWith("ALTER")) return db.exec(query);
      return db.prepare(query).all(...values);
    },
  };
  initialize(sql);
  initIdentity(sql);
  initReminders(sql);

  const kvMap = new Map();
  const storage = {
    sql,
    kv: {
      get: (k) => kvMap.get(k),
      put: (k, v) => kvMap.set(k, v),
      delete: (k) => kvMap.delete(k),
    },
    setAlarm: async () => {},
    deleteAlarm: async () => {},
    transactionSync: (fn) => fn(),
  };

  const ledgerObj = {
    health: async () => reminderHealth(storage, clock),
    card(id) {
      const row = [
        ...sql.exec(
          "SELECT card FROM tickets WHERE id=? UNION ALL SELECT card FROM portrait_tickets WHERE id=?",
          id,
          id,
        ),
      ][0];
      return row ? JSON.parse(row.card) : null;
    },
    tourCard(id) {
      const row = [...sql.exec("SELECT card FROM tour_tickets WHERE id=?", id)][0];
      return row ? JSON.parse(row.card) : null;
    },
    legacyPasskey: (id) => legacyPasskey(sql, id),
    link: (userId, guest) => profile(sql, link(sql, userId, guest)),
    signOut: async () => ({ signedOut: true }),
    async request(proof, cmd) {
      try {
        if (["reminder", "setReminder", "disableReminder", "testPush"].includes(cmd.type)) {
          return { room: await reminder(storage, proof, cmd) };
        }
        const room = records(sql, resolveOwner(sql, proof), cmd, clock);
        if (["start", "finish", "accept"].includes(cmd.type)) await schedule(storage);
        return { room };
      } catch (e) {
        if (e instanceof RuleError) return { error: e.message };
        throw e;
      }
    },
    async solo(proof, cmd) {
      try {
        return soloSession(sql, resolveOwner(sql, proof), cmd, clock);
      } catch (e) {
        if (e instanceof RuleError) return { error: e.message };
        throw e;
      }
    },
    async tour(proof, cmd) {
      try {
        return tourSession(sql, resolveOwner(sql, proof), cmd, clock);
      } catch (e) {
        if (e instanceof RuleError) return { error: e.message };
        throw e;
      }
    },
  };

  const rooms = new Map();
  const env = {
    RELEASE: "headless-local",
    TRAFFIC: { limit: async () => ({ success: true }) },
    PREVIEWS: { limit: async () => ({ success: true }) },
    ENTRIES: { limit: async () => ({ success: true }) },
    LEDGER: { getByName: () => ledgerObj },
    ROOMS: {
      getByName(code) {
        return {
          async play(roomCode, playerId, cmd) {
            let state = rooms.get(roomCode);
            if (state?.expires <= clock) state = undefined;
            if (cmd.type === "create") {
              if (state) return { collision: true };
              state = newRoom(roomCode, clock);
            } else if (!state) {
              return { error: "No open room with that code." };
            }
            try {
              if (cmd.type === "cats") return { room: availability(state, playerId) };
              const room = move(state, playerId, cmd, clock);
              if (!state.members.some((m) => !m.left)) rooms.delete(roomCode);
              else rooms.set(roomCode, state);
              return { room };
            } catch (e) {
              if (e instanceof RuleError) return { error: e.message };
              throw e;
            }
          },
        };
      },
    },
  };

  const ctx = { waitUntil: () => {} };
  const origin = "https://frantic.mistystep.io";

  return {
    origin,
    env,
    sql,
    db,
    now: () => clock,
    advanceClock(ms) {
      clock += ms;
    },
    async fetch(path, init = {}) {
      const headers = new Headers(init.headers || {});
      if (!headers.has("user-agent")) headers.set("user-agent", UA);
      const req = new Request(origin + path, { ...init, headers });
      return handleRequest(req, env, ctx);
    },
    close() {
      db.close();
    },
  };
}

function makeClient(baseUrl, harness) {
  const fetcher = harness
    ? (path, init) => harness.fetch(path, init)
    : (path, init = {}) => {
        const headers = new Headers(init.headers || {});
        if (!headers.has("user-agent")) headers.set("user-agent", UA);
        return fetch(baseUrl + path, { ...init, headers });
      };

  async function requestJson(path, { method = "GET", body, key, headers = {} } = {}) {
    const h = { ...headers };
    if (key) h["X-Frantic-Key"] = key;
    if (body !== undefined) h["Content-Type"] = "application/json";
    const res = await fetcher(path, {
      method,
      headers: h,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, headers: res.headers, data };
  }

  async function waitUntil(targetMs, serverNowMs) {
    const delta = Math.max(0, targetMs - serverNowMs + 25);
    if (harness) {
      harness.advanceClock(delta);
    } else if (delta > 0) {
      await new Promise((r) => setTimeout(r, delta));
    }
  }

  return { requestJson, waitUntil };
}

function findTourWords(runView) {
  const letters = runView.board.map((t) =>
    t.burn || t.cover ? "#" : t.mod === "wild" ? "*" : t.letter,
  );
  const played = new Set(runView.words);
  const marks = new Set(runView.constraints?.marks || []);
  const seen = new Set();
  const out = [];
  for (const [word, path] of paths(letters, 3)) {
    if (played.has(word) || marks.has(word) || seen.has(word)) continue;
    seen.add(word);
    out.push({ word, path });
  }
  return out.sort((a, b) => b.word.length - a.word.length || a.word.localeCompare(b.word));
}

export async function runHeadlessProof({ baseUrl } = {}) {
  const harness = baseUrl ? null : createLocalWorkerHarness();
  const origin = baseUrl ? new URL(baseUrl).origin : harness.origin;
  const { requestJson, waitUntil } = makeClient(origin, harness);

  const playerA = crypto.randomUUID();
  const playerB = crypto.randomUUID();

  try {
    // 1. Discovery contracts: /openapi.json, /llms.txt, /api/catalog, /api/health
    const [specRes, llmsRes, catRes, healthRes] = await Promise.all([
      requestJson("/openapi.json"),
      requestJson("/llms.txt"),
      requestJson("/api/catalog"),
      requestJson("/api/health"),
    ]);
    assert.equal(specRes.status, 200);
    assert.equal(specRes.data.openapi, "3.1.0");
    assert.ok(specRes.data.paths["/api/solo/runs"]);
    assert.ok(specRes.data.paths["/api/tour/runs"]);
    assert.ok(specRes.data.paths["/api/table"]);
    assert.ok(specRes.data.paths["/api/account"]);

    assert.equal(llmsRes.status, 200);
    assert.match(llmsRes.data, /\/openapi\.json/);
    assert.match(llmsRes.data, /\/api\/tour\/runs/);

    assert.equal(catRes.status, 200);
    assert.equal(catRes.data.cats.length, 24);
    assert.equal(catRes.data.tour.bands.length, 12);
    assert.equal(catRes.data.tour.bosses.length, 8);

    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.data.status, "ok");

    // 2. Classic Solo headless loop + deterministic replay parity
    const soloCreate = await requestJson("/api/solo/runs", {
      method: "POST",
      key: playerA,
      body: {
        seed: "4:20261226",
        settings: { size: 4, min: 3, seconds: 60, golden: true, bounty: true },
        countdownMs: 0,
      },
    });
    assert.equal(soloCreate.status, 201);
    const soloRun = soloCreate.data.run;
    assert.equal(soloRun.phase, "playing");
    assert.equal(soloRun.board.length, 16);

    const soloSolutions = [...solve(soloRun.board, 3)].slice(0, 5);
    assert.ok(soloSolutions.length >= 3);
    const soloInputs = [];
    let expectedSoloPoints = 0;
    for (const [word, path] of soloSolutions) {
      if (harness) harness.advanceClock(250);
      const sub = await requestJson(`/api/solo/runs/${soloRun.token}/words`, {
        method: "POST",
        key: playerA,
        body: { path },
      });
      assert.equal(sub.status, 200);
      assert.equal(sub.data.entry.word, word);
      const expectedEntryPts =
        score(word) * (sub.data.entry.golden ? 2 : 1) + (sub.data.entry.bounty ? 10 : 0);
      assert.equal(sub.data.entry.points, expectedEntryPts);
      expectedSoloPoints += expectedEntryPts;
      soloInputs.push({ path, elapsed: sub.data.entry.at - soloRun.starts });
    }
    const soloFinish = await requestJson(`/api/solo/runs/${soloRun.token}/finish`, {
      method: "POST",
      key: playerA,
    });
    assert.equal(soloFinish.status, 200);
    assert.equal(soloFinish.data.run.phase, "reveal");
    assert.equal(soloFinish.data.run.points, expectedSoloPoints);
    assert.equal(soloFinish.data.run.recorded, true);
    assert.ok(soloFinish.data.run.possible >= soloSolutions.length);

    const soloReplayHttp = await requestJson("/api/replay/solo", {
      method: "POST",
      body: {
        seed: soloFinish.data.run.seed,
        settings: soloFinish.data.run.settings,
        inputs: soloInputs,
      },
    });
    assert.equal(soloReplayHttp.status, 200);
    assert.equal(soloReplayHttp.data.points, expectedSoloPoints);
    const soloReplayLocal = replaySolo(
      soloFinish.data.run.seed,
      soloFinish.data.run.settings,
      soloInputs,
    );
    assert.equal(soloReplayLocal.points, soloFinish.data.run.points);

    // 3. Daily Puzzle headless loop + leaderboard + ticket + deterministic replay parity
    const todayRes = await requestJson("/api/account", {
      method: "POST",
      key: playerA,
      body: { type: "today" },
    });
    assert.equal(todayRes.status, 200);
    const day = todayRes.data.room.day;

    const dailyStart = await requestJson("/api/account", {
      method: "POST",
      key: playerA,
      body: { type: "start", day },
    });
    assert.equal(dailyStart.status, 200);
    assert.deepEqual(dailyStart.data.room.board, []);
    await waitUntil(dailyStart.data.room.starts, dailyStart.data.room.now);

    const dailySync = await requestJson("/api/account", {
      method: "POST",
      key: playerA,
      body: { type: "sync", day },
    });
    assert.equal(dailySync.status, 200);
    const dailyBoardTiles = dailySync.data.room.board;
    assert.ok(dailyBoardTiles.length === 16 || dailyBoardTiles.length === 25);

    const dailyWords = [...solve(dailyBoardTiles, 3)].slice(0, 4);
    let expectedDailyPoints = 0;
    let lastDailyRoom = dailySync.data.room;
    for (const [word, path] of dailyWords) {
      if (harness) harness.advanceClock(300);
      const res = await requestJson("/api/account", {
        method: "POST",
        key: playerA,
        body: { type: "word", day, path },
      });
      assert.equal(res.status, 200);
      expectedDailyPoints += score(word);
      lastDailyRoom = res.data.room;
    }
    const dailyFinish = await requestJson("/api/account", {
      method: "POST",
      key: playerA,
      body: { type: "finish", day },
    });
    assert.equal(dailyFinish.status, 200);
    const finishedDaily = dailyFinish.data.room;
    assert.equal(finishedDaily.phase, "reveal");
    assert.equal(finishedDaily.players[0].points, expectedDailyPoints);
    assert.ok(finishedDaily.seed, "Finished Daily exposes deterministic replay seed");
    assert.ok(finishedDaily.possible >= dailyWords.length);

    const dailyInputs = finishedDaily.words.map((w) => ({
      path: w.path,
      elapsed: w.at - finishedDaily.starts,
    }));
    const dailyReplayHttp = await requestJson("/api/replay/daily", {
      method: "POST",
      body: {
        seed: finishedDaily.seed,
        inputs: dailyInputs,
        rulesetVersion: finishedDaily.rulesetVersion,
      },
    });
    assert.equal(dailyReplayHttp.status, 200);
    assert.equal(dailyReplayHttp.data.points, expectedDailyPoints);
    const dailyReplayLocal = replayDaily(
      finishedDaily.seed,
      dailyInputs,
      finishedDaily.rulesetVersion,
    );
    assert.equal(dailyReplayLocal.points, expectedDailyPoints);

    const leadersRes = await requestJson("/api/account", {
      method: "POST",
      key: playerA,
      body: { type: "leaders", day },
    });
    assert.equal(leadersRes.status, 200);
    assert.ok(leadersRes.data.room.leaders.some((l) => l.me && l.points === expectedDailyPoints));

    const dailyShare = await requestJson("/api/account", {
      method: "POST",
      key: playerA,
      body: { type: "share", day },
    });
    assert.equal(dailyShare.status, 200);
    const dailyTicket = await requestJson(`/api/tickets/daily/${dailyShare.data.room.id}`);
    assert.equal(dailyTicket.status, 200);
    assert.equal(dailyTicket.data.card.points, expectedDailyPoints);

    // 4. Tour Roguelike headless loop + preview + shop + shake + ticket + SHA-256 replay parity
    const tourCreate = await requestJson("/api/tour/runs", {
      method: "POST",
      key: playerA,
      body: { seed: "M3WJ5X", size: 4, remix: false },
    });
    assert.equal(tourCreate.status, 201);
    let tourState = tourCreate.data.run;
    assert.equal(tourState.seed, "M3WJ5X");
    assert.equal(tourState.phase, "play");
    assert.equal(tourState.waiting.length, tourState.reserveCount);
    assert.equal(tourState.board.length + tourState.waiting.length, tourState.bagCount);
    assert.equal(tourState.waiting.map((tile) => tile.letter).join(""), "AEEEIIOODGLNNSTT");
    assert.ok(tourState.waiting.every((tile) => tile.mod === null));

    // Play highest-preview words until Opening Gig clears into Merch Table
    for (let turn = 0; turn < 5 && tourState.phase === "play"; turn++) {
      const candidates = findTourWords(tourState).slice(0, 15);
      let bestChoice = null;
      for (const c of candidates) {
        const pv = await requestJson(`/api/tour/runs/${tourState.token}/preview`, {
          method: "POST",
          key: playerA,
          body: { path: c.path },
        });
        assert.equal(pv.status, 200);
        if (pv.data.valid && (!bestChoice || pv.data.preview.total > bestChoice.total)) {
          bestChoice = { ...c, total: pv.data.preview.total };
        }
      }
      assert.ok(bestChoice, "Found playable Tour word");
      const act = await requestJson(`/api/tour/runs/${tourState.token}/actions`, {
        method: "POST",
        key: playerA,
        body: { action: "play", path: bestChoice.path },
      });
      assert.equal(act.status, 200);
      assert.equal(act.data.result.total, bestChoice.total);
      tourState = act.data.run;
    }

    if (tourState.phase === "shop") {
      const affordable = tourState.shop.items.find(
        (item) => !item.sold && item.cost <= tourState.cash && item.type !== "pack",
      );
      if (affordable) {
        const buyRes = await requestJson(`/api/tour/runs/${tourState.token}/actions`, {
          method: "POST",
          key: playerA,
          body: { action: "buy", index: affordable.index },
        });
        assert.equal(buyRes.status, 200);
        tourState = buyRes.data.run;
      }
      const nextRes = await requestJson(`/api/tour/runs/${tourState.token}/actions`, {
        method: "POST",
        key: playerA,
        body: { action: "next" },
      });
      assert.equal(nextRes.status, 200);
      tourState = nextRes.data.run;
      assert.equal(tourState.gig, 2);
      assert.equal(tourState.phase, "play");

      const shakeRes = await requestJson(`/api/tour/runs/${tourState.token}/actions`, {
        method: "POST",
        key: playerA,
        body: { action: "shake", pins: [0, 5] },
      });
      assert.equal(shakeRes.status, 200);
      tourState = shakeRes.data.run;
      assert.equal(tourState.shakes, 2);
    }

    const tourFinish = await requestJson(`/api/tour/runs/${tourState.token}/finish`, {
      method: "POST",
      key: playerA,
      body: { share: true },
    });
    assert.equal(tourFinish.status, 200);
    assert.equal(tourFinish.data.run.phase, "over");
    assert.equal(tourFinish.data.run.recorded, true);
    assert.ok(tourFinish.data.ticket?.id);

    // Finalized Tour runs are permanently locked against further actions
    const postFinishAction = await requestJson(`/api/tour/runs/${tourState.token}/actions`, {
      method: "POST",
      key: playerA,
      body: { action: "shake", pins: [] },
    });
    assert.equal(postFinishAction.status, 409);

    const tourTicket = await requestJson(`/api/tickets/tour/${tourFinish.data.ticket.id}`);
    assert.equal(tourTicket.status, 200);
    assert.equal(tourTicket.data.card.seed, "M3WJ5X");
    assert.equal(tourTicket.data.card.points, tourFinish.data.run.total);

    const tourReplayHttp = await requestJson("/api/replay/tour", {
      method: "POST",
      body: { seed: tourFinish.data.run.seed, log: tourFinish.data.run.log },
    });
    assert.equal(tourReplayHttp.status, 200);
    assert.equal(tourReplayHttp.data.valid, true);
    assert.equal(tourReplayHttp.data.summary.total, tourFinish.data.run.total);
    const tourReplayLocal = verifyTourReplay(tourFinish.data.run.seed, tourFinish.data.run.log);
    assert.ok(tourReplayLocal);
    assert.equal(tourCode(tourReplayLocal), tourReplayHttp.data.seed);
    assert.equal(tourReplayLocal.total, tourFinish.data.run.total);

    // 5. 2-Player Party Match headless loop + clash cancellation + scoring parity
    const createdRoom = await requestJson("/api/table", {
      method: "POST",
      key: playerA,
      body: { type: "create", name: "HostBot", settings: { size: 4, min: 3, seconds: 30, rounds: 1 } },
    });
    assert.equal(createdRoom.status, 200);
    const code = createdRoom.data.room.code;

    const catsRes = await requestJson("/api/table", {
      method: "POST",
      key: playerB,
      body: { type: "cats", code },
    });
    assert.equal(catsRes.status, 200);
    assert.equal(catsRes.data.room.taken.length, 1);

    const joinedRoom = await requestJson("/api/table", {
      method: "POST",
      key: playerB,
      body: { type: "join", code, name: "GuestBot" },
    });
    assert.equal(joinedRoom.status, 200);
    assert.equal(joinedRoom.data.room.players.length, 2);

    const startedRoom = await requestJson("/api/table", {
      method: "POST",
      key: playerA,
      body: { type: "start", code, roundId: createdRoom.data.room.roundId },
    });
    assert.equal(startedRoom.status, 200);
    await waitUntil(startedRoom.data.room.starts, startedRoom.data.room.now);

    const syncA = await requestJson("/api/table", {
      method: "POST",
      key: playerA,
      body: { type: "sync", code },
    });
    const syncB = await requestJson("/api/table", {
      method: "POST",
      key: playerB,
      body: { type: "sync", code },
    });
    assert.deepEqual(syncA.data.room.board, syncB.data.room.board);
    const [[sharedWord, sharedPath], [uniqueAWord, uniqueAPath], [uniqueBWord, uniqueBPath]] = [
      ...solve(syncA.data.room.board, 3),
    ];

    const wA1 = await requestJson("/api/table", {
      method: "POST",
      key: playerA,
      body: { type: "word", code, roundId: syncA.data.room.roundId, path: sharedPath },
    });
    assert.equal(wA1.status, 200);
    const wA2 = await requestJson("/api/table", {
      method: "POST",
      key: playerA,
      body: { type: "word", code, roundId: syncA.data.room.roundId, path: uniqueAPath },
    });
    assert.equal(wA2.status, 200);
    const wB1 = await requestJson("/api/table", {
      method: "POST",
      key: playerB,
      body: { type: "word", code, roundId: syncB.data.room.roundId, path: sharedPath },
    });
    assert.equal(wB1.status, 200);
    const wB2 = await requestJson("/api/table", {
      method: "POST",
      key: playerB,
      body: { type: "word", code, roundId: syncB.data.room.roundId, path: uniqueBPath },
    });
    assert.equal(wB2.status, 200);

    // Wait for round reveal only in harness mode (or finish in live mode only if fast enough;
    // in live mode a 30s round would wait 30s, so check if harness or --full-party)
    let partySummary = {
      code,
      sharedWord,
      uniqueAWord,
      uniqueBWord,
      settled: false,
      totals: null,
    };
    if (harness || process.argv.includes("--wait-party")) {
      await waitUntil(syncA.data.room.ends, syncA.data.room.now);
      const reveal = await requestJson("/api/table", {
        method: "POST",
        key: playerA,
        body: { type: "sync", code },
      });
      assert.equal(reveal.status, 200);
      assert.equal(reveal.data.room.phase, "reveal");
      assert.equal(reveal.data.room.words.filter((w) => w.clash && w.points === 0).length, 2);
      const totals = reveal.data.room.players.map((p) => p.total);
      assert.deepEqual(totals, [score(uniqueAWord), score(uniqueBWord)]);
      partySummary = { ...partySummary, settled: true, totals };
    }

    // 6. Inspect Moneyball Stats & History for Player A
    const historyRes = await requestJson("/api/account", {
      method: "POST",
      key: playerA,
      body: { type: "history" },
    });
    assert.equal(historyRes.status, 200);
    const hist = historyRes.data.room;
    assert.equal(hist.dashboard.solo.played, 1);
    assert.equal(hist.dashboard.daily.played, 1);
    assert.equal(hist.dashboard.tour.played, 1);
    assert.equal(hist.dashboard.overview.totalGames, 3);

    return {
      ok: true,
      mode: baseUrl ? "http" : "in-process",
      origin,
      solo: {
        token: soloRun.token,
        seed: soloFinish.data.run.seed,
        words: soloSolutions.length,
        points: expectedSoloPoints,
        replayParity: true,
      },
      daily: {
        day,
        seed: finishedDaily.seed,
        words: dailyWords.length,
        points: expectedDailyPoints,
        ticketId: dailyShare.data.room.id,
        replayParity: true,
      },
      tour: {
        token: tourFinish.data.run.token,
        seed: tourFinish.data.run.seed,
        city: tourFinish.data.run.city,
        gig: tourFinish.data.run.gig,
        total: tourFinish.data.run.total,
        logLength: tourFinish.data.run.logLength,
        ticketId: tourFinish.data.ticket.id,
        sha256: tourReplayHttp.data.sha256,
        replayParity: true,
      },
      party: partySummary,
      stats: {
        totalGames: hist.dashboard.overview.totalGames,
        soloPlayed: hist.dashboard.solo.played,
        dailyPlayed: hist.dashboard.daily.played,
        tourPlayed: hist.dashboard.tour.played,
      },
    };
  } finally {
    harness?.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const baseUrl = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
  const result = await runHeadlessProof({ baseUrl });
  console.log(JSON.stringify(result, null, 2));
}
