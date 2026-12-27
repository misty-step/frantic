// The server supplies the seed and timestamps. No clock, random source,
// presentation or client-reported word/points participates in replay.
import { blood } from "./public/blood.js";
import { check } from "./public/round.js";
import { makeBoard, pathWord, valid } from "./public/rules.js";

export const dailyVersion = 2;

export function dailyBoard(seed, rulesetVersion) {
  // Before seeded deals the persisted draw itself is the lossless seed.
  if (rulesetVersion === 1) return JSON.parse(seed);
  check(rulesetVersion === 2, "Unsupported Daily rules.");
  check(typeof seed === "string" && /^[45]:\d{1,10}$/.test(seed), "Invalid Daily seed.");
  const [size, initial] = seed.split(":").map(Number);
  check(initial <= 0xffffffff, "Invalid Daily seed.");
  if (blood) return blood.round(size, 3, initial).board;
  let state = initial;
  return makeBoard(size, 3, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  });
}

// Keep the original table independent of Tour and future party balance.
// Inputs are tile paths in receipt order; elapsed is server time since start.
export function replayDaily(seed, inputs, rulesetVersion) {
  const board = dailyBoard(seed, rulesetVersion);
  const seen = new Set();
  let points = 0,
    longest = 0,
    previous = 0;
  const words = inputs.map(({ path, elapsed }) => {
    check(Number.isSafeInteger(elapsed) && elapsed >= previous, "Check the move time.");
    check(elapsed < 120000, "Time’s up!");
    previous = elapsed;
    const word = pathWord(board, path);
    check(word, "Connect touching tiles just once.");
    check(word.length >= 3, "Use at least 3 letters.");
    check(valid(word), "Not in the dictionary.");
    check(!seen.has(word), "Already found.");
    seen.add(word);
    const value = blood?.points(word.length) ?? [1, 1, 2, 3, 5, 11][Math.min(word.length, 8) - 3];
    longest = Math.max(longest, word.length);
    points += value;
    return { word, path: path.slice(), elapsed, points: value };
  });
  return { board, words, points, longest };
}
