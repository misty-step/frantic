import { blood } from "./blood.js";
import { common, pathWord, paths, quake, solve, valid } from "./rules.js";
import { parseCode, seedPattern, tourCode } from "./tour-code.js";
import { cities, gigs, bands, bosses } from "./tour-meta.js";
import dictionary from "./words.js";

export { cities, gigs, bands, bosses };
export const quakeFactors = [1, 1.2, 1.4, 1.6];
export const pyroCap = 8;
export const minimalistBonus = (length) => (length === 3 ? 3 : length === 4 ? 1 : 0);
export const cutouts = [
  ["Scissors", "Swap any two tiles.", 2],
  ["Wite-Out", "Turn a tile wild for this gig.", 1],
  ["Photocopy", "Copy a tile onto its neighbor for this gig.", 2],
  ["Ink Wash", "Give a plain tile a permanent random finish.", 1],
  ["Razor", "Cut a tile from your bag and draw another. Keep enough for a full board.", 1],
].map(([name, desc, targets], id) => ({
  name,
  desc,
  targets,
  cost: id === 0 || id === 4 ? 3 : 4,
  id,
}));
export const finishes = {
  foil: ["Foil", "+25 points", "+"],
  hot: ["Hot Ink", "+5 mult", "×"],
  glass: ["Glass", "×2 mult once per word. 1 in 4 chance of breaking.", "◇"],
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
  [400, 960, 1600],
  [2200, 3200, 4600],
  [6200, 8300, 10500],
  [12500, 15200, 18200],
  [21000, 24000, 27800],
  [31500, 35400, 40000],
  [44300, 49400, 55000],
  [61000, 67500, 75000],
];
export function target(city, gig, { size = 4, remix = false } = {}) {
  const base = goals[Math.min(city, 8) - 1][gig - 1];
  // Early finishes matter most before zine upgrades and a full band kick in.
  const remixScale = city === 1 ? [2.6, 1.8, 1.5][gig - 1] : 1.3;
  const scale = (1 + (size - 4) * 0.15) * (remix ? remixScale : 1);
  const goal = base * scale * 1.48 ** Math.max(0, city - 8);
  const unit = city > 8 ? 100 : 10;
  return Math.min(999999999999, Math.round(goal / unit) * unit);
}
export const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export { seedPattern };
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
export function ensureStats(s) {
  if (!s.stats || typeof s.stats !== "object") {
    s.stats = {
      bestBand: [],
      bestGig: 0,
      bestGigCity: s.city || 1,
      bestGigNum: s.gig || 1,
      longestWord: s.word || "",
      longestWordPts: s.best || 0,
      lengths: [0, 0, 0, 0, 0],
      gigsPlayed: 0,
      gigsCleared: 0,
      cities: {},
      bosses: {},
      hired: (s.band || []).map((c) => c.id),
      cashEarned: 0,
      cashSpent: 0,
      interest: 0,
      shakes: 0,
      finalized: false,
    };
  }
  return s.stats;
}
function recordBoss(st, id, cleared) {
  if (!Number.isInteger(id) || id < 0 || id >= bosses.length) return;
  const k = String(id);
  const entry = st.bosses[k] || { faced: 0, cleared: 0 };
  entry.faced++;
  if (cleared) entry.cleared++;
  st.bosses[k] = entry;
}
function recordCity(st, city, cleared) {
  if (!Number.isInteger(city) || city < 1 || city > cities.length) return;
  const k = String(city);
  const entry = st.cities[k] || { faced: 0, cleared: 0 };
  if (entry.faced > 0 && entry.cleared > 0) return;
  if (entry.faced === 0) entry.faced = 1;
  if (cleared) entry.cleared = 1;
  st.cities[k] = entry;
}
export function finalizeTourStats(s) {
  const st = ensureStats(s);
  if (st.finalized) return st;
  st.finalized = true;
  if (s.phase === "play") {
    const active = (s.words?.length || 0) > 0 || (s.score || 0) > 0 || (s.shakes ?? 3) < 3;
    if (active) {
      st.gigsPlayed++;
      if ((s.score || 0) > st.bestGig) {
        st.bestGig = s.score || 0;
        st.bestGigCity = s.city;
        st.bestGigNum = s.gig;
      }
      if (s.gig === 3 && s.boss >= 0) recordBoss(st, s.boss, false);
    }
    if (s.city >= 1 && s.city <= cities.length && !st.cities[String(s.city)] && (active || s.gig > 1))
      recordCity(st, s.city, false);
  } else if (s.phase === "shop") {
    if (s.city >= 1 && s.city <= cities.length && s.gig < 3 && !st.cities[String(s.city)])
      recordCity(st, s.city, false);
  }
  return st;
}
function initialBag(size) {
  let type = "AAAEEEEIIOOOUBCDDFGHLLMNNPRRSSTT";
  if (size >= 5) type += "AAEEIOUCDGHKLNRSTW";
  if (size >= 6) type += "AAEEEIIOOBCDFGHLMNRSTV";
  return [...type].map((letter, id) => ({ id, letter }));
}
export function run(seed = newSeed(), { size = 4, remix = false } = {}) {
  if (typeof seed !== "string" || !seedPattern.test(seed))
    throw Error("Use a six-character tour code.");
  if (![4, 5, 6].includes(size) || typeof remix !== "boolean") throw Error("Invalid tour setup.");
  const opening = blood?.start(tourCode({ seed, size, remix }), size);
  const bag = opening?.bag ?? initialBag(size);
  const s = {
    seed,
    size,
    remix,
    city: 1,
    gig: 1,
    bag,
    next: bag.length,
    band: [],
    pocket: [],
    levels: [0, 0, 0, 0, 0],
    cash: 6,
    total: 0,
    best: 0,
    word: "",
    count: 0,
    log: [],
  };
  ensureStats(s);
  resetGig(s);
  if (opening) return Object.assign(s, opening);
  drawGig(s);
  // Keep the same opening letters as plain type, with finishes on both halves.
  if (remix) {
    const roll = series(s, "remix");
    for (const ids of [s.board.map((t) => t.id), s.reserve]) {
      const mods = shuffle(["foil", "hot", "wild", "mosh", "foil", "mosh"].slice(0, size), roll);
      for (const id of shuffle(ids, roll).slice(0, size)) bag[id].mod = mods.pop();
    }
    s.board = s.board.map(({ id }) => draw(s, id));
  }
  return s;
}
export function headliner(seed, city) {
  const draw = (cycle) =>
    shuffle(
      bosses.map((b) => b.id),
      random(seed + "boss" + cycle),
    );
  const cycle = Math.floor((city - 1) / bosses.length);
  const lineup = draw(cycle);
  // Swapping only the first two keeps the previous cycle's last slot predictable.
  if (cycle && lineup[0] === draw(cycle - 1).at(-1))
    [lineup[0], lineup[1]] = [lineup[1], lineup[0]];
  return lineup[(city - 1) % bosses.length];
}
export function hecklerWords(s, city = s.city + Number(s.gig === 3 && s.phase === "shop")) {
  if (city === s.city && s.gig === 3 && s.phase === "play") return s.marks;
  if (headliner(s.seed, city) !== 4) return [];
  const upcoming = { ...s, city, gig: 3 };
  deal(upcoming);
  return upcoming.marks;
}
const vowel = (t) => /[AEIOU]/.test(t.letter);
const hidden = (t) => t.burn || t.cover;
export const letters = (s) =>
  s.board.map((t) => (hidden(t) ? "#" : t.mod === "wild" ? "*" : t.letter));
const adjacent = (i, j, size = 4) =>
  Math.abs((i % size) - (j % size)) <= 1 &&
  Math.abs(Math.floor(i / size) - Math.floor(j / size)) <= 1;
const edge = (i, size = 4) =>
  i < size || i >= size * (size - 1) || i % size === 0 || i % size === size - 1;
export function deal(s) {
  resetGig(s);
  drawGig(s);
}
function resetGig(s) {
  s.size ??= 4;
  s.remix ??= false;
  Object.assign(s, {
    phase: "play",
    goal: target(s.city, s.gig, s),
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
    swept: -1,
  });
}
function drawGig(s) {
  const count = s.size ** 2;
  const roll = series(s, "deal");
  const ids = s.bag.map((t) => t.id);
  for (let i = 0; i < 8; i++) {
    const deck = shuffle(ids, roll);
    s.board = deck.slice(0, count).map((id) => draw(s, id));
    s.reserve = deck.slice(count);
    if (s.board.filter(vowel).length >= count / 4 && solve(letters(s)).size >= count + 2) break;
  }
  if (s.boss === 1) for (const t of shuffle(s.board, roll).slice(0, s.size - 1)) t.cover = true;
  refresh(s, true);
  sweep(s);
}
// The Print Bag shows permanent ink in bag order. Gig-only changes apply on draw.
export function waitingTiles(s) {
  const onStage = new Set(s.board.map((t) => t.id));
  return s.bag.filter((t) => !onStage.has(t.id));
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
  // Never claim every common word on a sparse or Stage Crew-rescued board.
  if (redraw && s.boss === 4)
    s.marks = shuffle(found, roll)
      .slice(0, Math.min(8, Math.max(0, found.length - 1)))
      .map(([w]) => w);
  if (hunt) {
    const options = found.filter(([w]) => !s.marks.includes(w) && w.length >= 4 && w.length <= 6);
    if (!redraw && options.some(([w, p]) => w.length === s.hunt?.length && p.includes(s.hunt.i)))
      return;
    const choice = options[roll(options.length)];
    s.hunt = choice ? { i: choice[1][0], length: choice[0].length } : null;
  }
}
// Any new word to trace, wilds included. A word a headliner cancels still takes a turn.
export function playable(s, familiarOnly = false) {
  let ok = false;
  paths(letters(s), 3, (_, path) => {
    const move = preview(s, path);
    return (ok = Boolean(move && (!familiarOnly || common(move.word))));
  });
  return ok;
}
// On Scorched Earth, even a legal but obscure-only board can feel stranded.
// Check the actual resolved word: a wild can favor a less familiar spelling.
const ready = (s) => playable(s, s.boss === 3);
// Redraw the open slots. Try a few seeded rolls so a shake never deals a dead board.
function redeal(s, slots, key) {
  const { board, reserve } = s;
  for (let k = 0; k < 8; k++) {
    const roll = series(s, key + (k ? "/" + k : ""));
    const pool = [
      ...shuffle(reserve, roll),
      ...shuffle(
        slots.map((i) => board[i].id),
        roll,
      ),
    ];
    s.board = board.map((t, i) =>
      slots.includes(i) ? { ...draw(s, pool.shift()), cover: t.cover } : t,
    );
    s.reserve = shuffle(pool, roll);
    if (ready(s)) return;
  }
}
// A board with no word left would strand the gig, and saving shakes shouldn't make it worse.
// The stage crew sweeps away the ash and reshuffles every tile, free.
function sweep(s) {
  if (s.phase !== "play" || ready(s)) return false;
  for (const t of s.board) delete t.burn;
  redeal(
    s,
    s.board.map((_, i) => i),
    "crew" + s.words.length,
  );
  s.last = null;
  s.pins = [];
  s.swept = s.words.length;
  if (!ready(s)) {
    // Even eight deals can fail with a hostile bag. At most four words have
    // been played, so one of these five is fresh. Reprint only for this gig.
    const word = ["BAND", "SONG", "STAR", "SHOW", "CATS"].find((w) => !s.words.includes(w));
    for (let i = 0; i < word.length; i++) {
      const t = s.board[i];
      s.overlays[t.id] = { letter: word[i], mod: null };
      s.board[i] = draw(s, t.id);
    }
  }
  refresh(s, true);
  return true;
}
function logAction(s, entry) {
  if (Array.isArray(s.log)) s.log.push(entry);
}
export function shake(s) {
  if (s.phase !== "play" || !s.shakes || s.pins.length > 4) return false;
  const slots = s.board.map((_, i) => i).filter((i) => !s.pins.includes(i) && !s.board[i].burn);
  if (!slots.length) return false;
  const pinned = s.pins.slice();
  redeal(s, slots, "shake" + s.shakes--);
  ensureStats(s).shakes++;
  s.last = null;
  s.pins = [];
  s.swept = -1;
  refresh(s, true);
  sweep(s);
  logAction(s, ["k", pinned]);
  return true;
}
function replace(s, i, cut = false) {
  const id = s.board[i].id;
  if (cut) delete s.overlays[id];
  if (cut && s.bag.length > s.board.length) s.bag = s.bag.filter((t) => t.id !== id);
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
    if (!adjacent(a, b, s.size)) return false;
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
    if (s.bag.length <= s.board.length) return false;
    replace(s, a, true);
  }
  s.pocket.splice(index, 1);
  s.pins = [];
  refresh(s);
  sweep(s);
  logAction(s, ["u", index, path.slice()]);
  return true;
}
export function discard(s, index) {
  if (!Number.isInteger(index) || index < 0 || index >= s.pocket.length) return false;
  s.pocket.splice(index, 1);
  logAction(s, ["d", index]);
  return true;
}

// Wildcards resolve against words of the right length, never 26^n permutations.
const pools = new Map();
function candidates(pattern) {
  if (!pattern.includes("*")) return valid(pattern) ? [pattern] : [];
  // The common case now starts on every Remix board.
  if (pattern.indexOf("*") === pattern.lastIndexOf("*"))
    return [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((l) => pattern.replace("*", l)).filter(valid);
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
// Limit the whole stack, not just the bounty step: later bandmates can
// multiply it again. Keep room for early high rolls and scale into Encore.
export const wordLimit = (s) => cap(Math.max(10000, 4 * s.goal));
const nextPower = (mate) => Math.min(pyroCap, mate.power + 1);
const value = (l) =>
  l === "ING" ? 14 : l.length === 2 ? 10 : /[KJXQZ]/.test(l) ? 12 : /[AEIOUNRTLS]/.test(l) ? 4 : 7;
function score(s, path, word) {
  const base = tier(s, word.length);
  let { p, m } = base;
  const steps = [];
  let prevP = 0,
    prevM = 0;
  const add = (label, detail = {}) => {
    const roundedM = Math.round(m * 100) / 100;
    const step = { label, p, m: roundedM, ...detail };
    if (step.dp === undefined && steps.length) {
      const dp = p - prevP;
      if (dp) step.dp = dp;
    }
    if (step.dm === undefined && step.xm === undefined && steps.length) {
      const dm = Math.round((roundedM - prevM) * 100) / 100;
      if (dm) step.dm = dm;
    }
    steps.push(step);
    prevP = p;
    prevM = roundedM;
  };
  add(base.name, { kind: "base", level: base.level });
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
      const dp = value(l) + (t.mod === "foil" ? 25 : t.mod === "mosh" ? 15 : 0);
      p += dp;
      const detail = { kind: "tile", i, repeat: k > 0, dp };
      if (t.mod) detail.mod = t.mod;
      if (t.mod === "hot") {
        m += 5;
        detail.dm = 5;
      }
      if (t.mod === "glass" && k === 0) {
        m *= 2;
        detail.xm = 2;
      }
      add(k ? "Again" : l, detail);
    }
  });
  s.board.forEach((t, i) => {
    if (t.mod === "lead" && !path.includes(i) && !hidden(t)) {
      m *= 1.5;
      add("Lead", { kind: "lead", i, mod: "lead", xm: 1.5 });
    }
  });
  const bounty = Boolean(!s.claimed && s.hunt?.length === word.length && path.includes(s.hunt.i));
  const power = [];
  let cash = 0,
    pyro = false;
  ids.forEach((id, j) => {
    const n = word.length;
    const beforeP = p,
      beforeM = m,
      before = p * m;
    const detail = { kind: "cat", cat: j, voice: id };
    switch (id) {
      case 0:
        detail.note = "×2 ends";
        break;
      case 6:
        if (!double) return;
        m += 3;
        detail.dm = 3;
        detail.note = "×2 tiles";
        break;
      case 1: {
        const edges = path.filter((i) => edge(i, s.size)).length;
        m += edges;
        if (edges) detail.dm = edges;
        break;
      }
      case 2: {
        const bonus = minimalistBonus(n);
        m += bonus;
        if (bonus) detail.dm = bonus;
        break;
      }
      case 3: {
        const extra = Math.max(0, n - 4);
        p += extra * 10;
        m += extra * 2;
        if (extra) {
          detail.dp = extra * 10;
          detail.dm = extra * 2;
        }
        break;
      }
      case 4: {
        const factor = 1 + chain * 0.5;
        m *= factor;
        if (factor !== 1) detail.xm = factor;
        break;
      }
      case 5: {
        const rare = word.match(/[QZXJKVW]/g)?.length || 0;
        p += rare * 30;
        const factor = 1.5 ** rare;
        m *= factor;
        if (rare) {
          detail.dp = rare * 30;
          detail.xm = Math.round(factor * 100) / 100;
        }
        break;
      }
      case 7:
        if (bounty) {
          const copied = s.band[j].id === 8;
          detail.xm = copied ? 1.5 : 3.5;
          m *= detail.xm;
          if (!copied) {
            cash += 4;
            detail.dc = 4;
          }
        }
        break;
      case 9: {
        pyro = true;
        power.push(j);
        const gain = nextPower(s.band[j]);
        m += gain;
        detail.dm = gain;
        break;
      }
      case 11: {
        const factor = quakeFactors[3 - s.shakes];
        m *= factor;
        if (factor !== 1) detail.xm = factor;
        break;
      }
      default:
        return;
    }
    if (id !== 0 && id !== 6 && p * m === before) return;
    if (p === beforeP) delete detail.dp;
    if (m === beforeM && !detail.xm) delete detail.dm;
    add(bands[id].name, detail);
  });
  if (
    (s.boss === 5 && word.length === s.words.at(-1)?.length) ||
    (s.boss === 6 && edge(path[0], s.size))
  ) {
    m /= 2;
    add(bosses[s.boss].name, { kind: "boss", boss: s.boss, xm: 0.5 });
  }
  const total = Math.min(cap(p * m), wordLimit(s));
  if (Math.round(p * m) > total)
    steps.push({ kind: "limit", label: "Gig limit", p: total, m: 1 });
  return {
    word,
    steps,
    chain,
    bounty,
    cash,
    power,
    pyro,
    total,
  };
}
export function estimateTier(s, length, finishMod = "") {
  const base = tier(s, length);
  const avgTile = 5; // Typical letter blend between common (+4) and mid (+7)
  let p = base.p + length * avgTile;
  let m = base.m;
  const chipTerms = [
    { label: "base", value: base.p },
    { label: "tiles", value: length * avgTile, approx: true },
  ];
  const multTerms = [{ op: "base", label: "base", value: base.m }];
  const notes = [];
  if (finishMod === "foil") {
    p += 25;
    chipTerms.push({ label: "Foil", value: 25 });
    notes.push("Foil +25 pts");
  } else if (finishMod === "hot") {
    m += 5;
    multTerms.push({ op: "+", label: "Hot", value: 5 });
    notes.push("Hot Ink +5 mult");
  } else if (finishMod === "glass") {
    m *= 2;
    multTerms.push({ op: "×", label: "Glass", value: 2 });
    notes.push("Glass ×2 mult");
  }
  const ids = s.band.map((_, i) => effective(s, i));
  const echoCount = ids.filter((id) => id === 0).length;
  if (echoCount) {
    const dp = echoCount * avgTile * 2;
    p += dp;
    chipTerms.push({ label: echoCount > 1 ? `Echo ×${echoCount}` : "Echo", value: dp });
    notes.push(`Echo Cat +${dp} pts`);
  }
  ids.forEach((id, j) => {
    if (id === 2) {
      const dm = minimalistBonus(length);
      if (dm) {
        m += dm;
        multTerms.push({ op: "+", label: "Minimalist", value: dm });
        notes.push(`Minimalist +${dm} mult`);
      }
    } else if (id === 3) {
      const extra = Math.max(0, length - 4);
      if (extra) {
        p += extra * 10;
        m += extra * 2;
        chipTerms.push({ label: "Anthem", value: extra * 10 });
        multTerms.push({ op: "+", label: "Anthem", value: extra * 2 });
        notes.push(`Anthem +${extra * 10} pts, +${extra * 2} mult`);
      }
    } else if (id === 4 && s.chain > 0) {
      const factor = 1 + s.chain * 0.5;
      m *= factor;
      multTerms.push({ op: "×", label: "Chain", value: factor });
      notes.push(`Chain ×${factor}`);
    } else if (id === 9) {
      const gain = nextPower(s.band[j]);
      m += gain;
      multTerms.push({ op: "+", label: "Pyro", value: gain });
      notes.push(`Pyro +${gain} mult`);
    } else if (id === 11 && s.shakes < 3) {
      const factor = quakeFactors[3 - s.shakes];
      m *= factor;
      multTerms.push({ op: "×", label: "Quake", value: factor });
      notes.push(`Quake ×${factor}`);
    }
  });
  const hints = [];
  if (ids.includes(1)) hints.push("Alley Cat: +1 mult per edge tile");
  if (ids.includes(5)) hints.push("Heavyweight: +30 pts & ×1.5 per QZXJKVW");
  if (ids.includes(6)) hints.push("Double-Take: +3 mult & 2× tiles on double letters");
  if (!s.claimed && ids.includes(7)) {
    const bountyCount = ids.filter((id) => id === 7).length;
    const copiedBounty = s.band.some((c, i) => c.id === 8 && effective(s, i) === 7);
    const factor = copiedBounty ? "×5.25" : bountyCount > 1 ? `×${+(3.5 ** bountyCount).toFixed(2)}` : "×3.5";
    const match = s.hunt?.length === length ? ` (matches ◎ ${length}-letter target!)` : s.hunt ? ` (◎ ${s.hunt.length} letters)` : "";
    hints.push(`Bounty Cat${copiedBounty ? " × Copycat" : ""}: ${factor}${match}`);
  }
  const estP = Math.round(p);
  const estM = Math.round(m * 100) / 100;
  const chipFormula =
    chipTerms
      .map((t, idx) => `${idx ? "+ " : ""}${t.approx ? "~" : ""}${t.value} ${t.label}`)
      .join(" ") + ` = ${estP}`;
  let multExpr = `${base.m} base`;
  let hasAdd = false;
  for (const step of multTerms.slice(1)) {
    if (step.op === "+") {
      multExpr = `${multExpr} + ${step.value} ${step.label}`;
      hasAdd = true;
    } else {
      multExpr = `${hasAdd ? `(${multExpr})` : multExpr} × ${step.value} ${step.label}`;
      hasAdd = false;
    }
  }
  const multFormula = multTerms.length > 1 ? `${multExpr} = ${estM} mult` : `${estM} mult`;
  const rawTotal = cap(p * m);
  const limit = wordLimit(s);
  return {
    ...base,
    length,
    tilePts: length * avgTile,
    estP,
    estM,
    chipTerms,
    multTerms,
    chipFormula,
    multFormula,
    capped: rawTotal > limit,
    limit,
    estTotal: Math.min(rawTotal, limit),
    baseTotal: cap(base.p * base.m),
    notes,
    hints,
  };
}
export function preview(s, path) {
  if (s.phase !== "play" || !Array.isArray(path) || path.length < 2) return;
  const pattern = pathWord(letters(s), path);
  if (pattern.length < 3 || pattern.includes("#")) return;
  if (blood) {
    // Blood chooses the spelling and final award. Keep the existing detailed
    // animation steps, cat effects and statistics in the presentation model.
    const award = blood.preview(s, path);
    if (!award) return;
    return { ...score(s, path, award.word), total: award.total };
  }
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
  const st = ensureStats(s);
  const { word, total } = r;
  s.words.push(word);
  s.count++;
  const bucket = Math.max(0, Math.min(4, word.length - 3));
  st.lengths[bucket]++;
  if (
    word.length > st.longestWord.length ||
    (word.length === st.longestWord.length && total > (st.longestWordPts || 0))
  ) {
    st.longestWord = word;
    st.longestWordPts = total;
  }
  if (!r.cancel) {
    s.chain = r.chain;
    s.score += total;
    s.total = cap(s.total + total);
    s.cash += r.cash;
    if (r.cash > 0) st.cashEarned += r.cash;
    if (total > s.best) {
      s.best = total;
      s.word = word;
      st.bestBand = s.band.map((c) => c.id);
    }
    for (const j of r.power) s.band[j].power = nextPower(s.band[j]);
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
          if (adjacent(i, j, s.size)) u.cover = false;
        });
      if (t.mod === "glass" && roll(4) === 0) {
        replace(s, i, true);
        r.steps.push({ ...r.steps.at(-1), label: "Shatter", i });
      } else if (t.mod === "mosh" || (r.pyro && i === path.at(-1))) replace(s, i);
      if (s.boss === 3 && (i === path[0] || i === path.at(-1))) s.board[i].burn = true;
    }
  }
  if (s.boss === 7) {
    for (const t of s.board) t.cover = false;
    s.board[path.at(-1)].cover = true;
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
              5,
              s.board.filter((t) => !hidden(t) && vowel(t) && !s.used.includes(t.id)).length,
            )
          : 0),
      0,
    );
    s.loot = { base, interest, spare, bonus };
    const earned = base + interest + spare + bonus;
    s.cash += earned;
    st.cashEarned += earned;
    st.interest += interest;
    st.gigsPlayed++;
    st.gigsCleared++;
    if (s.score > st.bestGig) {
      st.bestGig = s.score;
      st.bestGigCity = s.city;
      st.bestGigNum = s.gig;
    }
    if (s.gig === 3) {
      recordCity(st, s.city, true);
      recordBoss(st, s.boss, true);
    }
    s.phase = s.gig === 3 && [4, 8].includes(s.city) ? "milestone" : "shop";
    stock(s);
  } else if (s.words.length === 5) {
    st.gigsPlayed++;
    if (s.score > st.bestGig) {
      st.bestGig = s.score;
      st.bestGigCity = s.city;
      st.bestGigNum = s.gig;
    }
    recordCity(st, s.city, false);
    if (s.gig === 3) recordBoss(st, s.boss, false);
    st.finalized = true;
    s.phase = "over";
  }
  if (sweep(s)) r.swept = true;
  logAction(s, ["p", path.slice()]);
  return r;
}
function stock(s, rolls = 0) {
  const roll = series(s, "shop" + rolls);
  const unowned = bands.filter((c) => !s.band.some((b) => b.id === c.id));
  const shownCats =
    rolls > 0 && s.shop
      ? new Set(s.shop.items.filter((x) => x.type === "cat").map((x) => x.id))
      : new Set();
  const freshCats = unowned.filter((c) => !shownCats.has(c.id));
  const cats =
    freshCats.length >= 2
      ? shuffle(freshCats, roll).slice(0, 2)
      : [
          ...shuffle(freshCats, roll),
          ...shuffle(
            unowned.filter((c) => shownCats.has(c.id)),
            roll,
          ),
        ].slice(0, 2);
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
  const cost = 4 + s.shop.rolls;
  s.cash -= cost;
  ensureStats(s).cashSpent += cost;
  stock(s, s.shop.rolls + 1);
  logAction(s, ["r"]);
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
  const st = ensureStats(s);
  st.cashSpent += item.cost;
  if (type === "cat") st.hired.push(id);
  item.sold = true;
  logAction(s, pick === undefined ? ["b", i] : ["b", i, pick]);
  return true;
}
export function move(s, i, dir) {
  if (!s.band[i] || !Number.isInteger(dir) || !dir || !s.band[i + dir]) return false;
  s.band.splice(i + dir, 0, ...s.band.splice(i, 1));
  logAction(s, ["m", i, dir]);
  return true;
}
export function sell(s, i) {
  if (!s.band[i]) return false;
  const refund = Math.floor(bands[s.band.splice(i, 1)[0].id].cost / 2);
  s.cash += refund;
  ensureStats(s).cashEarned += refund;
  if (!s.band.some((c) => c.id === 7)) s.hunt = null;
  logAction(s, ["s", i]);
  return true;
}
export function next(s) {
  if (s.phase === "milestone") {
    s.phase = "shop";
    logAction(s, ["n"]);
    return true;
  }
  if (s.phase !== "shop") return false;
  if (++s.gig > 3) {
    s.gig = 1;
    s.city++;
  }
  deal(s);
  logAction(s, ["n"]);
  return true;
}
export const maxTourReplayActions = 2500;
// Deterministically replay a recorded Tour action log from its canonical seed code.
// Returns the authoritative replayed state, or null if any input or move is illegal.
export function verifyTourReplay(seedCode, log) {
  const setup = parseCode(seedCode);
  if (!setup || !Array.isArray(log) || log.length > maxTourReplayActions) return null;
  const s = run(setup.seed, setup);
  for (const entry of log) {
    if (
      !Array.isArray(entry) ||
      entry.length < 1 ||
      entry.length > 3 ||
      typeof entry[0] !== "string"
    )
      return null;
    const [op, a, b] = entry;
    if (op === "p") {
      if (
        entry.length !== 2 ||
        !Array.isArray(a) ||
        a.length < 2 ||
        a.length > s.board.length ||
        !a.every((n) => Number.isInteger(n) && n >= 0 && n < s.board.length)
      )
        return null;
      if (!play(s, a)) return null;
    } else if (op === "k") {
      if (
        entry.length !== 2 ||
        !Array.isArray(a) ||
        a.length > 4 ||
        new Set(a).size !== a.length ||
        !a.every((n) => Number.isInteger(n) && n >= 0 && n < s.board.length)
      )
        return null;
      s.pins = a.slice();
      if (!shake(s)) return null;
    } else if (op === "u") {
      if (
        entry.length !== 3 ||
        !Number.isInteger(a) ||
        !Array.isArray(b) ||
        b.length < 1 ||
        b.length > 2 ||
        !b.every((n) => Number.isInteger(n) && n >= 0 && n < s.board.length)
      )
        return null;
      if (!use(s, a, b)) return null;
    } else if (op === "d") {
      if (entry.length !== 2 || !Number.isInteger(a) || !discard(s, a)) return null;
    } else if (op === "r") {
      if (entry.length !== 1 || !reroll(s)) return null;
    } else if (op === "b") {
      if (
        (entry.length !== 2 && entry.length !== 3) ||
        !Number.isInteger(a) ||
        (b !== undefined && !Number.isInteger(b))
      )
        return null;
      if (!buy(s, a, b)) return null;
    } else if (op === "m") {
      if (entry.length !== 3 || !Number.isInteger(a) || !Number.isInteger(b) || !move(s, a, b))
        return null;
    } else if (op === "s") {
      if (entry.length !== 2 || !Number.isInteger(a) || !sell(s, a)) return null;
    } else if (op === "n") {
      if (entry.length !== 1 || !next(s)) return null;
    } else {
      return null;
    }
  }
  if (blood && !blood.agrees(seedCode, s)) return null;
  return s;
}
