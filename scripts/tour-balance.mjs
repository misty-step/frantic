// Reproducible solo playtests. Each player sees only part of the familiar dictionary.
// No peeking at future boards, wildcards, cutouts, cash bonuses or rerolls.
import { run, letters, play, preview, buy, next, shake } from "../public/tour-engine.js";
import { solve, common } from "../public/rules.js";
import { createHash } from "node:crypto";
const [N = 50, cities = 3, breadth = 12, strategy = "band"] = process.argv.slice(2);
const totals = [];
for (let i = 0; i < N; i++) {
  const seed = Array.from(
    createHash("sha256")
      .update("set" + i)
      .digest()
      .slice(0, 6),
    (x) => "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"[x % 32],
  ).join("");
  const s = run(seed);
  let rand = i + 1;
  function roll(n) {
    rand = (Math.imul(rand, 1664525) + 1013904223) >>> 0;
    return rand % n;
  }
  while (s.city <= cities) {
    const line = (totals[(s.city - 1) * 3 + s.gig - 1] ??= {
      plays: 0,
      wins: 0,
      ones: 0,
      words: 0,
      shakes: 0,
    });
    line.plays++;
    let known;
    while (s.phase === "play") {
      if (!known || s.boss === 2 || s.boss === 1) {
        const all = [...solve(letters(s))].filter(([w]) => common(w));
        for (let j = all.length - 1; j > 0; j--) {
          const k = roll(j + 1);
          [all[j], all[k]] = [all[k], all[j]];
        }
        known = all.slice(0, +breadth);
      }
      const choices = known
        .map(([, path]) => ({ path, r: preview(s, path) }))
        .filter((x) => x.r)
        .sort((a, b) => b.r.total - a.r.total);
      const best = choices[0];
      if (
        !best?.r.total ||
        (s.shakes && best.r.total < (s.goal - s.score) / (5 - s.words.length))
      ) {
        if (!shake(s)) {
          s.phase = "over";
          break;
        }
        known = null;
        continue;
      }
      play(s, best.path);
    }
    line.words += s.words.length;
    line.shakes += 3 - s.shakes;
    if (s.phase === "over") break;
    line.wins++;
    if (s.words.length === 1) line.ones++;
    if (s.city == cities && s.gig === 3) break;
    if (s.phase === "milestone") next(s);
    if (strategy !== "bare") {
      const order = [9, 1, 3, 11, 4, 6, 8, 7, 0, 10, 5, 2];
      for (const { j, item } of s.shop.items
        .map((item, j) => ({ item, j }))
        .filter((x) => x.item.type === "cat")
        .sort((a, b) => order.indexOf(a.item.id) - order.indexOf(b.item.id))) {
        if (item.id !== 2 && item.id !== 5 && item.id !== 10 && item.id !== 8) buy(s, j);
      }
      for (const j of [2, 3]) if ([4, 5, 6].includes(s.shop.items[j].id)) buy(s, j);
      if (s.cash > 12) buy(s, 5, 2);
    }
    next(s);
  }
}
console.log(N, "seeds · vocabulary sample", breadth, strategy);
console.table(
  totals.map(({ plays, wins, ones, words, shakes }, i) => ({
    gig: 1 + Math.floor(i / 3) + "." + ((i % 3) + 1),
    plays,
    wins,
    ones,
    words: +(words / plays).toFixed(1),
    shakes: +(shakes / plays).toFixed(1),
  })),
);
