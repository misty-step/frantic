import { dailyBoard, replayDaily } from "../daily-replay.js";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { gen, property } from "@anomaly/tear/pbt";
import { initialize, records } from "../records.js";
import { solve, score } from "../public/rules.js";

const now = Date.UTC(2026, 0, 30, 1);
const day = "2026-01-30";
const a = "b1939b5045d2",
  b = "bf453a4a09ab";
const start = { type: "start", day },
  sync = { type: "sync", day },
  finish = { type: "finish", day };
const note = {
  type: "record",
  kind: "party",
  size: 4,
  min: 3,
  mode: "classic",
  seconds: 120,
  count: 3,
  points: 13,
  total: 13,
  longest: 8,
  token: "WORD-1234567",
  round: 1,
  rounds: 3,
  place: 2,
  players: 4,
};
function ledger(db = new DatabaseSync(":memory:")) {
  const sql = {
    exec(q, ...args) {
      if (q.includes("CREATE TABLE")) return db.exec(q);
      return db.prepare(q).all(...args);
    },
  };
  initialize(sql);
  return (key, cmd, time = now) => records(sql, key, cmd, time);
}

test("daily preview and countdown reveal no board, start and sync are idempotent", () => {
  const send = ledger();
  const preview = send(a, { type: "today" });
  assert.equal(preview.state, "fresh");
  assert.equal(preview.board, undefined);
  assert.throws(() => send(a, sync));
  const r = send(a, { ...start, settings: { size: 6 }, points: 42 });
  assert.deepEqual(r.board, []);
  assert.deepEqual(r.originalBoard, []);
  assert.equal(r.ends - r.starts, 120000);
  assert.equal(r.settings.size, 4);
  assert.equal(send(a, start, now + 1234).ends, r.ends);
  assert.throws(() => send(a, finish, now + 200));
  assert.throws(() => send(a, { type: "word", day, path: [4, 5, 6] }));
  const play = send(a, sync, r.starts);
  send(b, start, r.starts + 200);
  assert.deepEqual(play.board, send(b, sync, r.starts + 3510).board);
  assert.equal(send(b, sync, r.starts + 3510).ends, r.ends + 3200);
  assert.equal(send(a, { type: "today" }, r.starts).state, "active");
});

test("only a legal unique path within the server clock can score, including across devices", () => {
  const send = ledger();
  const { starts, ends } = send(a, start);
  const r = send(a, sync, starts);
  const [[word, path], [, other]] = [...solve(r.board)];
  const play = { type: "word", day, path, word: "ANYTHING" };
  assert.throws(() => send(a, { ...play, points: 9999 }, starts), /Score does not match/);
  assert.throws(() => send(a, { ...play, path: [1, 1, 2] }, starts));
  assert.equal(send(a, play, starts).players[0].points, score(word));
  assert.throws(() => send(a, play, starts + 100));
  assert.deepEqual(
    send(a, { type: "history" }, starts + 500).active.map((a) => a.day),
    [day],
  );
  assert.equal(send(a, { type: "leaders" }, ends - 1).total, 0);
  assert.throws(() => send(a, { ...play, path: other }, ends));
  const result = send(a, start, ends + 1);
  assert.equal(result.phase, "reveal");
  assert.equal(result.players[0].points, score(word));
  assert.equal(result.words[0].word, word);
  assert.equal(send(a, { type: "today" }, ends + 2).state, "done");
  assert.throws(() => send(b, sync, ends + 4));
  assert.throws(() => send(b, { ...note, kind: "daily" }, ends + 5));
  assert.equal(send(b, { type: "history" }, ends + 10).games, 0);
  assert.deepEqual(send(a, { type: "restore" }), send(a, { type: "history" }).who);
  assert.throws(() => send("unknown", { type: "restore" }));
});

test("equal points share rank, early finish locks and public views exclude secrets and answers", () => {
  const send = ledger();
  const { starts } = send(a, start);
  send(b, start);
  const [[word, path]] = [...solve(send(a, sync, starts).board)];
  for (const owner of [a, b]) {
    send(owner, { type: "word", day, path }, starts + 40);
    send(owner, finish, starts + 80);
    assert.throws(() => send(owner, { type: "word", day, path }, starts + 99));
    assert.equal(send(owner, start, starts + 120).ends, starts + 80);
  }
  send("fffb9b404", start);
  const rankings = send(b, { type: "leaders" }, starts + 125000);
  assert.deepEqual(
    rankings.leaders.map((p) => p.place),
    [1, 1, 3],
  );
  assert.equal(rankings.leaders.filter((p) => p.me).length, 1);
  const json = JSON.stringify(rankings);
  for (const value of [a, b, '"word"', '"board"', '"path"', '"owner"'])
    assert.ok(!json.includes(value));
  assert.equal(rankings.leaders[0].points, score(word));
});

test("a run may cross UTC midnight, the new day rolls and history opens previous results", () => {
  const send = ledger(),
    midnight = Date.UTC(2026, 0, 31);
  send(a, start, midnight - 10000);
  assert.equal(send(a, sync, midnight).phase, "playing");
  assert.equal(send(a, { type: "today" }, midnight).state, "fresh");
  assert.throws(() => send(b, start, midnight));
  assert.throws(() => send(a, { ...start, day: "2026-02-01" }, midnight));
  const second = send(a, { ...start, day: "2026-01-31" }, midnight + 1);
  assert.equal(second.board.length, 0);
  const end = second.ends;
  const history = send(a, { type: "history" }, end);
  assert.equal(history.streak, 2);
  assert.equal(history.items.length, 2);
  assert.equal(send(a, sync, end).streak, 1);
  assert.equal(send(a, { type: "today" }, end + 86400000).streak, 2);
  assert.equal(send(a, { type: "today" }, end + 172800000).streak, 0);
});

test("practice and party records retry safely, paginate, stay private and do not rank", () => {
  const send = ledger();
  for (let i = 0; i < 18; i++) {
    const row = { ...note, token: note.token + i, kind: i % 2 ? "party" : "solo" };
    send(a, row);
    send(a, row);
  }
  const history = send(a, { type: "history" });
  assert.equal(history.games, 18);
  assert.equal(history.words, 54);
  assert.equal(history.items.length, 15);
  assert.equal(history.items[0].place, 2);
  assert.equal(send(a, { type: "history", page: 1 }).items.length, 3);
  assert.equal(send(a, { type: "leaders" }).total, 0);
  assert.equal(send(b, { type: "history" }).games, 0);
  assert.equal(history.best, 0);
});

test("Tour history keeps the full replay code with its private best word", () => {
  const send = ledger();
  const entry = {
    kind: "tour",
    type: "record",
    token: crypto.randomUUID(),
    seed: "ABCDEF-5R",
    city: 2,
    gig: 1,
    best: 630,
    points: 3900,
    word: "SIGNED",
    count: 11,
    won: false,
  };
  send(a, entry);
  for (const seed of ["ABCDEF-6r", "ABCDEF-6X", "ABCDEF-7R", ["ABCDEF-5R"]])
    assert.throws(() => send(a, { ...entry, token: crypto.randomUUID(), seed }));
  const { items } = send(a, { type: "history" });
  assert.equal(items.length, 1);
  assert.equal(items[0].seed, entry.seed);
  assert.equal(items[0].size, 5);
  assert.equal(items[0].remix, true);
  assert.equal(items[0].word, entry.word);
  assert.equal(send(b, { type: "history" }).games, 0);
  assert.equal(send(a, { type: "leaders" }).total, 0);
});

test("Saturday boards stay shared through starts, retries, zone changes and review", async () => {
  const actions = gen.array(gen.constantFrom("preview", "start", "finish", "sync"), {
    minLength: 1,
    maxLength: 10,
  });
  await property(actions, (history) => {
    const send = ledger();
    const at = Date.parse("2026-12-19T13:00Z");
    const day = "2026-12-19";
    const preview = send(a, { type: "today", zone: "America/Los_Angeles" }, at);
    const first = send(a, { type: "start", day, settings: { size: 4 } }, at);
    send(b, { type: "start", day }, at);
    const run = send(b, { type: "sync", day }, first.starts);
    let ended = first.ends;
    for (const [i, action] of history.entries()) {
      const t = first.starts + i;
      const zone = i % 2 ? "America/Los_Angeles" : "Pacific/Auckland";
      if (action === "preview") {
        const next = send(a, { type: "today", zone }, t);
        assert.equal(next.settings.size, i % 2 ? 5 : 4);
        continue;
      }
      const result = send(a, { type: action, day, zone }, t);
      if (action === "finish") ended = Math.min(ended, t);
      assert.equal(result.ends, ended);
      assert.deepEqual(result.board, run.board);
      assert.deepEqual(result.settings, preview.settings);
    }
    assert.equal(preview.settings.size, 5);
    assert.equal(run.board.length, 25);
    assert.equal(first.ends - first.starts, 120000);
    const review = send(a, { type: "sync", day }, at + 86400000);
    assert.equal(review.phase, "reveal");
    assert.deepEqual(review.board, run.board);
  }).check({
    name: "daily-board",
    seed: 20261219,
    maxRuns: 60,
    failureDir: "test-results/tear",
  });
});

test("a previously dealt classic Saturday stays classic after the upgrade", () => {
  const db = new DatabaseSync(":memory:");
  const send = ledger(db);
  const day = "2026-12-19";
  const at = Date.parse(day + "T13:00Z");
  const rules = send(a, { type: "today" }, at - 86400000).settings;
  assert.equal(rules.size, 4);
  const board = [..."ABCDEFGHIJKLMNOP"];
  db.prepare("INSERT INTO puzzles VALUES(?,?,?)").run(
    day,
    JSON.stringify(board),
    JSON.stringify(rules),
  );
  assert.deepEqual(send(a, { type: "today" }, at).settings, rules);
  const run = send(b, { type: "start", day }, at);
  assert.deepEqual(send(b, { type: "sync", day }, run.starts).board, board);
  db.close();
});

test("Daily v1 and v2 golden replays use frozen paths, lexicon and scores", () => {
  // Retain this lexicon for these versions when introducing a new one.
  const dictionary = readFileSync(new URL("../public/words.js", import.meta.url));
  assert.equal(
    createHash("sha256").update(dictionary).digest("hex"),
    "6af3fda50fd8dc439c279a552488212b7a0653990f925d79fffd41754e8dbe32",
  );
  const board = [..."EAGOHEWPCRFENSOI"];
  const moves = [
    { elapsed: 0, path: [6, 1, 2, 5, 9, 13] },
    { elapsed: 119999, path: [8, 4, 1, 6, 5, 9, 13] },
  ];
  const legacy = replayDaily(JSON.stringify(board), moves, 1);
  assert.deepEqual(
    legacy.words.map((w) => w.word),
    ["WAGERS", "CHAWERS"],
  );
  assert.equal(legacy.points, 8);
  for (let i = 0; i < 10; i++) assert.deepEqual(replayDaily("4:1268", moves, 2), legacy);
  assert.equal(
    replayDaily("5:3456", [{ path: [15, 20, 16, 11, 7, 12, 17, 18], elapsed: 1 }], 2).points,
    11,
  );
  assert.throws(() => replayDaily("4:1268", moves, 3), /Unsupported/);
  assert.throws(() => replayDaily("4:1268", moves.toReversed(), 2), /move time/);
  assert.throws(() => replayDaily("4:1268", [{ ...moves[0], elapsed: 120000 }], 2), /Time/);
});

test("stored puzzle and submission pin the rules across a Ledger restart", () => {
  for (const version of [1, 2]) {
    const db = new DatabaseSync(":memory:");
    const send = ledger(db);
    if (version === 1) {
      db.prepare("INSERT INTO puzzles VALUES(?,?,?)").run(
        day,
        JSON.stringify(dailyBoard("4:1268", 2)),
        JSON.stringify(send(a, { type: "today" }).settings),
      );
    }
    const { starts, ends, settings } = send(a, start);
    assert.equal(settings.seed, undefined);
    const { board } = send(a, sync, starts);
    const [[word, path]] = [...solve(board)];
    send(a, { type: "word", path }, starts);
    const resume = ledger(db);
    const row = db.prepare("SELECT * FROM runs").get();
    const puzzle = db.prepare("SELECT * FROM puzzles").get();
    assert.equal(row.rulesetVersion, version);
    const seed = JSON.parse(puzzle.rules).seed ?? puzzle.board;
    const inputs = JSON.parse(row.detail).map(({ path, at }) => ({
      path,
      elapsed: at - row.starts,
    }));
    assert.equal(replayDaily(seed, inputs, row.rulesetVersion).points, score(word));
    assert.throws(() => resume(a, { ...finish, rulesetVersion: 9 }, starts + 1), /Wrong Daily/);
    assert.throws(() => resume(a, { ...finish, score: 10000 }, starts + 1), /Score/);
    assert.equal(resume(a, { type: "leaders" }, ends - 1).total, 0);
    assert.equal(resume(a, { type: "leaders" }, ends).leaders[0].points, score(word));
    db.close();
  }
});

test("Tear: Daily moves, spoof attempts and early finishes preserve exactly the accepted score", () => {
  const commands = gen.array(gen.constantFrom("play", "spoof", "resume", "finish", "replay"), {
    minLength: 1,
    maxLength: 12,
  });
  const model = property(commands, (history) => {
    const db = new DatabaseSync(":memory:");
    try {
      const send = ledger(db);
      const board = dailyBoard("4:1268", 2);
      const rules = { ...send(a, { type: "today" }).settings, seed: "4:1268", rulesetVersion: 2 };
      db.prepare("INSERT INTO puzzles VALUES(?,?,?)").run(
        day,
        JSON.stringify(board),
        JSON.stringify(rules),
      );
      const { starts, ends } = send(a, start);
      const choices = [...solve(board)];
      let count = 0,
        points = 0,
        done = false;
      for (const [i, action] of history.entries()) {
        const at = starts + i;
        if (action === "spoof") {
          assert.throws(() => send(a, { ...finish, points: points + 1 }, at), /Score/);
        } else if (action === "finish") {
          send(a, { ...finish, points }, at);
          done = true;
        } else if (action === "play" || action === "replay") {
          const duplicate = action === "replay" && count > 0;
          const [word, path] = choices[duplicate ? 0 : count];
          const move = () => send(a, { type: "word", path }, at);
          if (done || duplicate) assert.throws(move, /Time|Already/);
          else {
            move();
            points += score(word);
            count++;
          }
        }
        const state = send(a, sync, at);
        assert.equal(state.players[0].points, points);
        assert.equal(state.words.length, count);
        assert.equal(send(a, { type: "leaders" }, at).total, Number(done));
      }
      assert.equal(send(a, { type: "leaders" }, ends).leaders[0].points, points);
    } finally {
      db.close();
    }
  });
  model.check({
    name: "daily-ranked-replay",
    seed: 20261220,
    maxRuns: 100,
    failureDir: "test-results/tear",
  });
});

test("upgrading an active pre-version Daily preserves moves and never trusts cached totals", () => {
  const db = new DatabaseSync(":memory:");
  const send = ledger(db);
  const settings = send(a, { type: "today" }).settings;
  const board = dailyBoard("4:1268", 2);
  db.prepare("INSERT INTO puzzles VALUES(?,?,?)").run(
    day,
    JSON.stringify(board),
    JSON.stringify(settings),
  );
  const { starts } = send(a, start);
  const path = [6, 1, 2, 5, 9, 13];
  send(a, { type: "word", path }, starts);
  // Recreate the pre-upgrade schema and a stale aggregate in an isolated fixture.
  db.exec("ALTER TABLE runs DROP COLUMN rulesetVersion; UPDATE runs SET points=9999");
  const resume = ledger(db);
  const result = resume(a, finish, starts + 50);
  assert.equal(result.rulesetVersion, 1);
  assert.equal(result.words[0].word, "WAGERS");
  assert.equal(result.players[0].points, 3);
  assert.equal(resume(a, { type: "leaders" }, starts + 51).leaders[0].points, 3);
  db.close();
});
