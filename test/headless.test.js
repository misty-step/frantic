import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import assert from "node:assert/strict";
import { createLocalWorkerHarness, runHeadlessProof } from "../scripts/headless-play.mjs";
import { dealSolo, replaySolo, soloBoard } from "../solo-engine.js";
import { applyTourAction, createTourSession, previewTourPath, tourView } from "../tour-session.js";
import { paths, score, solve } from "../public/rules.js";
import { verifyTourReplay } from "../public/tour-engine.js";
import { link } from "../identity.js";

test("OpenAPI 3.1 contract, /llms.txt, /api/catalog, and /api/health cover all player and agent flows", async () => {
  const h = createLocalWorkerHarness();
  try {
    const specRes = await h.fetch("/openapi.json");
    assert.equal(specRes.status, 200);
    assert.match(specRes.headers.get("content-type"), /^application\/json/);
    const spec = await specRes.json();
    assert.equal(spec.openapi, "3.1.0");
    assert.equal(spec.servers[0].url, h.origin);

    for (const path of [
      "/openapi.json",
      "/llms.txt",
      "/api/health",
      "/api/catalog",
      "/api/solo/runs",
      "/api/solo/runs/{token}",
      "/api/solo/runs/{token}/words",
      "/api/solo/runs/{token}/finish",
      "/api/tour/runs",
      "/api/tour/runs/{token}",
      "/api/tour/runs/{token}/preview",
      "/api/tour/runs/{token}/actions",
      "/api/tour/runs/{token}/finish",
      "/api/table",
      "/api/account",
      "/api/replay/daily",
      "/api/replay/tour",
      "/api/replay/solo",
      "/api/tickets/daily/{id}",
      "/api/tickets/tour/{id}",
      "/api/telemetry",
      "/api/auth/{route}",
    ]) {
      assert.ok(spec.paths[path], `OpenAPI spec documents ${path}`);
    }

    const llmsRes = await h.fetch("/llms.txt");
    assert.equal(llmsRes.status, 200);
    assert.match(llmsRes.headers.get("content-type"), /^text\/plain/);
    const llms = await llmsRes.text();
    for (const marker of [
      "/openapi.json",
      "/api/catalog",
      "/api/solo/runs",
      "/api/tour/runs",
      "/api/table",
      "/api/account",
      "/api/replay/daily",
      "/api/replay/tour",
      "/api/replay/solo",
      "X-Frantic-Key",
    ]) {
      assert.ok(llms.includes(marker), `/llms.txt documents ${marker}`);
    }

    for (const guide of [
      llms,
      spec.paths["/api/account"].post.description,
      spec.paths["/api/auth/{route}"].post.description,
    ]) {
      const first = guide.indexOf("POST /api/account");
      const second = guide.indexOf("POST /api/auth/sign-out");
      assert.ok(first >= 0 && second > first, "Document account sign-out before Better Auth sign-out");
      assert.ok(guide.includes(`Origin: ${h.origin}`));
      assert.ok(guide.includes("403", second));
      assert.ok(guide.includes("Set-Cookie"));
      assert.ok(guide.includes("GET /api/auth/get-session", second));
    }

    const authPost = spec.paths["/api/auth/{route}"].post;
    const originHeader = authPost.parameters.find((p) => p.in === "header" && p.name === "Origin");
    assert.equal(originHeader.example, h.origin);
    assert.match(authPost.responses[403].description, /Origin/);

    const catRes = await h.fetch("/api/catalog");
    assert.equal(catRes.status, 200);
    const cat = await catRes.json();
    assert.deepEqual(cat.modes, ["solo", "daily", "tour", "party"]);
    assert.equal(cat.cats.length, 24);
    assert.equal(cat.tour.bands.length, 12);
    assert.equal(cat.tour.bosses.length, 8);
    assert.equal(cat.tour.cutouts.length, 5);
    assert.equal(cat.tour.finishes.length, 6);
    assert.equal(cat.tour.cities.length, 8);

    assert.equal((await h.fetch("/openapi.json", { method: "POST" })).status, 405);
    assert.equal((await h.fetch("/llms.txt", { method: "POST" })).status, 405);
    assert.equal((await h.fetch("/api/catalog", { method: "POST" })).status, 405);
  } finally {
    h.close();
  }
});

test("CSRF protection blocks cross-origin browsers while allowing native/agent HTTP clients and header keys", async () => {
  const h = createLocalWorkerHarness();
  const key = crypto.randomUUID();
  try {
    // Missing Origin (native iOS / curl / agent) works with Bearer or X-Frantic-Key
    const okBearer = await h.fetch("/api/account", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ type: "today" }),
    });
    assert.equal(okBearer.status, 200);

    // Cross-origin Origin header is strictly rejected on every POST API route
    for (const [path, body] of [
      ["/api/account", { type: "today", key }],
      ["/api/table", { type: "create", name: "Bot", key }],
      ["/api/solo/runs", { key }],
      ["/api/tour/runs", { key }],
      ["/api/replay/tour", { seed: "M3WJ5X", log: [] }],
    ]) {
      const badOrigin = await h.fetch(path, {
        method: "POST",
        headers: {
          Origin: "https://evil.example",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      assert.equal(badOrigin.status, 400, `Cross-origin blocked on ${path}`);

      const badFetchSite = await h.fetch(path, {
        method: "POST",
        headers: {
          "Sec-Fetch-Site": "cross-site",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      assert.equal(badFetchSite.status, 400, `Cross-site Sec-Fetch-Site blocked on ${path}`);
    }

    // Same-origin browser request continues working identically
    const sameOrigin = await h.fetch("/api/account", {
      method: "POST",
      headers: {
        Origin: h.origin,
        "Sec-Fetch-Site": "same-origin",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ type: "today", key }),
    });
    assert.equal(sameOrigin.status, 200);
  } finally {
    h.close();
  }
});

test("Pure Solo engine is deterministic across seeds, quake, gold, bounty, and replaySolo", () => {
  const boardA = soloBoard("4:777123", 3);
  const boardB = soloBoard("4:777123", 3);
  assert.deepEqual(boardA, boardB);

  const settings = { size: 4, min: 3, seconds: 60, golden: true, bounty: true, quake: true };
  const s1 = dealSolo(settings, { seed: "4:777123", now: 1000, countdownMs: 0 });
  const s2 = dealSolo(settings, { seed: "4:777123", now: 1000, countdownMs: 0 });
  assert.deepEqual(s1.board, s2.board);
  assert.equal(s1.gold, s2.gold);
  assert.equal(s1.bountyWord, s2.bountyWord);

  const [first, second] = [...solve(s1.board, 3)];
  const replayed = replaySolo("4:777123", settings, [
    { path: first[1], elapsed: 1000 },
    { path: second[1], elapsed: 2000 },
  ]);
  assert.equal(replayed.words.length, 2);
  assert.equal(replayed.words[0].word, first[0]);
  assert.equal(replayed.words[1].word, second[0]);
  assert.ok(replayed.possible >= 2);
});

test("Owner isolation prevents reading or mutating another player's Solo or Tour sessions", async () => {
  const h = createLocalWorkerHarness();
  const alice = crypto.randomUUID();
  const bob = crypto.randomUUID();
  try {
    const soloRes = await h.fetch("/api/solo/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": alice },
      body: JSON.stringify({ seed: "4:999" }),
    });
    assert.equal(soloRes.status, 201);
    const soloToken = (await soloRes.json()).run.token;

    const bobSoloGet = await h.fetch(`/api/solo/runs/${soloToken}`, {
      headers: { "X-Frantic-Key": bob },
    });
    assert.equal(bobSoloGet.status, 404);

    const bobSoloFinish = await h.fetch(`/api/solo/runs/${soloToken}/finish`, {
      method: "POST",
      headers: { "X-Frantic-Key": bob },
    });
    assert.equal(bobSoloFinish.status, 404);

    const tourRes = await h.fetch("/api/tour/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": alice },
      body: JSON.stringify({ seed: "M3WJ5X" }),
    });
    assert.equal(tourRes.status, 201);
    const tourToken = (await tourRes.json()).run.token;

    const bobTourGet = await h.fetch(`/api/tour/runs/${tourToken}`, {
      headers: { "X-Frantic-Key": bob },
    });
    assert.equal(bobTourGet.status, 404);

    const bobTourAction = await h.fetch(`/api/tour/runs/${tourToken}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": bob },
      body: JSON.stringify({ action: "shake", pins: [] }),
    });
    assert.equal(bobTourAction.status, 404);

    // Alice can list her own runs; Bob's list is empty
    const aliceList = await (
      await h.fetch("/api/tour/runs", { headers: { "X-Frantic-Key": alice } })
    ).json();
    const bobList = await (
      await h.fetch("/api/tour/runs", { headers: { "X-Frantic-Key": bob } })
    ).json();
    assert.equal(aliceList.runs.length, 1);
    assert.equal(bobList.runs.length, 0);
  } finally {
    h.close();
  }
});

test("Tour replay verification rejects tampered logs and ticket endpoints reject malformed or missing IDs", async () => {
  const h = createLocalWorkerHarness();
  try {
    const tampered = await h.fetch("/api/replay/tour", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seed: "M3WJ5X", log: [["p", [0, 15, 0]]] }),
    });
    assert.equal(tampered.status, 400);
    assert.equal((await tampered.json()).valid, false);

    const badDailyReplay = await h.fetch("/api/replay/daily", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seed: "4:1268", inputs: [{ path: [0, 0, 1], elapsed: 100 }] }),
    });
    assert.equal(badDailyReplay.status, 409);

    assert.equal((await h.fetch("/api/tickets/daily/not-hex")).status, 400);
    assert.equal((await h.fetch("/api/tickets/tour/not-hex")).status, 400);
    assert.equal((await h.fetch("/api/tickets/daily/" + "a".repeat(32))).status, 404);
    assert.equal((await h.fetch("/api/tickets/tour/" + "b".repeat(32))).status, 404);
  } finally {
    h.close();
  }
});

test("Pure Tour session actions match tour-engine preview and verifyTourReplay 1:1", () => {
  const s = createTourSession({ seed: "M8TDFV-5R" });
  const initialView = tourView(s);
  assert.equal(initialView.seed, "M8TDFV-5R");
  assert.equal(initialView.size, 5);
  assert.equal(initialView.remix, true);
  assert.equal(initialView.board.length, 25);

  const boardLetters = s.board.map((t) => (t.mod === "wild" ? "*" : t.letter));
  const [, path] = paths(boardLetters, 3).find(([, p]) => previewTourPath(s, p));
  const pv = previewTourPath(s, path);
  assert.ok(pv);
  const { result } = applyTourAction(s, { action: "play", path });
  assert.equal(result.total, pv.total);

  const replayed = verifyTourReplay("M8TDFV-5R", s.log);
  assert.ok(replayed);
  assert.equal(replayed.total, s.total);
  assert.equal(replayed.score, s.score);
  assert.deepEqual(replayed.words, s.words);
});

test("Account guest merge migrates active headless Solo and Tour sessions", async () => {
  const h = createLocalWorkerHarness();
  const guestA = "aaaa1111aaaa1111";
  const guestB = "bbbb2222bbbb2222";
  try {
    h.sql.exec("INSERT OR IGNORE INTO accounts VALUES(?)", guestA);
    h.sql.exec("INSERT OR IGNORE INTO accounts VALUES(?)", guestB);
    h.sql.exec(
      "INSERT INTO solo_sessions(token, owner, state, recorded, updated) VALUES(?,?,?,0,?)",
      crypto.randomUUID(),
      guestB,
      JSON.stringify(dealSolo({}, { seed: "4:111", now: h.now() })),
      h.now(),
    );
    h.sql.exec(
      "INSERT INTO tour_sessions(token, owner, state, recorded, updated) VALUES(?,?,?,0,?)",
      crypto.randomUUID(),
      guestB,
      JSON.stringify(createTourSession({ seed: "M3WJ5X" })),
      h.now(),
    );
    const owner = link(h.sql, "betterAuthUserHeadless", guestA);
    assert.equal(owner, guestA);
    link(h.sql, "betterAuthUserHeadless", guestB);
    assert.equal(
      h.sql.exec("SELECT count(*) AS n FROM solo_sessions WHERE owner=?", owner)[0].n,
      1,
    );
    assert.equal(
      h.sql.exec("SELECT count(*) AS n FROM tour_sessions WHERE owner=?", owner)[0].n,
      1,
    );
  } finally {
    h.close();
  }
});

test("End-to-end zero-DOM headless proof plays Solo, Daily, Tour, and 2P Party with full deterministic parity", async () => {
  const report = await runHeadlessProof();
  assert.equal(report.ok, true);
  assert.equal(report.solo.replayParity, true);
  assert.equal(report.daily.replayParity, true);
  assert.equal(report.tour.replayParity, true);
  assert.equal(report.party.settled, true);
  assert.equal(report.stats.totalGames, 3);
  assert.equal(report.stats.soloPlayed, 1);
  assert.equal(report.stats.dailyPlayed, 1);
  assert.equal(report.stats.tourPlayed, 1);
});

test("Solo HTTP lifecycle handles quake timing, timer expiry auto-recording, and run listing", async () => {
  const h = createLocalWorkerHarness();
  const key = crypto.randomUUID();
  try {
    const createRes = await h.fetch("/api/solo/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify({
        seed: "4:555001",
        settings: { size: 4, min: 3, seconds: 60, quake: true, bounty: true, golden: true },
        countdownMs: 0,
      }),
    });
    assert.equal(createRes.status, 201);
    const { run } = await createRes.json();
    assert.equal(run.quaked, false);
    assert.equal(run.quakeAt, run.starts + 45000);
    assert.equal(run.bountyWord, "");

    // Advance past quake (45s) and verify board shifts and stale quaked flag is rejected
    h.advanceClock(46000);
    const shifted = await (
      await h.fetch(`/api/solo/runs/${run.token}`, { headers: { "X-Frantic-Key": key } })
    ).json();
    assert.equal(shifted.run.quaked, true);
    const [[word, path]] = [...solve(shifted.run.board, 3)];
    const staleReject = await h.fetch(`/api/solo/runs/${run.token}/words`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify({ path, quaked: false }),
    });
    assert.equal(staleReject.status, 409);

    const accepted = await h.fetch(`/api/solo/runs/${run.token}/words`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify({ path, quaked: true }),
    });
    assert.equal(accepted.status, 200);
    assert.equal((await accepted.json()).entry.word, word);

    // Advance past timer expiry: GET auto-settles to reveal and auto-records to Moneyball history
    h.advanceClock(20000);
    const expiredRun = await (
      await h.fetch(`/api/solo/runs/${run.token}`, { headers: { "X-Frantic-Key": key } })
    ).json();
    assert.equal(expiredRun.run.phase, "reveal");
    assert.equal(expiredRun.run.recorded, true);
    assert.ok(expiredRun.run.bountyWord.length >= 3);
    assert.ok(expiredRun.run.possible >= 1);

    const listRes = await (
      await h.fetch("/api/solo/runs", { headers: { "X-Frantic-Key": key } })
    ).json();
    assert.equal(listRes.runs.length, 1);
    assert.equal(listRes.runs[0].token, run.token);
    assert.equal(listRes.runs[0].recorded, true);
  } finally {
    h.close();
  }
});

test("Tour HTTP API supports reroll, buy, move, sell, cutout use/discard, and Party supports next/rematch/leave", async () => {
  const h = createLocalWorkerHarness();
  const keyA = crypto.randomUUID();
  const keyB = crypto.randomUUID();
  try {
    // 1. Tour shop & band management over HTTP
    const createRes = await h.fetch("/api/tour/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
      body: JSON.stringify({ seed: "M3WJ5X", size: 4, remix: false }),
    });
    assert.equal(createRes.status, 201);
    let { run } = await createRes.json();

    // Clear Opening Gig into shop
    for (let i = 0; i < 5 && run.phase === "play"; i++) {
      const boardLetters = run.board.map((t) => (t.burn || t.cover ? "#" : t.mod === "wild" ? "*" : t.letter));
      const played = new Set(run.words);
      let best = null;
      for (const [w, path] of paths(boardLetters, 3)) {
        if (played.has(w)) continue;
        const pvRes = await h.fetch(`/api/tour/runs/${run.token}/preview`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
          body: JSON.stringify({ path }),
        });
        const pv = (await pvRes.json()).preview;
        if (pv && (!best || pv.total > best.total)) best = { path, total: pv.total };
      }
      const act = await h.fetch(`/api/tour/runs/${run.token}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
        body: JSON.stringify({ action: "play", path: best.path }),
      });
      assert.equal(act.status, 200);
      run = (await act.json()).run;
    }
    assert.equal(run.phase, "shop");

    // Buy cats if available, reroll if needed, test sell/move/cutout
    const catItem = run.shop.items.find((it) => it.type === "cat" && !it.sold && it.cost <= run.cash);
    if (catItem) {
      const buyCat = await h.fetch(`/api/tour/runs/${run.token}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
        body: JSON.stringify({ action: "buy", index: catItem.index }),
      });
      assert.equal(buyCat.status, 200);
      run = (await buyCat.json()).run;
      assert.equal(run.band.length, 1);

      const sellCat = await h.fetch(`/api/tour/runs/${run.token}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
        body: JSON.stringify({ action: "sell", slot: 0 }),
      });
      assert.equal(sellCat.status, 200);
      run = (await sellCat.json()).run;
      assert.equal(run.band.length, 0);
    }

    if (run.cash >= run.shop.rerollCost) {
      const rerollRes = await h.fetch(`/api/tour/runs/${run.token}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
        body: JSON.stringify({ action: "reroll" }),
      });
      assert.equal(rerollRes.status, 200);
      run = (await rerollRes.json()).run;
    }

    const cutItem = run.shop.items.find((it) => it.type === "cut" && !it.sold && it.cost <= run.cash);
    if (cutItem) {
      const buyCut = await h.fetch(`/api/tour/runs/${run.token}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
        body: JSON.stringify({ action: "buy", index: cutItem.index }),
      });
      assert.equal(buyCut.status, 200);
      run = (await buyCut.json()).run;
      assert.equal(run.pocket.length, 1);

      const discCut = await h.fetch(`/api/tour/runs/${run.token}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
        body: JSON.stringify({ action: "discard", slot: 0 }),
      });
      assert.equal(discCut.status, 200);
      run = (await discCut.json()).run;
      assert.equal(run.pocket.length, 0);
    }

    // Verify full replay still holds after shop/sell/reroll/discard mutations
    const replayRes = await h.fetch("/api/replay/tour", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seed: run.seed, log: run.log }),
    });
    assert.equal(replayRes.status, 200);
    assert.equal((await replayRes.json()).valid, true);

    // 2. Party multi-round next -> rematch -> leave lifecycle over HTTP
    const created = await (
      await h.fetch("/api/table", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
        body: JSON.stringify({
          type: "create",
          name: "Alpha",
          settings: { size: 4, min: 3, seconds: 30, rounds: 3 },
        }),
      })
    ).json();
    const code = created.room.code;
    await h.fetch("/api/table", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": keyB },
      body: JSON.stringify({ type: "join", code, name: "Beta" }),
    });
    const started = await (
      await h.fetch("/api/table", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
        body: JSON.stringify({ type: "start", code, roundId: created.room.roundId }),
      })
    ).json();
    h.advanceClock(34000);
    const revealed = await (
      await h.fetch("/api/table", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
        body: JSON.stringify({ type: "sync", code }),
      })
    ).json();
    assert.equal(revealed.room.phase, "reveal");

    const nextRound = await (
      await h.fetch("/api/table", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
        body: JSON.stringify({ type: "next", code, roundId: started.room.roundId }),
      })
    ).json();
    assert.equal(nextRound.room.round, 2);

    h.advanceClock(34000);
    const rematch = await (
      await h.fetch("/api/table", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": keyA },
        body: JSON.stringify({ type: "rematch", code, roundId: nextRound.room.roundId }),
      })
    ).json();
    assert.equal(rematch.room.phase, "lobby");

    const leaveB = await (
      await h.fetch("/api/table", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": keyB },
        body: JSON.stringify({ type: "leave", code }),
      })
    ).json();
    assert.equal(leaveB.room, null);
  } finally {
    h.close();
  }
});

test("Tour Print Bag shows printed finishes even when a temporary wild leaves the stage", async () => {
  const h = createLocalWorkerHarness();
  const headers = { "Content-Type": "application/json", "X-Frantic-Key": crypto.randomUUID() };
  async function post(path, body) {
    const res = await h.fetch(path, { method: "POST", headers, body: JSON.stringify(body) });
    assert.ok(res.ok);
    return (await res.json()).run;
  }
  try {
    const start = await post("/api/tour/runs", { seed: "M3WJ5X-4R" });
    assert.deepEqual(start.waiting.filter((t) => t.mod).map((t) => [t.id, t.letter, t.mod, t.display]), [
      [9, "O", "mosh", "O↻"],
      [15, "D", "foil", "D+"],
      [18, "G", "wild", "*★"],
      [24, "N", "hot", "N×"],
    ]);

    const url = `/api/tour/runs/${start.token}`;
    const act = (body) => post(url + "/actions", body);
    await act({ action: "play", path: [3, 6, 5, 2, 7, 11, 15] }); // AMIDOLS
    const { shop } = await act({ action: "play", path: [4, 8, 5, 10, 11, 15, 14] }); // BAFFLER
    await act({ action: "buy", index: shop.items.find((item) => item.name === "Wite-Out").index });
    const gig = await act({ action: "next" });
    const { id, letter, mod, display } = gig.board[0];
    const used = await act({ action: "use", slot: 0, targets: [0] });
    assert.equal(used.board[0].mod, "wild");

    const shaken = await act({ action: "shake" });
    assert.deepEqual(shaken.waiting.find((t) => t.id === id), { id, letter, mod, display });
    const inspected = await h.fetch(url + "?includeLog=false", { headers });
    assert.deepEqual((await inspected.json()).run.waiting, shaken.waiting);
    const redrawn = await act({ action: "shake" });
    assert.equal(redrawn.board.find((t) => t.id === id).mod, "wild");
    assert.ok(!redrawn.waiting.some((t) => t.id === id));
  } finally {
    h.close();
  }
});

test("Tour finalization permanently locks the run (M3WJ5X CUD -> finish -> CUB rejected -> ticket and history both stay 28)", async () => {
  const h = createLocalWorkerHarness();
  const key = crypto.randomUUID();
  try {
    const created = await h.fetch("/api/tour/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify({ seed: "M3WJ5X", size: 4, remix: false }),
    });
    assert.equal(created.status, 201);
    const { run } = await created.json();
    assert.equal(run.bagCount, 32);
    assert.equal(run.board.length, 16);
    assert.equal(run.reserveCount, 16);
    assert.equal(run.waiting.length, 16);
    for (const tile of run.waiting) {
      assert.equal(typeof tile.id, "number");
      assert.equal(typeof tile.letter, "string");
      assert.ok(tile.letter.length >= 1);
      assert.ok(tile.mod === null || typeof tile.mod === "string");
      assert.equal(typeof tile.display, "string");
    }

    const letters = run.board.map((t) => t.letter);
    const solved = solve(letters);
    const cudPath = solved.get("CUD");
    const cubPath = solved.get("CUB");
    assert.ok(cudPath, "M3WJ5X opening board contains CUD");
    assert.ok(cubPath, "M3WJ5X opening board contains CUB");

    // Play CUD (28 pts)
    const playCud = await h.fetch(`/api/tour/runs/${run.token}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify({ action: "play", path: cudPath }),
    });
    assert.equal(playCud.status, 200);
    const afterCud = await playCud.json();
    assert.equal(afterCud.result.word, "CUD");
    assert.equal(afterCud.result.total, 28);
    assert.equal(afterCud.run.total, 28);

    // Finalize run without share first
    const finished = await h.fetch(`/api/tour/runs/${run.token}/finish`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify({}),
    });
    assert.equal(finished.status, 200);
    const finishedBody = await finished.json();
    assert.equal(finishedBody.run.phase, "over");
    assert.equal(finishedBody.run.total, 28);
    assert.equal(finishedBody.run.recorded, true);

    // Attempting to play CUB after finish MUST be rejected with 409
    const playCub = await h.fetch(`/api/tour/runs/${run.token}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify({ action: "play", path: cubPath }),
    });
    assert.equal(playCub.status, 409);

    // Preview on finished run returns valid: false
    const previewCub = await h.fetch(`/api/tour/runs/${run.token}/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify({ path: cubPath }),
    });
    assert.equal(previewCub.status, 200);
    assert.deepEqual(await previewCub.json(), { valid: false, preview: null });

    // Calling finish again with { share: true } is idempotent and mints a 28-point ticket (never 56)
    const shared = await h.fetch(`/api/tour/runs/${run.token}/finish`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify({ share: true }),
    });
    assert.equal(shared.status, 200);
    const sharedBody = await shared.json();
    assert.equal(sharedBody.run.phase, "over");
    assert.equal(sharedBody.run.total, 28);
    assert.equal(sharedBody.run.words.length, 1);
    assert.ok(sharedBody.ticket?.id);

    const ticketRes = await h.fetch(`/api/tickets/tour/${sharedBody.ticket.id}`);
    assert.equal(ticketRes.status, 200);
    const ticket = await ticketRes.json();
    assert.equal(ticket.card.points, 28);
    assert.equal(ticket.card.count, 1);
    assert.equal(ticket.card.seed, "M3WJ5X");

    // History agrees with the ticket: exactly 28 points
    const histRes = await h.fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify({ type: "history" }),
    });
    assert.equal(histRes.status, 200);
    const hist = (await histRes.json()).room;
    assert.equal(hist.items.length, 1);
    assert.equal(hist.items[0].kind, "tour");
    assert.equal(hist.items[0].points, 28);
  } finally {
    h.close();
  }
});

test("POST /api/account { type: 'signout' } revokes Better Auth session and immediately blocks opening games", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { readFileSync } = await import("node:fs");
  const authDb = new DatabaseSync(":memory:");
  authDb.exec(readFileSync(new URL("../migrations/0001_auth.sql", import.meta.url), "utf8"));
  const outbox = [];
  const h = createLocalWorkerHarness();
  h.env.DB = authDb;
  h.env.BETTER_AUTH_SECRET = "s".repeat(40);
  h.env.EMAIL_FROM = "frantic@example.test";
  h.env.EMAIL = { send: async (mail) => outbox.push(mail) };

  const guestKey = crypto.randomUUID();
  try {
    // 1. Play as guest and sign in via Better Auth magic link
    const sendLinkRes = await h.fetch("/api/auth/sign-in/magic-link", {
      method: "POST",
      headers: { Origin: h.origin, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "agent-signout@example.test", callbackURL: "/?signed-in=1" }),
    });
    assert.equal(sendLinkRes.status, 200);
    assert.equal(outbox.length, 1);
    const verifyUrl = new URL(outbox[0].text.match(/https:\S+/)[0]);
    const verifyRes = await h.fetch(verifyUrl.pathname + verifyUrl.search, {
      headers: { Origin: h.origin },
    });
    assert.equal(verifyRes.status, 302);
    // A preference cookie remains on the second request after session cookies expire.
    const cookieJar = new Map([["preference", "test"]]);
    const applySetCookies = (res) => {
      for (const raw of res.headers.getSetCookie()) {
        const [pair, ...attrs] = raw.split(";").map((p) => p.trim());
        const eq = pair.indexOf("=");
        const name = pair.slice(0, eq);
        const val = pair.slice(eq + 1);
        const expired = attrs.some((a) => /^max-age=0$/i.test(a)) || val === "";
        if (expired) cookieJar.delete(name);
        else cookieJar.set(name, val);
      }
    };
    const cookieHeader = () =>
      [...cookieJar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");

    applySetCookies(verifyRes);
    const sessionTokenCookie = [...cookieJar.entries()].find(([k]) =>
      k.endsWith("better-auth.session_token"),
    );
    assert.ok(sessionTokenCookie, "Session cookie issued");
    const rawTokenCookie = `${sessionTokenCookie[0]}=${sessionTokenCookie[1]}`;

    // 2. Link guest to signed-in member account
    const linkRes = await h.fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
      body: JSON.stringify({ type: "link", key: guestKey }),
    });
    assert.equal(linkRes.status, 200);
    const memberKey = "member." + (await linkRes.json()).room.handle;

    // 3. Signed-in history succeeds before sign-out
    const beforeHistory = await h.fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
      body: JSON.stringify({ type: "history", key: memberKey }),
    });
    assert.equal(beforeHistory.status, 200);
    assert.equal(authDb.prepare('SELECT count(*) AS n FROM "session"').get().n, 1);

    // With an active session, Better Auth rejects a cookie without Origin before signing out.
    const missingOrigin = await h.fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
      body: "{}",
    });
    assert.equal(missingOrigin.status, 403);
    assert.equal((await missingOrigin.json()).code, "MISSING_OR_NULL_ORIGIN");
    assert.equal(authDb.prepare('SELECT count(*) AS n FROM "session"').get().n, 1);

    // 4. The first step already revokes the session and expires the cookies.
    const signOutRes = await h.fetch("/api/account", {
      method: "POST",
      headers: { Origin: h.origin, "Content-Type": "application/json", Cookie: cookieHeader() },
      body: JSON.stringify({ type: "signout", key: memberKey }),
    });
    assert.equal(signOutRes.status, 200);
    assert.deepEqual((await signOutRes.json()).room, { signedOut: true });
    assert.equal(authDb.prepare('SELECT count(*) AS n FROM "session"').get().n, 0);
    assert.ok(
      signOutRes.headers.getSetCookie().some((c) => c.includes("session_token=") && c.includes("Max-Age=0")),
      "Sign-out clears session cookie",
    );
    applySetCookies(signOutRes);

    // 5. Opening games MUST now fail with 401 — both with updated cookie jar AND with replayed raw session token
    const afterJar = await h.fetch("/api/account", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cookieHeader() ? { Cookie: cookieHeader() } : {}),
      },
      body: JSON.stringify({ type: "history", key: memberKey }),
    });
    assert.equal(afterJar.status, 401);

    const afterRawToken = await h.fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: rawTokenCookie },
      body: JSON.stringify({ type: "history", key: memberKey }),
    });
    assert.equal(afterRawToken.status, 401);

    // 6. Finish signing out with the same cookie jar as the web client.
    assert.equal(cookieHeader(), "preference=test");
    const authSignOut = await h.fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { Origin: h.origin, "Content-Type": "application/json", Cookie: cookieHeader() },
      body: "{}",
    });
    assert.equal(authSignOut.status, 200);
    applySetCookies(authSignOut);
    const session = await h.fetch("/api/auth/get-session", {
      headers: { Cookie: cookieHeader() },
    });
    assert.equal(session.status, 200);
    assert.equal(await session.json(), null);
  } finally {
    h.close();
    authDb.close();
  }
});

function compileSchema(spec, content) {
  const ajv = new Ajv2020({ strict: false, validateFormats: false });
  return ajv.compile({ components: spec.components, ...content["application/json"].schema });
}

test("Party responses and the round saved from reveal match the published endpoint schemas", async (t) => {
  const h = createLocalWorkerHarness();
  t.after(() => h.close());
  const spec = await (await h.fetch("/openapi.json")).json();
  const guide = await (await h.fetch("/llms.txt")).text();
  const table = spec.paths["/api/table"].post.responses[200].content;
  assert.deepEqual(table["application/json"].schema.properties.room.oneOf, [
    { $ref: "#/components/schemas/PartyRoomView" },
    { $ref: "#/components/schemas/PartyCatAvailability" },
    { type: "null" },
  ]);
  const validTable = compileSchema(spec, table);
  const validAccount = compileSchema(spec, spec.paths["/api/account"].post.requestBody.content);
  assert.equal(validTable({ room: {} }), false);
  const host = crypto.randomUUID();
  const guest = crypto.randomUUID();
  async function post(path, key, command) {
    const response = await h.fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify(command),
    });
    assert.equal(response.status, 200, command.type);
    const body = await response.json();
    if (path === "/api/table") assert.ok(validTable(body), JSON.stringify(validTable.errors));
    return body.room;
  }

  const lobby = await post("/api/table", host, {
    type: "create", name: "Host", settings: { seconds: 30, rounds: 1 },
  });
  assert.equal(lobby.phase, "lobby");
  const { code } = lobby;
  await post("/api/table", guest, { type: "cats", code });
  await post("/api/table", guest, { type: "join", code, name: "Guest" });
  const start = await post("/api/table", host, { type: "start", code, roundId: lobby.roundId });
  h.advanceClock(start.starts - start.now);
  const play = await post("/api/table", guest, { type: "sync", code });
  const [path] = solve(play.board, play.settings.min).values();
  await post("/api/table", guest, { type: "word", code, roundId: play.roundId, path });
  h.advanceClock(play.ends - play.now);
  const room = await post("/api/table", guest, { type: "sync", code });
  assert.equal(room.phase, "reveal");
  assert.equal(await post("/api/table", host, { type: "leave", code }), null);

  const players = room.players.filter((p) => p.playing);
  const me = players.find((p) => p.seat === room.me);
  const words = room.words.filter((w) => w.seat === room.me);
  const { size, rounds, min, seconds, mode } = room.settings;
  const record = {
    type: "record", kind: "party", token: code + "-" + room.starts,
    points: me.points, count: me.count, total: me.total,
    longest: Math.max(0, ...words.map((w) => w.word.length)),
    players: players.length, place: 1 + players.filter((p) => p.points > me.points).length,
    round: room.round, size, rounds, min, seconds, mode,
  };
  assert.ok(validAccount(record), JSON.stringify(validAccount.errors));
  const instructions = guide.split("\n").find((line) => line.includes('kind: "party"|"solo"'));
  assert.ok(instructions, "account guide lists the Party record command");
  for (const field of Object.keys(record)) {
    assert.ok(spec.components.schemas.PartyRecordCommand.required.includes(field), field);
    assert.match(instructions, new RegExp(`\\b${field}\\b`));
    const incomplete = { ...record };
    delete incomplete[field];
    assert.equal(validAccount(incomplete), false, `missing ${field}`);
  }
  assert.ok(validAccount({ type: "history" }));
  assert.deepEqual(await post("/api/account", guest, record), { saved: true });
  await post("/api/account", guest, record); // Retry with the same round token.
  const { items } = await post("/api/account", guest, { type: "history" });
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, "party");
  assert.equal(items[0].points, score(words[0].word));
  assert.equal(items[0].longest, words[0].word.length);
});

test("Daily required day and Tour waiting Print Bag match OpenAPI & llms.txt", async () => {
  const h = createLocalWorkerHarness();
  const key = crypto.randomUUID();
  try {
    const llms = await (await h.fetch("/llms.txt")).text();

    // Only Daily start requires the date from the preview.
    const spec = await (await h.fetch("/openapi.json")).json();
    const validAccount = compileSchema(spec, spec.paths["/api/account"].post.requestBody.content);
    assert.ok(validAccount({ type: "today" }));
    assert.equal(validAccount({ type: "start" }), false);
    const startGuide = llms.split("\n").find((line) => line.includes('{ type: "start", day, zone? }'));
    assert.match(startGuide, /`day` is required.*`room\.day`/);
    assert.ok(llms.includes("run.waiting"));
    const freshNoDay = await h.fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify({ type: "start" }),
    });
    assert.equal(freshNoDay.status, 409);

    const todayRes = await (
      await h.fetch("/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
        body: JSON.stringify({ type: "today" }),
      })
    ).json();
    assert.equal(todayRes.room.state, "fresh");
    assert.ok(validAccount({ type: "start", day: todayRes.room.day }));
    const freshWithDay = await h.fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Frantic-Key": key },
      body: JSON.stringify({ type: "start", day: todayRes.room.day }),
    });
    assert.equal(freshWithDay.status, 200);
  } finally {
    h.close();
  }
});
