import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { run, shake } from "../public/tour-engine.js";
import {
  parseCode,
  parseTourTicketPath,
  tourCode,
  tourTicketPath,
} from "../public/tour-code.js";

test("each Tour setup has one canonical code and verified ticket paths use only 32-hex IDs", () => {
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
  }
  const id = "0123456789abcdef0123456789abcdef";
  assert.equal(tourTicketPath(id), `/tour/${id}`);
  assert.deepEqual(parseTourTicketPath(`/tour/${id}`), { id, isImage: false });
  assert.deepEqual(parseTourTicketPath(`/tour/${id}.png`), { id, isImage: true });
});

test("CLI replays every shared Tour setup and preserves the code through a shake", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "frantic-cli-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "tour.json");
  const cli = (...args) =>
    execFileSync(process.execPath, ["scripts/tour-cli.mjs", "--file", file, ...args], {
      encoding: "utf8",
    });
  const saved = () => JSON.parse(readFileSync(file, "utf8"));

  for (const suffix of ["", "-4R", "-5C", "-5R", "-6C", "-6R"]) {
    const code = "M3WJ5X" + suffix;
    const setup = parseCode(code);
    const expected = run(setup.seed, setup);
    assert.ok(cli("new", code.toLowerCase()).startsWith("Tour " + code + " · "), code);
    assert.deepEqual(saved(), JSON.parse(JSON.stringify(expected)));
    expected.pins = [0, 5];
    assert.ok(shake(expected));
    assert.ok(cli("shake", "0,5").startsWith("Tour " + code + " · "));
    assert.deepEqual(saved(), JSON.parse(JSON.stringify(expected)));
  }

  assert.match(cli("new", "M3WJ5X", "--size", "5", "--remix"), /^Tour M3WJ5X-5R /);
  const previous = saved();
  for (const args of [["M3WJ5X-4C"], ["M3WJ5X-6R", "--size", "5"], ["M3WJ5X-5C", "--remix"]]) {
    assert.match(cli("new", ...args), /^Refused:/);
    assert.deepEqual(saved(), previous);
  }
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

test("Tour ticket routes reject spoofable URL stat paths and malformed ticket IDs", () => {
  for (const tail of [
    "ABCDEF-8-999999-abcde",
    "ABCDEF-8-999999-abcde.png",
    "M8TDFV-2-123-abl-5R.png",
    "0123456789abcdef0123456789abcde", // 31 chars
    "0123456789abcdef0123456789abcdef0", // 33 chars
    "0123456789ABCDEF0123456789ABCDEF", // uppercase
    "0123456789abcdef0123456789abcdef.png.png",
    "0123456789abcdef0123456789abcdef/extra",
  ]) {
    assert.equal(parseTourTicketPath("/tour/" + tail), null);
  }
  assert.throws(() => tourTicketPath("ABCDEF-8-999999-abcde"), TypeError);
});
