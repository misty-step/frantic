# Changelog

## v0.12.0 — 2026-12-27

- Use the same Blood engine in the browser and on Cloudflare. Keep existing Tour codes, saves and Daily boards playable. Replay Tour actions in Blood before issuing a shared scorecard.

- Start loading the cover earlier and keep the display font and cat strips ready for repeat visits.
- Make the game chooser respond more smoothly while a game loads.

## v0.11.0 — 2026-12-22

Frantic is pre-1.0, so releases are numbered v0 from here. Earlier v1 tags stay as published.

- Redraw all 24 player cats and 12 Tour bandmates to match the homepage cat, from 800px masters. Large views load the master over the shared strip; small ones keep one request per cast.
- Record the cat, ink, texture and palette in `IDENTITY.md` and `DESIGN.md`, and use those exact paper and violet values across the app and share posters.
- Add `scripts/cat-cutout.mjs`, fold `tour-cats.mjs` and `tickets.mjs` into `scripts/cats.mjs`, and spell out Terms of Service in every footer.
- Stop every share button from crashing Chrome on desktop Linux; those copy the link instead. Say “1 point” and “1 word” in poster descriptions.
- Keep My games tab counts clear of their labels on phones, and spell out the Daily streak.
- Link each release note to its source without a version badge.
- Refresh the vendored Parlor pin to latest `master`.

## v1.10.2 — 2026-12-22

- Give the lobby’s Invite and Copy link buttons the full card on phones, so neither word breaks.
- Let the standings grow with the page, so every player shows on short phones.
- Answer a wrong address with a Frantic “Page not found” page and a Go home link, still a 404. API errors stay JSON.
- Keep the 320px header from overlapping, hold the words-found count together, pair In play and Points with their numbers, and end “Not on the board.” and “Already found.” with a period.
- Refresh the vendored Manaburn and Parlor pins to latest `master`.

## v1.10.1 — 2026-12-22

- Keep every standings total whole, with the word count under each name so names wrap between words.
- Name every player in a tied highlight, or leave it out past three, and write “1 word per minute” in the singular.
- Show “Not on the board” when a typed letter has no path, and never submit the shorter word on Enter.
- Put 8px between Clear/Submit and the finds, give the finds the spare screen height, and fit Finish round on 320×568 and 1280×720.
- Skip the summary box in My games for a single game and make the volume slider 44px tall.
- Refresh the vendored Manaburn and Parlor pins to latest `master`.

## v1.10.0 — 2026-12-22

- Type board letters to spell on a keyboard, including in Tour; Enter, Backspace, Escape, arrows and Space work as before.
- Join a game starts in the room code field and sends one request for a code with no open room.
- Keep Finish round still while spelling and finding words on phones.
- Results read “N of M words found”, show the five best misses with the rest folded away, and use plain highlight names. A Daily rank shows only once someone else has played.
- My games drops the duplicate box score, empty rows, and tabs and filters with nothing to sift.
- Match the passkey buttons and remove an unused image preload.

## v1.9.0 — 2026-12-21

- Replace the hand-rolled WebAuthn sessions with Better Auth on Cloudflare D1 (emailed one-time links and passkeys). Existing passkeys are imported on first use under the same ID, so accounts keep their history. Signed-in players must sign in once more.
- Merge guest streaks, tours and stats into the account on each device without deleting runs, and keep notification choices per account across subscribed devices.
- Add `migrations/`, `scripts/preview.mjs` (test inbox) and an accounts walkthrough; refresh the vendored Manaburn pin to latest `master`.

## v1.8.0 — 2026-12-21

- Rework Pyro Cat (`public/tour-cats/9.webp`, `public/tour-cats/band-64b8d115d4.webp`, `public/tickets/tour-9.png`) with flame-reflecting welding goggles, a clenched lit torch, roaring flame aura, and volcanic ember card stock (`#361319`), and fix Light/Dark OS theme parity (`prefers-color-scheme`) across cat sleeves, badges, and modals (`public/tour.css`, `public/tour.js`, `public/tour-cards.js`, `scripts/tour-cats.mjs`).
- Upgrade cat inspector navigation with labeled tactile `← Prev` / `Next →` buttons, Left/Right arrow keyboard focus preservation, and direct `"Browse all 12 cats"` access from Band and Merch Table modals, and convert stray plain-text navigation controls (`Go home`, `Leave game`, `Play solo`, `My games`, `Copy link`, `Save image`, and confirmation actions) into tactile buttons with hover, active-press, focus-visible, and disabled states (`public/style.css`, `public/daily.css`, `public/results.css`, `public/app.js`, `public/results.js`, `public/tour.js`, `public/tour.css`).
- Add crisp `prefers-reduced-motion`-safe rejected-word tile shake and high-contrast corner pin markers, per-step `.beat-delta` badges in the Balatro-style tally console with screen-reader score announcements, and an in-place accessible Score Table calculator (`tablist`/`tabpanel`, `aria-live`, 44px instant-snap finish chips, situational band hints, pinned footer on mobile) (`public/tour.js`, `public/tour-engine.js`, `public/tour.css`, `public/play.js`).
- Run a paired power-player Simulacra harness across identical frozen seeds (200 Plain + 60 Remix + 420 Scorched Earth torture gigs) and cap Glass `×2` doubling to once per tile per word (`public/tour-engine.js`, `test/tour.test.js`), cutting `bounty-copycat` 3× spikes by 74% (`617 → 158`) and cap slams by 87% (`395 → 52`), cutting `glass-repeater` cap slams by 97% (`597 → 18`) while keeping `0/420` Scorched Earth softlocks/obscure-only boards and `98.0%–99.5%` expert clear rates; publish before/after proof in `docs/simulacra-balance-proof.md` and `docs/balance-report.md`.
- Add canonical root `SKILL.md` (and serve `/SKILL.md` + `/docs/simulacra-balance-proof.md` linked from `/releases` with test-enforced parity) and refresh the vendored Manaburn pin to latest `master`.

## v1.7.0 — 2026-12-21

- Replace the legacy cat icon with a deterministic clean, bold Copycat cutout generator (`scripts/mark.mjs`, wired into `scripts/art.mjs` and `scripts/tickets.mjs`) built directly from `public/copy-cats.webp` with zero glasses, crown, or letter monograms.
- Ship optically tuned Light and Dark `16px`/`32px` favicons (`public/favicon-{16,32}-{light,dark}.png`), full-bleed & maskable manifest icons (`public/icon.png`, `public/icon-192.png`, `public/icon-maskable.png`, `public/icon-dark.png`, `public/apple-touch-icon.png`), and live theme-reactive favicon syncing (`public/theme-icons.js`) across the main app, `/releases`, `/privacy`, and `/terms`.
- Pair the die-cut Copycat mark (`public/copycat-mark.webp`, `public/tickets/copycat-mark.png`) with the torn Frantic wordmark in in-game headers (`public/app.js`, `public/tour.js`), `/releases`, `/privacy`, `/terms`, and Daily/Tour share posters (`ticket-core.js`), with automated verification in `test/mark.test.js`. Verified vendored Manaburn and Parlor pins remain current at latest `master`.

## v1.6.1 — 2026-12-21

- Stamp every PostHog event (browser and Worker) with `$host: frantic.mistystep.io`, `project`, `repo` and `environment`, and record a `$pageview` with a collapsed page kind alongside `game_opened` so Overmind Vitals sees Frantic traffic (`telemetry.js`, `public/metrics.js`).
- Keep localhost, `127.0.0.1`, `*.workers.dev` and non-production environments silent for PostHog and Sentry, and tag `MistyStep-Simulacra` / `MistyStep-QA` user agents with `traffic_source` (`telemetry.js`, `worker.js`). Daily start and score link counts now come from the Worker request instead of the Ledger.
- Cover scoping, pageviews, suppression, UA tagging and the Sentry envelope format in `test/telemetry.test.js`; bump the vendored Manaburn pin to latest `master` (imported files unchanged).

## v1.6.0 — 2026-12-20

- Persist Daily ruleset versions, seed new puzzles server-side and replay timed paths before score writes and early finishes. Retain the original board for legacy attempts.
- Reduce copied bounties to ×1.5 without duplicate cash and cap a word at the larger of 10,000 points and four gig targets. Keep the combo hitstop.
- Preview Scorched Earth before the shop, explain the risk on Quake Cat, and guarantee a familiar move with a free reshuffle. Add paired four-policy Tour simulations and a [balance report](docs/balance-report.md).

## v1.5.0 — 2026-12-20

- Upgrade Frantic's zero-file WebAudio synthesizer (`public/feel.js`, `public/tour-music.js`) with strict first-gesture initialization, remembered master volume control, adaptive combo-pitch escalation, and a toggleable subtle combo beat (`public/app.js`, `public/menu.js`, `public/style.css`).
- Add presentation-only Balatro-grade micro-hitstop, compositor impact frames, Copycat synergy dual-portrait highlights, and animated score-step popups across Tour and timed play (`public/juice.js`, `public/tour.js`, `public/tour.css`, `public/play.js`), fully disabled under `prefers-reduced-motion: reduce` with zero impact on deterministic scoring.
- Replace spoofable Tour URL-stat posters with server-verified `og:image` share cards backed by deterministic Tour replay (`verifyTourReplay` in `public/tour-engine.js`, `records.js`, `worker.js`, `ticket-core.js`, `ticket.js`, `public/tour-code.js`), rejecting unverified IDs and forged records and ignoring untrusted query parameters on both Daily and Tour cards.
- Add automated unit and integration coverage in `test/juice-audio-og.test.js` and refresh the vendored Manaburn pin to latest `master` (imported files unchanged).

## v1.4.1 — 2026-12-20

- Replace the competing cover entrance and zoom with one 3px lift on a fixed hover target. Disable it for touch and reduced motion. Replace the radial rings with a fine halftone and a responsive light behind the cat.
- Update the vendored Parlor reference; the imported core is unchanged.

## v1.4.0 — 2026-12-20

- Add one-tap **Share stats** across all Moneyball views (Overview, Tour, Puzzles, Multiplayer, Solo) and **Share record** on Tour's Record Single Word stamp, using native Web Share where supported with instant clipboard fallback and inline confirmation (`public/stats.js`, `public/moneyball.js`, `public/moneyball-shared.js`, `public/moneyball.css`).
- Give `Played` and `Win / Clear %` generous visual separation on desktop (`38px` gutter) and equal-height metric cards on mobile, and lock `.player-sheet` width and height across `My games` and `Settings` for zero-jump switching with a balanced two-column desktop Settings layout (`public/daily.css`, `public/moneyball.css`, `public/menu.js`).
- Consolidate Daily puzzle results so found and missed counts, board discovery progress, rank, longest word, and streak appear together in one scannable summary card, and promote two standout Daily highlights (`Galaxy Brain` + `Lexicon Goblin` or signature Daily persona) above the fold (`public/results.js`, `public/results.css`, `public/daily.js`).
- Fix scheduled Daily push delivery root causes in `reminders.js`, `public/daily-worker.js`, `public/reminder.js`, and `worker.js`: clear `last` on same-day reschedule (`setReminder`), preserve `last` on midnight-rollover or stale skips so today's upcoming reminder is never poisoned, fill missing `daily_keys` on verified `testPush`, flag endpoint drift (`needsReconnect`), add `renotify: true` in service worker v3, clean up push timeout timers, and expose privacy-safe aggregate reminder delivery health on `GET /api/health`.
- Publish root `LICENSE` (MIT License) and standalone Light/Dark-themed `/privacy` and `/terms` pages (`legal.js`, `public/legal.css`, `public/legal.js`) linked from the footer under Tennessee law with `hello@mistystep.io`; refresh vendored Manaburn and Parlor to latest `master`.
- Calm the homepage cat hover micro-interaction and add subtle warm paper depth and grain to the homepage backdrop (`public/style.css`).

## v1.3.0 — 2026-12-20

- Replace the bare-bones `My Games` modal with the **"Moneyball" Full Stats Dashboard** (Box-Score Press Sheet edition) covering **Overview**, **Tour**, **Puzzles**, **Multiplayer**, and **Solo** across Light and Dark themes and desktop (`1280px`) + phone (`390px`) viewports.
- Persist deep Tour Mode telemetry deterministically in `public/tour-engine.js`, `records.js`, and account-scoped local storage without changing RNG or scoring math: tours played, Brooklyn clears, win rate, current/best win streaks, farthest city, per-city (Cities 1–8) and per-headliner (all 8 headliners) clear rates, highest Tour total, highest single gig, highest single word with band lineup, average words per gig, longest word, word-length distribution (`3 / 4 / 5 / 6 / 7+`), most-hired cats, highest win-rate cats & pairings, cash earned/spent, interest earned, and shakes used.
- Add Puzzles (4×4 vs Saturday 5×5 split, streaks, completion rate, board discovery), Multiplayer (grouped multi-round match W–L–D records, uncontested word rate, best match & best round scores, peak room size), and Solo (favorite grid size, board discovery, word records) analytics with a searchable, filterable recent match ledger (`public/stats.js`, `public/moneyball.js`, `public/moneyball-shared.js`, `public/moneyball.css`).
- Split lightweight Tour metadata into `public/tour-meta.js` so opening `My Games` never downloads the full dictionary bundle, and add `test/stats.test.js` covering Tour stats persistence, multi-round Multiplayer grouping idempotency, and cross-mode aggregation.

## v1.2.1 — 2026-12-19

- Label the Tour animation speed toggle with a fast-forward icon, explicit `Speed` label, and dynamic tooltip/aria-label (`1×` / `2×` / `4×`) so it is never mistaken for a score multiplier.
- Exclude currently displayed Merch Table shop cats when spending cash to reroll whenever enough unowned cats remain in the pool.
- Keep the bandmate inspector open in place after clicking `← Move left` or `Move right →` with updated slot caption and enabled/disabled arrow states, and vertically anchor the inspector header & Previous/Next cycling arrows across all 12 cats.
- Always show Chain Cat's live current-multiplier status badge (`Now ×N mult`) and state plainly on the card that breaking the chain keeps current stacks until the next gig.

## v1.2.0 — 2026-12-19

- Start fresh Tours with an empty band (`band: []`) and tune City 1 targets to `400 / 960 / 1,600` so Opening Gig clears cleanly bare-handed before hiring your first cat at the Merch Table.
- Add 12 persona-matched photocopied Tour bandmate portraits in `public/tour-cats/` packed into a single preloaded sprite (`band-dbbffd01fc.webp`) plus matching `public/tickets/tour-*.png` share poster assets, keeping the 24 multiplayer/Daily portraits unchanged.
- Add Previous/Next cat inspector cycling across Band, Merch Table shop, and the new 12-cat Band Roster collection with tactile arrows, keyboard Left/Right navigation, and horizontal mobile swipe.
- Replace loose Tour text links (`Go home`, `Save & leave`, `Take a bow`, `Share poster`, `Reroll`, `End tour`, `Sell`, `Discard`, `Cancel`, `Enter tour code`) with Manaburn-consistent tactile button hierarchy (`primary`, `secondary`, `danger`).
- Add `prefers-reduced-motion`-safe tactile micro-animations for Pin lock-in, Shake (board rattle + staggered cascade), Cutouts, Shop purchases, Reroll, and Cat triggers.
- Upgrade word scoring to a Balatro-style `Chips × Mult` animated cascade with per-tile and per-cat floating badges, and add a single-tap Run Info **Score Table / All Cats** sheet reachable from any Tour screen with live word-length score estimates.

## v1.1.0 — 2026-12-19

- Tour shakes retry seeded deals for a playable board. A dead board gets a free stage crew sweep that clears burns, so no gig can be stranded.
- Scorched Earth says shakes skip burnt spaces. The gig console explains a crew sweep.
- Add `scripts/tour-cli.mjs`, a headless Tour for agents, and `scripts/tour-audit.mjs`, a 500-seed softlock and balance sweep with a per-cat lab. Remove `scripts/tour-balance.mjs`.
- Add a wild-aware path finder in `rules.js`. Seeded deals are unchanged.
- Publish `docs/tour-balance-audit.md` and three blind Simulacra personas.

## v1.0.0 — 2026-12-18

- Select Saturday’s 5×5 Daily by calendar date, retaining frozen puzzle rules on resume.
- Count distinct found and missed spellings from the recap’s combined board solutions.
- Add optional same-origin PostHog and Sentry reporting with filtered fields and release tags.
- Include encrypted Daily pushes, subscription repair and bounded rejection diagnostics from master.
