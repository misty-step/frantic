import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { initialize, records } from "../records.js";
import { solve } from "../public/rules.js";
import {
  run,
  play,
  shake,
  buy,
  reroll,
  sell,
  next,
  letters,
  preview,
  finalizeTourStats,
} from "../public/tour-engine.js";
import {
  aggregateStats,
  filterHistory,
  formatMoneyballShare,
  mergeRuns,
  normalizeRun,
} from "../public/stats.js";

function ledger() {
  const db = new DatabaseSync(":memory:");
  const sql = {
    exec(q, ...args) {
      if (q.includes("CREATE TABLE")) return db.exec(q);
      return db.prepare(q).all(...args);
    },
  };
  initialize(sql);
  return (key, cmd, time = Date.UTC(2026, 4, 15, 18)) => records(sql, key, cmd, time);
}

test("tour-engine tracks rich stats deterministically without affecting gameplay", () => {
  const s = run("M8TDFV");
  assert.equal(s.stats.shakes, 0);
  assert.equal(s.stats.cashEarned, 0);
  assert.equal(s.stats.cashSpent, 0);
  assert.deepEqual(s.stats.lengths, [0, 0, 0, 0, 0]);

  assert.equal(shake(s), true);
  assert.equal(s.stats.shakes, 1);

  let played = 0;
  while (s.phase === "play" && played < 5) {
    const found = [...solve(letters(s))]
      .filter(([w]) => !s.words.includes(w))
      .map(([w, path]) => ({ w, path, res: preview(s, path) }))
      .filter((x) => x.res)
      .sort((a, b) => b.res.total - a.res.total);
    assert.ok(found.length > 0);
    play(s, found[0].path);
    played++;
  }
  assert.equal(s.stats.lengths.reduce((a, b) => a + b, 0), s.count);
  assert.ok(s.stats.longestWord.length >= 3);
  assert.ok(s.stats.gigsPlayed >= 1);

  if (s.phase === "shop") {
    assert.equal(s.stats.gigsCleared, 1);
    assert.ok(s.stats.cashEarned > 0);
    assert.equal(s.stats.interest, s.loot.interest);
    assert.equal(s.stats.bestGig, s.score);
    const catOfferIndex = s.shop.items.findIndex((i) => i.type === "cat" && i.cost <= s.cash);
    if (catOfferIndex >= 0) {
      const catId = s.shop.items[catOfferIndex].id;
      const catCost = s.shop.items[catOfferIndex].cost;
      assert.equal(buy(s, catOfferIndex), true);
      assert.deepEqual(s.stats.hired, [catId]);
      assert.equal(s.stats.cashSpent, catCost);
      const beforeEarned = s.stats.cashEarned;
      assert.equal(sell(s, 0), true);
      assert.ok(s.stats.cashEarned > beforeEarned);
    }
    const preSpend = s.stats.cashSpent;
    if (reroll(s)) assert.equal(s.stats.cashSpent, preSpend + 4);
    next(s);
  }
  const st = finalizeTourStats(s);
  assert.equal(st.finalized, true);
  assert.ok(st.cities["1"].faced === 1);
  // Idempotent on repeat calls
  const gigsBefore = st.gigsPlayed;
  finalizeTourStats(s);
  assert.equal(s.stats.gigsPlayed, gigsBefore);
});

test("aggregateStats computes deep Tour, Daily, Multiplayer, Solo and Overview analytics", () => {
  const runs = [
    // Tour 1: loss in City 3 against Scorched Earth (boss 3)
    {
      kind: "tour",
      token: "11111111-1111-4111-8111-111111111111",
      ended: 1000,
      seed: "ABCDEF",
      city: 3,
      gig: 3,
      word: "QUARTZ",
      best: 2400,
      points: 18500,
      count: 26,
      won: false,
      band: [0, 3],
      bestBand: [0, 3],
      bestGig: 7800,
      bestGigCity: 2,
      bestGigNum: 3,
      longestWord: "QUARTZITE",
      lengths: [5, 7, 6, 5, 3],
      gigsPlayed: 9,
      gigsCleared: 8,
      cities: { 1: { faced: 1, cleared: 1 }, 2: { faced: 1, cleared: 1 }, 3: { faced: 1, cleared: 0 } },
      bosses: { 0: { faced: 1, cleared: 1 }, 1: { faced: 1, cleared: 1 }, 3: { faced: 1, cleared: 0 } },
      hired: [0, 3, 2],
      cashEarned: 58,
      cashSpent: 51,
      interest: 14,
      shakes: 9,
    },
    // Tour 2: Brooklyn win!
    {
      kind: "tour",
      token: "22222222-2222-4222-8222-222222222222",
      ended: 2000,
      seed: "M8TDFV",
      city: 8,
      gig: 3,
      word: "JAZZMEN",
      best: 48200,
      points: 295000,
      count: 72,
      won: true,
      band: [3, 4, 8, 9, 5],
      bestBand: [3, 4, 8, 9],
      bestGig: 88000,
      bestGigCity: 8,
      bestGigNum: 3,
      longestWord: "CATWALKING",
      lengths: [6, 14, 20, 18, 14],
      gigsPlayed: 24,
      gigsCleared: 24,
      cities: {
        1: { faced: 1, cleared: 1 },
        2: { faced: 1, cleared: 1 },
        3: { faced: 1, cleared: 1 },
        4: { faced: 1, cleared: 1 },
        5: { faced: 1, cleared: 1 },
        6: { faced: 1, cleared: 1 },
        7: { faced: 1, cleared: 1 },
        8: { faced: 1, cleared: 1 },
      },
      bosses: {
        0: { faced: 1, cleared: 1 },
        1: { faced: 1, cleared: 1 },
        2: { faced: 1, cleared: 1 },
        3: { faced: 1, cleared: 1 },
        4: { faced: 1, cleared: 1 },
        5: { faced: 1, cleared: 1 },
        6: { faced: 1, cleared: 1 },
        7: { faced: 1, cleared: 1 },
      },
      hired: [3, 4, 8, 9, 5],
      cashEarned: 194,
      cashSpent: 170,
      interest: 62,
      shakes: 21,
    },
    // Tour 3: Encore 2 win (win streak = 2!)
    {
      kind: "tour",
      token: "33333333-3333-4333-8333-333333333333",
      ended: 3000,
      seed: "XYZ234",
      city: 10,
      gig: 1,
      word: "PHANTOM",
      best: 31000,
      points: 420000,
      count: 84,
      won: true,
      band: [3, 4, 8],
      bestBand: [3, 4, 8],
      bestGig: 94000,
      bestGigCity: 9,
      bestGigNum: 3,
      longestWord: "PHANTOM",
      lengths: [8, 16, 22, 20, 18],
      gigsPlayed: 28,
      gigsCleared: 27,
      cities: {
        1: { faced: 1, cleared: 1 },
        2: { faced: 1, cleared: 1 },
        3: { faced: 1, cleared: 1 },
        4: { faced: 1, cleared: 1 },
        5: { faced: 1, cleared: 1 },
        6: { faced: 1, cleared: 1 },
        7: { faced: 1, cleared: 1 },
        8: { faced: 1, cleared: 1 },
      },
      bosses: { 3: { faced: 1, cleared: 1 } },
      hired: [3, 4, 8],
      cashEarned: 210,
      cashSpent: 185,
      interest: 70,
      shakes: 19,
    },
    // Daily puzzles
    {
      kind: "daily",
      day: "2026-05-13",
      ended: 4000,
      points: 24,
      count: 14,
      longest: 7,
      longestWord: "STARKER",
      bestWord: "STARKER",
      bestPoints: 5,
      size: 4,
      possible: 70,
      lengths: [4, 5, 3, 1, 1],
    },
    {
      kind: "daily",
      day: "2026-05-14",
      ended: 5000,
      points: 38,
      count: 20,
      longest: 8,
      longestWord: "TRACKING",
      bestWord: "TRACKING",
      bestPoints: 11,
      size: 5,
      possible: 100,
      lengths: [3, 6, 5, 4, 2],
    },
    // Multiplayer (1 win, 1 draw, 1 loss)
    {
      kind: "party",
      token: "ABCD-1000",
      ended: 6000,
      points: 18,
      total: 18,
      count: 10,
      longest: 6,
      longestWord: "PLANET",
      bestWord: "PLANET",
      bestPoints: 3,
      size: 4,
      players: 4,
      place: 1,
      outcome: "win",
      uniqueCount: 8,
      clashCount: 2,
      possible: 50,
    },
    {
      kind: "party",
      token: "ABCD-2000",
      ended: 7000,
      points: 12,
      total: 30,
      count: 7,
      longest: 5,
      longestWord: "SPARK",
      bestWord: "SPARK",
      bestPoints: 2,
      size: 4,
      players: 4,
      place: 1,
      outcome: "draw",
      uniqueCount: 6,
      clashCount: 1,
      possible: 50,
    },
    {
      kind: "party",
      token: "ABCD-3000",
      ended: 8000,
      points: 9,
      total: 39,
      count: 6,
      longest: 5,
      longestWord: "GHOST",
      bestWord: "GHOST",
      bestPoints: 2,
      size: 4,
      players: 4,
      place: 3,
      outcome: "loss",
      uniqueCount: 4,
      clashCount: 2,
      possible: 50,
    },
    // Solo
    {
      kind: "solo",
      token: "SOLO-11111111",
      ended: 9000,
      points: 31,
      total: 31,
      count: 16,
      longest: 7,
      longestWord: "FRETTED",
      bestWord: "FRETTED",
      bestPoints: 5,
      size: 4,
      possible: 80,
      lengths: [5, 5, 3, 2, 1],
    },
  ];

  const stats = aggregateStats(runs, { dailyStreak: 2 });

  // Tour verification
  assert.equal(stats.tour.played, 3);
  assert.equal(stats.tour.completed, 2);
  assert.equal(stats.tour.winRate, 67);
  assert.equal(stats.tour.currentStreak, 2);
  assert.equal(stats.tour.bestStreak, 2);
  assert.equal(stats.tour.farthestCity, 10);
  assert.equal(stats.tour.farthestCityName, "Encore 2");
  assert.equal(stats.tour.bestTotal, 420000);
  assert.equal(stats.tour.bestGig.score, 94000);
  assert.equal(stats.tour.bestWord.word, "JAZZMEN");
  assert.equal(stats.tour.bestWord.points, 48200);
  assert.deepEqual(stats.tour.bestWord.band, [3, 4, 8, 9]);
  assert.equal(stats.tour.longestWord.word, "CATWALKING");
  assert.equal(stats.tour.longestWord.length, 10);
  assert.equal(stats.tour.avgWordsPerGig, 3);
  // City 3 clear rate: 2/3 = 67%
  assert.equal(stats.tour.cities[2].name, "Oakland");
  assert.equal(stats.tour.cities[2].faced, 3);
  assert.equal(stats.tour.cities[2].cleared, 2);
  assert.equal(stats.tour.cities[2].rate, 67);
  // Scorched Earth (boss 3): 2/3 = 67%
  assert.equal(stats.tour.headliners[3].name, "Scorched Earth");
  assert.equal(stats.tour.headliners[3].faced, 3);
  assert.equal(stats.tour.headliners[3].cleared, 2);
  assert.equal(stats.tour.headliners[3].rate, 67);
  // Most hired cat: Anthem Cat (id 3) hired 3 times
  assert.equal(stats.tour.cats.mostHired[0].id, 3);
  assert.equal(stats.tour.cats.mostHired[0].hires, 3);
  // Best win-rate pairing: Anthem+Chain (3-4) or Chain+Copycat (4-8) = 2/2 = 100%
  assert.equal(stats.tour.cats.bestPairings[0].winRate, 100);
  assert.equal(stats.tour.cats.bestPairings[0].wins, 2);
  // Economy
  assert.equal(stats.tour.economy.cashEarned, 462);
  assert.equal(stats.tour.economy.cashSpent, 406);
  assert.equal(stats.tour.economy.interestEarned, 146);
  assert.equal(stats.tour.economy.shakesUsed, 49);

  // Daily verification
  assert.equal(stats.daily.played, 2);
  assert.equal(stats.daily.bestScore, 38);
  assert.equal(stats.daily.avgScore, 31);
  assert.equal(stats.daily.longestWord.word, "TRACKING");
  assert.equal(stats.daily.completionRate, 100);
  assert.equal(stats.daily.avgDiscovery, 20);
  assert.equal(stats.daily.bestStreak, 2);

  // Multiplayer verification
  assert.equal(stats.party.played, 3);
  assert.equal(stats.party.wins, 1);
  assert.equal(stats.party.draws, 1);
  assert.equal(stats.party.losses, 1);
  assert.equal(stats.party.winRate, 33);
  assert.equal(stats.party.uncontestedRate, 78); // 18 / 23
  assert.equal(stats.party.longestWord.word, "PLANET");

  // Solo verification
  assert.equal(stats.solo.played, 1);
  assert.equal(stats.solo.bestScore, 31);
  assert.equal(stats.solo.avgDiscovery, 20);
  assert.equal(stats.solo.longestWord.word, "FRETTED");

  // Overview + filtering
  assert.equal(stats.overview.totalGames, 9);
  assert.equal(stats.overview.longestWord.word, "CATWALKING");
  assert.equal(filterHistory(stats.history, { mode: "tour", outcome: "win" }).length, 2);
  assert.equal(filterHistory(stats.history, { mode: "party", outcome: "draw" }).length, 1);
  assert.equal(filterHistory(stats.history, { query: "JAZZMEN" }).length, 1);
  assert.equal(filterHistory(stats.history, { size: "5" }).length, 1);
});

test("records.js persists rich Tour/Solo/Party stats and enriches Daily history", () => {
  const send = ledger();
  const owner = "a1b2c3d4e5f6";
  const now = Date.UTC(2026, 4, 15, 18);
  const day = "2026-05-15";

  // Play and finish a Daily puzzle
  const started = send(owner, { type: "start", day }, now);
  const boardRun = send(owner, { type: "sync", day }, started.starts);
  const [[word, path]] = [...solve(boardRun.board)].sort(([a], [b]) => b.length - a.length);
  send(owner, { type: "word", day, path }, started.starts + 500);
  send(owner, { type: "finish", day }, started.starts + 1000);

  // Save an enriched Tour run
  send(
    owner,
    {
      type: "record",
      kind: "tour",
      token: crypto.randomUUID(),
      seed: "M8TDFV",
      city: 8,
      gig: 3,
      word: "QUARTZ",
      best: 12000,
      points: 180000,
      count: 45,
      won: true,
      band: [0, 3, 4],
      bestBand: [0, 3],
      bestGig: 62000,
      bestGigCity: 8,
      bestGigNum: 3,
      longestWord: "QUARTZITE",
      lengths: [5, 10, 12, 10, 8],
      gigsPlayed: 24,
      gigsCleared: 24,
      cities: { 1: { faced: 1, cleared: 1 }, 8: { faced: 1, cleared: 1 } },
      bosses: { 3: { faced: 1, cleared: 1 } },
      hired: [0, 3, 4],
      cashEarned: 140,
      cashSpent: 112,
      interest: 42,
      shakes: 15,
    },
    started.starts + 2000,
  );

  // Save an enriched Party draw
  send(
    owner,
    {
      type: "record",
      kind: "party",
      token: "ROOM-12345678",
      size: 4,
      min: 3,
      mode: "classic",
      seconds: 120,
      count: 9,
      points: 16,
      total: 16,
      longest: 6,
      longestWord: "BRIGHT",
      bestWord: "BRIGHT",
      bestPoints: 3,
      topWords: ["BRIGHT", "LIGHT"],
      lengths: [3, 3, 2, 1, 0],
      possible: 64,
      uniqueCount: 7,
      clashCount: 2,
      outcome: "draw",
      matchOutcome: "draw",
      round: 1,
      rounds: 1,
      place: 1,
      players: 3,
    },
    started.starts + 3000,
  );

  const hist = send(owner, { type: "history" }, started.starts + 4000);
  assert.equal(hist.games, 3);
  assert.ok(hist.dashboard);
  assert.equal(hist.dashboard.tour.completed, 1);
  assert.equal(hist.dashboard.tour.bestWord.word, "QUARTZ");
  assert.deepEqual(hist.dashboard.tour.bestWord.band, [0, 3]);
  assert.equal(hist.dashboard.tour.headliners[3].rate, 100);
  assert.equal(hist.dashboard.tour.economy.interestEarned, 42);
  assert.equal(hist.dashboard.daily.played, 1);
  assert.equal(hist.dashboard.daily.longestWord.word, word);
  assert.ok(hist.dashboard.daily.hasDiscovery);
  assert.equal(hist.dashboard.party.draws, 1);
  assert.equal(hist.dashboard.party.uncontestedRate, 78);
});

test("mergeRuns deduplicates server and local records preferring richer telemetry", () => {
  const bare = normalizeRun({
    kind: "tour",
    token: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    ended: 5000,
    seed: "M8TDFV",
    city: 4,
    gig: 2,
    word: "SOUND",
    best: 1200,
    points: 9000,
    count: 12,
    won: false,
  });
  const rich = normalizeRun({
    ...bare,
    bestBand: [1, 3],
    hired: [1, 3],
    cashEarned: 40,
    shakes: 6,
  });
  const merged = mergeRuns([bare], [rich]);
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].bestBand, [1, 3]);
  assert.equal(merged[0].shakes, 6);
});

test("groupPartyMatches collapses multi-round rooms into one logical match and handles rematches and departures", () => {
  const baseTime = 1_700_000_000_000;
  const runs = [
    // 1 Tour loss (0 wins -> bestWinRate and bestPairings stay empty)
    {
      kind: "tour",
      token: "t-loss-1",
      ended: baseTime - 5000,
      seed: "LOSS01",
      city: 2,
      gig: 2,
      word: "CHORD",
      best: 2200,
      points: 9100,
      count: 14,
      won: false,
      band: [0, 3],
      hired: [0, 3],
    },
    // 1 Daily puzzle (must not show up under Win/Loss filter)
    {
      kind: "daily",
      day: "2026-06-01",
      ended: baseTime - 4000,
      points: 25,
      count: 12,
      longest: 6,
      longestWord: "STRUMS",
    },
    // 1 Solo round
    {
      kind: "solo",
      token: "SOLO-99999999",
      ended: baseTime - 3000,
      points: 18,
      count: 9,
      longest: 5,
      longestWord: "AMPLY",
      size: 4,
    },
    // 3-round Multiplayer room BMSV where guest leaves after Rd 1 and host finishes Rd 3 (VERIFIER WINS! 110)
    {
      kind: "party",
      token: "BMSV-1000",
      ended: baseTime + 1000,
      round: 1,
      rounds: 3,
      players: 2,
      place: 1,
      points: 22,
      total: 22,
      count: 8,
      outcome: "win",
      longest: 6,
      longestWord: "CHORDS",
      bestWord: "CHORDS",
      bestPoints: 4,
      uniqueCount: 6,
      clashCount: 2,
      possible: 40,
    },
    {
      kind: "party",
      token: "BMSV-2000",
      ended: baseTime + 2000,
      round: 2,
      rounds: 3,
      players: 1,
      place: 1,
      points: 50,
      total: 72,
      count: 15,
      longest: 7,
      longestWord: "FRETTED",
      bestWord: "FRETTED",
      bestPoints: 6,
      uniqueCount: 15,
      clashCount: 0,
      possible: 60,
    },
    {
      kind: "party",
      token: "BMSV-3000",
      ended: baseTime + 3000,
      round: 3,
      rounds: 3,
      players: 1,
      place: 1,
      points: 38,
      total: 110,
      count: 12,
      longest: 6,
      longestWord: "STRUMS",
      bestWord: "STRUMS",
      bestPoints: 5,
      uniqueCount: 12,
      clashCount: 0,
      possible: 50,
    },
  ];

  const stats = aggregateStats(runs);
  // 1 Tour + 1 Daily + 1 Solo + 1 grouped Multiplayer room = 4 total games (NOT 6)
  assert.equal(stats.overview.totalGames, 4);
  assert.equal(stats.party.played, 1);
  assert.equal(stats.party.roundsPlayed, 3);
  assert.equal(stats.party.wins, 1);
  assert.equal(stats.party.draws, 0);
  assert.equal(stats.party.losses, 0);
  assert.equal(stats.party.winRate, 100);
  assert.equal(stats.party.bestScore, 110);
  assert.equal(stats.party.bestMatchTotal, 110);
  assert.equal(stats.party.bestRound, 50);
  assert.equal(stats.party.avgScore, 110);
  assert.equal(stats.party.avgPlayers, 2);
  assert.equal(stats.party.longestWord.word, "FRETTED");

  // Grouped match row in history preserves round breakdown & peak player count
  const partyRow = stats.history.find((h) => h.kind === "party");
  assert.equal(partyRow.points, 110);
  assert.equal(partyRow.total, 110);
  assert.equal(partyRow.place, 1);
  assert.equal(partyRow.players, 2);
  assert.equal(partyRow.outcome, "win");
  assert.equal(partyRow.roundPoints.length, 3);

  // Rematch in the same room code starts a second separate match
  const rematchStats = aggregateStats([
    ...runs,
    {
      kind: "party",
      token: "BMSV-4000",
      ended: baseTime + 60_000,
      round: 1,
      rounds: 3,
      players: 2,
      place: 2,
      points: 10,
      total: 10,
      count: 4,
      outcome: "loss",
    },
    {
      kind: "party",
      token: "BMSV-5000",
      ended: baseTime + 120_000,
      round: 2,
      rounds: 3,
      players: 2,
      place: 1,
      points: 30,
      total: 40,
      count: 10,
      outcome: "win",
    },
    {
      kind: "party",
      token: "BMSV-6000",
      ended: baseTime + 180_000,
      round: 3,
      rounds: 3,
      players: 2,
      place: 2,
      points: 12,
      total: 52,
      count: 5,
      outcome: "loss",
      matchOutcome: "loss",
      matchPlace: 2,
    },
  ]);
  assert.equal(rematchStats.party.played, 2);
  assert.equal(rematchStats.party.wins, 1);
  assert.equal(rematchStats.party.losses, 1);
  assert.equal(rematchStats.party.winRate, 50);

  // 0-win tour hides misleading 0% win-rate & pairing lists while keeping mostHired
  assert.equal(stats.tour.cats.mostHired.length, 2);
  assert.equal(stats.tour.cats.bestWinRate.length, 0);
  assert.equal(stats.tour.cats.bestPairings.length, 0);

  // Daily puzzle stays neutral under Win/Loss filter
  assert.equal(filterHistory(stats.history, { outcome: "win" }).some((r) => r.kind === "daily"), false);
});

test("mergeRuns + aggregateStats is idempotent across server-grouped multi-round matches and excludes unfinished rooms from Matches", () => {
  const t = 1_700_000_000_000;
  // Exact #492 E5KS scenario: 3 completed rounds (24+31+21 = 76 pts, 22+22+21 = 65 words)
  // plus 1 abandoned room left after round 1 of 3.
  const rawLocal = [
    {
      kind: "party", token: "E5KS-1000", ended: t + 1000,
      round: 1, rounds: 3, players: 2, place: 1, points: 24, total: 24, count: 22, outcome: "win",
    },
    {
      kind: "party", token: "E5KS-2000", ended: t + 2000,
      round: 2, rounds: 3, players: 2, place: 1, points: 31, total: 55, count: 22, outcome: "win",
    },
    {
      kind: "party", token: "E5KS-3000", ended: t + 3000,
      round: 3, rounds: 3, players: 2, place: 1, points: 21, total: 76, count: 21,
      outcome: "win", matchOutcome: "win", matchPlace: 1,
    },
    {
      kind: "party", token: "QUIT-4000", ended: t + 9000,
      round: 1, rounds: 3, players: 2, place: 1, points: 36, total: 36, count: 14, outcome: "win",
    },
  ];

  // Server aggregates raw rows into dashboard.history (containing the grouped E5KS match)
  const serverDash = aggregateStats(rawLocal);
  assert.equal(serverDash.party.played, 1);
  assert.equal(serverDash.party.unfinished, 1);
  assert.equal(serverDash.party.wins, 1);
  assert.equal(serverDash.party.bestScore, 76);
  assert.equal(serverDash.party.bestRound, 31);
  assert.equal(serverDash.party.totalWords, 65);
  assert.equal(serverDash.history.length, 1);
  assert.deepEqual(
    serverDash.history[0].roundPoints.map((r) => r.points),
    [24, 31, 21],
  );

  // Client merges serverDash.history with rawLocal (which still holds all 4 raw rounds) and re-aggregates
  const merged = mergeRuns(serverDash.history, rawLocal);
  const clientDash = aggregateStats(merged);
  assert.equal(clientDash.party.played, 1);
  assert.equal(clientDash.party.unfinished, 1);
  assert.equal(clientDash.party.wins, 1);
  assert.equal(clientDash.party.bestScore, 76);
  assert.equal(clientDash.party.bestMatchTotal, 76);
  assert.equal(clientDash.party.bestRound, 31);
  assert.equal(clientDash.party.totalWords, 65);
  assert.equal(clientDash.history.length, 1);
  assert.equal(clientDash.history[0].points, 76);
  assert.equal(clientDash.history[0].count, 65);
  assert.deepEqual(
    clientDash.history[0].roundPoints.map((r) => r.points),
    [24, 31, 21],
  );
});

test("formatMoneyballShare builds crisp, spoiler-free share summaries across every Moneyball view", () => {
  const base = 1_700_000_000_000;
  const dash = aggregateStats(
    [
      {
        kind: "tour",
        token: "t-win-1",
        ended: base,
        seed: "ABCDEF-4S",
        city: 8,
        gig: 3,
        word: "QUARTZ",
        best: 1420,
        bestGig: 3840,
        bestGigCity: 8,
        bestGigNum: 3,
        points: 18500,
        count: 35,
        won: true,
        band: [0, 1],
        hired: [0, 1],
      },
      {
        kind: "daily",
        day: "2026-12-19",
        ended: base + 1000,
        points: 42,
        count: 18,
        longest: 7,
        longestWord: "STRINGS",
      },
      {
        kind: "party",
        token: "ABCD-1000",
        ended: base + 2000,
        round: 1,
        rounds: 1,
        players: 3,
        place: 1,
        points: 51,
        total: 51,
        count: 20,
        outcome: "win",
        longest: 6,
        longestWord: "CHORDS",
      },
      {
        kind: "solo",
        token: "SOLO-1000",
        ended: base + 3000,
        points: 34,
        count: 14,
        longest: 6,
        longestWord: "RHYTHM",
        possible: 40,
        size: 4,
      },
    ],
    { dailyStreak: 4 },
  );
  const who = { name: "Cleo", handle: "cleo" };
  const over = formatMoneyballShare("overview", dash, who);
  assert.match(over.text, /Frantic Stats · @cleo/);
  assert.match(over.text, /4 games/);
  assert.match(over.text, /STRINGS/);
  assert.match(over.text, /https:\/\/frantic\.mistystep\.io/);

  const tourShare = formatMoneyballShare("tour", dash, who);
  assert.match(tourShare.text, /1 Brooklyn clear/);
  assert.match(tourShare.text, /QUARTZ \(1,420 pts\)/);

  const recShare = formatMoneyballShare("tour", dash, who, { recordOnly: true });
  assert.match(recShare.text, /Frantic Tour Record/);
  assert.match(recShare.text, /Best gig: 3,840 pts/);

  const dailyShare = formatMoneyballShare("daily", dash, who);
  assert.match(dailyShare.text, /4d streak/);
  assert.match(dailyShare.text, /\?daily=1/);

  const partyShare = formatMoneyballShare("party", dash, who);
  assert.match(partyShare.text, /1W–0L/);

  const soloShare = formatMoneyballShare("solo", dash, who);
  assert.match(soloShare.text, /35% discovery/);
});
