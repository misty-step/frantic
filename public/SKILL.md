---
name: frantic
description: Build, balance, test, or verify Frantic (frantic.mistystep.io) — Misty Step's multiplayer word race, Daily puzzle, and Tour roguelike word game. Covers product invariants, pure simulation boundaries, design/motion laws, balance simulations, telemetry hygiene, and live verification.
---

# Frantic

Find the words your friends miss. Frantic is a zero-signup, phone-first word race hosted on Cloudflare Workers (`frantic.mistystep.io`) with four modes: **Party rooms** (up to 24 players on a shared clock), **Daily puzzle** (one global board per calendar day with server-replayed rankings, 5×5 on Saturdays), **Classic solo**, and **Tour** (an 8-city Balatro-inspired roguelike word game where you draft a 5-cat band, upgrade word-length zines, and clear Escalating Headliners with no clock).

Read `intent/*.md` for player promises, `intent/design/DESIGN.md` for visual craft and `automations/simulacra/` for the mapped walks.

## Architecture boundaries

- **Edge router, Headless API & verified media (`worker.js`, `router.js`, `openapi.js`, `llms.js`, `catalog.js`, `solo-engine.js`, `tour-session.js`, `headless-sessions.js`, `ticket.js`, `ticket-core.js`, `releases.js`, `legal.js`):** Serves static assets from `public/`, exposes OpenAPI 3.1 (`/openapi.json`), `/llms.txt`, `/api/catalog`, full JSON gameplay endpoints for Solo (`/api/solo/runs*`), Tour (`/api/tour/runs*`), Daily & Account (`/api/account`), Party (`/api/table`), deterministic replay verification (`/api/replay/daily`, `/api/replay/tour`, `/api/replay/solo`), verified ticket JSON (`/api/tickets/daily/:id`, `/api/tickets/tour/:id`), signs and renders verified Open Graph score/tour cards via `@resvg/resvg-wasm` (`/s/:id.png`, `/tour/:id.png`), handles `/releases` + `/releases.xml`, and exposes `/api/health` with the deployed `release` SHA.
- **Stateful Durable Objects (`game.js`, `records.js`, `identity.js`, `friends.js`, `reminders.js`, `score-push.js`):**
  - `Table` owns each live multiplayer room (built on vendored `vendor/parlor/core.ts`).
  - `Ledger` owns Daily puzzles, server-replayed rankings, account-to-history links (Better Auth on D1 lives in `auth.js`; guest merge in `identity.js`), private histories, friend graphs, and Web Push reminders. Preserve `Table` and `Ledger` bindings and SQLite migrations in `wrangler.jsonc`.
- **Pure deterministic simulation engines (`public/rules.js`, `daily-replay.js`, `public/tour-engine.js`, `public/tour-code.js`):**
  - Strict pure contract: `(seed, inputs, rulesetVersion) -> score`. Zero DOM, timer, CSS, or audio dependencies.
  - Daily submissions pin `rulesetVersion` and replay every move server-side before ranking; Tour share posters replay the recorded action log deterministically via `verifyTourReplay(seedCode, log)` so scores cannot be spoofed.
- **Presentation & tactile feel (`public/app.js`, `public/tour.js`, `public/play.js`, `public/feel.js`, `public/tour-music.js`, `public/juice.js`):**
  - Strictly decoupled from game outcomes. WebAudio synthesis (`feel.js`, `tour-music.js`) is gesture-gated, zero-file, and muteable. Combo hitstop, pin/shake micro-animations, and Balatro-style scoring cascades (`juice.js`, `tour.js`) are presentation-only and never alter scores or replay determinism.
- **Vendored Misty Step packages (`public/manaburn/`, `vendor/parlor/`):**
  - Served locally from Frantic's origin with pinned upstream SHAs recorded in `UPSTREAM`. Refresh against latest `master` before shipping.

## Design & motion invariants

- **Copy Cats print aesthetic (`intent/design/DESIGN.md`):** Fluorescent chartreuse (`--lime`), carbon black (`--night`), warm white paper (`--cream`), and electric violet (`--violet`) with photocopied halftone ink texture and torn-paper typography (`Barlow Condensed` + Manaburn sans/mono).
- **Live Light & Dark OS theme parity:** Use `color-scheme: light dark`, `light-dark(...)` tokens, and `public/manaburn/src/theme-init.js` before paint. Every screen, modal (including cat sleeves and Run Info), favicon, and icon reacts live to `prefers-color-scheme` and Settings overrides without reload.
- **Persona-matched cat art:** Every cat matches the homepage cat (see The cats in `intent/design/DESIGN.md`). 800px masters live in `public/cats/` (players) and `public/tour-cats/` (Tour bandmates); `node scripts/cats.mjs` packs both strips and the `public/tickets/` poster PNGs. Pass `large` to `avatar()` or `bandAvatar()` above about 90px. Every cat must read unmistakably at 44px rail, 74px roster, and 150px modal scales with clean transparent cutouts.
- **Tactile controls & accessibility:** Minimum `44px` tap targets, real bordered/elevated tactile buttons (no ambiguous bare-text action links) with hover, active-press, `:focus-visible`, and `:disabled` states. Preserve keyboard focus and scroll position during modal navigation (Prev/Next + `ArrowLeft`/`ArrowRight` cat browsing) and in-place Score Table calculator updates (`aria-live="polite"`, `role="tablist"`/`role="tabpanel"`).
- **Zero-CLS & upright board:** Tiles stay upright and square at all times (pressed, pinned, shaken, scored). Fit active Tour gigs inside the viewport with zero horizontal overflow across 390px phone and 1280px+ desktop.
- **Reduced motion (`prefers-reduced-motion: reduce`):** Zero travel, zero hitstop delay, zero shake/confetti motion; preserve crisp color cues, instant state transitions, readable score summaries, and focus visibility.

## Simulation & balance workflow

Use Node 24 and run `npm ci` from the repository root. Run all checks before release. The comparison needs the `v1.5.0` Git tag for the original engine. A missing tag leaves the comparison unverified.

```sh
npm test                                  # Unit, Daily replay, Tear statechart, Tour, telemetry, art tests
node scripts/headless-play.mjs            # Zero-DOM full HTTP gameplay & parity proof (all 4 modes)
node scripts/tour-cli.mjs new M3WJ5X-6R   # Replay the full code from a 6×6 Remix
node scripts/tour-cli.mjs shake 0,5       # Pin two tiles and shake
node scripts/tour-cli.mjs words 5         # Inspect five paths and exact scores
node scripts/tour-audit.mjs               # 500-seed Monte Carlo sweep; exits 1 on any softlock
node scripts/tour-audit.mjs --lab         # Controlled solo-cat & combo power matrix
node scripts/tour-balance.mjs --compare   # 4-policy seeded before/after regression gate
```

The CLI saves to `tour-run.json`. Set `TOUR_FILE` to a fresh path before `new` to preserve another run. A bare code such as `M3WJ5X` deals plain 4×4. Keep the suffix on shared codes to reproduce the size and finishes. Use `bill` for the headliners and `help` for all commands.

- **Balance guardrails:** Never weaken assertions or tune blind. Reproduce balance edges (e.g., `Bounty Cat × Copycat`, `Glass × Echo/Double-Take`, `Scorched Earth + Quake/Pyro` zero-shake lockouts) on identical frozen seeds before and after tuning, proving controlled p95/p99 tails and **zero** stranded boards while preserving fun synergies.

## Telemetry hygiene

- **Production-only & secret-gated (`telemetry.js`, `public/metrics.js`):** PostHog (`POSTHOG_PROJECT_TOKEN`) and Sentry (`SENTRY_DSN`) run solely from Worker secrets on `frantic.mistystep.io` (`ENVIRONMENT=production`). Localhost, `127.0.0.1`, `*.workers.dev`, and previews emit nothing.
- **Zero PII & strict QA tagging:** Never transmit player names, handles, words, board paths, room codes, invite tokens, or recovery keys. Only anonymous single-visit funnel steps and page-kind `$pageview`s (`/`, `/i/`, `/s/`, `/tour/`) are recorded. All automated QA/verification browsers MUST include `MistyStep-QA/1.0` (or `MistyStep-Simulacra`) in their User-Agent so `traffic_source` excludes automation from human analytics.

## Verification & release

Use a disposable checkout with Chrome installed. Set `CHROME_PATH` to its executable. For the local passkey check, put a freshly generated `BETTER_AUTH_SECRET` of at least 32 random characters in the ignored `.dev.vars` file. Without it guest play works but the member navigation check fails. Keep production credentials out of previews.

1. Start the local Worker with `npm run dev -- --port 8787`. Run the timing check separately from balance sweeps. Verify Chrome at **1280px+ desktop** and **390px phone** in **both Light and Dark OS themes** plus `prefers-reduced-motion: reduce`:
   - `node scripts/live-feel.mjs http://localhost:8787`
   - `node scripts/headless-play.mjs http://localhost:8787 --wait-party`
   - `node scripts/tour-layout.mjs http://localhost:8787`
   - `node scripts/navigation.mjs http://localhost:8787`
   - For email links and cross-device merges, replace the local server with `node scripts/preview.mjs` and run `node scripts/accounts.mjs http://localhost:8787`. Keep the simulated inbox local.
   - Walk through Tour gig play (pin, reject shake, Balatro score tally, word-length calculator, cat modal Prev/Next + arrow keys, Merch Table, Light/Dark live switch) with `MistyStep-QA/1.0` User-Agent.
2. Require an independent blind verification PASS (zero blockers) on the neutral preview before merging to `master`.
3. Cut semantic version tag (`vX.Y.Z`), update `CHANGELOG.md` (and `releases.js` for notable player-facing releases), deploy from clean `master`, and confirm live SHA + smoke checks:

```sh
npm run deploy -- --var RELEASE:$(git rev-parse HEAD)
curl -fsS https://frantic.mistystep.io/api/health
node scripts/smoke.mjs https://frantic.mistystep.io --quick
```
