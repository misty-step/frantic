// One synchronous engine per Worker isolate or game tab. Build the prefix tree
// once from the same sorted ESDB buckets used by the local solver. No second
// dictionary download and no retained views across WebAssembly memory growth.
import words from "./words.js";

export const bloodPath = "/frantic-8424bf22e1b5.wasm";
export let blood;

function indexWords() {
  // Depth-first order puts the first child immediately after its parent.
  // Two u32s per node: parent + ASCII, next sibling + tier + child flag.
  let tree = new Uint32Array(1 << 20);
  let count = 1;
  const stack = [0];
  let depth = 0;
  // Each bucket is " TAIL35 LONGERTAIL60 ...". Walk it directly to avoid
  // allocating a separate JS string and array slot for every dictionary word.
  for (const [head, tails] of Object.entries(words)) {
    for (let start = 1; start < tails.length;) {
      const space = tails.indexOf(" ", start);
      const end = space < 0 ? tails.length : space;
      const size = 3 + end - start - 2;
      for (let i = 0; i < size; i++) {
        const letter = i < 3 ? head.charCodeAt(i) : tails.charCodeAt(start + i - 3);
        if (i < depth) {
          const prev = stack[i + 1];
          if ((tree[2 * prev] & 255) === letter) continue;
          tree[2 * prev + 1] |= count << 8;
          depth = i;
        }
        if (2 * count === tree.length) {
          const larger = new Uint32Array(tree.length * 2);
          larger.set(tree);
          tree = larger;
        }
        const parent = stack[i];
        tree[2 * parent + 1] |= 1;
        tree[2 * count] = (parent << 8) | letter;
        stack[i + 1] = count++;
      }
      const tier = (tails.charCodeAt(end - 2) - 48) * 10 + tails.charCodeAt(end - 1) - 48;
      tree[2 * stack[size] + 1] |= tier << 1;
      depth = size;
      start = end + 1;
    }
  }
  return tree.subarray(0, count * 2);
}

const blends = ["TH", "ER", "CH", "ING", "ST", "QU", "AT"];
const inks = ["", "foil", "hot", "glass", "lead", "wild", "mosh"];
const glyph = (n) => n > 90 ? blends[n - 91] : String.fromCharCode(n);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function installBlood(module) {
  const e = new WebAssembly.Instance(module).exports;
  e.__wasm_call_ctors();
  function alloc(size) {
    const ptr = e.blood_alloc(size, 16) >>> 0;
    if (!ptr) throw Error("Blood allocation failed");
    return ptr;
  }
  const index = indexWords();
  const tree = alloc(index.byteLength);
  new Uint32Array(e.memory.buffer, tree, index.length).set(index);
  const length = index.length;
  // Scratch belongs to this synchronous call only. Never return a view to a caller.
  const input = alloc(1024);
  const out = alloc(256);
  const bytes = (ptr, n) => new Uint8Array(e.memory.buffer, ptr, n);
  const text = (n) => decoder.decode(bytes(out, n));

  blood = {
    points: e.word_points,
    round(size, min, seed) {
      const state = e.round_board(tree, length, size, min, seed, out, 256) >>> 0;
      return { board: Array.from(bytes(out, size * size), glyph), state };
    },
    start(code, size) {
      const n = encoder.encodeInto(code, bytes(input, 9)).written;
      const goal = e.tour_start(tree, length, input, n, out, 256);
      if (!goal) throw Error("Invalid tour setup.");
      const count = 2 * size * size;
      const data = bytes(out, count * 3);
      const bag = Array.from({ length: count }, (_, id) => {
        const tile = { id, letter: glyph(data[id * 2]) };
        if (data[id * 2 + 1]) tile.mod = inks[data[id * 2 + 1]];
        return tile;
      });
      const ids = Array.from(data.subarray(count * 2));
      return {
        goal,
        bag,
        board: ids.slice(0, size * size).map((id) => ({ ...bag[id] })),
        reserve: ids.slice(size * size),
      };
    },
    preview(s, path) {
      const buf = bytes(input, 1024);
      const hunt = !s.claimed && s.hunt;
      buf.set([s.size ?? 4, s.boss + 1, s.shakes, s.chain, hunt?.i, hunt?.length]);
      let i = 6;
      for (const level of s.levels) {
        buf[i++] = level;
        buf[i++] = level >> 8;
      }
      buf[i++] = s.band.length;
      for (const cat of s.band) {
        buf[i++] = cat.id;
        buf[i++] = Math.min(8, cat.power || 0);
      }
      for (const t of s.board) {
        buf[i++] = t.letter.length === 1 ? t.letter.charCodeAt(0) : 91 + blends.indexOf(t.letter);
        buf[i++] = inks.indexOf(t.mod || "");
        buf[i++] = !!(t.cover || t.burn);
      }
      for (const list of [s.words, s.marks]) {
        buf[i++] = list.length;
        for (const word of list) {
          buf[i++] = word.length;
          for (let j = 0; j < word.length; j++) buf[i++] = word.charCodeAt(j);
        }
      }
      buf.set(path, i);
      const goal = BigInt(Math.min(s.goal, 999999999999));
      const n = e.tour_preview(tree, length, input, i, goal, input + i, path.length, out, 256);
      if (!n) return;
      const [word, total] = text(n).split(" ");
      return { word, total: Number(total) };
    },
    // The JSON verifier already checked the shape and legality of each entry.
    // Send only the canonical code and moves. Blood deals and plays independently.
    agrees(code, s) {
      const actions = [];
      for (const [op, a, b] of s.log) {
        let args;
        switch (op) {
          case "p": case "k": args = a; break;
          case "u": args = [a, ...b]; break;
          case "b": args = [a, b ?? 255]; break;
          case "m": args = [a, a + b]; break;
          case "s": case "d": args = [a]; break;
          default: args = [];
        }
        actions.push(op.charCodeAt(0), args.length, ...args);
      }
      const n = encoder.encodeInto(code, bytes(input, 9)).written;
      const size = Math.max(1, actions.length);
      const ptr = alloc(size);
      try {
        bytes(ptr, size).set(actions);
        const result = text(e.tour_replay(tree, length, input, n, ptr, actions.length, out, 256));
        const summary = [
          s.city, s.gig, s.phase, s.goal, s.score, s.total, s.best, s.count, s.cash, s.shakes,
        ];
        return result === summary.join(" ");
      } finally {
        e.blood_free(ptr, size);
      }
    },
  };
}

if (typeof window !== "undefined") {
  try {
    installBlood(await WebAssembly.compileStreaming(fetch(bloodPath)));
  } catch (error) {
    // Older browsers and tabs caught between asset versions can keep playing.
    console.warn("Using local JavaScript rules", error);
  }
}
