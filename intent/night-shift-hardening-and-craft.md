# Frantic — Night Shift Input, Focus, Mobile Stability & Honest Results Craft

1. Type or navigate by keyboard to spell, undo, clear and submit.
2. Join focuses the code and sends one request for a bad code.
3. Spelling leaves Finish round fixed in place.
4. History and results explain actual progress and keep the five best misses easy to see.
5. The passkey controls align, the cover loads cleanly and the identity holds in both themes.

## Why
Dark Phaedrus rated Frantic `7/10` — praising its bold cat/torn-type art direction, instant swipe feedback, honest daily lock warnings, and word-detail path replay — while catching four crisp playability flaws: desktop keyboard typing doesn't spell words, Join focuses the close button and sends triple 409s, tap-to-spell shoves `"Finish round"` down `28px` on mobile, `My Games` is bloated for 1 game, and results hype a 1-point minimum find.

## Pure User Outcomes
1. **Desktop type-to-spell:**
   - Players on desktop can type board letters directly to highlight and spell words (`Enter` submits, `Backspace` undoes last letter, `Escape` clears), while keeping existing arrow-key + Space support working.
2. **Join dialog focus & single request:**
   - Opening `"Join a game"` autofocuses the room code input (never the `X` close button). Pressing `Enter` on an invalid code displays `"No open room with that code."` inline without closing the dialog.
   - Submitting one invalid room code sends **one** `POST /api/table` request (fix triple-firing 409 retries).
3. **Steady mobile play controls:**
   - On `390×844` and `390×664`, reserve a fixed row for `Clear` / `Submit` during tap-to-spell so `"Finish round"` never jumps vertically (`0px` shift) and play fits comfortably without vertical overflow.
4. **Right-sized `My Games` & honest results:**
   - Trim duplicate box-score chrome (choose tabs OR box score), hide search/filter bars until meaningful history exists, and drop empty zero rows.
   - Stop calling a 1-point minimum word `"GALAXY BRAIN"` or showing `"#1 / Of 1"` as fake glory.
   - Distinguish **completion** from **accuracy** (`"2 of 151 words found"` instead of a confusing `"100% DONE"`).
   - Highlight the best 5 missed words and collapse the rest behind a disclosure toggle so results don't explode into a 3,000px dump.
5. **Visual & auth polish:**
   - Match widths of the two stacked passkey buttons on sign-in, remove the unused portrait preload warning, preserve acid-lime + bold display OS `prefers-color-scheme` Light & Dark parity, and establish root `IDENTITY.md` with honest `v0` rigor.

## Done Means Seen
Verified independently in a fresh browser across `1440×900` and `390×844` in both OS Light and Dark themes: typing selects board letters on desktop, Join autofocuses the code field and fires 1 request on bad code, `"Finish round"` stays rock-steady while spelling on phone, `My Games` is lean, and results highlight top 5 missed words cleanly with zero hype labels.
