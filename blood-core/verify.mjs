// Run from blood-core with Node 24. A fresh run never consumes prior evidence.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { seeds } from "./seeds.mjs";
import { traces } from "./traces.mjs";
import baseline from "./baseline.json" with { type: "json" };

const modes = ["4C","4R","5C","5R","6C","6R"];
const node = process.execPath;
const run = (exe, args) => {
  const start = performance.now();
  const result = spawnSync(exe, args, { maxBuffer: 32 * 1024 ** 2 });
  const seconds = (performance.now() - start) / 1000;
  if (result.error) throw result.error;
  assert.equal(result.status, 0, [exe,...args,result.stderr].join(" "));
  return { ...result, seconds };
};

export function compare(key, expected, actual, lines) {
  if (!actual.equals(expected)) {
    let i = 0;
    while (actual[i] === expected[i]) i++;
    const row = expected.subarray(0,i).toString().split("\n").length;
    const line = b => b.toString().split("\n")[row-1];
    throw Error(key+" byte "+i+", line "+row+"\nNode  "+line(expected)+"\nBlood "+line(actual));
  }
  assert.equal(actual.toString().split("\n").length, lines + 1);
  const sha256 = createHash("sha256").update(actual).digest("hex");
  assert.equal(sha256, baseline[key], key + " drifted from the approved engine");
  return { bytes: actual.length, sha256 };
}

export function verify(dir, reference) {
  assert.equal(new Set(seeds.map(row => row[0])).size, 500);
  const bin = dir+"/frantic";
  const version = execFileSync("blood", ["--version"], {encoding:"utf8"}).trim();
  assert.match(version, /^blood 0\.0\.24\b/);
  execFileSync("blood", ["build","--release","-o",bin], {stdio:"inherit"});
  const result = { version, node: process.version };
  const input = (key, suffix) => {
    const file = dir+"/"+key+".in";
    writeFileSync(file, seeds.map(([s,x,y]) => [s+suffix,x,y].join(" ")+"\n").join(""));
    return file;
  };
  for (const [key, lines] of [["edges",100],["matrix",9000]]) {
    const expected = reference(key).stdout;
    const args = key === "edges" ? [key] : [key,input(key,"")];
    const actual = run(bin,args).stdout;
    result[key] = compare(key,expected,actual,lines);
    const wasm = run(node,["--import","./install.mjs",key+".mjs"]);
    compare(key,expected,wasm.stdout,lines);
    console.log("JS, native and WASM", key, lines, result[key]);
  }
  for (const key of ["audit", ...modes]) {
    const full = key === "audit";
    const suffix = full || key === "4C" ? "" : "-"+key;
    const { rows, seconds } = reference(key);
    const { text, ...stats } = traces(rows,seeds,suffix);
    const b = run(bin,[full ? "audit" : "scout",input(key,suffix)]);
    const digest = compare(key,Buffer.from(text),b.stdout,stats.gigs);
    const cleared = Array(24).fill(0);
    for (const r of rows) if (r.won) cleared[3*(r.city-1)+r.gig-1]++;
    const report = "500 Tours, "+stats.gigs+" gigs, "+stats.plays+
      " plays, 0 lockouts. Cleared by stage "+cleared.join(" ");
    assert.equal(b.stderr.toString().trim(),report);
    result[key] = { ...stats, cleared, ...digest };
    if (full && seconds != null) result.seconds = { node: seconds, blood: b.seconds };
    const file = dir+"/"+key+".json";
    writeFileSync(file, JSON.stringify(rows));
    console.log(run(node,["replays.mjs",file]).stdout.toString().trim());
    console.log(key,report);
  }
  writeFileSync(dir+"/report.json", JSON.stringify(result,null,2)+"\n");
  console.log("Exact match", result.seconds, dir);
}

if (import.meta.main) {
  mkdirSync(".run",{recursive:true});
  const dir = mkdtempSync(".run/check-");
  verify(dir, key => {
    if (key === "matrix" || key === "edges") return run(node,[key+".mjs"]);
    const file = dir+"/samples.json";
    const args = ["oracle.mjs","--seeds","500","--samples",file];
    if (key !== "audit") args.push("--scout","--size",key[0]);
    if (key.endsWith("R")) args.push("--remix");
    const { seconds } = run(node,args);
    return { rows: JSON.parse(readFileSync(file)), seconds };
  });
}
