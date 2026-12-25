import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { gen, property } from "@anomaly/tear/pbt";
import { dailyBoard, dailyVersion, replayDaily } from "../daily-replay.js";
import { paths, score as dailyScore, solve } from "../public/rules.js";
import { tourCode } from "../public/tour-code.js";
import {
  alphabet,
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
  wordLimit,
} from "../public/tour-engine.js";

const sha256 = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function tourDigest(s) {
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

function firstMoves(s, limit = 12) {
  const out = [];
  paths(letters(s), 3, (_, path) => {
    const r = preview(s, path);
    if (r) out.push({ ...r, path: path.slice() });
    return out.length >= limit;
  });
  return out;
}

test("Tear DST: Daily board determinism, input-log SHA-256 hash parity, and anti-cheat tamper rejection", () => {
  const scenario = gen.record({
    size: gen.constantFrom(4, 5),
    seedNum: gen.int({ min: 0, max: 0xffffffff }),
    wordCount: gen.int({ min: 1, max: 8 }),
    tamperKind: gen.constantFrom(
      "duplicate-word",
      "time-rollback",
      "post-clock",
      "negative-time",
      "reused-tile",
      "non-adjacent",
      "out-of-bounds",
      "wrong-version",
    ),
  });

  property(scenario, ({ size, seedNum, wordCount, tamperKind }) => {
    const seed = `${size}:${seedNum}`;
    const b1 = dailyBoard(seed, dailyVersion);
    const b2 = dailyBoard(seed, dailyVersion);
    assert.deepEqual(b1, b2);
    assert.equal(b1.length, size * size);

    const solved = [...solve(b1, 3).entries()];
    assert.ok(solved.length >= 6, `Barren Daily board on ${seed}: only ${solved.length} words`);

    const chosen = solved.slice(0, Math.min(wordCount, solved.length));
    const inputs = chosen.map(([, path], idx) => ({ path, elapsed: 500 + idx * 3500 }));
    const r1 = replayDaily(seed, inputs, dailyVersion);
    const r2 = replayDaily(seed, inputs, dailyVersion);
    assert.equal(sha256(r1), sha256(r2));
    assert.equal(
      r1.points,
      chosen.reduce((sum, [w]) => sum + dailyScore(w), 0),
    );

    // Every tamper vector must deterministically throw
    let badInputs = inputs;
    let badVersion = dailyVersion;
    if (tamperKind === "duplicate-word") {
      badInputs = [inputs[0], { path: inputs[0].path, elapsed: inputs[0].elapsed + 100 }];
    } else if (tamperKind === "time-rollback") {
      badInputs = [
        { path: inputs[0].path, elapsed: 4000 },
        { path: (chosen[1] ?? chosen[0])[1], elapsed: 3999 },
      ];
    } else if (tamperKind === "post-clock") {
      badInputs = [{ path: inputs[0].path, elapsed: 120000 }];
    } else if (tamperKind === "negative-time") {
      badInputs = [{ path: inputs[0].path, elapsed: -5 }];
    } else if (tamperKind === "reused-tile") {
      badInputs = [{ path: [0, 0, 1], elapsed: 100 }];
    } else if (tamperKind === "non-adjacent") {
      badInputs = [{ path: [0, size * size - 1, 1], elapsed: 100 }];
    } else if (tamperKind === "out-of-bounds") {
      badInputs = [{ path: [0, 1, size * size + 5], elapsed: 100 }];
    } else if (tamperKind === "wrong-version") {
      badVersion = 99;
    }
    assert.throws(() => replayDaily(seed, badInputs, badVersion));
  }).check({
    name: "daily-dst-replay-anticheat",
    seed: 20261225,
    maxRuns: 150,
    failureDir: "test-results/tear",
  });
});

test("Tear DST: Tour state-machine actions preserve bag floor, playability, and 100% verifyTourReplay SHA-256 parity", () => {
  const seedGen = gen
    .array(gen.int({ min: 0, max: 31 }), { minLength: 6, maxLength: 6 })
    .map((arr) => arr.map((i) => alphabet[i]).join(""));

  const scenario = gen.record({
    seed: seedGen,
    size: gen.constantFrom(4, 5),
    remix: gen.bool(),
    ops: gen.array(
      gen.constantFrom("play", "play", "play", "shake", "buy", "move", "reroll", "cutout", "next"),
      { minLength: 6, maxLength: 24 },
    ),
  });

  property(scenario, ({ seed, size, remix, ops }) => {
    const s = run(seed, { size, remix });
    for (let step = 0; step < ops.length && s.phase !== "over"; step++) {
      const op = ops[step];
      assert.ok(s.bag.length >= s.board.length, "Bag floor invariant violated");
      assert.equal(s.board.length, size * size);
      assert.ok(s.board.every((t) => t && typeof t.letter === "string" && t.letter.length > 0));

      if (s.phase === "play") {
        assert.ok(playable(s, false), `Softlocked gig on ${seed}`);
        if (op === "shake" && s.shakes > 0) {
          s.pins = step % 2 === 0 ? [0, 1] : [];
          shake(s);
        } else if (op === "cutout" && s.pocket.length > 0) {
          const id = s.pocket[0];
          const live = s.board.map((t, i) => (!t.burn && !t.cover ? i : -1)).filter((x) => x >= 0);
          if (live.length >= 2) {
            if (id === 0) use(s, 0, [live[0], live[1]]);
            else if (id === 2) {
              const a = live[0];
              const b = live.find(
                (x) =>
                  x !== a &&
                  Math.abs((x % size) - (a % size)) <= 1 &&
                  Math.abs(Math.floor(x / size) - Math.floor(a / size)) <= 1,
              );
              if (b !== undefined) use(s, 0, [a, b]);
            } else {
              use(s, 0, [live[0]]);
            }
          }
        } else {
          const list = firstMoves(s, 10);
          if (list.length) {
            const prevGoal = s.goal;
            const r = play(s, list[0].path);
            assert.ok(r, "Legal preview move failed to play");
            assert.ok(r.total <= Math.max(10000, 4 * prevGoal), "Word limit cap exceeded");
          }
        }
      } else if (s.phase === "milestone") {
        next(s);
      } else if (s.phase === "shop") {
        if (op === "buy") {
          for (let k = 0; k < s.shop.items.length; k++) {
            const item = s.shop.items[k];
            if (!item.sold && item.cost <= s.cash) {
              if (item.type === "pack") buy(s, k, 0);
              else buy(s, k);
              break;
            }
          }
        } else if (op === "reroll") {
          reroll(s);
        } else if (op === "move" && s.band.length >= 2) {
          move(s, 0, 1);
        } else if (op === "next") {
          next(s);
        } else if (s.band.length >= 3) {
          sell(s, 0);
        } else if (s.pocket.length > 0) {
          discard(s, 0);
        } else {
          next(s);
        }
      }
    }

    const code = tourCode(s);
    const replayed = verifyTourReplay(code, s.log);
    assert.ok(replayed, `verifyTourReplay rejected legitimate log on ${code}`);
    assert.equal(tourDigest(replayed), tourDigest(s), `Replay digest mismatch on ${code}`);

    // Anti-cheat: mutated opcodes must return null
    assert.equal(verifyTourReplay(code, [...s.log, ["illegal", 1]]), null);
    assert.equal(verifyTourReplay(code, [["k", [0, 1, 2, 3, 4]]]), null);
  }).check({
    name: "tour-dst-replay-state-machine",
    seed: 20261226,
    maxRuns: 80,
    failureDir: "test-results/tear",
  });
});

test("Adversarial DST edge cases: bag-floor shatter safety and log-cap boundary", () => {
  // 1. Bag-floor Glass shatter + Pyro Cat self-draw preserves tile integrity
  const s = run("R4T8VN");
  s.bag = s.bag.slice(0, 16);
  s.board = s.bag.map((t, i) => ({
    ...t,
    letter: "CATSDOGSBANDSHOW"[i],
    mod: i < 4 ? "glass" : "mosh",
  }));
  s.reserve = [];
  s.band = [{ id: 9, power: 0 }];
  const r = play(s, [0, 1, 2, 3]);
  assert.ok(r && r.word === "CATS");
  assert.equal(s.bag.length, 16);
  assert.equal(s.board.length, 16);
  assert.ok(s.board.every((t) => t && t.letter));

  // 2. Tour verifyTourReplay strictly enforces 800-op DoS cap
  const capped = run("ABCDEF");
  capped.band = [{ id: 0, power: 0 }, { id: 1, power: 0 }];
  for (let i = 0; i < 801; i++) move(capped, 0, 1);
  assert.equal(verifyTourReplay(tourCode(capped), capped.log), null);
});

test("Stage Crew rescue under The Heckler leaves at least one uncancelled scoring word", () => {
  const s = run("K7PQ2M");
  s.boss = 4; // The Heckler
  for (const t of s.bag) {
    t.letter = "J";
    delete t.mod;
  }
  for (let i = 0; i < s.board.length; i++) s.board[i] = { id: i, letter: "J" };
  s.reserve = s.bag.slice(16).map((t) => t.id);
  s.pocket = [0]; // Scissors triggers sweep()
  assert.equal(use(s, 0, [0, 1]), true);
  const moves = firstMoves(s, 20);
  assert.ok(moves.some((m) => m.total > 0 && !m.cancel), "Expected at least one uncancelled scoring word after sweep");
});
