import buckets from "./words.js";

// Words are grouped by the first three letters and sorted within each group.
// Each tail ends with its two-digit ESDB tier. For instance CAT with a bucket
// " 35 S50" is tier 35, CATS is tier 50. An exact tail sorts before extensions.
// No separate prefix tree to allocate on every phone or Worker cold start.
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
export function common(word) {
  const tier = rarity(word);
  return tier > 0 && tier <= 50;
}

export function score(word) {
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

const edges = { 4: neighbors(4), 5: neighbors(5) };

export function solve(board, min = 3) {
  const adjacent = edges[Math.sqrt(board.length)];
  if (!adjacent) throw new RangeError("Expected a 4×4 or 5×5 board.");
  const found = new Map(),
    path = [];
  function visit(i, prefix, used) {
    const word = prefix + board[i];
    const tier = probe(word);
    if (tier < 0) return;
    path.push(i);
    if (tier && word.length >= min && !found.has(word)) found.set(word, path.slice());
    used |= 1 << i;
    for (const next of adjacent[i]) {
      if (!(used & (1 << next))) visit(next, word, used);
    }
    path.pop();
  }
  for (let i = 0; i < board.length; i++) visit(i, "", 0);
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

function roll(size) {
  // Draw without replacement so vowel counts stay balanced and the rarest
  // letters never double up. Q shares its tile with U.
  const vowels = [..."AAAAAAEEEEEEEEIIIIIOOOOOUU"];
  const consonants = [..."BBCCCDDDDFFGGGHHHJKLLLLMMNNNNNPPQRRRRRRSSSSSSTTTTTTVWWXYYZ"];
  const count = size * size;
  const vowelCount = Math.floor(count * 0.4 + Math.random() * 2 - 0.5);
  const tiles = [];
  for (let i = 0; i < count; i++) {
    const bag = i < vowelCount ? vowels : consonants;
    const [letter] = bag.splice(Math.floor(Math.random() * bag.length), 1);
    const slot = Math.floor(Math.random() * (i + 1));
    tiles[i] = tiles[slot];
    tiles[slot] = letter === "Q" ? "QU" : letter;
  }
  return tiles;
}

export function makeBoard(size = 4, min = 3) {
  if (size !== 4 && size !== 5) throw new RangeError("Choose a 4×4 or 5×5 board.");
  // Keep the first playable roll. Favor words people actually know, and
  // include a long find for the bounty. Cap the work on a slow phone.
  const target = size === 4 ? 16 : 40;
  let best,
    high = -1;
  for (let attempt = 0; attempt < 10; attempt++) {
    const board = roll(size);
    const answers = solve(board, min);
    let familiar = 0,
      stretch = false;
    for (const word of answers.keys()) {
      if (!common(word)) continue;
      familiar++;
      if (word.length >= 6) stretch = true;
    }
    if (stretch && familiar >= target && answers.size >= target * 2) return board;
    const quality = familiar + (stretch ? target : 0);
    if (quality > high) {
      high = quality;
      best = board;
    }
  }
  // A run of bad rolls must never strand a round. This patch alone gives
  // dozens of common choices and several sixes such as SATIRE and SALTER.
  best.splice(size, 4, ..."ATER");
  best.splice(2 * size, 4, ..."SLIN");
  return best;
}
