import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import "../blood-core/install.mjs";
import { blood, bloodPath } from "../public/blood.js";
import { makeBoard } from "../public/rules.js";
import { run, play, verifyTourReplay } from "../public/tour-engine.js";
import { parseCode } from "../public/tour-code.js";
import { openapiSpec } from "../openapi.js";

test("the Worker and browser use the same content-addressed Blood module", () => {
  const wasm = readFileSync("public" + bloodPath);
  const digest = createHash("sha256").update(wasm).digest("hex").slice(0, 12);
  assert.equal(bloodPath, "/frantic-" + digest + ".wasm");
  assert(readFileSync("worker.js", "utf8").includes('from "./public' + bloodPath + '"'));
  assert(readFileSync("public/index.html", "utf8").includes('href="' + bloodPath + '" as="fetch"'));
  assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(wasm)), []);
  const { version } = JSON.parse(readFileSync("package.json"));
  assert.match(version, /^0\.\d+\.\d+$/);
  assert.equal(openapiSpec().info.version, version);
});

test("Blood deals match the JS solver and leave the exact RNG position for Golden and Bounty", () => {
  for (const size of [4, 5, 6]) for (const min of [3, 4, 5, 6]) {
    for (const seed of [0, 1, 20261227, 0xffffffff]) {
      let state = seed;
      const board = makeBoard(size, min, () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 2 ** 32;
      });
      assert.deepEqual(blood.round(size, min, seed), { board, state });
    }
  }
});

test("six shared Tour deals resolve the original gestures and independently verify the receipts", () => {
  for (const [suffix, path, word, total] of [
    ["", [8, 9, 4, 5, 10, 7, 11], "EPSILON", 696],
    ["-4R", [8, 9, 4, 5, 10, 7, 11], "EPSILON", 1441],
    ["-5C", [0, 5, 1, 2, 8, 3, 9], "MULLETS", 696],
    ["-5R", [0, 5, 1, 2, 8, 3, 9], "MALLETS", 696],
    ["-6C", [6, 1, 7, 13, 20, 27, 22], "IAMBICS", 732],
    ["-6R", [6, 1, 7, 13, 20, 27, 22], "IAMBICS", 1342],
  ]) {
    const code = "SXYVNV" + suffix;
    const s = run("SXYVNV", parseCode(code));
    assert.deepEqual(blood.preview(s, path), { word, total });
    assert.equal(play(s, path).total, total);
    assert.deepEqual(verifyTourReplay(code, s.log), s);
    assert(!blood.agrees(code, { ...s, total: total + 1 }));
    assert(!blood.agrees(code, { ...s, log: [["p", [0, 0]]] }));
  }
});
