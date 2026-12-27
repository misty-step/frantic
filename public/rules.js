import { blood } from "./blood.js";
import buckets from "./words.js";

// Words are grouped by the first three letters and sorted within each group.
// Each tail ends with its two-digit ESDB tier. For instance CAT with a bucket
// " 35 S50" is tier 35, CATS is tier 50. An exact tail sorts before extensions.
// The JS solver probes these buckets directly, including on browsers without WASM.
function probe(word) {
  if (word.length < 3) return 0;
  const tails = buckets[word.slice(0, 3)];
  if (!tails) return -1;
  const key = " " + word.slice(3);
  const at = tails.indexOf(key);
  if (at < 0) return -1;
  const end = at + key.length;
  // A letter here means we found a prefix only. Keep searching down the path.
  return tails.charCodeAt(end) > 57 ? 0 : Number(tails.slice(end, end + 2));
}

export function rarity(word) {
  return typeof word === "string" && /^[A-Z]{3,26}$/.test(word) ? Math.max(0, probe(word)) : 0;
}

export const valid = (word) => rarity(word) > 0;
const familiarTier = 50;
export function common(word) {
  const tier = rarity(word);
  return tier > 0 && tier <= familiarTier;
}

export function score(word) {
  if (blood) return blood.points(word.length);
  return [0, 0, 0, 1, 1, 2, 3, 5, 11][Math.min(8, word.length)];
}

function touching(a, b, size) {
  return (
    Math.abs((a % size) - (b % size)) <= 1 &&
    Math.abs(Math.floor(a / size) - Math.floor(b / size)) <= 1
  );
}

export function pathWord(board, path) {
  if (!Array.isArray(board) || !Array.isArray(path) || path.length > board.length) return "";
  const size = Math.sqrt(board.length);
  if (!Number.isInteger(size)) return "";
  const used = new Set();
  let word = "",
    prev;
  for (const i of path) {
    if (
      !Number.isInteger(i) ||
      i < 0 ||
      i >= board.length ||
      used.has(i) ||
      (prev !== undefined && !touching(i, prev, size))
    )
      return "";
    used.add(i);
    word += board[i];
    prev = i;
  }
  return word;
}

function neighbors(size) {
  const cells = Array.from({ length: size * size }, (_, i) => i);
  return cells.map((a) => cells.filter((b) => a !== b && touching(a, b, size)));
}

const edges = { 4: neighbors(4), 5: neighbors(5), 6: neighbors(6) };

const anyLetter = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
// Stop the whole search if the visitor has enough words for a new deal.
// Only the reveal and bounty need to collect every path.
// With wild set, a "*" tile stands for any single letter, as in Tour.
function search(board, min, onWord, wild = false) {
  const adjacent = edges[Math.sqrt(board.length)];
  if (!adjacent) throw new RangeError("Expected a 4×4, 5×5 or 6×6 board.");
  const path = [];
  // A 6×6 board has more cells than a JavaScript bitmask has bits.
  const used = new Uint8Array(board.length);
  function visit(i, prefix) {
    if (!wild || board[i] !== "*") return step(i, prefix + board[i]);
    for (const l of anyLetter) if (step(i, prefix + l)) return true;
  }
  function step(i, word) {
    const tier = probe(word);
    if (tier < 0) return;
    path.push(i);
    if (tier && word.length >= min && onWord(word, path, tier)) return true;
    used[i] = 1;
    for (const next of adjacent[i]) {
      if (!used[next] && visit(next, word)) return true;
    }
    used[i] = 0;
    path.pop();
  }
  for (let i = 0; i < board.length; i++) if (visit(i, "")) return;
}

export function solve(board, min = 3) {
  const found = new Map();
  search(board, min, (word, path) => {
    if (!found.has(word)) found.set(word, path.slice());
  });
  return found;
}

// Every traceable [word, path], including each spelling a wild tile allows.
// Stops early once until(word, path) returns true.
export function paths(board, min = 3, until) {
  const found = [];
  search(board, min, (word, path) => (found.push([word, path.slice()]), until?.(word, path)), true);
  return found;
}

// Shift just the perimeter, preserving the original grid for path replays.
export function quake(board) {
  const size = Math.sqrt(board.length),
    ring = [];
  for (let i = 0; i < size - 1; i++) ring.push(i);
  for (let i = 0; i < size - 1; i++) ring.push(size - 1 + size * i);
  for (let i = 0; i < size - 1; i++) ring.push(board.length - 1 - i);
  for (let i = 0; i < size - 1; i++) ring.push(size * (size - i - 1));
  const result = board.slice();
  ring.forEach((tile, i) => {
    result[ring[(i + 1) % ring.length]] = board[tile];
  });
  return result;
}

function roll(size, random) {
  // Draw without replacement so vowel counts stay balanced and the rarest
  // letters never double up. Q shares its tile with U.
  const vowels = [..."AAAAAAEEEEEEEEIIIIIOOOOOUU"];
  const consonants = [..."BBCCCDDDDFFGGGHHHJKLLLLMMNNNNNPPQRRRRRRSSSSSSTTTTTTVWWXYYZ"];
  const count = size * size;
  const vowelCount = Math.floor(count * 0.4 + random() * 2 - 0.5);
  const tiles = [];
  for (let i = 0; i < count; i++) {
    const bag = i < vowelCount ? vowels : consonants;
    const [letter] = bag.splice(Math.floor(random() * bag.length), 1);
    const slot = Math.floor(random() * (i + 1));
    tiles[i] = tiles[slot];
    tiles[slot] = letter === "Q" ? "QU" : letter;
  }
  return tiles;
}

// Targets count familiar words at each minimum length, from three through six.
// Six-letter words are much scarcer, especially on the smallest board.
const targets = {
  4: [16, 16, 12, 8],
  5: [40, 40, 28, 12],
  6: [72, 72, 48, 24],
};

export function makeBoard(size = 4, min = 3, random = Math.random) {
  const target = targets[size]?.[min - 3];
  if (!Number.isInteger(size) || !Number.isInteger(min) || !target)
    throw new RangeError("Choose a board size of 4–6 and a minimum of 3–6 letters.");
  if (blood && random === Math.random)
    return blood.round(size, min, Math.floor(random() * 2 ** 32)).board;
  let best,
    high = -1;
  for (let attempt = 0; attempt < 10; attempt++) {
    const board = roll(size, random);
    const familiar = new Set();
    let stretch = false;
    search(board, min, (word, path, tier) => {
      if (tier > familiarTier) return false;
      familiar.add(word);
      if (word.length >= 6) stretch = true;
      return stretch && familiar.size >= target;
    });
    const quality = stretch ? familiar.size : 0;
    if (quality >= target) return board;
    if (quality > high) {
      high = quality;
      best = board;
    }
  }
  if (high >= 6) return best;
  // Each of these two-row patches has at least six familiar long words
  // on its own. Vary the pattern and location on unusually barren rolls.
  const patches = ["CPSDARET", "LCEDNART", "DELPTNIS", "HRNSTODE", "PATSRLEE"];
  const patch = patches[Math.floor(random() * patches.length)];
  const start =
    Math.floor(random() * (size - 1)) * size + Math.floor(random() * (size - 3));
  best.splice(start, 4, ...patch.slice(0, 4));
  best.splice(start + size, 4, ...patch.slice(4));
  return best;
}
