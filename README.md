[![Frantic. Find the words your friends miss.](public/share.png)](https://frantic.mistystep.io/)

# Frantic

[Play Frantic](https://frantic.mistystep.io/) on a phone or computer. Host a room and share its link, QR code or four-character code. Up to 24 people can play together. Play immediately without signing up or downloading anything.

## Play

Trace through touching tiles in any direction. A tile can appear once per word. Qu counts as two letters. Slide back one tile to undo and lift to submit. For tap play, tap the last tile twice. For keyboard play, use the arrow keys, Space to select, Enter to play, Backspace to undo and Escape to clear.

The default game has three two-minute rounds on a 4 × 4 grid. Find words of three or more letters. Words of 3 or 4 letters score 1, then 2 for 5, 3 for 6, 5 for 7 and 11 for 8 or more. In Classic, everyone loses the points for shared spellings. At the bell, tap words to see their paths and available definitions. Missed words are grouped by length, longest first, then alphabetically. Tap a length to fold that group.

Choose a 4 × 4, 5 × 5 or 6 × 6 board, a minimum of three to six letters and a time of 30 seconds to three minutes. Expand Extras for the optional rules. Hosting or joining suggests a random free cat. Tap the portrait beside your name to choose another. Cats are claimed when you enter the room. Reconnecting in the same browser keeps your character.

- **First Dibs** gives each word to the first valid claim the room receives.
- **Bounty** hides a word worth ten extra points. The blanks tell you its length.
- **Golden tile** doubles the base score of words that use it. **Board quake** shifts the perimeter clockwise after 45 seconds. **Fog** hides tiles until you get close. These twists start in round two, or immediately in a one-round game.
- **Solo** runs a practice round on one device.

## Daily puzzle

[Open today’s puzzle](https://frantic.mistystep.io/?daily=1). Everyone gets one timed run per account on the same grid. Saturday’s Big Board has 5×5 tiles; the other six days stay 4×4. The preview shows the size before you commit. Opening the preview is free. Start commits the attempt. Reload or use My games to resume while the original clock runs. The puzzle changes at midnight in your device’s time zone. Everyone plays the same board for a given calendar date. The server checks the time and preserves attempts across time-zone changes. Players who start just before then still get the full two minutes. Finish early to lock your score. The score shows exactly how many different words you found and missed. In a party those counts cover the whole room for the round, with shared words counted once. Results include replayable words, a leaderboard with shared ranks for ties and a spoiler-free share card. Share and Copy link send a single public link. The in-app preview, link preview and Save image use the same 1200×630 PNG. Opening a friend’s score goes to today’s puzzle without starting the clock.

## Accounts

The home shortcuts open two views of one panel. **My games** has results, friends and a shortcut to edit your cat. **Settings** has your profile, notifications, account and device controls. During a game, Settings keeps just appearance, sound and haptics.

Play as a guest, or open **Settings → Sign in** to keep your streak, stats and tours on your phone and computer. Sign in with an emailed one-time link or a passkey. There are no passwords. Games already saved on that browser join your account. If you played the same Daily on both devices, the account keeps the attempt it already had. An emailed link opened in a different browser asks before adding that browser’s games. To add a passkey to an account, sign in within the last day. A passkey-only account has no email to fall back on, so save a second passkey.

Notification choices (Daily reminder, friend alerts and time) belong to the account and apply to each device you turn notifications on for. Signing out stops that device’s alerts and returns it to a clean guest. Guests can still move a profile with the guest recovery key. Keep it private. Clearing browser storage without a backup loses guest access.

Signed in, open **Settings → Edit profile** to set a public display name, claim a unique @handle and dress a Copy Cat. Choose a base, mood, glasses, hat and ink or roll the dice. Display names can repeat. Handles are case insensitive and use 3–16 letters, digits or underscores with at least one letter. Changes apply to Daily standings including past scores. Use original profile releases the handle. Party seats stay separate. The chat preview and image show your cat and stats without either name. Opening a new score link shows your current public profile and an Add friend button. Guest shares and scores from before this feature stay anonymous.

**Settings → Notifications → Daily reminder** lets you opt into a push on this device at a chosen local time. On iPhone or iPad, add Frantic to your Home Screen and open it there. The reminder follows the saved time zone through daylight saving changes. Save again to switch zones. Frantic skips a puzzle you’ve already started. Turn it off here or sign out to stop it on this device. Opening the timed reminder shows the preview.

Use **Settings → Notifications → Send test notification** after enabling either alert on this device. The test sends a single encrypted push even if you’ve played today. It leaves the schedule and any unsaved edits alone. Keep the panel open for device confirmation. If the push service accepts the message but no alert appears, check your notification settings and Focus mode.

### Friends

Open **My games → Friends** to share your own handle or send a request by exact @handle. Tap **Invite by link or QR code** to let a friend scan your phone or send them the link. They can tap **Add friend** on the invite or on your shared Daily score. Opening either link sends nothing. Only a recipient can accept. Either friend can remove the connection. A name or handle change keeps friendships with the original account. Tap **Friends** on a Daily leaderboard to see only your own and accepted friends’ finished scores, ranked within that group. Tap Everyone to return to global standings.

**Reset invite link** retires your previous link and QR code and removes friend actions from previous score links. The scores still open. Switching back to your original profile also retires the links. Existing connections stay intact.

Turn on **Settings → Notifications → Friend beats my score** for alerts on this device. A later, strictly higher finish on the same puzzle sends the winning handle and points. Ties, earlier results and pending requests stay quiet. Opening the alert goes to that date’s Friends leaderboard. You can enable either or both notification types.

## Run and test

Use Node 24 and npm. Run `npm ci` and `npm run dev` to start a local Worker with SQLite-backed rooms. Open separate browser profiles to join as different people.

```sh
npm test
node scripts/live-feel.mjs http://localhost:8787
npx playwright install chromium
node scripts/smoke.mjs http://127.0.0.1:8787
node scripts/variants.mjs http://127.0.0.1:8787
node scripts/setup.mjs http://127.0.0.1:8787
node scripts/party.mjs http://127.0.0.1:8787
node scripts/picker.mjs http://127.0.0.1:8787
node scripts/portraits.mjs http://127.0.0.1:8787
node scripts/trailer.mjs http://127.0.0.1:8787
node scripts/daily.mjs http://localhost:8787
node scripts/navigation.mjs http://localhost:8787
node scripts/accounts.mjs http://localhost:8787
node scripts/profile.mjs http://localhost:8787
node scripts/reminder.mjs http://localhost:8787
node scripts/friends.mjs http://localhost:8787
node scripts/invites.mjs http://localhost:8787
```

### Blood game engine

The Worker and browser share a content-addressed [Blood 0.0.24 WebAssembly engine](blood-core/README.md). The compiled module ships with the source. Normal development and deployment use Node and Wrangler as before. `npm test` runs the game suite with WebAssembly loaded. `npm run test:js` also exercises the browser compatibility path.

### Release checks

[Player promises](intent/) use permanent `file/number` IDs. The [design guide](intent/design/DESIGN.md) can change independently. [Orders](automations/) inherit the studio packs. Keep each [visitor story](automations/simulacra/) separate from the observer checks. Validate committed revisions with `hands inspect . /path/to/supercortex`. An empty `unwalked` list means every promise has a scheduled check. It says nothing about the last result.

With the local Worker running, `node scripts/live-feel.mjs` opens Google Chrome at 1440×900 and 390×844. It checks the cover waterfall, immutable files and conditional requests, opens six sheets from a scrolled page, checks Blood loads once, scores a Classic word and saves screenshots under `test-results/live-feel/`. Run timing checks separately from CPU-heavy simulations.

For the deployed revision, match `/api/health` to the release. From the pinned Supercortex checkout, run the inherited Live Feel probe on the HTTPS preview. Play solo opens the chooser without starting a game.

```sh
LIVE_FEEL_HEADERS='{"User-Agent":"MistyStep-QA/1.0"}' node scripts/live-feel-probe.mjs "$PREVIEW_URL" --selector '[data-action=solo]'
```

Keep the Barlow TTF for poster rendering and older clients. The browser uses a full WOFF2 copy of the same font. For an update, compress the original with FontTools, put the first twelve hex digits of the WOFF2 SHA-256 in the filename and update the preload and CSS together.

### Daily replay

The ledger assigns one server-only seed and ruleset per date at the first start. The client sends tile paths, never a trusted total. Every accepted path triggers a full replay before the score can be stored, including the last move before a timeout. Early finish replays again. A mismatched score or version returns a conflict without consuming a move or ending the run.

`replayDaily(seed, inputs, rulesetVersion)` in `daily-replay.js` takes ordered `{path, elapsed}` entries (milliseconds from the server start) and returns the board, verified words, longest length and points. Version 1 uses the stored board JSON as its seed. Version 2 uses the puzzle’s saved size and random draw seed. Keep prior deals, scoring and dictionary available when adding a ruleset. Historical scores and published cards are not rewritten.

### Tour balance

Run `node scripts/tour-balance.mjs` to check all four bots, or add `--compare` with the v1.5.0 tag available to reproduce the [before/after report](docs/balance-report.md). The suite tests 250 Tours per strategy, including spending every shake before playing, and fails on stranded gigs or runaway copied bounties.

`node scripts/tour-cli.mjs new [CODE]` starts a headless Tour in `tour-run.json`. Then run `words`, `play WORD`, `shake 0,5`, `buy 0`, `move 1 -1`, `next` or `bill`, or pipe one command per line after `-`. Each reply prints the board, band, Merch Table, exact word scores and upcoming headliners, so a person or a reasoning agent can play a whole tour from a terminal. `node scripts/tour-audit.mjs` plays 500 seeded tours, prints the target curve, headliner, cat and pairing tables and exits with an error on any stranded gig. Add `--lab` to measure each cat on identical gigs. The findings are in [the balance audit](docs/tour-balance-audit.md). Blind playtest personas for Overmind Simulacra live in `automations/simulacra`.

The reminder tests also replay seeded consent changes and overlapping alarms with Tear’s standalone property runner. Its optional Effect integration is unused; npm keeps Parlor’s Effect version.

Set `CHROME_PATH` to use an existing Chromium executable. Set `FRANTIC_VIDEO=1` to record the main walkthrough with Playwright's ffmpeg. The smoke run plays three 30-second rounds, including real touch events, reconnection, shared and unique words, rematch and host transfer. Pass `--quick` for one round or `--large` to play on a 6 × 6 board with a six-letter minimum. The variant run plays First Dibs for a minute with all extras. Both create disposable rooms on the chosen origin and leave them after success. The setup walkthrough checks phone layout, the cat timer, solo settings and grouped missed words. The party walkthrough checks 24 unique cats, a full round with two browsers and 22 additional guest sessions, last-seat recovery and a 24-way clash.

The daily and account walkthroughs create ranked attempts only against a local Worker. They check scores, guest recovery, the native share payload and metadata, and sign-in across isolated browser profiles with a virtual authenticator. Use localhost for passkeys. The dev script preserves the local origin for WebAuthn.

Accounts run on [Better Auth](https://better-auth.com) with the `DB` D1 database. Local runs need `BETTER_AUTH_SECRET` (32+ random characters) in `.dev.vars`; production uses `wrangler secret put BETTER_AUTH_SECRET`. Without it, guest play works and sign-in reports that accounts are unavailable. `node scripts/preview.mjs` serves the app with a test inbox at `/__mail`, and `node scripts/accounts.mjs` walks sign-in, merge and sign-out against it.

The profile walkthrough checks handle conflicts across two accounts, the dressed timer, leaderboard, share and reset. The reminder walkthrough needs a push-capable Chrome build and network access. It opts a disposable headless profile into one real local Worker notification and verifies receipt and unsubscribe.

The friends walkthrough uses two local test accounts and opts one disposable browser into a real score alert. It also checks the friend request, ranking and removal flows.

## How it works

- Passkeys use SimpleWebAuthn with required device verification, a discoverable credential and single-use challenges. Signed-in requests require a 30-day, secure HttpOnly session cookie plus a matching account selector. Stored session tokens are hashed. Sign-out revokes the current session. The registered account keeps its original ledger owner.
- The Ledger generates a Web Push signing key once and keeps it in Durable Object storage. Its alarm checks Daily completions, including expired clocks, and sends signed pushes. Daily reminders, tests and score alerts use the device’s subscription keys to encrypt their payloads. An older Daily-only subscription keeps its empty wake-up signal until the next signed-in visit supplies the missing keys. Encryption follows [RFC 8291](https://www.rfc-editor.org/rfc/rfc8291.html).
- Opening Share score issues a random, reusable link to a completed score. Anyone with the link can see the date, cat, points, word count, longest length and streak. The Worker generates Open Graph metadata and renders a PNG with resvg. Run `node scripts/cats.mjs` after changing portraits and `node scripts/art.mjs` after changing the wordmark.

- A separate SQLite Durable Object stores the shared daily puzzles, account digests and runs. The first start freezes the board and settings for the date. The server checks every daily path and deadline. Only completed daily attempts enter the rankings, with the top 25 and your own place shown. The client queues unranked practice and party summaries on reveal and retries on reconnect. Those summaries never contribute to leaderboard points.

- One Cloudflare Durable Object owns each room. The server checks guest membership, the clock and paths, then projects a view for each player. The client supplies a random seat credential stored by room on that browser. The server stores a digest. Keep the same browser to resume a seat. Rooms expire four hours after creation. Late arrivals play from the next round.
- [Parlor](vendor/parlor/UPSTREAM) supplies name, room code, seat, presence, host succession and participant selection logic. [Manaburn](public/manaburn/UPSTREAM) supplies locally served typography, motion, springs, tokens, studio mark and theme handling. Both have pinned sources and adjacent licenses.
- [QR Code Generator](public/qr/UPSTREAM) runs locally. [Barlow Condensed](public/fonts/OFL.txt) sets the display type. The Copy Cats poster and 24 cat cutouts were made with built-in image generation. Run `node scripts/art.mjs` with the local server up to render the icon and share card.
- [English Speller Database and WordNet notices](public/lexicon.txt) cover the playable English list and optional short definitions. [The generator](scripts/lexicon.py) records the inputs and build steps. The lexicon includes regional variants and uncommon words. Word rarity uses lexicon tiers. A missing definition never changes a score.
- The browser synthesizes sound with Web Audio after a gesture. Settings store sound, vibration and theme preferences locally. Vibration depends on the device and browser.

## Optional diagnostics

Worker secrets only. Set a PostHog **project token** as `POSTHOG_PROJECT_TOKEN` (also accepts `POSTHOG_API_KEY` or `POSTHOG_KEY`), and/or the Frantic project's `SENTRY_DSN`. For EU PostHog set `POSTHOG_HOST=https://eu.i.posthog.com` (default: US). Keep personal API keys out of this path. With neither set, no events are sent. Only production on the real domain reports: localhost, `127.0.0.1`, `*.workers.dev` and any `ENVIRONMENT` other than `production` stay silent. The browser only gets enabled flags via the same origin; no vendor scripts, cross-origin browser calls or CSP changes.

PostHog tracks game_opened → daily_preview → round_started → results_viewed → score_shared within one page visit, plus Worker counts of accepted Daily starts, score link requests and party joins/creation. Resuming or reopening counts as a new view, not a new ranked attempt. Every event carries `$host: frantic.mistystep.io`, `project`, `repo` and `environment`, and the opening beacon also records a `$pageview` with only the page kind (`/`, `/i/`, `/s/` or `/tour/`), so the static page still needs no Worker call. Requests whose User-Agent contains `MistyStep-Simulacra` or `MistyStep-QA` are tagged `traffic_source: simulacra` or `qa`. No analytics ID is persisted. Errors go to Sentry and PostHog ($exception), grouped by operation, runtime and available source location, tagged with the deployed release. Use Frantic's connected Sentry project for Overmind triage. No player names, account keys, words, full paths, request URLs, raw messages or subscription data are sent to either service. Transport failures don't block play or push delivery.

## Release notes and films

[Release notes](https://frantic.mistystep.io/releases) and [RSS](https://frantic.mistystep.io/releases.xml) come from [releases.js](releases.js). See the [publishing guide](RELEASES.md) for the two film formats, storage, retrieval, local playback and share checks. The game and its homepage trailer work without a seeded local media bucket.

## Release

Deploy a tested clean checkout of master from an authorized Misty Step Cloudflare environment. The custom domain and Durable Object binding are in `wrangler.jsonc`. Preserve the Table and Ledger bindings and migration history across upgrades.

```sh
npm run deploy -- --var RELEASE:$(git rev-parse HEAD)
curl -fsS https://frantic.mistystep.io/api/health
node scripts/smoke.mjs https://frantic.mistystep.io --quick
```

Check the health revision against master and repeat a multiplayer round. Keep the previous compatible Worker version available for rollback.

## Portraits

Every cat has an 800px master: 24 players in `public/cats` and 12 Tour bandmates in `public/tour-cats`. Small portraits share one strip per cast. Anything drawn larger than about 90px loads its master over the strip.

The art direction for a new or redrawn cat is in [intent/design/DESIGN.md](intent/design/DESIGN.md#the-cats). Draw it on a flat `#0000ff` sheet, then:

```sh
node scripts/cat-cutout.mjs sheet.png 3 cats 0,1,2,3,4,5,6,7,-   # cut a 3×3 sheet into masters, skipping the last cell
node scripts/cats.mjs                                             # pack the strips and share poster PNGs
```

`cats.mjs` writes the fingerprinted strip names into `public/avatars.js`. The portraits walkthrough measures transfer size and time from opening the host form to decoding the entire picker on a simulated 4 Mbps connection after home loads.
