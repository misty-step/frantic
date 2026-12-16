// The same scoring, clock and board rules run locally for practice and in the
// room's Durable Object. Multiplayer sends paths, never a client-computed score.
import { common, makeBoard, pathWord, quake, score, solve, valid } from "./rules.js";

export const defaults = Object.freeze({
  size: 4,
  min: 3,
  seconds: 120,
  rounds: 3,
  mode: "classic",
  bounty: false,
  golden: false,
  quake: false,
  fog: false,
});

export class RuleError extends Error {}
export function check(condition, message = "The round has changed. Try again.") {
  if (!condition) throw new RuleError(message);
}

export function settingsFor(change = {}, previous = defaults) {
  check(change && typeof change === "object" && !Array.isArray(change), "Check the game settings.");
  const values = { ...previous };
  for (const [key, value] of Object.entries(change)) {
    const options = {
      size: [4, 5, 6],
      min: [3, 4, 5, 6],
      seconds: [30, 45, 60, 90, 120, 180],
      rounds: [1, 3, 5],
      mode: ["classic", "dibs"],
    };
    check(Object.hasOwn(defaults, key), "Unknown game setting.");
    check(
      options[key] ? options[key].includes(value) : typeof value === "boolean",
      "Check the game settings.",
    );
    values[key] = value;
  }
  return values;
}

const randomIndex = (length) => Math.floor(Math.random() * length);

// Prefer a recognizable stretch word that can still be found after a quake.
// Even if the board has no shared words, every bounty has a playable path
// before the shift and can be inspected on its original board at the reveal.
function bountyFor(board, min, shifts) {
  const candidates = solve(board, min);
  const shifted = shifts ? solve(quake(board), min) : null;
  let best = -Infinity,
    top = [];
  for (const [word, path] of candidates) {
    const rank =
      (shifted?.has(word) ? 40 : 0) +
      (common(word) ? 5 : 0) +
      (word.length >= 6 ? 8 : word.length) -
      Math.max(0, word.length - 8);
    if (rank > best) {
      top = [];
      best = rank;
    }
    if (rank === best) top.push([word, path]);
  }
  return top[randomIndex(top.length)] ?? ["", []];
}

export function deal(options, round = 1, now = Date.now()) {
  const settings = settingsFor(options);
  const { size, min, rounds, seconds, golden, bounty } = settings;
  const chaos = rounds === 1 || round > 1;
  const starts = now + 3000;
  const quakeAt = chaos && settings.quake && seconds > 45 ? starts + 45000 : 0;
  const board = makeBoard(size, min);
  const gold = chaos && golden ? randomIndex(board.length) : -1;
  const [bountyWord, bountyPath] = bounty ? bountyFor(board, min, quakeAt) : ["", []];
  return {
    settings,
    round,
    phase: "playing",
    board,
    originalBoard: board,
    starts,
    ends: starts + seconds * 1000,
    quakeAt,
    quaked: false,
    gold,
    bountyWord,
    bountyPath,
    bountyLength: bountyWord.length,
    words: [],
  };
}

export function advance(state, now = Date.now()) {
  if (state.phase !== "playing") return;
  if (state.quakeAt && now >= state.quakeAt && !state.quaked) {
    state.board = quake(state.originalBoard);
    state.quaked = true;
  }
  if (now >= state.ends) settle(state);
}

export function submit(state, seat, path, now = Date.now()) {
  advance(state, now);
  check(state.phase === "playing", "Time’s up!");
  check(now >= state.starts, "Wait for the start.");
  check(
    Array.isArray(path) &&
      path.length > 0 &&
      path.length <= state.board.length &&
      path.every(Number.isSafeInteger),
    "Check your path.",
  );
  const word = pathWord(state.board, path);
  check(word, "Connect touching tiles just once.");
  check(word.length >= state.settings.min, "Use at least " + state.settings.min + " letters.");
  check(valid(word), "Not in the dictionary.");
  check(!state.words.some((w) => w.seat === seat && w.word === word), "Already found.");
  if (state.settings.mode === "dibs") {
    check(!state.words.some((w) => w.word === word), "Already claimed.");
  }
  const golden = path.includes(state.gold);
  const bounty = word === state.bountyWord;
  const points = score(word) * (golden ? 2 : 1) + (bounty ? 10 : 0);
  const entry = {
    seat,
    word,
    path,
    at: now,
    points,
    clash: false,
    golden,
    bounty,
    quaked: state.quaked,
  };
  state.words.push(entry);
  return entry;
}

export function settle(state) {
  if (state.phase !== "playing") return;
  if (state.settings.mode === "classic") {
    const counts = new Map();
    for (const { word } of state.words) counts.set(word, (counts.get(word) ?? 0) + 1);
    for (const found of state.words) {
      if (counts.get(found.word) > 1) {
        found.clash = true;
        found.points = 0;
      }
    }
  }
  state.phase = "reveal";
}
