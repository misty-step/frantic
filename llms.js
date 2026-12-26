// Shared by the client guide and both OpenAPI operations.
export function signOutSteps(origin) {
  return `Send both requests in order with \`Content-Type: application/json\` and \`Origin: ${origin}\`. Browsers set the origin automatically. Native clients, curl and agents should set it explicitly. Use the same cookie jar throughout and apply every \`Set-Cookie\` header after each response.

1. \`POST /api/account\` with \`{"type":"signout"}\` and the session cookie. Include the reminder device UUID as \`device\` if available. This asks Frantic to stop this device’s reminders and revoke the current session.
2. \`POST /api/auth/sign-out\` with \`{}\` even if step 1 returned \`{"room":{"signedOut":true}}\`. This ends any remaining Better Auth session for that cookie and is safe if the session has already ended.

If step 2 returns \`403\`, the session may still be active. Check that \`Origin\` matches the API origin and retry step 2. A matching origin is required when sending any cookie, even an unrelated one.

After success, forget the saved member key. To verify sign-out, \`GET /api/auth/get-session\` with the updated cookie jar should return JSON \`null\`.`;
}

// Agent-first plain-text guide served at /llms.txt.
export function llmsText(origin = "https://frantic.mistystep.io") {
  return `# Frantic

> Find the words your friends miss. Headless-by-Default JSON HTTP API for Frantic's four word-game modes (Classic Solo, Daily Puzzle, Tour Roguelike, and 2P–24P Party Rooms) — powering AI agents, UAT, the web app, and future native iOS SwiftUI clients on one deterministic contract.

## Machine-Readable Contracts

- OpenAPI 3.1 specification: ${origin}/openapi.json
- Static game catalog (cats, Tour bandmates, bosses, cutouts, finishes, rules, scoring): ${origin}/api/catalog
- Service health & deployed release SHA: ${origin}/api/health
- Engineering & product skill guide: ${origin}/SKILL.md
- Word glossary by initial letter: ${origin}/glossary/{A-Z}.json

## Identity & Authentication

Use a player key for gameplay and account requests.

- **Guest session (zero-signup):** Generate any UUID v4 (e.g. \`550e8400-e29b-41d4-a716-446655440000\`).
- **Signed-in account:** Authenticate via Better Auth (\`/api/auth/*\`), keep the session cookies (\`better-auth.session_token\` / \`better-auth.session_data\`), and send \`member.<userId>\` (or omit \`key\` on \`/api/solo/*\`, \`/api/tour/*\`, and \`/api/account { type: "signout" }\` when the session cookie is present).
- **Where to pass \`key\`:** JSON request body \`{ "key": "..." }\`, or \`X-Frantic-Key: <key>\` header, or \`Authorization: Bearer <key>\` header.
- **Origin header:** For \`POST /api/auth/*\` with cookies, send \`Origin: ${origin}\`. Non-browser clients can omit \`Origin\` for gameplay and \`/api/account\` requests. If present, it must match \`${origin}\`. Frantic rejects cross-site \`Sec-Fetch-Site\` requests.
- **QA analytics hygiene:** Automated QA clients should include \`MistyStep-QA/1.0\` in \`User-Agent\`.

### Signing out

${signOutSteps(origin)}

## Tile Coordinates

Boards are flattened row-major arrays of length \`size * size\` (\`4x4 = 16\`, \`5x5 = 25\`, \`6x6 = 36\`).
A word path is an array of distinct 0-based tile indices where consecutive tiles are 8-way adjacent (horizontal, vertical, or diagonal). \`QU\` tiles count as 2 letters.

## Gameplay Loops

### 1. Classic Solo (\`/api/solo/runs\`)
- \`POST /api/solo/runs\` — Start a solo run (\`{ settings?, seed?, countdownMs?: 0 }\`). Returns \`201\` with \`run.token\`, \`run.board\`, \`run.constraints\`, and timer state.
- \`GET /api/solo/runs\` — List your solo runs.
- \`GET /api/solo/runs/{token}\` — Inspect board, remaining time, quake state, and scored words.
- \`POST /api/solo/runs/{token}/words\` — Submit \`{ path, quaked? }\`. Server validates adjacency, lexicon, golden/bounty bonuses, and clock.
- \`POST /api/solo/runs/{token}/finish\` — Settle early (or after timeout), reveal \`seed\`, \`bountyWord\`, and \`possible\` word count, and auto-record to Moneyball stats.

### 2. Tour Roguelike (\`/api/tour/runs\`)
8 cities × 3 gigs (+ Encore) with no clock, 5-cat Band synergies, Cutouts, word-length Zines, and Headliner boss rules:
- \`POST /api/tour/runs\` — Start a run (\`{ seed?, size?: 4|5|6, remix?: false }\`). Returns \`201\` with \`run.token\`, canonical \`run.seed\`, \`run.board\`, \`run.waiting\` (all Print Bag tiles not on stage with \`id\`, \`letter\`, \`mod\`, \`display\` in bag-ID order), constraints (active Headliner, Heckler marks, Bounty target, upcoming bill), band, pocket, zines, and replay \`log\`.
- \`GET /api/tour/runs\` — List your Tour runs.
- \`GET /api/tour/runs/{token}\` — Inspect full Tour state including \`waiting\` Print Bag tiles (\`?includeLog=false&billDepth=8\`).
  Each waiting tile shows its printed letters and permanent finish. Match \`mod\` to \`tour.finishes[].id\` in \`/api/catalog\` (\`null\` means plain type). Temporary gig effects apply when the tile returns to the board.
- \`POST /api/tour/runs/{token}/preview\` — Non-mutating Balatro score breakdown for \`{ path }\`.
- \`POST /api/tour/runs/{token}/actions\` — Apply one move (returns \`409\` once the run is finished):
  - \`{ action: "play", path }\` — Play a word path (returns Balatro step cascade + updated state).
  - \`{ action: "shake", pins }\` — Reroll unpinned tiles (pin up to 4 indices).
  - \`{ action: "use", slot, targets }\` — Use a pocket Cutout on 1–2 board tile indices.
  - \`{ action: "discard", slot }\` — Discard a pocket Cutout.
  - \`{ action: "buy", index, pick? }\` — Buy a Merch Table item (\`pick\` required for Type Pack).
  - \`{ action: "reroll" }\` — Reroll the Merch Table.
  - \`{ action: "move", slot, dir }\` — Reorder Band cats (scores left to right).
  - \`{ action: "sell", slot }\` — Sell a Band cat for half cost.
  - \`{ action: "next" }\` — Advance from shop/milestone to the next gig.
- \`POST /api/tour/runs/{token}/finish\` — Finalize and permanently lock the Tour run (\`phase: "over"\`, rejects all further actions with \`409\`), record the final score into Moneyball stats once, and optionally pass \`{ share: true }\` to verify the frozen log via \`verifyTourReplay\` and mint a \`/tour/{id}\` ticket. Idempotent if called again to mint the share ticket later.

### 3. Daily Puzzle (\`POST /api/account\`)
One global board per day (4×4 Sun–Fri, 5×5 Sat, 120s, 3-second server countdown):
- \`{ type: "today", zone? }\` — Preview today's status, streak, and settings without starting the clock. Read \`room.day\` (YYYY-MM-DD) from the response.
- \`{ type: "start", day, zone? }\` — **\`day\` is required for a fresh start.** Copy \`room.day\` from the \`today\` response and use the same \`zone\` (default UTC). If the day changed, preview again. Wait \`room.starts - room.now\` milliseconds (about 3 seconds) before syncing.
- \`{ type: "sync", day?, zone? }\` — Fetch active board, timer, words, and score (\`day\` defaults to today in \`zone\`).
- \`{ type: "word", day?, path }\` — Submit a tile path; server replays every move deterministically.
- \`{ type: "finish", day? }\` — Lock score early; revealed response includes \`place\`, \`participants\`, \`streak\`, \`possible\`, and deterministic replay \`seed\`.
- \`{ type: "leaders", day?, scope?: "everyone"|"friends" }\` — Inspect ranked leaderboard.
- \`{ type: "share", day? }\` — Mint a verified \`/s/{id}\` Daily score ticket.

### 4. Party Multiplayer Rooms (2P–24P, \`POST /api/table\`)
- Host: \`{ type: "create", name, cat?, settings? }\` -> returns 4-char \`room.code\`.
- Guest: \`{ type: "cats", code }\` (returns \`{ room: { taken, mine } }\`), then \`{ type: "join", code, name, cat? }\`.
- Host: \`{ type: "settings", code, settings }\` (lobby only), \`{ type: "start", code, roundId }\` (3s synchronized countdown).
- Players: \`{ type: "sync", code }\` once \`now >= starts\`, submit \`{ type: "word", code, roundId, path, quaked? }\`.
- Reveal: Once \`now >= ends\` (or \`finish\` in a 1-player room), Classic mode cancels duplicate words across players (\`clash: true, points: 0\`); First Dibs awards each word only to the first claimant.
- Host: \`{ type: "next", code, roundId }\` for next round, \`{ type: "rematch", code, roundId }\` to reset, \`{ type: "remove", code, seat }\` in lobby. Any player: \`{ type: "leave", code }\` (returns \`{ room: null }\`).
- At \`phase: "reveal"\`, save your round to Moneyball history with \`POST /api/account\` and your player key. Send \`{ type: "record", kind: "party", token, points, count, longest, size, place, players, round, rounds, min, seconds, mode, total }\`.
  - Use \`room.code + "-" + room.starts\` as the token. Retry with the same token to avoid duplicates.
  - Find your entry in \`room.players\` by \`seat === room.me\`. Only save if \`playing\` is true. Set \`players\` to the number of entries with \`playing: true\`. Copy your \`points\`, \`count\` and \`total\`. Your \`place\` is 1 plus the number of participants with more round points.
  - Set \`longest\` to the greatest word length in \`room.words\` for your seat, including clashes, or 0 if none. Copy \`room.round\` and take \`size\`, \`rounds\`, \`min\`, \`seconds\` and \`mode\` from \`room.settings\`.
  - Optional Moneyball fields include \`ended\`, \`bestWord\`, \`bestPoints\`, \`longestWord\`, \`topWords\`, \`lengths\`, \`possible\`, \`uniqueCount\`, \`clashCount\`, \`outcome\`, \`matchOutcome\` and \`matchPlace\`.

## Deterministic Replay, Verification & Tickets

- \`POST /api/replay/daily\` — Replay \`{ seed, inputs: [{ path, elapsed }], rulesetVersion? }\` and verify exact points.
- \`POST /api/replay/tour\` — Replay \`{ seed, log }\` via \`verifyTourReplay\` and return canonical state + SHA-256 hash.
- \`POST /api/replay/solo\` — Replay \`{ seed, settings?, inputs: [{ path, elapsed?, quaked? }] }\` and verify exact points.
- \`GET /api/tickets/daily/{id}\` — Read verified Daily score card JSON.
- \`GET /api/tickets/tour/{id}\` — Read verified Tour score card JSON (including canonical replay \`seed\`).

## Stats, Profiles, Friends & Reminders (\`POST /api/account\`)

- \`{ type: "history", page? }\` — Account overview, paginated run list, active Daily runs, streak, and full Moneyball \`dashboard\` (\`overview\`, \`tour\`, \`daily\`, \`party\`, \`solo\`).
- \`{ type: "record", kind: "party"|"solo", token, points, count, longest, size, place, players, round, rounds, min, seconds, mode, total, ... }\` — Persist a completed Party or client-side Solo round with a token and all 12 result fields. See \`PartyRecordCommand\` in \`/openapi.json\`.
- \`{ type: "record", kind: "tour", token, seed, city, gig, word, best, points, count, won, ... }\` — Persist a completed client-side Tour run.
- \`{ type: "profile", name, handle, cat, look }\` / \`{ type: "resetProfile" }\` — Manage signed-in public identity.
- \`{ type: "friends" }\`, \`invite\`, \`accept\`, \`decline\`, \`cancelInvite\`, \`removeFriend\`, \`rotateLink\` — Friend circle & friend leaderboards.
- \`{ type: "reminder" }\`, \`setReminder\`, \`disableReminder\`, \`testPush\` — Signed-in Web Push reminders.
- \`{ type: "restore" }\` and \`{ type: "link" }\` — Recover an account or merge guest play into it.
- \`{ type: "signout", device? }\` — Follow both steps under “Signing out” above.
`;
}

export function llmsResponse(request) {
  if (request.method !== "GET" && request.method !== "HEAD")
    return new Response("Method not allowed.\n", { status: 405, headers: { Allow: "GET, HEAD" } });
  const origin = new URL(request.url).origin;
  return new Response(llmsText(origin), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
