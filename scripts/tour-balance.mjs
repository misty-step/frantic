#!/usr/bin/env node
// Run all four bots. Add --compare to replay the same seeds against the previous release.
// Usage: node scripts/tour-balance.mjs --compare > docs/balance-report.md
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { cities } from "../public/tour-meta.js";

const compare = process.argv.includes("--compare");
const count = 250;
const policies = ["greedy", "synergy", "burner", "casual"];
const temp = mkdtempSync(join(tmpdir(), "frantic-"));
const run = promisify(execFile);

// Use identical scripts with the actual old engine, lexicon, and rules. No alternate
// scoring path in the product and no dependency on git for the current-build gate.
function previous() {
  const dir = join(temp, "scripts");
  mkdirSync(dir);
  mkdirSync(join(temp, "public"));
  for (const name of ["tour-audit.mjs", "tour-cli.mjs"])
    cpSync(join(import.meta.dirname, name), join(dir, name));
  for (const name of ["tour-engine", "tour-meta", "tour-code", "rules", "words"]) {
    const file = "public/" + name + ".js";
    writeFileSync(
      join(temp, file),
      execFileSync("git", ["show", "v1.5.0:" + file], {
        cwd: import.meta.dirname,
        maxBuffer: 8 * 1024 ** 2,
      }),
    );
  }
  writeFileSync(join(temp, "package.json"), '{"type":"module"}');
  return dir;
}

async function sweep(dir, version) {
  return Promise.all(
    policies.map(async (policy) => {
      const file = join(temp, version + "-" + policy + ".json");
      await run(process.execPath, [
        join(dir, "tour-audit.mjs"),
        "--seeds",
        String(count),
        "--policy",
        policy,
        "--samples",
        file,
      ]);
      const gigs = JSON.parse(readFileSync(file, "utf8"));
      return { policy, version, gigs };
    }),
  );
}

const pct = (n, d) => (d ? ((100 * n) / d).toFixed(1) + "%" : "—");
const clear = (rows) => pct(rows.filter((g) => g.won).length, rows.length);
function quantile(values, q) {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * q) - 1];
}
function check({ policy, gigs }) {
  assert.equal(new Set(gigs.map((g) => g.seed)).size, count);
  assert(!gigs.some((g) => g.softlock), "Stranded gig");
  const hits = gigs.filter((g) => g.hit);
  if (policy === "synergy") assert(hits.length >= count, "Did not stress copied bounties");
  if (policy === "burner") {
    assert(
      gigs.every((g) => g.shakes === 3),
      "Burner saved a shake",
    );
    assert(
      gigs.some((g) => g.boss === 3 && g.band.includes(11)),
      "No Quake Cat × Scorched Earth",
    );
  }
  for (const g of gigs) {
    assert(Number.isSafeInteger(g.top) && g.top <= Math.max(10000, 4 * g.goal), g.seed);
    if (g.hit) assert(g.lift <= 1.51, "Extra copied bounty multiplier: " + g.seed);
  }
  // Absolute tail budgets as well as a per-gig limit; the target curve can change.
  assert(
    quantile(
      hits.map((g) => g.hit),
      0.95,
    ) <= 150000,
    policy + " p95",
  );
  assert(
    quantile(
      hits.map((g) => g.hit),
      0.99,
    ) <= 250000,
    policy + " p99",
  );
}

function report(samples) {
  const table = (labels) => {
    console.log("\n| " + labels.join(" | ") + " |");
    console.log("|" + "---|".repeat(labels.length));
  };
  const row = (...cells) => console.log("| " + cells.join(" | ") + " |");
  console.log("# Tour balance: copied bounties and burnt boards");
  const peak = samples
    .filter((s) => s.policy === "synergy")
    .map(({ gigs }) => Math.max(...gigs.map((g) => g.hit || 0)).toLocaleString("en-US"));
  const earth = samples
    .filter((s) => s.version === "After")
    .flatMap((s) => s.gigs.filter((g) => g.boss === 3));
  console.log(`
**Synergy bot’s peak copied bounty: ${peak.join(" → ")} points.** No stranded boards in ${earth.length} Scorched Earth gigs under the new rules. Copycat still boosts the marked play, but now adds ×1.5 instead of another ×3.5. Scorched Earth now also redeals boards with only obscure words, even with no shakes left.

Each bot plays ${count} plain 4×4 Tours from Seattle through Brooklyn, using the same seeds and real shop, deals and scoring${compare ? " before (v1.5.0) and after" : ""}. Reproduce with \`node scripts/tour-balance.mjs${compare ? " --compare" : ""}\`. These are stress tests, not predictions of human win rates.

- **Greedy:** best immediate score across the dictionary; shake when behind pace.
- **Synergy:** hunt Bounty Cat with Copycat on its left, repeated tiles and Glass. Take a marked word worth at least half the best available score.
- **Burner:** seek Quake Cat and Pyro Cat. Spend all three shakes before the first play, even against Scorched Earth.
- **Casual:** favor familiar words of five letters or fewer, stretch if behind after two plays, and skip shop rerolls.

## Survival and Scorched Earth

A win clears all 24 gigs. A lock means no legal word, shake or helpful Cutout, or a forced loss before turn five. Sweeps count free redeals after a play. Quake tests count Scorched Earth encounters with Quake Cat and all shakes spent.`);
  table([
    "Bot",
    "Rules",
    "Tour win",
    "Locks / Scorched Earth gigs",
    "Sweeps",
    "Quake tests",
    "Best word",
  ]);
  for (const { policy, version, gigs } of samples) {
    const earth = gigs.filter((g) => g.boss === 3);
    const wins = gigs.filter((g) => g.city === 8 && g.gig === 3 && g.won);
    row(
      policy,
      version,
      pct(wins.length, count),
      earth.filter((g) => g.softlock).length + "/" + earth.length,
      earth.reduce((n, g) => n + g.rescues, 0),
      earth.filter((g) => g.band.includes(11) && g.shakes === 3).length,
      Math.max(...gigs.map((g) => g.top)),
    );
  }

  console.log(`
## Does copying Bounty Cat dominate?

A copied bounty requires Copycat immediately left of Bounty Cat. Clear rates compare gigs with the active pair against all other gigs from Oakland on. Purchases depend on survival, so this is not a controlled comparison. For each marked hit across **all** cities, lift compares that exact play with Copycat removed. The p95 and p99 columns give the scores at or below which 95% and 99% of those hits fell.`);
  table(["Bot", "Rules", "Pair / other clear", "Hits", "Median lift", "p95", "p99", "Max"]);
  for (const { policy, version, gigs } of samples) {
    const late = gigs.filter((g) => g.city >= 3);
    const hits = gigs.filter((g) => g.hit);
    const points = hits.map((g) => g.hit);
    row(
      policy,
      version,
      clear(late.filter((g) => g.pair)) + " / " + clear(late.filter((g) => !g.pair)),
      hits.length,
      quantile(
        hits.map((g) => g.lift),
        0.5,
      ).toFixed(2) + "×",
      quantile(points, 0.95),
      quantile(points, 0.99),
      Math.max(...points),
    );
  }

  console.log(`
## Survival and city scores

Survival is the share of all starts that cleared the city. Points sum that city’s gigs only, including failed attempts, among players who reached it. Percentiles use nearest rank. A dash means nobody reached that city.`);
  table([
    "Bot",
    "City",
    ...[...new Set(samples.map((s) => s.version))].map(
      (v) => v + ": survival · median / p95 / p99",
    ),
  ]);
  for (const policy of policies) {
    for (const [i, city] of cities.entries()) {
      const cells = samples
        .filter((s) => s.policy === policy)
        .map(({ gigs }) => {
          const at = gigs.filter((g) => g.city === i + 1);
          const scores = new Map();
          for (const g of at) scores.set(g.seed, (scores.get(g.seed) ?? 0) + g.score);
          const survival = pct(at.filter((g) => g.gig === 3 && g.won).length, count);
          return scores.size
            ? survival +
                " · " +
                [0.5, 0.95, 0.99].map((q) => quantile([...scores.values()], q)).join(" / ")
            : "—";
        });
      row(policy, city, ...cells);
    }
  }
}

try {
  const before = compare ? await sweep(previous(), "Before") : [];
  const after = await sweep(import.meta.dirname, "After");
  after.forEach(check);
  report(after.flatMap((s, i) => (compare ? [before[i], s] : [s])));
} finally {
  rmSync(temp, { recursive: true, force: true });
}
