import { common, pathWord, quake, solve, valid } from "./rules.js";
import dictionary from "./words.js";

export const cities = [
  "Seattle",
  "Portland",
  "Oakland",
  "Austin",
  "Memphis",
  "Nashville",
  "Detroit",
  "Brooklyn",
];
export const gigs = ["Opening Gig", "Midnight Set", "Headliner"];
export const bands = [
  ["Echo Cat", "Play the first and last tile twice.", 5],
  ["Alley Cat", "+2 mult per tile on the outside edge.", 5],
  ["Minimalist", "Three letters ×3.5. Five or more score zero.", 4],
  ["Anthem Cat", "+15 points and +3 mult per letter past four.", 6],
  ["Chain Cat", "Start with the last word’s ending for a stacking ×1.5, ×2, ×2.5… this gig.", 5],
  ["Heavyweight", "+30 points and ×1.5 per Q, Z, X, J, K, V or W.", 4],
  ["Double-Take", "Play every tile twice for double letters like OO.", 5],
  ["Bounty Cat", "Hit the marked tile and length for ×3.5 and $6 once a gig.", 5],
  ["Copycat", "Copy the next cat on the right.", 6],
  ["Pyro Cat", "Replace the last tile. Gain +2 mult each play, forever.", 7],
  ["Vowel Hoarder", "Earn $2 per unplayed vowel left on stage, up to $10.", 5],
  ["Quake Cat", "Multiply by 1 plus 0.6 for each shake this gig.", 5],
].map(([name, desc, cost], id) => ({ name, desc, cost, id }));
export const cutouts = [
  ["Scissors", "Swap any two tiles.", 2],
  ["Wite-Out", "Turn a tile wild for this gig.", 1],
  ["Photocopy", "Copy a tile onto its neighbor for this gig.", 2],
  ["Ink Wash", "Give a plain tile a permanent random finish.", 1],
  ["Razor", "Cut a tile from your bag and draw another. Keep at least 16.", 1],
].map(([name, desc, targets], id) => ({
  name,
  desc,
  targets,
  cost: id === 0 || id === 4 ? 3 : 4,
  id,
}));
export const bosses = [
  ["Short Circuit", "Three-letter words score zero."],
  ["The Censor", "Play beside a hidden tile to reveal it."],
  ["The Quake", "After two words the outer ring shifts clockwise."],
  ["Scorched Earth", "Played spaces burn out for the gig."],
  ["The Heckler", "Beat the heckler. Eight common words cancel for zero."],
].map(([name, desc], id) => ({ name, desc, id }));
export const finishes = {
  foil: ["Foil", "+25 points", "+"],
  hot: ["Hot Ink", "+5 mult", "×"],
  glass: ["Glass", "×2 mult. 1 in 4 chance of breaking.", "◇"],
  lead: ["Lead Type", "×1.5 if left out of the word.", "■"],
  wild: ["Wild Ink", "Fills in one letter.", "★"],
  mosh: ["Mosh", "+15 points and draw again.", "↻"],
};
export const tiers = [
  ["Riff", 10, 1, 10, 1],
  ["Hook", 20, 2, 15, 1],
  ["Verse", 35, 3, 22, 2],
  ["Chorus", 55, 4, 30, 2],
  ["Anthem", 85, 6, 40, 3],
];
export function tier(s, n) {
  const k = Math.min(n, 7) - 3,
    [name, p, m, dp, dm] = tiers[k],
    lv = s.levels[k];
  return { name, p: p + dp * lv, m: m + dm * lv, level: lv + 1, dp, dm };
}
const goals = [
  [540, 1050, 1800],
  [2600, 3800, 5600],
  [7500, 10000, 14000],
  [16000, 19000, 23500],
  [26000, 31000, 37000],
  [40000, 46500, 55000],
  [62000, 70000, 81000],
  [91000, 104000, 125000],
];
export function target(city, gig) {
  return city <= 8
    ? goals[city - 1][gig - 1]
    : Math.min(999999999999, Math.round((goals[7][gig - 1] * 1.48 ** (city - 8)) / 100) * 100);
}
export const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const seedPattern = /^[2-9A-HJ-NP-Z]{6}$/;
export const newSeed = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => alphabet[x % 32]).join("");
// Separate random streams. Looking in the bag or playing an extra word can't change the shop.
function random(key) {
  let x = 2166136261;
  for (const c of key) x = Math.imul(x ^ c.charCodeAt(0), 16777619);
  return (n) => {
    let a = (x += 0x6d2b79f5);
    a = Math.imul(a ^ (a >>> 15), a | 1);
    a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
    return Math.floor((n * ((a ^ (a >>> 14)) >>> 0)) / 4294967296);
  };
}
function shuffle(list, roll) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = roll(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const series = (s, key) => random([s.seed, s.city, s.gig, key].join("/"));
const mate = (id) => ({ id, power: 0 });
export function run(seed = newSeed()) {
  if (typeof seed !== "string" || !seedPattern.test(seed))
    throw Error("Use a six-character tour code.");
  const bag = [..."AAAEEEEIIOOOUBCDDFGHLLMNNPRRSSTT"].map((letter, id) => ({ id, letter }));
  const s = {
    seed,
    city: 1,
    gig: 1,
    bag,
    next: 32,
    band: [mate(0)],
    pocket: [],
    levels: [0, 0, 0, 0, 0],
    cash: 6,
    total: 0,
    best: 0,
    word: "",
    count: 0,
  };
  deal(s);
  return s;
}
export function headliner(seed, city) {
  return shuffle([0, 1, 2, 3, 4], random(seed + "boss" + Math.floor((city - 1) / 5)))[
    (city - 1) % 5
  ];
}
const vowel = (t) => /[AEIOU]/.test(t.letter);
const hidden = (t) => t.burn || t.cover;
export const letters = (s) =>
  s.board.map((t) => (hidden(t) ? "#" : t.mod === "wild" ? "*" : t.letter));
const adjacent = (i, j) => Math.abs((i % 4) - (j % 4)) <= 1 && Math.abs((i >> 2) - (j >> 2)) <= 1;
export function deal(s) {
  Object.assign(s, {
    phase: "play",
    goal: target(s.city, s.gig),
    score: 0,
    last: null,
    lastScore: 0,
    shakes: 3,
    pins: [],
    words: [],
    chain: 0,
    overlays: {},
    boss: s.gig === 3 ? headliner(s.seed, s.city) : -1,
    used: [],
    hunt: null,
    claimed: false,
    marks: [],
    shop: null,
    loot: null,
  });
  const roll = series(s, "deal");
  const ids = s.bag.map((t) => t.id);
  for (let i = 0; i < 8; i++) {
    const deck = shuffle(ids, roll);
    s.board = deck.slice(0, 16).map((id) => ({ ...s.bag.find((t) => t.id === id) }));
    s.reserve = deck.slice(16);
    if (s.board.filter(vowel).length >= 4 && solve(letters(s)).size >= 18) break;
  }
  if (s.boss === 1) for (let i of shuffle(s.board, roll).slice(0, 3)) i.cover = true;
  refresh(s, true);
}
function draw(s, id) {
  return { ...s.bag.find((t) => t.id === id), ...s.overlays[id] };
}
const effective = (s, i) => s.band.slice(i).find((c) => c.id !== 8)?.id;
function refresh(s, redraw = false) {
  const hunt = !s.claimed && s.band.some((c) => c.id === 7);
  if (!hunt && !(redraw && s.boss === 4)) return;
  const found = [...solve(letters(s))].filter(([w]) => common(w) && !s.words.includes(w));
  const roll = series(s, "marks" + s.shakes);
  if (redraw && s.boss === 4)
    s.marks = shuffle(found, roll)
      .slice(0, 8)
      .map(([w]) => w);
  if (hunt) {
    const options = found.filter(([w]) => !s.marks.includes(w) && w.length >= 4 && w.length <= 6);
    if (!redraw && options.some(([w, p]) => w.length === s.hunt?.length && p.includes(s.hunt.i)))
      return;
    const choice = options[roll(options.length)];
    s.hunt = choice ? { i: choice[1][0], length: choice[0].length } : null;
  }
}
export function shake(s) {
  if (s.phase !== "play" || !s.shakes || s.pins.length > 4) return false;
  const slots = s.board.map((_, i) => i).filter((i) => !s.pins.includes(i) && !s.board[i].burn);
  if (!slots.length) return false;
  const roll = series(s, "shake" + s.shakes--);
  const pool = [
    ...shuffle(s.reserve, roll),
    ...shuffle(
      slots.map((i) => s.board[i].id),
      roll,
    ),
  ];
  for (const i of slots) {
    const id = pool.shift();
    s.board[i] = { ...draw(s, id), cover: s.board[i].cover };
  }
  s.reserve = shuffle(pool, roll);
  s.last = null;
  s.pins = [];
  refresh(s, true);
  return true;
}
function replace(s, i, cut = false) {
  const id = s.board[i].id;
  if (cut) delete s.overlays[id];
  if (cut && s.bag.length > 16) s.bag = s.bag.filter((t) => t.id !== id);
  else {
    if (cut) delete s.bag.find((t) => t.id === id).mod;
    s.reserve.push(id);
  }
  s.board[i] = draw(s, s.reserve.shift());
  s.pins = s.pins.filter((j) => i !== j);
}
export function use(s, index, path) {
  const id = s.pocket[index],
    item = cutouts[id];
  if (
    s.phase !== "play" ||
    !item ||
    path.length !== item.targets ||
    new Set(path).size !== path.length ||
    path.some((i) => !s.board[i] || hidden(s.board[i]))
  )
    return false;
  const [a, b] = path,
    t = s.board[a],
    u = s.board[b];
  if (id === 0) [s.board[a], s.board[b]] = [u, t];
  if (id === 1) {
    t.mod = "wild";
    s.overlays[t.id] = { letter: t.letter, mod: t.mod };
  }
  if (id === 2) {
    if (!adjacent(a, b)) return false;
    s.overlays[u.id] = { mod: t.mod || null, letter: t.letter };
    Object.assign(u, s.overlays[u.id]);
  }
  if (id === 3) {
    const master = s.bag.find((x) => x.id === t.id);
    if (t.mod || master.mod) return false;
    master.mod = t.mod = ["foil", "hot", "glass", "lead"][series(s, "ink" + t.id)(4)];
    if (s.overlays[t.id]) s.overlays[t.id].mod = t.mod;
  }
  if (id === 4) {
    if (s.bag.length <= 16) return false;
    replace(s, a, true);
  }
  s.pocket.splice(index, 1);
  s.pins = [];
  refresh(s);
  return true;
}

// Wildcards resolve against words of the right length, never 26^n permutations.
const pools = new Map();
function candidates(pattern) {
  if (!pattern.includes("*")) return valid(pattern) ? [pattern] : [];
  if (!pools.has(pattern.length)) {
    const list = [];
    for (const [head, tails] of Object.entries(dictionary)) {
      for (const tail of tails.split(" "))
        if (head.length + tail.length - 2 === pattern.length) list.push(head + tail.slice(0, -2));
    }
    pools.set(pattern.length, list);
  }
  const re = new RegExp("^" + pattern.replaceAll("*", ".") + "$");
  return pools.get(pattern.length).filter((w) => re.test(w));
}
const cap = (n) => Math.min(999999999999, Math.round(n));
const value = (l) =>
  l === "ING" ? 14 : l.length === 2 ? 10 : /[KJXQZ]/.test(l) ? 12 : /[AEIOUNRTLS]/.test(l) ? 4 : 7;
function score(s, path, word) {
  const base = tier(s, word.length);
  let { p, m } = base;
  const steps = [];
  const add = (label, detail = {}) =>
    steps.push({ label, p, m: Math.round(m * 100) / 100, ...detail });
  add(base.name);
  const cancel =
    s.boss === 0 && word.length === 3
      ? "Short Circuit"
      : s.marks.includes(word)
        ? "The Heckler"
        : "";
  if (cancel) return { word, steps, total: 0, cancel };
  const ids = s.band.map((_, i) => effective(s, i));
  const firstLast = ids.filter((id) => id === 0).length;
  const double = /(.)\1/.test(word) ? ids.filter((id) => id === 6).length : 0;
  const chain = word[0] === s.words.at(-1)?.at(-1) ? s.chain + 1 : s.chain;
  let offset = 0;
  path.forEach((i, j) => {
    const t = s.board[i],
      l = t.mod === "wild" ? word[offset] : t.letter;
    offset += l.length;
    const echoes = j === 0 || j === path.length - 1 ? firstLast : 0;
    for (let k = 0; k <= echoes + double; k++) {
      p += value(l) + (t.mod === "foil" ? 25 : t.mod === "mosh" ? 15 : 0);
      if (t.mod === "hot") m += 5;
      if (t.mod === "glass") m *= 2;
      add(k ? "Again" : l, { i, repeat: k > 0 });
    }
  });
  s.board.forEach((t, i) => {
    if (t.mod === "lead" && !path.includes(i) && !hidden(t)) {
      m *= 1.5;
      add("Lead", { i });
    }
  });
  const bounty = Boolean(!s.claimed && s.hunt?.length === word.length && path.includes(s.hunt.i));
  const power = [];
  let cash = 0,
    pyro = false;
  ids.forEach((id, j) => {
    const n = word.length;
    if (m === 0) return;
    const before = p * m;
    switch (id) {
      case 0:
      case 6:
        if (id === 6 && !double) return;
        break;
      case 1:
        m += 2 * path.filter((i) => i < 4 || i >= 12 || i % 4 === 0 || i % 4 === 3).length;
        break;
      case 2:
        if (n === 3) m *= 3.5;
        if (n >= 5) m = 0;
        break;
      case 3:
        p += Math.max(0, n - 4) * 15;
        m += Math.max(0, n - 4) * 3;
        break;
      case 4:
        m *= 1 + chain * 0.5;
        break;
      case 5: {
        const rare = word.match(/[QZXJKVW]/g)?.length || 0;
        p += rare * 30;
        m *= 1.5 ** rare;
        break;
      }
      case 7:
        if (bounty) {
          m *= 3.5;
          cash += 6;
        }
        break;
      case 9:
        pyro = true;
        power.push(j);
        m += s.band[j].power + 2;
        break;
      case 11:
        m *= 1 + (3 - s.shakes) * 0.6;
        break;
      default:
        return;
    }
    if (id !== 0 && id !== 6 && p * m === before) return;
    add(bands[id].name, { cat: j, voice: id });
  });
  return {
    word,
    steps,
    chain,
    bounty,
    cash,
    power,
    pyro,
    total: ids.includes(2) && word.length >= 5 ? 0 : cap(p * m),
  };
}
export function preview(s, path) {
  if (s.phase !== "play" || !Array.isArray(path) || path.length < 2) return;
  const pattern = pathWord(letters(s), path);
  if (pattern.length < 3 || pattern.includes("#")) return;
  let best;
  for (const w of candidates(pattern)) {
    if (s.words.includes(w)) continue;
    const r = score(s, path, w);
    if (!best || r.total > best.total) best = r;
  }
  return best;
}
export function play(s, path) {
  const r = preview(s, path);
  if (!r) return;
  const { word, total } = r;
  s.words.push(word);
  s.count++;
  if (!r.cancel) {
    s.chain = r.chain;
    s.score += total;
    s.total = cap(s.total + total);
    s.cash += r.cash;
    if (total > s.best) {
      s.best = total;
      s.word = word;
    }
    for (const j of r.power) s.band[j].power += 2;
    if (r.bounty) {
      s.claimed = true;
      s.hunt = null;
    }
    const roll = series(s, "glass" + s.words.length);
    for (const i of path) {
      const t = s.board[i];
      if (!s.used.includes(t.id)) s.used.push(t.id);
      if (s.boss === 1)
        s.board.forEach((u, j) => {
          if (adjacent(i, j)) u.cover = false;
        });
      if (t.mod === "glass" && roll(4) === 0) {
        replace(s, i, true);
        r.steps.push({ ...r.steps.at(-1), label: "Shatter", i });
      } else if (t.mod === "mosh" || (r.pyro && i === path.at(-1))) replace(s, i);
      if (s.boss === 3) s.board[i].burn = true;
    }
  }
  s.pins = [];
  if (s.boss === 2 && s.words.length === 2) {
    s.board = quake(s.board);
    r.quake = true;
  }
  refresh(s);
  if (s.score >= s.goal) {
    const base = [4, 5, 7][s.gig - 1],
      interest = Math.min(5, Math.floor(s.cash / 5)),
      spare = 5 - s.words.length;
    const bonus = s.band.reduce(
      (sum, _, i) =>
        sum +
        (effective(s, i) === 10
          ? Math.min(
              10,
              2 * s.board.filter((t) => !hidden(t) && vowel(t) && !s.used.includes(t.id)).length,
            )
          : 0),
      0,
    );
    s.loot = { base, interest, spare, bonus };
    s.cash += base + interest + spare + bonus;
    s.phase = s.gig === 3 && [4, 8].includes(s.city) ? "milestone" : "shop";
    stock(s);
  } else if (s.words.length === 5 || s.board.filter((t) => !hidden(t)).length < 2) s.phase = "over";
  return r;
}
function stock(s, rolls = 0) {
  const roll = series(s, "shop" + rolls);
  const cats = shuffle(
    bands.filter((c) => !s.band.some((b) => b.id === c.id)),
    roll,
  ).slice(0, 2);
  const issues = shuffle([3, 4, 5, 6, 7], roll).slice(0, 2);
  const cut = cutouts[roll(cutouts.length)];
  const blends = shuffle(["TH", "ER", "CH", "ING", "ST", "QU"], roll);
  const singles = shuffle("AESTRNLKZXJVW", roll);
  const mods = shuffle(Object.keys(finishes), roll);
  s.shop = {
    rolls,
    items: [
      ...cats.map((c) => ({ type: "cat", id: c.id, cost: c.cost })),
      ...issues.map((id) => ({ type: "zine", id, cost: 3 })),
      { type: "cut", id: cut.id, cost: cut.cost },
      {
        type: "pack",
        cost: 4,
        choices: [
          { letter: blends[0] },
          { letter: singles[0], mod: mods[0] },
          { letter: roll(2) ? singles[1] : blends[1], mod: mods[1] },
        ],
      },
    ],
  };
}
export function reroll(s) {
  if (s.phase !== "shop" || s.cash < 4 + s.shop.rolls) return false;
  s.cash -= 4 + s.shop.rolls;
  stock(s, s.shop.rolls + 1);
  return true;
}
export function buy(s, i, pick) {
  const item = s.shop?.items[i];
  if (s.phase !== "shop" || !item || item.sold || item.cost > s.cash) return false;
  const { type, id } = item;
  if (type === "pack") {
    if (!Number.isInteger(pick) || !item.choices[pick]) return false;
    const t = { ...item.choices[pick], id: s.next++ };
    s.bag.push(t);
    s.reserve.push(t.id);
  } else if (type === "cat") {
    if (s.band.length >= 5) return false;
    s.band.push(mate(id));
  } else if (type === "cut") {
    if (s.pocket.length >= 2) return false;
    s.pocket.push(id);
  } else s.levels[id - 3]++;
  s.cash -= item.cost;
  item.sold = true;
  return true;
}
export function move(s, i, dir) {
  if (!s.band[i] || !s.band[i + dir] || Math.abs(dir) !== 1) return false;
  s.band.splice(i + dir, 0, ...s.band.splice(i, 1));
  return true;
}
export function sell(s, i) {
  if (!s.band[i]) return false;
  s.cash += Math.floor(bands[s.band.splice(i, 1)[0].id].cost / 2);
  if (!s.band.some((c) => c.id === 7)) s.hunt = null;
  return true;
}
export function next(s) {
  if (s.phase === "milestone") {
    s.phase = "shop";
    return;
  }
  if (s.phase !== "shop") return;
  if (++s.gig > 3) {
    s.gig = 1;
    s.city++;
  }
  deal(s);
}
