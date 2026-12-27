// Feed the original JS player's logs through the shipped bridge. Check every
// resolved word/path/award, then let Blood independently replay the entire log.
import "./install.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { applyTourAction, createTourSession } from "../tour-session.js";
import { blood } from "../public/blood.js";

function command([op, a, b]) {
  switch (op) {
    case "p": return { action: "play", path: a };
    case "k": return { action: "shake", pins: a };
    case "u": return { action: "use", slot: a, targets: b };
    case "d": return { action: "discard", slot: a };
    case "m": return { action: "move", slot: a, dir: b };
    case "s": return { action: "sell", slot: a };
    case "b": return { action: "buy", index: a, pick: b };
    case "r": return { action: "reroll" };
    case "n": return { action: "next" };
    default: throw Error("Unknown action " + op);
  }
}

for (const file of process.argv.slice(2)) {
  const format = file.split("/").pop().split(".")[0];
  const suffix = format === "4C" || format === "audit" ? "" : "-" + format;
  let expected = [], tours = 0, plays = 0;
  for (const row of JSON.parse(readFileSync(file))) {
    expected.push(...row.plays);
    if (!row.actions) continue;
    const seed = row.seed + suffix;
    const s = createTourSession({ seed });
    const actual = [];
    for (const entry of row.actions) {
      const { result } = applyTourAction(s, command(entry));
      if (entry[0] === "p") actual.push([result.word, entry[1], result.total]);
    }
    assert.deepEqual(actual, expected, seed);
    assert.deepEqual(s.log, row.actions, seed);
    assert(blood.agrees(seed, s), seed);
    plays += expected.length;
    expected = [];
    tours++;
  }
  assert.equal(tours, 500);
  assert.equal(expected.length, 0);
  console.log("WASM", format, tours, "Tours,", plays, "plays matched");
}
