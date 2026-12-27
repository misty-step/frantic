# Frantic in Blood 0.0.24

Open [the verification brief](verification.html) offline. This package is an experiment.
Nothing in the game imports it. Its one data dependency is the existing
`../public/words.js` dictionary, read as sorted ESDB buckets without executing JS.

## Reproduce

Use Node 24 and the public Linux x86-64 release on a machine with Clang.
Run these commands **in blood-core**. The release includes the standard library.
Keep the archive contents together.

```sh
mkdir -p .run/tool
curl -fLsS https://github.com/anomalyco/blood/releases/download/v0.0.24/blood-0.0.24-linux-x86_64.tar.gz -o .run/blood.tgz
echo 'e17a873659d8efbc8b772a50fdfda5d4caa34918f03d69b7bbc519028aceda94  .run/blood.tgz' | sha256sum -c -
tar xzf .run/blood.tgz -C .run/tool
export PATH="$PWD/.run/tool:$PATH"
blood --version
blood check && blood lint && blood test && node refusals.mjs
node verify.mjs
(cd .. && npm ci && npm test)
```

For just the fast balance check, after setup:

```sh
blood build --release -o .run/frantic
node seeds.mjs > .run/seeds
.run/frantic audit .run/seeds > .run/gigs
```

Each input row holds a canonical Tour code, a 32-bit player preference seed and a
32-bit Daily seed. The latter two come from the same SHA-256 byte order as the
audit driver. No boards or moves enter the native process. Swap in a suffixed
code to audit a different format. The verifier stops at a lockout and identifies
the code and zero-based stage. A five-turn loss is a valid outcome. On success
stderr reports totals and the count still winning after each of 24 gigs.

## Where the state lives

- `parse` seals the six legal code shapes in a Setup. `start` and `daily`
  construct boards. Size follows from a fixed array of 16, 25 or 36 tiles.
  A tile has one face and one finish. A caller receives a snapshot from `board`.
- `Tour.preview` and `Tour.play` share spell resolution and scoring. Rejected
  paths have no receipt. Cancellations consume one turn and cannot carry a
  payout. Only a paid word can win. A live hand holds zero to four receipts,
  a loss holds exactly five, and shopping requires a win. Score is derived.
  A milestone leads to the shop. Only leaving the shop banks the gig.
- The compiler checks shapes, private writes and literal refinement violations
  (see the six negative cases in `refusals.mjs`). The engine checks data-dependent
  facts such as adjacency, dictionary membership, repeated words, available cash,
  and the target at runtime. Use the same lexicon for a Tour's lifetime.
- The native audit uses these transitions for play, rescue, shopping and
  advancing. Its policy and trace formatting sit outside the domain modules.

## Evidence boundary

`node verify.mjs` builds fresh and writes a unique `.run/check-*/report.json`.
It runs the existing audit driver in memory via Node module hooks to record each
play and cash balance. Only the driver is instrumented. Production engine files
are loaded normally. The harness stops on a failed process, missing or reordered
seed, incomplete gig, incorrect sum, lockout, unequal stage counts or first
differing byte. SHA-256 identifies the compared bytes after equality succeeds.

- 500 seeds from set0 through set499 × all six codes. Compare opening target,
  board and bag in order, including IDs, letters, finishes and reserve order.
  Also compare 12 size/minimum combinations and their perimeter shifts per seed.
- Scout plays all six formats. It ranks familiar moves among the first eight
  path hits, falling back to full search if needed. The separate default audit
  ranks the full move set on plain 4×4. Both stop on defeat or after city eight.
  Compare code, city/gig, boss, goal, band order, each word/path/points triple,
  score, cash, outcome, shake and rescue counts, sweep flag and offered cat IDs.
  These are canonical traces, not dumps of private state or UI events.
- The 100 edge rows cover parsing, rarity, base points, invalid gestures,
  bosses, Encore targets, cutouts, wilds, blends, finishes, all twelve voices,
  score caps, shop actions, hostile bags and six matched opening gestures.
- Timings are sequential process wall times for the default 500, including
  startup, dictionary work and output. Node writes richer JSON with statistics,
  Blood writes compact traces. Build, seed file preparation and comparison are
  outside the clock. This measures the audit workflow, not language throughput.

`node loc.mjs` counts physical lines including comments and blanks. Its explicit
ranges refer to production commit 0c05a4c. The baseline is JavaScript. It includes
whole mixed functions with embedded presentation and statistics, excludes separate
UI estimates, replay, telemetry helpers and metadata. Blood includes all eight
domain files. Tests, drivers, audit policy, generated dictionary and this brief
are outside the comparison. No production lines were removed.
