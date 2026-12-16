import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  common,
  makeBoard,
  pathWord,
  quake,
  rarity,
  score,
  solve,
  valid,
} from "../public/rules.js";
import { definition } from "../public/definitions.js";

const letters = [..."RKGUEINHLDITAGNS"];

test("only neighboring tiles can be joined, with no wrapping or reuse", () => {
  assert.equal(pathWord(letters, [6, 5, 2, 7, 11]), "NIGHT");
  assert.equal(pathWord(letters, [15, 10, 14, 13]), "SING");
  assert.equal(pathWord(letters, [15, 10, 6, 2]), "SING");
  for (const path of [
    null,
    {},
    "abc",
    [],
    [-1],
    [16],
    [0.5],
    ["1"],
    [3, 4],
    [0, 5, 0],
    [1, 10],
    [0, 15],
  ]) {
    assert.equal(pathWord(letters, path), "");
  }
});

test("the QU tile counts as two letters, including for minimum length and score", () => {
  const board = ["QU", ..."ARMSIZTEGFDSJLU"];
  assert.equal(pathWord(board, [0, 1, 2, 7, 6]), "QUARTZ");
  assert.ok(solve(board, 6).has("QUARTZ"));
  assert.equal(solve(board, 6).has("QUIZ"), false);
  assert.ok(solve(board, 4).has("QUIZ"));
  assert.equal(score("QUARTZ"), 3);
  assert.deepEqual(
    Array.from({ length: 11 }, (_, n) => score("A".repeat(n))),
    [0, 0, 0, 1, 1, 2, 3, 5, 11, 11, 11],
  );
});

test("ESDB accepts English variants and inflections, rejecting prefixes, names and arbitrary input", () => {
  for (const word of [
    "COLOR",
    "COLOUR",
    "HELLO",
    "MICE",
    "DANCING",
    "CATS",
    "FRANTIC",
    "QUIZZES",
  ]) {
    assert.ok(valid(word), word);
  }
  assert.ok(common("THE"));
  assert.ok(rarity("TREE") <= rarity("XYLOPHONE"));
  for (const word of [
    "XYLOPHO",
    "AUSTRALIA",
    "SWEDEN",
    "CATS1",
    "CA",
    "A",
    "",
    "X?Z",
    "?",
    "the",
    null,
    123,
  ]) {
    assert.equal(valid(word), false, word);
    assert.equal(common(word), false, word);
  }
});

test("solve returns one valid path for each word and keeps extensions of accepted words", () => {
  const answers = solve(letters);
  for (const [word, path] of answers) {
    assert.equal(pathWord(letters, path), word);
    assert.ok(valid(word));
  }
  for (const word of ["SING", "NIGHT", "KNIGHT", "THUNDER", "LIGHTNING", "NIGHTINGALE", "INK"]) {
    assert.ok(answers.has(word), word);
  }
  assert.equal(solve(letters, 4).has("INK"), false);
});

test("6×6 paths can use cells 0 and 32 together, or 3 and 35", () => {
  const board = Array(36).fill("X");
  const trails = [
    ["PLANET", [0, 6, 12, 19, 25, 32]],
    ["FOREST", [3, 9, 15, 22, 28, 35]],
  ];
  for (const [word, path] of trails) path.forEach((i, n) => (board[i] = word[n]));
  const answers = solve(board, 6);
  for (const [word, path] of trails) {
    assert.deepEqual(answers.get(word), path);
    assert.equal(pathWord(board, path), word);
  }
  assert.equal(pathWord(board, [32, 25, 32]), "");
  assert.equal(pathWord(board, [29, 30]), "");
});

test("a quake shifts only the perimeter one step clockwise", () => {
  for (const size of [4, 5, 6]) {
    const board = Array.from({ length: size * size }, (_, i) => i);
    const shifted = quake(board);
    assert.equal(shifted[0], size);
    assert.equal(shifted[size], size * 2);
    assert.equal(shifted[1], 0);
    assert.equal(shifted[size + 1], size + 1);
    assert.equal(shifted[2 * size - 1], size - 1);
    assert.equal(shifted.at(-1), board.length - size - 1);
    assert.equal(board[0], 0);
    let current = shifted;
    for (let i = 1; i < 4 * (size - 1); i++) current = quake(current);
    assert.deepEqual(current, board);
  }
});

test("all sizes and minimums deal playable boards with several familiar words", () => {
  for (const size of [4, 5, 6])
    for (const min of [3, 4, 5, 6]) {
      const board = makeBoard(size, min);
      assert.equal(board.length, size * size);
      assert.ok(board.every((tile) => /^([A-PR-Z]|QU)$/.test(tile)));
      const found = solve(board, min);
      assert.ok([...found.keys()].filter(common).length >= 6);
      for (const [word, path] of found) {
        assert.equal(pathWord(board, path), word);
        assert.ok(word.length >= min);
      }
    }
});

test("even ten barren rolls leave at least six familiar six-letter options", (t) => {
  t.mock.method(Math, "random", () => 0.999999);
  for (const size of [4, 5, 6]) {
    const answers = solve(makeBoard(size, 6), 6);
    assert.ok([...answers.keys()].filter(common).length >= 6);
  }
});

test("definitions load on demand, reuse the same initial and recover after a miss", async (t) => {
  let attempts = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (++attempts === 1) throw new Error("Offline");
    return new Response(await readFile(url));
  });
  assert.equal(await definition("../"), "");
  assert.equal(await definition("night"), "");
  const [night, nightingale] = await Promise.all([definition("NIGHT"), definition("nightingale")]);
  assert.match(night, /sunset/);
  assert.match(nightingale, /songbird/);
  assert.equal(attempts, 2);
});
