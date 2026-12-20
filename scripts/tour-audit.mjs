#!/usr/bin/env node
// Monte Carlo Tour sweep and hard invariants. A measuring stick, not an opponent:
// a greedy player that sees every exact score, with a seeded random taste in cats.
//   node scripts/tour-audit.mjs [--seeds 500] [--cities 8] [--shakes steady|early]
//     [--vocab common|all] [--size 4] [--remix] [--json out.json]
//     [--taste 8,7]   chase those cats first (8 Copycat, 7 Bounty Cat, 11 Quake Cat, 9 Pyro Cat)
//   node scripts/tour-audit.mjs --policy greedy|synergy|burner|casual [--samples file.json]
//   node scripts/tour-audit.mjs --lab [--seeds 200]   one band at a time on identical gigs
// Exits 1 if any gig softlocks: no playable word, no shake and no Cutout that helps,
// yet the gig neither continues nor ends.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { common } from "../public/rules.js";
import {
  alphabet,
  bands,
  bosses,
  buy,
  cutouts,
  deal,
  move,
  next,
  play,
  preview,
  reroll,
  run,
  sell,
  shake,
  use,
} from "../public/tour-engine.js";
import { moves } from "./tour-cli.mjs";

const argv = process.argv.slice(2);
const opt = (name, fallback) =>
  argv.includes("--" + name) ? argv[argv.indexOf("--" + name) + 1] : fallback;
const policy = opt("policy", "audit");
const priorities = {
  greedy: [],
  synergy: [7, 8, 6, 0, 11, 5],
  burner: [11, 9, 8],
  casual: [2, 1],
  audit: opt("taste", "").split(",").filter(Boolean).map(Number),
};
if (!Object.hasOwn(priorities, policy)) throw Error("Unknown Tour policy");
const N = +opt("seeds", 500),
  CITIES = +opt("cities", 8),
  SHAKES = opt("shakes", "steady"),
  VOCAB = opt("vocab", ["greedy", "synergy"].includes(policy) ? "all" : "common"),
  setup = { size: +opt("size", 4), remix: argv.includes("--remix") };

const hash = (text) => createHash("sha256").update(text).digest();
const seeds = argv.includes("--seed")
  ? [opt("seed")]
  : Array.from({ length: N }, (_, i) =>
      Array.from(hash("set" + i).subarray(0, 6), (x) => alphabet[x % 32]).join(""),
    );
function rng(key) {
  let x = hash(key).readUInt32LE();
  return (n) => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0), Math.floor((x / 2 ** 32) * n));
}
const options = (s) => moves(s).filter((r) => VOCAB === "all" || common(r.word));
const clone = (s) => structuredClone(s);
const r2 = (n) => Math.round(n * 100) / 100;

// A Cutout rescues a dead board if any single application leaves a playable word.
function rescue(s) {
  for (let k = 0; k < s.pocket.length; k++) {
    const n = s.board.length,
      targets = cutouts[s.pocket[k]].targets;
    for (let a = 0; a < n; a++)
      for (let b = targets === 1 ? -1 : 0; b < (targets === 1 ? 0 : n); b++) {
        const path = targets === 1 ? [a] : [a, b];
        const t = clone(s);
        if (use(t, k, path) && options(t).length) return { k, path };
      }
  }
}

// Additive mult first, multipliers last, Copycat just before the strongest multiplier.
const order = [6, 2, 1, 3, 9, 0, 10, 5, 4, 11, 7];
function arrange(s) {
  const want = s.band
    .filter((c) => c.id !== 8)
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  if (s.band.some((c) => c.id === 8)) {
    const at = want.findLastIndex((c) => [7, 11, 4, 5].includes(c.id));
    want.splice(
      at < 0 ? want.length : at,
      0,
      s.band.find((c) => c.id === 8),
    );
  }
  for (let i = 0; i < want.length; i++) {
    const j = s.band.indexOf(want[i]);
    if (j !== i) move(s, j, i - j);
  }
}

function shop(s, taste, lengths) {
  const rank = (id) => taste.indexOf(id);
  const reserve = s.city <= 2 ? 0 : 10;
  for (let pass = 0; pass < 3; pass++) {
    s.shop.items.forEach((item, i) => {
      if (item.sold || item.type !== "cat") return;
      const worst = s.band.reduce((w, c, j) => (rank(c.id) > rank(s.band[w].id) ? j : w), 0);
      if (s.band.length >= 5 && rank(item.id) < rank(s.band[worst].id)) sell(s, worst);
      buy(s, i);
    });
    const favorite = lengths.indexOf(Math.max(...lengths));
    s.shop.items.forEach((item, i) => {
      if (
        item.type === "zine" &&
        !item.sold &&
        s.cash - 3 >= reserve &&
        Math.abs(item.id - 3 - favorite) <= 1
      )
        buy(s, i);
      if (item.type === "cut" && !item.sold && !s.pocket.length && s.cash - item.cost >= reserve)
        buy(s, i);
      if (item.type === "pack" && !item.sold && s.cash - 4 >= reserve + 8) {
        const glass = item.choices.findIndex((t) => t.mod === "glass");
        buy(s, i, policy === "synergy" && glass >= 0 ? glass : 0);
      }
    });
    const wanted =
      s.band.length < 5 || taste.slice(0, 2).some((id) => !s.band.some((c) => c.id === id));
    if (policy === "casual" || !wanted || s.cash - (4 + s.shop.rolls) < reserve + 6 || !reroll(s))
      break;
  }
  arrange(s);
}

const softlocks = [],
  dry = { shake: 0, cutout: 0 },
  gigLog = [],
  runs = [];
function gig(s, line) {
  while (s.phase === "play") {
    // Spend all three even if the opening board is excellent. No pins or take-backs.
    if (policy === "burner" && s.shakes && shake(s)) continue;
    const list = options(s);
    if (!list.length) {
      if (s.shakes && shake(s)) {
        dry.shake++;
        continue;
      }
      const fix = rescue(s);
      if (fix) {
        use(s, fix.k, fix.path);
        dry.cutout++;
        continue;
      }
      // Only the full lexicon proves nothing is playable. A common-word miss isn't a softlock.
      if (VOCAB !== "all") list.push(...moves(s));
    }
    if (!list.length) {
      softlocks.push({
        seed: s.seed,
        city: s.city,
        gig: s.gig,
        headliner: bosses[s.boss]?.name ?? "none",
        words: s.words.length,
        live: s.board.filter((t) => !t.burn && !t.cover).length,
        band: s.band.map((c) => bands[c.id].name),
      });
      line.softlock = true;
      s.phase = "over";
      break;
    }
    const need = s.goal - s.score,
      left = 5 - s.words.length;
    let best = list[0];
    if (policy === "synergy") {
      // Cash a high-value mark before it can move; keep searching if behind pace.
      const bounty = list.find((r) => r.bounty);
      if (bounty && bounty.total >= best.total / 2) best = bounty;
    } else if (policy === "casual") {
      // Try short familiar words first, stretching to longer spellings if behind pace.
      const short = list.filter((r) => r.word.length <= 5 && r.total);
      if (short.length && (s.words.length < 2 || short[0].total >= need / left)) best = short[0];
    }
    const early = SHAKES === "early" && s.shakes && !s.words.length;
    if (
      policy !== "casual" &&
      best.total < need &&
      s.shakes &&
      (early || best.total < need / left)
    ) {
      if (s.hunt) s.pins = [s.hunt.i];
      if (shake(s)) continue;
    }
    line.top = Math.max(line.top ?? 0, best.total);
    if (line.pair && best.bounty) {
      // Marginal power on this identical board, word and path vs Bounty alone.
      const solo = preview({ ...s, band: s.band.filter((cat) => cat.id !== 8) }, best.path);
      line.hit = best.total;
      line.lift = best.total / solo.total;
    }
    const result = play(s, best.path);
    if (!result || result.total !== best.total)
      throw Error("Preview disagrees with play: " + s.seed);
    if (result.swept) line.rescues++;
  }
  // An engine ending a dead gig before turn five is not a successful rescue.
  if (!line.softlock && s.phase === "over" && s.words.length < 5) {
    line.softlock = true;
    softlocks.push({ seed: s.seed, city: s.city, gig: s.gig, words: s.words.length });
  }
}

// Controlled power: the same five-word gig with one band at a time, every word scored exactly.
// The bag gains K, QU, W, V and a glass tile so Heavyweight and finishes get a fair look.
function lab() {
  const sample = (seed, ids, power = 0, quakes = 0) => {
    const s = run(seed, setup);
    for (const letter of ["K", "QU", "W", "V"]) s.bag.push({ letter, id: s.next++ });
    s.bag.push({ letter: "E", mod: "glass", id: s.next++ });
    Object.assign(s, { city: 5, gig: 1 });
    s.levels.fill(2);
    s.band = ids.map((id) => ({ id, power }));
    deal(s);
    s.goal = Infinity;
    for (let k = 0; k < quakes; k++) shake(s);
    let bounty = 0;
    while (s.phase === "play" && s.words.length < 5) {
      const best = options(s)[0];
      if (!best) break;
      if (best.bounty) bounty++;
      play(s, best.path);
    }
    return { score: s.score, bounty };
  };
  const mean = (ids, power, quakes) => {
    let score = 0,
      bounty = 0;
    for (const seed of seeds) {
      const r = sample(seed, ids, power, quakes);
      score += r.score;
      bounty += r.bounty;
    }
    return { score: score / seeds.length, bounty: bounty / seeds.length };
  };
  const bare = mean([]).score;
  const rows = bands.map(({ name, id }) => {
    const r = mean(id === 8 ? [8, 1] : [id]);
    const base = id === 8 ? mean([1]).score : bare;
    return {
      band: id === 8 ? "Copycat → Alley Cat (vs Alley)" : name,
      mean: Math.round(r.score),
      factor: r2(r.score / base),
      cost: bands[id].cost,
    };
  });
  const combos = [
    ["Pyro Cat at +8", [9], 8, 0, [9], 0, 0],
    ["Quake Cat, 3 shakes", [11], 0, 3, [], 0, 3],
    ["Copycat → Bounty Cat (vs Bounty)", [8, 7], 0, 0, [7], 0, 0],
    ["Copycat → Double-Take (vs Double-Take)", [8, 6], 0, 0, [6], 0, 0],
    ["Bounty Cat (vs none)", [7], 0, 0, [], 0, 0],
    ["Anthem → Copycat → Bounty (vs Anthem)", [3, 8, 7], 0, 0, [3], 0, 0],
  ].map(([band, ids, power, quakes, ref, refPower, refQuakes]) => {
    const r = mean(ids, power, quakes);
    return {
      band,
      mean: Math.round(r.score),
      factor: r2(r.score / mean(ref, refPower, refQuakes).score),
      bounty: r2(r.bounty),
    };
  });
  console.log(`${seeds.length} City 5 opening gigs, five words each, every zine at Lv 3`);
  console.table(rows);
  console.table(combos);
  if (argv.includes("--json"))
    writeFileSync(opt("json"), JSON.stringify({ bare: Math.round(bare), rows, combos }, null, 1));
}
if (argv.includes("--lab")) {
  lab();
  process.exit(0);
}

for (const seed of seeds) {
  const s = run(seed, setup);
  const roll = rng("taste" + seed);
  const taste = [...bands.keys()];
  for (let i = taste.length - 1; i > 0; i--) {
    const j = roll(i + 1);
    [taste[i], taste[j]] = [taste[j], taste[i]];
  }
  // --taste 8,7 chases a build: those cats first, in that order, then the seeded taste.
  const chase = priorities[policy];
  taste.sort((a, b) => (chase.indexOf(a) + 1 || 99) - (chase.indexOf(b) + 1 || 99));
  const lengths = [0, 0, 0, 0, 0],
    owned = new Set(),
    r = { seed, taste, cleared: 0, total: 0, maxCash: 0, peak: 0, peakBand: [], owned: [] };
  while (s.city <= CITIES) {
    const line = {
      seed,
      city: s.city,
      gig: s.gig,
      boss: s.boss,
      goal: s.goal,
      band: s.band.map((c) => c.id),
      offered: [],
      pair: s.band.some((cat, i) => cat.id === 8 && s.band[i + 1]?.id === 7),
      rescues: 0,
    };
    gig(s, line);
    for (const w of s.words) lengths[Math.min(7, w.length) - 3]++;
    Object.assign(line, {
      score: s.score,
      ratio: s.score / s.goal,
      won: s.phase !== "over",
      swept: s.swept >= 0,
      shakes: 3 - s.shakes,
      words: s.words.length,
    });
    gigLog.push(line);
    if (line.ratio > r.peak)
      Object.assign(r, { peak: line.ratio, peakBand: line.band, peakAt: `${s.city}.${s.gig}` });
    if (!line.won) break;
    r.cleared++;
    if (s.city === CITIES && s.gig === 3) break;
    if (s.phase === "milestone") next(s);
    line.offered = s.shop.items.filter((i) => i.type === "cat").map((i) => i.id);
    shop(s, taste, lengths);
    for (const c of s.band) owned.add(c.id);
    r.maxCash = Math.max(r.maxCash, s.cash);
    next(s);
  }
  Object.assign(r, {
    total: s.total,
    best: s.best,
    word: s.word,
    band: s.band.map((c) => c.id),
    owned: [...owned],
  });
  runs.push(r);
}

if (argv.includes("--samples")) {
  writeFileSync(opt("samples"), JSON.stringify(gigLog));
  if (softlocks.length) console.error("Stranded gig:", softlocks[0]);
  process.exit(softlocks.length ? 1 : 0);
}

// Reporting
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : 0);
const quantile = (xs, q) => {
  const a = [...xs].sort((x, y) => x - y);
  return a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : 0;
};
const finalGig = CITIES * 3;
const won = (r) => r.cleared >= finalGig;

const curve = [];
for (let c = 1; c <= CITIES; c++)
  for (let g = 1; g <= 3; g++) {
    const at = gigLog.filter((l) => l.city === c && l.gig === g);
    const ratios = at.map((l) => l.ratio);
    curve.push({
      gig: `${c}.${g}`,
      goal: at[0]?.goal ?? 0,
      plays: at.length,
      clear: pct(at.filter((l) => l.won).length, at.length),
      median: r2(quantile(ratios, 0.5)),
      p90: r2(quantile(ratios, 0.9)),
      max: r2(Math.max(0, ...ratios)),
      words: r2(at.reduce((n, l) => n + l.words, 0) / (at.length || 1)),
      shakes: r2(at.reduce((n, l) => n + l.shakes, 0) / (at.length || 1)),
      bestWord: r2(Math.max(0, ...at.map((l) => (l.top ?? 0) / l.goal))),
    });
  }

// Score distribution of a set of gigs: final score over target, and the best single word over target.
function spread(ls) {
  const ratios = ls.map((l) => l.ratio),
    words = ls.map((l) => (l.top ?? 0) / l.goal);
  return {
    gigs: ls.length,
    clear: pct(ls.filter((l) => l.won).length, ls.length),
    median: r2(quantile(ratios, 0.5)),
    p90: r2(quantile(ratios, 0.9)),
    max: r2(Math.max(0, ...ratios)),
    wordP90: r2(quantile(words, 0.9)),
    oneWord: pct(ls.filter((l) => l.won && l.words === 1).length, ls.length),
    spikes: ls.filter((l) => l.ratio >= 5).length,
  };
}
const offeredIn = (id) =>
  runs.filter((r) => gigLog.some((l) => l.seed === r.seed && l.offered.includes(id)));
const cats = bands.map(({ name, id }) => {
  const owners = runs.filter((r) => r.owned.includes(id));
  return {
    cat: name,
    offered: gigLog.filter((l) => l.offered.includes(id)).length,
    pick: pct(owners.length, offeredIn(id).length),
    runs: owners.length,
    win: pct(owners.filter(won).length, owners.length),
    ...spread(gigLog.filter((l) => l.band.includes(id) && l.city >= 3)),
  };
});

// Every pair that shared a band from City 3 on, and Copycat copying each cat beside it.
const adjacentLeft = (band, a, b) => band.some((id, i) => id === a && band[i + 1] === b);
const pairs = [];
for (let a = 0; a < bands.length; a++)
  for (let b = a + 1; b < bands.length; b++) {
    const ls = gigLog.filter((l) => l.band.includes(a) && l.band.includes(b) && l.city >= 3);
    if (ls.length >= 15) pairs.push({ pair: `${bands[a].name} × ${bands[b].name}`, ...spread(ls) });
  }
pairs.sort((x, y) => y.wordP90 - x.wordP90);
const copies = bands
  .filter((b) => b.id !== 8)
  .map((b) => ({
    copies: b.name,
    ...spread(gigLog.filter((l) => adjacentLeft(l.band, 8, b.id) && l.city >= 3)),
  }))
  .filter((r) => r.gigs >= 15)
  .sort((x, y) => y.wordP90 - x.wordP90);
const copyBounty = gigLog.filter((l) => adjacentLeft(l.band, 8, 7) && l.city >= 3);
const spikes = gigLog.filter((l) => l.ratio >= 5);
const scorched = gigLog.filter((l) => l.boss === 3);
const byBoss = bosses.map((b) => {
  const ls = gigLog.filter((l) => l.boss === b.id);
  return {
    headliner: b.name,
    gigs: ls.length,
    clear: pct(ls.filter((l) => l.won).length, ls.length),
    median: r2(
      quantile(
        ls.map((l) => l.ratio),
        0.5,
      ),
    ),
    softlocks: ls.filter((l) => l.softlock).length,
  };
});

const report = {
  setup: {
    seeds: seeds.length,
    cities: CITIES,
    policy,
    shakes: policy === "burner" ? "burn all" : policy === "casual" ? "dry only" : SHAKES,
    vocab: VOCAB,
    taste: priorities[policy].join(",") || "seeded",
    ...setup,
  },
  runs: {
    wins: pct(runs.filter(won).length, runs.length),
    medianCitiesCleared: r2(
      quantile(
        runs.map((r) => r.cleared / 3),
        0.5,
      ),
    ),
    medianTotal: quantile(
      runs.map((r) => r.total),
      0.5,
    ),
    maxTotal: Math.max(...runs.map((r) => r.total)),
    medianMaxCash: quantile(
      runs.map((r) => r.maxCash),
      0.5,
    ),
    p90MaxCash: quantile(
      runs.map((r) => r.maxCash),
      0.9,
    ),
    oneWordGigs: pct(gigLog.filter((l) => l.won && l.words === 1).length, gigLog.length),
  },
  invariants: {
    softlocks: softlocks.length,
    scorchedGigs: scorched.length,
    scorchedSoftlocks: scorched.filter((l) => l.softlock).length,
    dryBoardsShaken: dry.shake,
    dryBoardsCutout: dry.cutout,
    crewSweeps: gigLog.filter((l) => l.swept).length,
    scorchedSweeps: scorched.filter((l) => l.swept).length,
  },
  curve,
  headliners: byBoss,
  cats,
  pairs,
  copies,
  copycatBounty: spread(copyBounty),
  spikes: {
    count: spikes.length,
    share: pct(spikes.length, gigLog.length),
    topCats: bands
      .map((b) => ({ cat: b.name, n: spikes.filter((l) => l.band.includes(b.id)).length }))
      .sort((x, y) => y.n - x.n)
      .slice(0, 5),
  },
  softlockExamples: softlocks.slice(0, 8),
};
if (argv.includes("--json")) writeFileSync(opt("json"), JSON.stringify(report, null, 1));
console.log(
  JSON.stringify(report.setup),
  JSON.stringify(report.runs),
  JSON.stringify(report.invariants),
);
console.table(report.curve);
console.table(report.headliners);
console.table(report.cats);
console.table(report.pairs);
console.table(report.copies);
console.log("Spikes (gigs at 5× target or more)", JSON.stringify(report.spikes));
if (softlocks.length) console.table(report.softlockExamples);
process.exitCode = softlocks.length ? 1 : 0;
