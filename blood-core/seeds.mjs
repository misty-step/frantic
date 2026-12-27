import {createHash} from "node:crypto";
import {alphabet} from "../public/tour-engine.js";

// Same neutral inputs as scripts/tour-audit.mjs. Neither engine sees the other's moves.
const hash = key => createHash("sha256").update(key).digest();
export const seeds = Array.from({length: 500}, (_, i) => {
  const digest = hash("set" + i);
  const seed = Array.from(digest.subarray(0, 6), x => alphabet[x % 32]).join("");
  return [seed, hash("taste" + seed).readUInt32LE(), digest.readUInt32LE()];
});
if (new URL(import.meta.url).pathname === process.argv[1])
  for (const row of seeds) console.log(row.join(" "));
