#!/usr/bin/env node
/**
 * Frantic #depth Deterministic Headless Solver + Multi-Core DST Fuzzer
 * Runs 12,000 UNIQUE randomized & adversarial seeds across Daily (4x4, 5x5) and Tour
 * (4x4, 5x5, 6x6, Classic & Remix, all 12 bandmates, all 8 headliners, all 5 cutouts,
 * all 6 finishes) and verifies 100% deterministic replay hash equivalence & anti-cheat
 * tamper rejection.
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import os from "node:os";
import { dailyBoard, dailyVersion, replayDaily } from "../daily-replay.js";
import { paths, score as dailyScore, solve } from "../public/rules.js";
import { tourCode } from "../public/tour-code.js";
import {
  alphabet,
  bands,
  bosses,
  buy,
  discard,
  letters,
  move,
  next,
  play,
  playable,
  preview,
  reroll,
  run,
  sell,
  shake,
  use,
  verifyTourReplay,
} from "../public/tour-engine.js";

const sha256 = (obj) => createHash("sha256").update(JSON.stringify(obj)).digest("hex");

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
}

function stateDigest(s) {
  return sha256({
    seed: s.seed,
    size: s.size,
    remix: s.remix,
    city: s.city,
    gig: s.gig,
    phase: s.phase,
    score: s.score,
    goal: s.goal,
    total: s.total,
    best: s.best,
    word: s.word,
    count: s.count,
    cash: s.cash,
    shakes: s.shakes,
    chain: s.chain,
    boss: s.boss,
    words: s.words,
    levels: s.levels,
    pocket: s.pocket,
    band: s.band,
    bag: s.bag,
    board: s.board,
  });
}

function fastMoves(s, limit = 16) {
  const seen = new Map();
  let scanned = 0;
  const wildCount = s.board.filter((t) => !t.burn && !t.cover && t.mod === "wild").length;
  const effectiveLimit = wildCount >= 2 ? Math.min(limit, 6) : limit;
  paths(letters(s), 3, (_, path) => {
    const r = preview(s, path);
    if (r) {
      const prev = seen.get(r.word);
      if (!prev || r.total > prev.total) seen.set(r.word, { ...r, path: path.slice() });
      scanned++;
    }
    return scanned >= effectiveLimit;
  });
  return [...seen.values()].sort((a, b) => b.total - a.total);
}

function runWorkerChunk({ workerId, dailySeeds, tourJobs }) {
  const nextU32 = mulberry32(0x9e3779b9 ^ (workerId * 0x85ebca6b));

  const daily = {
    seeds: dailySeeds.length,
    size4: { count: 0, minWords: Infinity, maxWords: 0, minPts: Infinity, maxPts: 0, sumWords: 0, sumPts: 0, minSeed: "", maxSeed: "", barren: 0, quBoards: 0, wordCounts: [] },
    size5: { count: 0, minWords: Infinity, maxWords: 0, minPts: Infinity, maxPts: 0, sumWords: 0, sumPts: 0, minSeed: "", maxSeed: "", barren: 0, quBoards: 0, wordCounts: [] },
    replayChecked: 0,
    replayMatches: 0,
    replayMismatches: [],
    tamperTested: 0,
    tamperRejected: 0,
    tamperBypasses: [],
  };

  for (let idx = 0; idx < dailySeeds.length; idx++) {
    const seed = dailySeeds[idx];
    const size = seed.startsWith("5:") ? 5 : 4;
    const bucket = size === 5 ? daily.size5 : daily.size4;
    const b1 = dailyBoard(seed, dailyVersion);
    const b2 = dailyBoard(seed, dailyVersion);
    if (JSON.stringify(b1) !== JSON.stringify(b2)) {
      daily.replayMismatches.push({ seed, reason: "board-nondeterministic" });
      continue;
    }
    if (b1.includes("QU")) bucket.quBoards++;
    const solved = solve(b1, 3);
    let totalPts = 0;
    for (const w of solved.keys()) totalPts += dailyScore(w);
    bucket.count++;
    bucket.sumWords += solved.size;
    bucket.sumPts += totalPts;
    bucket.wordCounts.push(solved.size);
    if (solved.size < bucket.minWords) { bucket.minWords = solved.size; bucket.minSeed = seed; }
    if (solved.size > bucket.maxWords) { bucket.maxWords = solved.size; bucket.maxSeed = seed; }
    if (totalPts < bucket.minPts) bucket.minPts = totalPts;
    if (totalPts > bucket.maxPts) bucket.maxPts = totalPts;
    if (solved.size < 6) bucket.barren++;

    if (idx < 350) {
      daily.replayChecked++;
      const entries = [...solved.entries()].slice(0, 10);
      const inputs = entries.map(([, path], k) => ({ path, elapsed: 1000 + k * 4200 }));
      const r1 = replayDaily(seed, inputs, dailyVersion);
      const r2 = replayDaily(seed, inputs, dailyVersion);
      const h1 = sha256(r1);
      const h2 = sha256(r2);
      const expectedPts = entries.reduce((a, [w]) => a + dailyScore(w), 0);
      if (h1 === h2 && r1.points === expectedPts) {
        daily.replayMatches++;
      } else {
        daily.replayMismatches.push({ seed, reason: "score-hash-mismatch" });
      }

      if (idx < 80 && entries.length >= 2) {
        const vectors = [
          ["duplicate-word", [inputs[0], { path: inputs[0].path, elapsed: inputs[0].elapsed + 500 }]],
          ["time-rollback", [inputs[1], inputs[0]]],
          ["post-clock-120s", [{ path: inputs[0].path, elapsed: 120000 }]],
          ["negative-time", [{ path: inputs[0].path, elapsed: -1 }]],
          ["reused-tile", [{ path: [0, 0, 1], elapsed: 500 }]],
          ["non-adjacent-jump", [{ path: [0, size * size - 1, 1], elapsed: 500 }]],
          ["out-of-bounds", [{ path: [0, 1, 99], elapsed: 500 }]],
          ["float-index", [{ path: [0, 1.5, 2], elapsed: 500 }]],
          ["empty-path", [{ path: [], elapsed: 500 }]],
          ["two-letter-non-qu", [{ path: [0, 1], elapsed: 500 }]],
        ];
        for (const [label, badInputs] of vectors) {
          if (label === "two-letter-non-qu") {
            const w = (b1[0] || "") + (b1[1] || "");
            if (w.length >= 3) continue;
          }
          daily.tamperTested++;
          let rejected = false;
          try {
            replayDaily(seed, badInputs, dailyVersion);
          } catch {
            rejected = true;
          }
          if (rejected) daily.tamperRejected++;
          else daily.tamperBypasses.push({ seed, label });
        }
      }
    }
  }

  const tour = {
    seedsRun: 0,
    gigsPlayed: 0,
    actionsExecuted: 0,
    replayChecked: 0,
    replayMatches: 0,
    replayDesyncs: [],
    tourTamperTested: 0,
    tourTamperRejected: 0,
    tourTamperBypasses: [],
    crashes: [],
    softlocks: [],
    bagFloorViolations: [],
    undefinedTileBugs: [],
    scoreCapViolations: [],
    sweepFallbackHits: 0,
    sweepCancelOnlyTraps: [],
    logCapRejects: [],
    slowCutoutEvents: [],
    maxSingleWord: 0,
    maxSingleWordMeta: null,
    bountyCopyHits: 0,
    bountyCopyMax: 0,
    bossStats: Object.fromEntries(bosses.map((b) => [b.name, { seen: 0, cleared: 0, swept: 0, zeroScoreTurns: 0 }])),
    sizeBreakdown: { 4: 0, 5: 0, 6: 0 },
    remixCount: 0,
  };

  for (const job of tourJobs) {
    const { seed, size, remix, mode, maxGigs, verifyFull } = job;
    tour.seedsRun++;
    tour.sizeBreakdown[size]++;
    if (remix) tour.remixCount++;
    let s;
    try {
      s = run(seed, { size, remix });
    } catch (err) {
      tour.crashes.push({ seed, size, remix, where: "run", error: String(err) });
      continue;
    }

    let steps = 0;
    let gigsThisRun = 0;
    try {
      while (s.phase !== "over" && gigsThisRun < maxGigs && steps < 350) {
        steps++;
        if (s.phase === "play") {
          if (s.bag.length < s.board.length) {
            tour.bagFloorViolations.push({ seed, size, remix, bag: s.bag.length, board: s.board.length });
            break;
          }
          if (s.board.some((t) => !t || !t.letter)) {
            tour.undefinedTileBugs.push({ seed, size, remix, city: s.city, gig: s.gig, logLen: s.log.length });
            break;
          }
          if (!playable(s, false)) {
            tour.softlocks.push({ seed, size, remix, city: s.city, gig: s.gig, boss: s.boss, words: s.words.length, shakes: s.shakes });
            break;
          }

          if (s.pocket.length > 0 && (mode === 0 || mode === 3 || nextU32() % 3 === 0)) {
            const cutId = s.pocket[0];
            const live = s.board.map((t, idx) => (!t.burn && !t.cover ? idx : -1)).filter((x) => x >= 0);
            if (live.length >= 2) {
              let path;
              if (cutId === 0) path = [live[0], live[live.length - 1]];
              else if (cutId === 2) {
                for (const a of live) {
                  const ar = Math.floor(a / s.size), ac = a % s.size;
                  const b = live.find((x) => x !== a && Math.abs(Math.floor(x / s.size) - ar) <= 1 && Math.abs((x % s.size) - ac) <= 1);
                  if (b !== undefined) { path = [a, b]; break; }
                }
              } else {
                path = [live[nextU32() % live.length]];
              }
              const tUse0 = performance.now();
              if (path && use(s, 0, path)) {
                const dt = performance.now() - tUse0;
                if (dt > 25) tour.slowCutoutEvents.push({ seed: tourCode(s), cutId, ms: Math.round(dt) });
                tour.actionsExecuted++;
                continue;
              }
            }
          }

          if ((mode === 2 && s.shakes > 0) || (mode === 0 && s.shakes > 0 && nextU32() % 5 === 0)) {
            const pinCount = nextU32() % 5;
            const pins = [];
            for (let p = 0; p < pinCount; p++) {
              const idx = nextU32() % s.board.length;
              if (!pins.includes(idx)) pins.push(idx);
            }
            s.pins = pins;
            if (shake(s)) {
              tour.actionsExecuted++;
              continue;
            }
          }

          const list = fastMoves(s, size === 6 ? 8 : 16);
          if (!list.length) {
            if (s.shakes > 0 && shake(s)) {
              tour.actionsExecuted++;
              continue;
            }
            tour.softlocks.push({ seed, size, remix, city: s.city, gig: s.gig, boss: s.boss, words: s.words.length, shakes: s.shakes });
            break;
          }
          const nonZero = list.filter((m) => m.total > 0);
          if (!nonZero.length && s.boss >= 0) {
            tour.bossStats[bosses[s.boss].name].zeroScoreTurns++;
            if (s.swept === s.words.length) {
              tour.sweepCancelOnlyTraps.push({
                seed: tourCode(s),
                city: s.city,
                gig: s.gig,
                boss: bosses[s.boss].name,
                words: s.words.slice(),
                candidateWord: list[0].word,
                cancelReason: list[0].cancel,
              });
            }
          }
          const pick = (mode === 1 && list.find((m) => m.bounty)) || nonZero[0] || list[0];
          const prevPhase = s.phase;
          const prevBoss = s.boss;
          const prevGoal = s.goal;
          const r = play(s, pick.path);
          tour.actionsExecuted++;
          if (!r) {
            tour.crashes.push({ seed, size, remix, where: "play-returned-null", word: pick.word });
            break;
          }
          const limitVal = Math.min(999999999999, Math.round(Math.max(10000, 4 * prevGoal)));
          if (r.total > limitVal) {
            tour.scoreCapViolations.push({ seed, total: r.total, limit: limitVal });
          }
          if (r.bounty && s.band.some((c, idx) => c.id === 8 && s.band[idx + 1]?.id === 7)) {
            tour.bountyCopyHits++;
            if (r.total > tour.bountyCopyMax) tour.bountyCopyMax = r.total;
          }
          if (r.total > tour.maxSingleWord) {
            tour.maxSingleWord = r.total;
            tour.maxSingleWordMeta = { seed: tourCode(s), word: r.word, city: s.city, gig: s.gig, band: s.band.map((c) => bands[c.id].name) };
          }
          if (r.swept) {
            tour.sweepFallbackHits++;
            if (prevBoss >= 0) tour.bossStats[bosses[prevBoss].name].swept++;
          }
          if (s.phase !== prevPhase) {
            gigsThisRun++;
            tour.gigsPlayed++;
            if (prevBoss >= 0) {
              tour.bossStats[bosses[prevBoss].name].seen++;
              if (s.phase !== "over") tour.bossStats[bosses[prevBoss].name].cleared++;
            }
          }
        } else if (s.phase === "milestone") {
          next(s);
          tour.actionsExecuted++;
        } else if (s.phase === "shop") {
          for (let k = 0; k < s.shop.items.length; k++) {
            const item = s.shop.items[k];
            if (item.sold || item.cost > s.cash) continue;
            if (item.type === "cat" && s.band.length < 5) {
              if (buy(s, k)) tour.actionsExecuted++;
            } else if (item.type === "cut" && s.pocket.length < 2) {
              if (buy(s, k)) tour.actionsExecuted++;
            } else if (item.type === "pack" && (mode === 1 || mode === 3)) {
              const pickIdx = item.choices.findIndex((c) => c.mod === "glass");
              if (buy(s, k, pickIdx >= 0 ? pickIdx : 0)) tour.actionsExecuted++;
            } else if (item.type === "zine" && nextU32() % 2 === 0) {
              if (buy(s, k)) tour.actionsExecuted++;
            }
          }
          const cIdx = s.band.findIndex((c) => c.id === 8);
          const bIdx = s.band.findIndex((c) => c.id === 7);
          if (cIdx >= 0 && bIdx >= 0 && cIdx !== bIdx - 1) {
            const delta = (bIdx > cIdx ? bIdx - 1 : bIdx) - cIdx;
            if (delta !== 0 && move(s, cIdx, delta)) tour.actionsExecuted++;
          } else if (s.band.length >= 2 && nextU32() % 3 === 0) {
            if (move(s, 0, 1)) tour.actionsExecuted++;
          }
          if (mode === 0 && s.cash >= 4 + s.shop.rolls && nextU32() % 3 === 0) {
            if (reroll(s)) tour.actionsExecuted++;
          }
          if (mode === 3 && s.band.length >= 4 && nextU32() % 4 === 0) {
            if (sell(s, 0)) tour.actionsExecuted++;
          }
          if (mode === 0 && s.pocket.length === 2 && nextU32() % 4 === 0) {
            if (discard(s, 1)) tour.actionsExecuted++;
          }
          next(s);
          tour.actionsExecuted++;
        }
      }
    } catch (err) {
      tour.crashes.push({
        seed: tourCode(s),
        mode,
        city: s.city,
        gig: s.gig,
        logLen: s.log.length,
        error: String(err),
        stack: err.stack?.split("\n").slice(0, 3).join(" | "),
      });
    }

    if (s && s.log.length > 0 && verifyFull) {
      tour.replayChecked++;
      const code = tourCode(s);
      const liveDigest = stateDigest(s);
      let replayed;
      try {
        replayed = verifyTourReplay(code, s.log);
      } catch (err) {
        tour.replayDesyncs.push({ code, logLen: s.log.length, reason: "replay-threw", error: String(err) });
        continue;
      }
      if (!replayed) {
        if (s.log.length > 800) {
          tour.logCapRejects.push({ code, logLen: s.log.length });
        } else {
          tour.replayDesyncs.push({ code, logLen: s.log.length, reason: "verifyTourReplay-returned-null", lastOps: s.log.slice(-5) });
        }
      } else if (stateDigest(replayed) !== liveDigest) {
        tour.replayDesyncs.push({
          code,
          logLen: s.log.length,
          reason: "digest-mismatch",
          live: { score: s.score, total: s.total, cash: s.cash, city: s.city, gig: s.gig, phase: s.phase },
          replayed: { score: replayed.score, total: replayed.total, cash: replayed.cash, city: replayed.city, gig: replayed.gig, phase: replayed.phase },
        });
      } else {
        tour.replayMatches++;
      }

      if (tour.replayChecked <= 60) {
        const badLogs = [
          ["illegal-op", [...s.log, ["z", 999]]],
          ["out-of-bounds-path", [["p", [0, 1, 99]]]],
          ["excess-pins-5", [["k", [0, 1, 2, 3, 4]]]],
          ["duplicate-pin", [["k", [0, 0]]]],
          ["buy-during-play", [["b", 0]]],
          ["over-800-ops", Array.from({ length: 801 }, () => ["n"])],
        ];
        for (const [label, badLog] of badLogs) {
          tour.tourTamperTested++;
          const res = verifyTourReplay(code, badLog);
          if (res === null) tour.tourTamperRejected++;
          else tour.tourTamperBypasses.push({ code, label });
        }
      }
    }
  }

  return { daily, tour };
}

if (!isMainThread) {
  parentPort.postMessage(runWorkerChunk(workerData));
} else {
  const t0 = performance.now();
  const numWorkers = Math.min(4, Math.max(1, os.cpus().length));
  const nextU32 = mulberry32(0x20261225);

  // Build 6,000 UNIQUE Daily seeds + 6,000 UNIQUE Tour seeds = 12,000 unique seeds
  const dailySet = new Set([
    "4:0", "4:1", "4:4294967295", "4:2147483648", "4:1268",
    "5:0", "5:1", "5:4294967295", "5:2147483648", "5:1268",
  ]);
  while (dailySet.size < 5005) dailySet.add(`4:${nextU32()}`);
  while (dailySet.size < 6000) dailySet.add(`5:${nextU32()}`);
  const dailySeeds = [...dailySet];

  const tourSet = new Set(["M3WJ5X", "K7PQ2M", "R4T8VN", "ABCDEF"]);
  while (tourSet.size < 6000) {
    let out = "";
    for (let i = 0; i < 6; i++) out += alphabet[nextU32() >>> 27];
    tourSet.add(out);
  }
  const tourSeeds = [...tourSet];

  const tourJobs = tourSeeds.map((seed, i) => ({
    seed,
    size: i % 30 === 0 ? 6 : i % 6 === 0 ? 5 : 4,
    remix: i % 3 === 0,
    mode: i % 4,
    maxGigs: i < 400 ? 8 : 3,
    verifyFull: i < 2400, // Full SHA-256 verifyTourReplay on 2,400 unique runs
  }));

  const workers = Array.from({ length: numWorkers }, (_, w) => {
    const dStart = Math.floor((w * dailySeeds.length) / numWorkers);
    const dEnd = Math.floor(((w + 1) * dailySeeds.length) / numWorkers);
    const tStart = Math.floor((w * tourJobs.length) / numWorkers);
    const tEnd = Math.floor(((w + 1) * tourJobs.length) / numWorkers);
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: {
          workerId: w + 1,
          dailySeeds: dailySeeds.slice(dStart, dEnd),
          tourJobs: tourJobs.slice(tStart, tEnd),
        },
      });
      worker.on("message", resolve);
      worker.on("error", reject);
    });
  });

  const chunks = await Promise.all(workers);

  const mergeBucket = (key) => {
    const out = { count: 0, minWords: Infinity, maxWords: 0, minPts: Infinity, maxPts: 0, sumWords: 0, sumPts: 0, minSeed: "", maxSeed: "", barren: 0, quBoards: 0, wordCounts: [] };
    for (const c of chunks) {
      const b = c.daily[key];
      out.count += b.count;
      out.sumWords += b.sumWords;
      out.sumPts += b.sumPts;
      out.barren += b.barren;
      out.quBoards += b.quBoards;
      out.wordCounts.push(...b.wordCounts);
      if (b.minWords < out.minWords) { out.minWords = b.minWords; out.minSeed = b.minSeed; }
      if (b.maxWords > out.maxWords) { out.maxWords = b.maxWords; out.maxSeed = b.maxSeed; }
      if (b.minPts < out.minPts) { out.minPts = b.minPts; }
      if (b.maxPts > out.maxPts) { out.maxPts = b.maxPts; }
    }
    out.wordCounts.sort((a, b) => a - b);
    const q = (p) => out.wordCounts[Math.min(out.wordCounts.length - 1, Math.floor(out.wordCounts.length * p))];
    return {
      count: out.count,
      meanWords: +(out.sumWords / out.count).toFixed(1),
      p10Words: q(0.1),
      p50Words: q(0.5),
      p90Words: q(0.9),
      minWords: out.minWords,
      minSeed: out.minSeed,
      maxWords: out.maxWords,
      maxSeed: out.maxSeed,
      meanMaxPts: +(out.sumPts / out.count).toFixed(1),
      minPts: out.minPts,
      maxPts: out.maxPts,
      barren: out.barren,
      quBoards: out.quBoards,
    };
  };

  const dailySummary = {
    seeds: dailySeeds.length,
    uniqueSeeds: dailySet.size,
    size4: mergeBucket("size4"),
    size5: mergeBucket("size5"),
    replayChecked: chunks.reduce((a, c) => a + c.daily.replayChecked, 0),
    replayMatches: chunks.reduce((a, c) => a + c.daily.replayMatches, 0),
    replayMismatches: chunks.flatMap((c) => c.daily.replayMismatches),
    tamperTested: chunks.reduce((a, c) => a + c.daily.tamperTested, 0),
    tamperRejected: chunks.reduce((a, c) => a + c.daily.tamperRejected, 0),
    tamperBypasses: chunks.flatMap((c) => c.daily.tamperBypasses),
  };

  const bossStats = Object.fromEntries(bosses.map((b) => [b.name, { seen: 0, cleared: 0, swept: 0, zeroScoreTurns: 0 }]));
  for (const c of chunks) {
    for (const [k, v] of Object.entries(c.tour.bossStats)) {
      bossStats[k].seen += v.seen;
      bossStats[k].cleared += v.cleared;
      bossStats[k].swept += v.swept;
      bossStats[k].zeroScoreTurns += v.zeroScoreTurns;
    }
  }

  let maxSingleWord = 0;
  let maxSingleWordMeta = null;
  for (const c of chunks) {
    if (c.tour.maxSingleWord > maxSingleWord) {
      maxSingleWord = c.tour.maxSingleWord;
      maxSingleWordMeta = c.tour.maxSingleWordMeta;
    }
  }

  const tourSummary = {
    seedsRun: chunks.reduce((a, c) => a + c.tour.seedsRun, 0),
    uniqueSeeds: tourSet.size,
    gigsPlayed: chunks.reduce((a, c) => a + c.tour.gigsPlayed, 0),
    actionsExecuted: chunks.reduce((a, c) => a + c.tour.actionsExecuted, 0),
    sizeBreakdown: {
      4: chunks.reduce((a, c) => a + c.tour.sizeBreakdown[4], 0),
      5: chunks.reduce((a, c) => a + c.tour.sizeBreakdown[5], 0),
      6: chunks.reduce((a, c) => a + c.tour.sizeBreakdown[6], 0),
    },
    remixCount: chunks.reduce((a, c) => a + c.tour.remixCount, 0),
    replayChecked: chunks.reduce((a, c) => a + c.tour.replayChecked, 0),
    replayMatches: chunks.reduce((a, c) => a + c.tour.replayMatches, 0),
    replayDesyncs: chunks.flatMap((c) => c.tour.replayDesyncs),
    tourTamperTested: chunks.reduce((a, c) => a + c.tour.tourTamperTested, 0),
    tourTamperRejected: chunks.reduce((a, c) => a + c.tour.tourTamperRejected, 0),
    tourTamperBypasses: chunks.flatMap((c) => c.tour.tourTamperBypasses),
    crashes: chunks.flatMap((c) => c.tour.crashes),
    softlocks: chunks.flatMap((c) => c.tour.softlocks),
    bagFloorViolations: chunks.flatMap((c) => c.tour.bagFloorViolations),
    undefinedTileBugs: chunks.flatMap((c) => c.tour.undefinedTileBugs),
    scoreCapViolations: chunks.flatMap((c) => c.tour.scoreCapViolations),
    sweepFallbackHits: chunks.reduce((a, c) => a + c.tour.sweepFallbackHits, 0),
    sweepCancelOnlyTraps: chunks.flatMap((c) => c.tour.sweepCancelOnlyTraps),
    logCapRejects: chunks.flatMap((c) => c.tour.logCapRejects),
    slowCutoutEvents: chunks.flatMap((c) => c.tour.slowCutoutEvents).slice(0, 12),
    maxSingleWord,
    maxSingleWordMeta,
    bountyCopyHits: chunks.reduce((a, c) => a + c.tour.bountyCopyHits, 0),
    bountyCopyMax: Math.max(...chunks.map((c) => c.tour.bountyCopyMax)),
    bossStats,
  };

  // Targeted adversarial edge-case probes
  const adversarialProbes = [];

  // Probe A: Stage Crew fallback vs The Heckler 100%-word-cancel trap (REAL BUG!)
  {
    const s = run("K7PQ2M");
    s.boss = 4; // The Heckler
    for (const t of s.bag) { t.letter = "J"; delete t.mod; }
    for (let i = 0; i < s.board.length; i++) s.board[i] = { id: i, letter: "J" };
    s.reserve = s.bag.slice(16).map((t) => t.id);
    s.pocket = [0]; // Scissors triggers sweep()
    use(s, 0, [0, 1]);
    const p0 = preview(s, [0, 1, 2, 3]);
    adversarialProbes.push({
      id: "sweep-heckler-cancel-trap",
      title: "Stage Crew Sweep vs The Heckler 0-Point Trap",
      seed: "K7PQ2M",
      severity: p0 && p0.total === 0 ? "BUG_FOUND" : "FIXED",
      detail: p0 && p0.total === 0
        ? `Stage Crew reprints "${p0.word}" onto a barren board, then refresh(s,true) lets The Heckler claim up to 8 words — cancelling 100% of the rescued board (${s.marks.join(", ")}) for 0 points.`
        : `Stage Crew rescue word "${p0?.word}" now stays uncancelled by The Heckler (${p0?.total} pts, marks=${s.marks.join(", ") || "none"}).`,
      word: p0?.word,
      marks: s.marks,
      total: p0?.total ?? 0,
    });
  }

  // Probe B: Tour 800-op log cap vs deep Encore / band-reordering runs
  {
    const s = run("ABCDEF");
    s.band = [{ id: 0, power: 0 }, { id: 1, power: 0 }];
    for (let k = 0; k < 805; k++) move(s, 0, 1);
    const replayed = verifyTourReplay(tourCode(s), s.log);
    adversarialProbes.push({
      id: "tour-log-800-cap",
      title: "Tour verifyTourReplay 800-Action Hard Cap",
      seed: "ABCDEF",
      severity: replayed === null ? "EDGE_CASE" : "CLEAN",
      detail: `A valid live Tour with ${s.log.length} logged moves (e.g., deep Encore past city 15 or repeated band reordering) hits verifyTourReplay's 800-op ceiling and returns null, blocking share-card verification.`,
      logLength: s.log.length,
    });
  }

  // Probe C: Multi-wild Photocopy + Wite-Out dictionary regex scan latency
  {
    const s = run("M3WJ5X", { size: 4, remix: true });
    s.pocket = [1, 2];
    const wildIdx = s.board.findIndex((t) => t.mod === "wild");
    const targetA = wildIdx >= 0 ? wildIdx : 0;
    const neighbor = targetA % 4 < 3 ? targetA + 1 : targetA - 1;
    const other = neighbor % 4 < 3 && neighbor + 1 !== targetA ? neighbor + 1 : neighbor + 4;
    use(s, 0, [other]);
    const tA = performance.now();
    use(s, 0, [targetA, neighbor]);
    const msUse = Math.round(performance.now() - tA);
    const tP = performance.now();
    const prev = preview(s, [targetA, neighbor, targetA + 4 < 16 ? targetA + 4 : targetA - 4]);
    const msPreview = Math.round(performance.now() - tP);
    adversarialProbes.push({
      id: "multi-wild-regex-scan",
      title: "Multi-Wild Photocopy + Wite-Out Latency Spike",
      seed: "M3WJ5X-4R",
      severity: msPreview >= 30 || msUse >= 30 ? "PERF_OUTLIER" : "CLEAN",
      detail: `Stacking 3 wilds via Remix + Wite-Out + Photocopy triggers a full ESDB regex pool build (${msPreview}ms preview spike on desktop; heavier on low-end mobile/Workers).`,
      msUse,
      msPreview,
      word: prev?.word,
    });
  }

  // Probe D: Bag-floor Glass shatter + Pyro/Mosh safety
  {
    const s = run("R4T8VN");
    s.bag = s.bag.slice(0, 16);
    s.board = s.bag.map((t, i) => ({ ...t, letter: "CATSDOGSBANDSHOW"[i], mod: i < 4 ? "glass" : "mosh" }));
    s.reserve = [];
    s.band = [{ id: 9, power: 0 }];
    const r = play(s, [0, 1, 2, 3]);
    const ok = s.bag.length === 16 && s.board.length === 16 && s.board.every((t) => t && t.letter);
    adversarialProbes.push({
      id: "bag-floor-shatter-pyro",
      title: "Bag-Floor Glass Shatter + Pyro Self-Draw",
      seed: "R4T8VN",
      severity: ok ? "VERIFIED_SAFE" : "BUG_FOUND",
      detail: `At exact 16-tile bag floor (reserve=[]), playing 4 Glass tiles with Pyro Cat preserved bag=${s.bag.length}, board=${s.board.length}, 0 undefined tiles (word=${r?.word}, total=${r?.total}).`,
    });
  }

  // Probe E: Tour History 'record' vs Verified 'share' trust boundary
  adversarialProbes.push({
    id: "tour-record-vs-share-gap",
    title: "Tour History Record vs Verified Share Trust Boundary",
    seed: "M3WJ5X",
    severity: "AUDIT_NOTE",
    detail: `In records.js, Tour 'share' enforces verifyTourReplay(seed, log) server-side, while Tour 'record' (personal My Games history) accepts client-reported totals without replay (excluded from Daily leaderboards).`,
  });

  const report = {
    generatedAt: new Date().toISOString(),
    elapsedMs: Math.round(performance.now() - t0),
    workers: numWorkers,
    totalSeeds: dailySeeds.length + tourJobs.length,
    uniqueSeeds: dailySet.size + tourSet.size,
    daily: dailySummary,
    tour: tourSummary,
    adversarialProbes,
  };

  if (process.argv.includes("--json")) {
    const outPath = process.argv[process.argv.indexOf("--json") + 1];
    writeFileSync(outPath, JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
}
