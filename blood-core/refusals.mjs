// Compile deliberately ill-typed clients in an isolated copy. An unrelated
// failure (including a broken toolchain) must never count as a rejection.
import { cpSync, mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

mkdirSync(".run", { recursive: true });
const cwd = mkdtempSync(".run/refuse-");
cpSync("package.blood", cwd + "/package.blood");
cpSync("src", cwd + "/src", { recursive: true });
writeFileSync(cwd + "/src/invalid.blood", `namespace frantic
pub fn badBoard(t: Tile) -> Board { Board { grid: .Small([t;15]) } }
pub fn badLoss(r: Receipt) -> Phase { .Lost([r;4]) }
pub fn badCancel() -> Award { .Heckled(100) }
pub fn badWin() -> Win { Win { before: .Start, word: 1, points: 0 } }
pub fn extraTurn(r: Receipt) -> Hand { .Four([r;5]) }
namespace outsider
pub fn overwrite(mut s: frantic.Tour) { s.stage = 23 }
`);
const expected = {
  badBoard: "type_mismatch", badLoss: "type_mismatch", badCancel: "unsupported_type",
  badWin: "contract_violation_static", extraTurn: "type_mismatch", overwrite: "sealed_field_write",
};
const result = spawnSync("blood", ["--json", "check"], { cwd, encoding: "utf8" });
if (result.error) throw result.error;
assert.notEqual(result.status, 0);
const { ok, diagnostics } = JSON.parse(result.stdout);
assert.equal(ok, false);
assert.equal(diagnostics.length, Object.keys(expected).length, diagnostics.join("\n"));
for (const [fn, kind] of Object.entries(expected)) {
  assert(diagnostics.some(d => d.includes("." + fn + ")") && d.includes("rejected " + kind + ":")),
    "missing rejection for " + fn + "\n" + diagnostics.join("\n"));
}
console.log("Compiler rejected all six invalid states and writes.");
