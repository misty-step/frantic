// node scripts/tour-balance.mjs [seeds] [cities] [vocabulary] [band|bare|cats] [size] [plain|remix]
// A limited vocabulary, no lookahead, no Cutouts or rerolls. These are bot comparisons, not human win rates.
import {
  alphabet,
  bands,
  run,
  deal,
  letters,
  play,
  preview,
  buy,
  next,
  shake,
} from "../public/tour-engine.js";
import { solve, common } from "../public/rules.js";
import { createHash } from "node:crypto";

const [N = 50, cities = 3, breadth = 12, strategy = "band", size = 4, mode = "plain"] =
  process.argv.slice(2);
const setup = { size: +size, remix: mode === "remix" };
const seeds = Array.from({ length: +N }, (_, i) =>
  Array.from(
    createHash("sha256")
      .update("set" + i)
      .digest()
      .slice(0, 6),
    (x) => alphabet[x % 32],
  ).join(""),
);
const round = (n) => +n.toFixed(2);

function choices(s) {
  // The bot considers one letter per wild. Actual previews still resolve the best substitution.
  const board = letters(s).map((l, i) => (l === "*" ? s.board[i].letter[0] : l));
  const words = [...solve(board)].filter(([w]) => common(w));
  let rand = createHash("sha256")
    .update([s.seed, s.city, s.gig, s.shakes].join("/"))
    .digest()
    .readUInt32LE();
  for (let j = words.length - 1; j > 0; j--) {
    rand = (Math.imul(rand, 1664525) + 1013904223) >>> 0;
    const k = Math.floor((rand / 2 ** 32) * (j + 1));
    [words[j], words[k]] = [words[k], words[j]];
  }
  return words.slice(0, +breadth).map(([, path]) => path);
}
function best(s, paths) {
  let pick;
  for (const path of paths) {
    const total = preview(s, path)?.total;
    if (total > (pick?.total ?? 0)) pick = { path, total };
  }
  return pick;
}

// Hold board, zines and shake timing constant. Test each bandmate alone, plus Copycat
// beside Alley against Alley alone. A few rare tiles give Heavyweight a fair chance.
function sample(seed, ids, power = 0, frontload = false) {
  const s = run(seed, setup);
  for (const letter of ["K", "QU", "W", "V"]) s.bag.push({ letter, id: s.next++ });
  s.levels.fill(1);
  s.band = ids.map((id) => ({ id, power }));
  deal(s);
  if (frontload) while (shake(s)) {}
  s.goal = Infinity;
  while (s.phase === "play") {
    const pick = best(s, choices(s));
    if (!pick) {
      if (!shake(s)) break;
      continue;
    }
    if (s.words.length === 4) s.goal = 1;
    play(s, pick.path);
    if (s.phase === "play" && s.shakes) shake(s);
  }
  return { score: s.score, extra: s.cash - 6 - (s.loot?.base || 0) - (s.loot?.interest || 0) };
}
function compare() {
  const sum = (ids, power, frontload) => {
    let score = 0,
      extra = 0;
    for (const seed of seeds) {
      const r = sample(seed, ids, power, frontload);
      score += r.score;
      extra += r.extra;
    }
    return { score, extra };
  };
  const base = sum([]);
  const rows = bands.map(({ name, id }) => {
    const { score, extra } = sum(id === 8 ? [8, 1] : [id]);
    const reference = id === 8 ? sum([1]) : base;
    return {
      name,
      mean: round(score / N),
      factor: round(score / reference.score),
      cash: round(extra / N),
    };
  });
  const fire = sum([9], 20);
  const quake = sum([11], 0, true);
  rows.push(
    { name: "Pyro after +20", mean: round(fire.score / N), factor: round(fire.score / base.score) },
    {
      name: "Quake max",
      mean: round(quake.score / N),
      factor: round(quake.score / sum([], 0, true).score),
    },
  );
  console.table(rows);
}

function tour() {
  const totals = [];
  for (const seed of seeds) {
    const s = run(seed, setup);
    while (s.city <= cities) {
      const line = (totals[(s.city - 1) * 3 + s.gig - 1] ??= {
        plays: 0,
        wins: 0,
        ones: 0,
        words: 0,
        shakes: 0,
      });
      line.plays++;
      while (s.phase === "play") {
        const pick = best(s, choices(s));
        if (!pick || (s.shakes && pick.total < (s.goal - s.score) / (5 - s.words.length))) {
          if (!shake(s)) {
            s.phase = "over";
            break;
          }
          continue;
        }
        play(s, pick.path);
      }
      line.words += s.words.length;
      line.shakes += 3 - s.shakes;
      if (s.phase === "over") break;
      line.wins++;
      if (s.words.length === 1) line.ones++;
      if (s.city == cities && s.gig === 3) break;
      if (s.phase === "milestone") next(s);
      if (strategy !== "bare") {
        for (const id of [9, 1, 3, 11, 4, 6, 7]) {
          const j = s.shop.items.findIndex((item) => item.type === "cat" && item.id === id);
          if (j !== -1) buy(s, j);
        }
        for (const j of [2, 3]) if ([4, 5, 6].includes(s.shop.items[j].id)) buy(s, j);
        if (s.cash > 12) buy(s, 5, 2);
      }
      next(s);
    }
  }
  console.table(
    totals.map(({ plays, wins, ones, words, shakes }, i) => ({
      gig: 1 + Math.floor(i / 3) + "." + ((i % 3) + 1),
      plays,
      wins,
      ones,
      words: round(words / plays),
      shakes: round(shakes / plays),
    })),
  );
}
console.log(N, "seeds · vocabulary sample", breadth, strategy, size, mode);
if (strategy === "cats") compare();
else tour();
