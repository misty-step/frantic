#!/usr/bin/env node
// Headless Tour for agents and quick balance checks. No browser, no bot: you choose every move.
//   node scripts/tour-cli.mjs new [CODE] [--size 4|5|6] [--remix]
//   node scripts/tour-cli.mjs words 10          best playable words with exact scores
//   node scripts/tour-cli.mjs play CHEAP        or play 0,1,5,6 to trace a tile path
//   node scripts/tour-cli.mjs help              every command
// State lives in ./tour-run.json (set --file or TOUR_FILE). Pipe one command per line after "-".
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createInterface } from "node:readline";
import { paths } from "../public/rules.js";
import { parseCode, tourCode } from "../public/tour-code.js";
import {
  bands,
  bosses,
  buy,
  cities,
  cutouts,
  finishes,
  gigs,
  headliner,
  hecklerWords,
  letters,
  move,
  newSeed,
  next,
  play,
  preview,
  reroll,
  run,
  sell,
  shake,
  tier,
  use,
} from "../public/tour-engine.js";

// Every distinct playable word on the board, best path first. Repeats are excluded by preview.
export function moves(s) {
  if (s.phase !== "play") return [];
  const best = new Map();
  const seen = new Set();
  for (const [, path] of paths(letters(s))) {
    // A wild path lists every spelling. Preview already picks the best one.
    if (seen.has(String(path))) continue;
    seen.add(String(path));
    const r = preview(s, path);
    if (r && !(best.get(r.word)?.total >= r.total)) best.set(r.word, { ...r, path });
  }
  return [...best.values()].sort((a, b) => b.total - a.total || a.word.localeCompare(b.word));
}

const num = (n) => Math.round(n).toLocaleString("en-US");
const place = (city) => cities[(city - 1) % 8] + (city > 8 ? ` Encore ${city - 8}` : "");
const mark = (t) =>
  t.burn
    ? "xx"
    : t.cover
      ? "▰▰"
      : (t.mod === "wild" ? "*" : t.letter) + (finishes[t.mod]?.[2] ?? "");
const shopName = (s, item) =>
  item.type === "cat"
    ? `${bands[item.id].name} — ${bands[item.id].desc}`
    : item.type === "zine"
      ? `${tier(s, item.id).name} zine — ${item.id}${item.id === 7 ? "+" : ""}-letter words to Lv ${tier(s, item.id).level + 1}`
      : item.type === "cut"
        ? `${cutouts[item.id].name} Cutout — ${cutouts[item.id].desc}`
        : "Type Pack — pick " +
          item.choices
            .map((c, k) => `${k}:${c.letter}${c.mod ? " " + finishes[c.mod][0] : ""}`)
            .join(" / ");

export function bill(s, n = 3) {
  const from = s.city + Number(s.gig === 3 && s.phase !== "play");
  return Array.from({ length: n }, (_, k) => {
    const b = bosses[headliner(s.seed, from + k)];
    return `City ${from + k} ${place(from + k)} gig 3: ${b.name} — ${b.desc}`;
  });
}

export function view(s) {
  const out = [
    `Tour ${tourCode(s)} · ${s.size}×${s.size} ${s.remix ? "remix" : "plain"} · City ${s.city} ${place(s.city)} · Gig ${s.gig}/3 ${gigs[s.gig - 1]} · phase ${s.phase}`,
    `Score ${num(s.score)} / ${num(s.goal)} · words left ${5 - s.words.length} · shakes ${s.shakes} · cash $${s.cash} · tour total ${num(s.total)}`,
    "Band (scores left to right): " +
      (s.band
        .map((c, i) => `${i}:${bands[c.id].name}${c.id === 9 ? ` +${c.power}` : ""}`)
        .join(", ") || "none"),
    "Pocket: " +
      (s.pocket
        .map((id, k) => `${k}:${cutouts[id].name} (${cutouts[id].targets} tiles)`)
        .join(", ") || "empty"),
    "Zines: " + s.levels.map((lv, k) => `${tier(s, k + 3).name} ${lv + 1}`).join(", "),
  ];
  if (s.phase === "play") {
    if (s.boss >= 0) out.push(`Headliner now: ${bosses[s.boss].name} — ${bosses[s.boss].desc}`);
    if (s.marks.length) out.push("Claimed words: " + s.marks.join(" "));
    if (s.hunt) out.push(`Bounty: trace tile ${s.hunt.i} in a ${s.hunt.length}-letter word`);
    if (s.swept === s.words.length)
      out.push(
        "Stage crew: no word was left, so the whole board was swept and redealt. No shake spent.",
      );
    out.push(
      "Board (index:letter, + foil, × hot ink, ◇ glass, ■ lead, ↻ mosh, * wild, xx burnt, ▰▰ hidden):",
    );
    for (let r = 0; r < s.size; r++)
      out.push(
        "  " +
          s.board
            .slice(r * s.size, (r + 1) * s.size)
            .map((t, c) => `${String(r * s.size + c).padStart(2)}:${mark(t).padEnd(4)}`)
            .join(" "),
      );
    out.push("Played: " + (s.words.join(" ") || "nothing yet"));
  }
  if (s.phase === "shop" || s.phase === "milestone") {
    if (s.loot)
      out.push(
        `Payout: fee $${s.loot.base}, interest $${s.loot.interest}, unused words $${s.loot.spare}, band $${s.loot.bonus}`,
      );
    if (s.phase === "milestone")
      out.push(`Milestone after ${place(s.city)}. Use next to keep touring.`);
    out.push(`Merch Table (reroll $${4 + s.shop.rolls}):`);
    s.shop.items.forEach((item, i) =>
      out.push(`  ${i}: ${item.sold ? "SOLD " : ""}$${item.cost} ${shopName(s, item)}`),
    );
  }
  if (s.phase === "over")
    out.push(
      `Tour over in ${place(s.city)} gig ${s.gig}. Best word ${s.word || "—"} for ${num(s.best)}.`,
    );
  else out.push("Coming up:", ...bill(s).map((l) => "  " + l));
  const claims = s.phase !== "play" ? hecklerWords(s) : [];
  if (claims.length) out.push("Heckler will claim: " + claims.join(" "));
  return out.join("\n");
}

const help = `Commands (state persists between calls):
  new [CODE] [--size 4|5|6] [--remix]  replay a code (e.g. M3WJ5X-6R) or deal a random tour
  look | json                          show the state, or the raw engine JSON
  words [N]                            best N playable words with exact totals and paths
  play WORD | play i,j,k               play WORD on its highest-scoring path, or trace exact tiles
  score i,j,k                          preview a path without playing it
  shake [i,j,…]                        pin up to four tiles and shake the rest (uses one shake)
  use K i[,j]                          use pocket Cutout K on tiles i (and j)
  buy I [PICK]                         buy Merch Table item I (Type Pack needs PICK 0-2)
  reroll | sell I | move I DIR         reroll the shop, sell cat I, move cat I by DIR (e.g. -1, 2)
  next                                 leave the Merch Table or milestone for the next gig
  bill [N]                             headliners for the next N cities`;

const list = (v) => (v ?? "").split(",").filter(Boolean).map(Number);
function describe(r) {
  if (!r) return "Not a playable word. Nothing spent.";
  const beats = r.steps.filter(
    (x) => x.cat !== undefined || x.label === "Lead" || x.boss !== undefined,
  );
  return (
    `${r.word}: ${num(r.total)} pts${r.cancel ? ` (cancelled by ${r.cancel})` : ""}${r.bounty ? " · bounty hit" : ""}${r.cash ? ` · +$${r.cash}` : ""}` +
    (beats.length ? " · " + beats.map((x) => `${x.label} → ${num(x.p)}×${x.m}`).join(", ") : "")
  );
}

export function command(s, [cmd = "look", ...args]) {
  const ok = (done, text) => (done ? text : `Refused: ${cmd} ${args.join(" ")}`.trim());
  switch (cmd) {
    case "look":
      return view(s);
    case "json":
      return JSON.stringify(s);
    case "help":
      return help;
    case "bill":
      return bill(s, +args[0] || 8).join("\n");
    case "words": {
      const all = moves(s);
      if (!all.length)
        return s.phase === "play" ? "No playable word on this board." : "Not in a gig.";
      return (
        `${all.length} playable words. Need ${num(s.goal - s.score)} more.\n` +
        all
          .slice(0, +args[0] || 12)
          .map(
            (r) =>
              `${String(num(r.total)).padStart(12)}  ${r.word.padEnd(10)} ${r.path.join(",")}${r.bounty ? " ◎" : ""}${r.cancel ? " ✗" : ""}`,
          )
          .join("\n")
      );
    }
    case "score":
      return describe(preview(s, list(args[0])));
    case "play": {
      const path = /^[\d,]+$/.test(args[0] ?? "")
        ? list(args[0])
        : moves(s).find((r) => r.word === args[0]?.toUpperCase())?.path;
      const r = path && play(s, path);
      return r
        ? describe(r) + (r.quake ? " · the outer ring shifted" : "") + "\n" + view(s)
        : describe();
    }
    case "shake":
      if (s.phase === "play") s.pins = list(args[0]).slice(0, 4);
      return ok(shake(s), view(s));
    case "use":
      return ok(use(s, +args[0], list(args[1])), view(s));
    case "buy":
      return ok(buy(s, +args[0], args[1] === undefined ? undefined : +args[1]), view(s));
    case "reroll":
      return ok(reroll(s), view(s));
    case "sell":
      return ok(sell(s, +args[0]), view(s));
    case "move":
      return ok(move(s, +args[0], +args[1]), view(s));
    case "next": {
      const phase = s.phase;
      next(s);
      return ok(s.phase !== phase || phase === "shop", view(s));
    }
    default:
      return `Unknown command ${cmd}.\n${help}`;
  }
}

function start(args) {
  const code = args[0] && !args[0].startsWith("--") ? args[0].toUpperCase() : newSeed();
  const setup = parseCode(code);
  if (!setup) throw Error("Enter the full Tour code, like M3WJ5X or M3WJ5X-6R.");

  // Bare seeds also support the original setup flags. A suffix fixes both choices.
  const size = args.includes("--size") ? Number(args[args.indexOf("--size") + 1]) : setup.size;
  const remix = args.includes("--remix") || setup.remix;
  if (code !== setup.seed && (size !== setup.size || remix !== setup.remix))
    throw Error("Setup flags conflict with the Tour code.");
  return run(setup.seed, { size, remix });
}

async function main(argv) {
  let file = process.env.TOUR_FILE || "tour-run.json";
  const at = argv.indexOf("--file");
  if (at >= 0) [, file] = argv.splice(at, 2);
  const lines =
    argv[0] === "-"
      ? (await Array.fromAsync(createInterface({ input: process.stdin }))).filter((l) => l.trim())
      : [argv.join(" ")];
  let s;
  try {
    s = JSON.parse(readFileSync(file, "utf8"));
  } catch {}
  for (const line of lines) {
    const [cmd, ...args] = line.trim().split(/\s+/).filter(Boolean);
    if (lines.length > 1) console.log("> " + line);
    try {
      if (cmd === "new") console.log(view((s = start(args))));
      else if (!s) console.log(`No tour in ${file}. Start one with: new [CODE]\n${help}`);
      else console.log(command(s, [cmd, ...args]));
    } catch (e) {
      console.log("Refused: " + e.message);
    }
  }
  if (s) writeFileSync(file, JSON.stringify(s));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main(process.argv.slice(2));
