// Pure deterministic Classic Solo gameplay engine (zero DOM, zero timers, zero I/O).
// Mirrors public/round.js rules so headless HTTP, native clients, and browser solo
// produce identical boards, constraints, and scores.
import { blood } from "./public/blood.js";
import { advance, check, defaults, settingsFor, settle, submit } from "./public/round.js";
import { common, makeBoard, quake, solve } from "./public/rules.js";
import { bucketForWords } from "./public/stats.js";

export const soloVersion = 1;
const soloSeedPattern = /^([456]):(\d{1,10})$/;

export function newSoloSeed(size = 4) {
  check([4, 5, 6].includes(size), "Choose a board size of 4, 5 or 6.");
  const value = crypto.getRandomValues(new Uint32Array(1))[0];
  return `${size}:${value}`;
}

function lcg(initial) {
  let state = initial >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function parseSoloSeed(seed, expectedSize) {
  check(typeof seed === "string", "Invalid solo seed.");
  const match = soloSeedPattern.exec(seed);
  check(match, "Use a solo seed like 4:123456.");
  const size = Number(match[1]);
  const initial = Number(match[2]);
  check(initial <= 0xffffffff, "Invalid solo seed.");
  if (expectedSize !== undefined) check(size === expectedSize, "Solo seed size must match settings.size.");
  return { size, initial };
}

function seededBounty(board, min, shifts, rand) {
  const candidates = solve(board, min);
  const shifted = shifts ? solve(quake(board), min) : null;
  let best = -Infinity;
  let top = [];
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
  if (!top.length) return ["", []];
  return top[Math.floor(rand() * top.length)];
}

export function soloBoard(seed, min = 3) {
  const { size, initial } = parseSoloSeed(seed);
  check([3, 4, 5, 6].includes(min), "Choose a minimum of 3–6 letters.");
  return blood?.round(size, min, initial).board ?? makeBoard(size, min, lcg(initial));
}

export function dealSolo(options = {}, { seed, now = Date.now(), countdownMs = 0, token } = {}) {
  const base = settingsFor({ ...defaults, ...options, mode: "classic", rounds: 1 });
  check(
    Number.isSafeInteger(countdownMs) && countdownMs >= 0 && countdownMs <= 3000,
    "Countdown must be between 0 and 3000 ms.",
  );
  const resolvedSeed = seed ?? newSoloSeed(base.size);
  const { initial } = parseSoloSeed(resolvedSeed, base.size);
  const draw = blood?.round(base.size, base.min, initial);
  const rand = lcg(draw?.state ?? initial);
  const board = draw?.board ?? makeBoard(base.size, base.min, rand);
  const starts = now + countdownMs;
  const quakeAt = base.quake && base.seconds > 45 ? starts + 45000 : 0;
  const gold = base.golden ? Math.floor(rand() * board.length) : -1;
  const [bountyWord, bountyPath] = base.bounty ? seededBounty(board, base.min, quakeAt, rand) : ["", []];
  return {
    version: soloVersion,
    token: token || crypto.randomUUID(),
    kind: "solo",
    seed: resolvedSeed,
    seedSupplied: seed !== undefined,
    settings: base,
    round: 1,
    phase: "playing",
    board,
    originalBoard: board,
    starts,
    ends: starts + base.seconds * 1000,
    quakeAt,
    quaked: false,
    gold,
    bountyWord,
    bountyPath,
    bountyLength: bountyWord.length,
    words: [],
  };
}

export function syncSolo(state, now = Date.now()) {
  advance(state, now);
  return state;
}

export function submitSoloWord(state, path, { now = Date.now(), quaked } = {}) {
  advance(state, now);
  check(quaked === undefined || quaked === state.quaked, "The board shifted. Try again.");
  return submit(state, 0, path, now);
}

export function finishSolo(state, now = Date.now()) {
  advance(state, now);
  if (state.phase === "playing") {
    check(now >= state.starts, "Wait for the start.");
    state.ends = Math.min(state.ends, now);
    settle(state);
  }
  return state;
}

export function soloSummary(state) {
  const words = state.words || [];
  let points = 0;
  let longest = 0;
  for (const w of words) {
    points += w.points || 0;
    if (w.word.length > longest) longest = w.word.length;
  }
  return { points, count: words.length, longest };
}

export function soloView(state, now = Date.now(), { recorded = false } = {}) {
  advance(state, now);
  const dealt = now >= state.starts;
  const reveal = state.phase === "reveal";
  const { points, count, longest } = soloSummary(state);
  const possible = reveal ? solve(state.originalBoard, state.settings.min).size : undefined;
  return {
    token: state.token,
    kind: "solo",
    rulesetVersion: state.version ?? soloVersion,
    phase: state.phase,
    now,
    starts: state.starts,
    ends: state.ends,
    remainingMs: reveal ? 0 : Math.max(0, state.ends - Math.max(now, state.starts)),
    settings: state.settings,
    constraints: {
      size: state.settings.size,
      min: state.settings.min,
      seconds: state.settings.seconds,
      mode: state.settings.mode,
      golden: state.settings.golden,
      gold: state.gold,
      bounty: state.settings.bounty,
      bountyLength: state.bountyLength,
      quake: state.settings.quake,
      quakeAt: state.quakeAt,
      quaked: state.quaked,
      fog: state.settings.fog,
    },
    board: dealt ? state.board : [],
    originalBoard: dealt ? state.originalBoard : [],
    gold: state.gold,
    quakeAt: state.quakeAt,
    quaked: state.quaked,
    bountyLength: state.bountyLength,
    bountyWord: reveal ? state.bountyWord : "",
    bountyPath: reveal ? state.bountyPath : [],
    words: state.words,
    points,
    count,
    longest,
    recorded,
    ...(reveal || state.seedSupplied ? { seed: state.seed } : {}),
    ...(reveal ? { possible } : {}),
  };
}

export function soloRecordPayload(state, now = Date.now()) {
  const words = state.words || [];
  const scoredWords = words.filter((w) => !w.clash);
  const clashedWords = words.filter((w) => w.clash);
  const longestEntry = words
    .slice()
    .sort((a, b) => b.word.length - a.word.length || (b.points || 0) - (a.points || 0))[0];
  const bestPool = scoredWords.length ? scoredWords : words;
  const bestEntry = bestPool
    .slice()
    .sort((a, b) => (b.points || 0) - (a.points || 0) || b.word.length - a.word.length)[0];
  const topWords = [
    ...new Set(
      bestPool
        .slice()
        .sort((a, b) => (b.points || 0) - (a.points || 0) || b.word.length - a.word.length)
        .map((w) => w.word),
    ),
  ].slice(0, 5);
  const { points, count, longest } = soloSummary(state);
  const possible = solve(state.originalBoard, state.settings.min).size;
  return {
    type: "record",
    kind: "solo",
    token: state.token,
    ended: Math.min(now, state.ends),
    points,
    count,
    longest,
    longestWord: longestEntry?.word || "",
    bestWord: bestEntry?.word || "",
    bestPoints: bestEntry?.points || 0,
    topWords,
    lengths: bucketForWords(words),
    possible,
    uniqueCount: scoredWords.length,
    clashCount: clashedWords.length,
    size: state.settings.size,
    min: state.settings.min,
    seconds: state.settings.seconds,
    mode: state.settings.mode,
    total: points,
    round: 1,
    rounds: 1,
    players: 1,
    place: 1,
  };
}

// Deterministically replay a seeded Classic Solo run from path+elapsed inputs.
export function replaySolo(seed, options = {}, inputs = []) {
  check(Array.isArray(inputs), "Provide an array of inputs.");
  const parsed = parseSoloSeed(seed);
  const state = dealSolo({ ...options, size: options.size ?? parsed.size }, { seed, now: 0, countdownMs: 0 });
  let previous = 0;
  for (const item of inputs) {
    check(item && typeof item === "object", "Check each replay input.");
    const { path, elapsed = previous, quaked } = item;
    check(Number.isSafeInteger(elapsed) && elapsed >= previous, "Check the move time.");
    previous = elapsed;
    submitSoloWord(state, path, { now: elapsed, quaked });
  }
  finishSolo(state, Math.max(previous, 0));
  const { points, count, longest } = soloSummary(state);
  return {
    seed: state.seed,
    rulesetVersion: soloVersion,
    settings: state.settings,
    board: state.board,
    originalBoard: state.originalBoard,
    gold: state.gold,
    quakeAt: state.quakeAt,
    quaked: state.quaked,
    bountyWord: state.bountyWord,
    bountyPath: state.bountyPath,
    words: state.words,
    points,
    count,
    longest,
    possible: solve(state.originalBoard, state.settings.min).size,
  };
}
