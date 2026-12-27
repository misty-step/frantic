# Frantic in Blood 0.0.24

The Cloudflare Worker and the browser game load the same checked-in WebAssembly binary. The Worker imports it as a compiled module at startup. The browser streams it when game code loads. Each instance builds a read-only prefix tree from the existing sorted ESDB buckets once. There is no dictionary service or network call per move.

- Blood deals Daily, seeded Solo, local practice and Party boards. The Solo adapter continues the random sequence at the exact draw after the board for Golden and Bounty. Previously stored Daily boards still use the original version 1 reader.
- Blood deals all six Tour openings, resolves wilds, rejects repeated words and computes awards for live previews and submitted plays. JavaScript still produces the per-beat breakdown, applies presentation and session changes and maintains the existing JSON save format.
- Verification runs the typed Blood Tour state machine on the canonical code and action log independently of the JS session. Scores, best word value, word count, stage, phase, goal, cash and shakes must agree before the Worker accepts a replay or issues a share ticket. Never send a claimed score to the engine.
- JS remains available to browsers unable to compile the module and to standalone Node tools. Cloudflare startup requires the module. Run `npm test` with the release binary and `npm run test:js` to exercise the original JS path in the existing suite.

## Build

The binary is part of the deployable tree. Normal Wrangler builds need no Blood toolchain. To change it, use Node 24, Clang and LLD (including `wasm-ld`) on Linux x86-64. In this directory run the following.

```sh
mkdir -p .run/tool
curl -fLsS https://github.com/anomalyco/blood/releases/download/v0.0.24/blood-0.0.24-linux-x86_64.tar.gz -o .run/blood.tgz
echo 'e17a873659d8efbc8b772a50fdfda5d4caa34918f03d69b7bbc519028aceda94  .run/blood.tgz' | sha256sum -c -
tar xzf .run/blood.tgz -C .run/tool
export PATH="$PWD/.run/tool:$PATH"
blood check && blood lint && blood test && node refusals.mjs
./build.sh
(cd .. && npm test && npm run test:js && npx wrangler deploy --dry-run)
node verify.mjs
```

`build.sh` selects the shared domain sources and the borrowed, packed lexicon in `wasm/`. The native tool uses an owned trie instead. The build hashes the bytes and updates the filename in both loaders. Commit the new binary and both references together. A hash change keeps previously cached bytes distinct. Restore the entire previous Worker and asset set to roll back. No database or Durable Object migration is needed.

## Reproduce the comparison

`node verify.mjs` builds a fresh native executable. It compares 100 rule checks, 3,000 Tour openings and 6,000 classic boards and perimeter shifts across JS, native Blood and the shipped WASM bridge. It runs two players on 500 seeds. Scout tries the first eight paths in all six formats. Full search ranks every path on plain 4×4.

A Node hook records actions from the original audit driver. The native tool receives only seeds. Its canonical trace must match JS byte for byte and match the digests from the approved experiment on commit 2389fe0d (`baseline.json`). Then `replays.mjs` submits every recorded action through the WASM-backed session, compares every word, path and award, and checks independent Blood settlement. The first mismatch stops verification. Reports and samples stay in `.run/check-*/`.

For the quick native balance audit alone, after toolchain setup run the following.

```sh
blood build --release -o .run/frantic
node seeds.mjs > .run/seeds
.run/frantic audit .run/seeds > .run/gigs
```

The previous 55.8× measurement compared two offline audit processes with different output formats. It does not measure phone or Worker latency.
