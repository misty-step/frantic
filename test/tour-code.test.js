import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCode, parseTourPath, tourCode, tourPath } from "../public/tour-code.js";

test("each Tour setup has one code and a poster that replays it", () => {
  const stats = { city: 2, best: 123, band: [{ id: 0 }, { id: 1 }, { id: 11 }] };
  for (const [size, remix, suffix] of [
    [4, false, ""],
    [4, true, "-4R"],
    [5, false, "-5C"],
    [5, true, "-5R"],
    [6, false, "-6C"],
    [6, true, "-6R"],
  ]) {
    const setup = { seed: "M8TDFV", size, remix };
    const code = "M8TDFV" + suffix;
    assert.equal(tourCode(setup), code);
    assert.deepEqual(parseCode(code), setup);
    const path = tourPath({ ...setup, ...stats, word: "SECRET", token: "private" });
    assert.equal(path, "/tour/M8TDFV-2-123-abl" + suffix);
    assert.deepEqual(parseTourPath(path), { ...setup, ...stats, isImage: false });
    assert.deepEqual(parseTourPath(path + ".png"), { ...setup, ...stats, isImage: true });
  }
});

test("legacy Tour saves and links default to plain 4×4, including an empty band", () => {
  const run = { seed: "ABCDEF", city: 1, best: 0, band: [] };
  assert.equal(tourCode(run), run.seed);
  assert.equal(tourPath(run), "/tour/ABCDEF-1-0-x");
  assert.deepEqual(parseTourPath(tourPath(run)), {
    ...run,
    size: 4,
    remix: false,
    isImage: false,
  });
});

test("Tour codes reject ambiguous characters, unsupported setups and noncanonical forms", () => {
  for (const code of [
    null,
    234567,
    ["ABCDEF"],
    "ABCDE",
    "abcdef",
    "AB1DEF",
    "AB0DEF",
    "ABIDEF",
    "ABODEF",
    "ABCDEF ",
    "ABCDEF\n",
    "ABCDEF-4C",
    "ABCDEF-5",
    "ABCDEF-5r",
    "ABCDEF-7R",
    "ABCDEF-5R-6C",
  ])
    assert.equal(parseCode(code), null);
  for (const invalid of [{ size: 9 }, { size: "5" }, { remix: 1 }, { seed: "ABCDEF-5C" }])
    assert.throws(() => tourCode({ seed: "ABCDEF", ...invalid }), TypeError);
});

test("Tour posters reject invalid codes, scores, cities and band lineups", () => {
  for (const tail of [
    "ABIDEF-1-12-a",
    "ABCDEF-1-12-a-7R",
    "ABCDEF-1-12-a-4C",
    "ABCDEF-1-12-a-5R.png.png",
    "ABCDEF-0-12-a",
    "ABCDEF-1-01-a",
    "ABCDEF-1-1000000000000-a",
    "ABCDEF-1-12-m",
    "ABCDEF-1-12-abcdef",
    "ABCDEF-1-12-xa",
    "ABCDEF-1-12-a-5R/extra",
  ])
    assert.equal(parseTourPath("/tour/" + tail), null);
});
