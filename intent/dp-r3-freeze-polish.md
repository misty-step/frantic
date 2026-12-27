# Frantic — Dark Phaedrus Round-3 Freeze Polish

**Goal:** Resolve the 3 concrete defects found in Dark Phaedrus Round 3 (`8.5/10`, live post-`0cb6ee2d`) to push `https://frantic.mistystep.io` to **9+/10 ready to freeze**.

1. Invite and Copy link stay readable and tappable down to 320px.
2. Short phones can reach the entire standings list by scrolling the page.
3. An unknown page returns a themed HTTP 404 with a way home.
4. Help, word counts, feedback punctuation and points labels remain legible at the specified sizes.

## Required Changes (all measured on desktop 1440×900 + mobile 390×844, 390×664, 320×568, Light & Dark)

1. **N1 (HIGH) — Lobby `"Invite"` / `"Copy link"` button wraps mid-word on phones ≤414px:**
   - Reads `"Invi / te"` at `390px`, `375px`, `414px`, and `"In / vit / e"` at `320px`!
   - Stack the buttons or give them full card width below `430px` so `"Invite"` and `"Copy link"` always stay single-line (`white-space: nowrap`, comfortable `>=44px` tap height, zero overflow).

2. **N2 (MEDIUM) — Standings hide players on short phones (`390×664`, `320×568`):**
   - The inner score list scrolls with no visible cue, cutting off row 3 at `320px` and hiding the 4th player (the viewer!) at `390×664`.
   - Let the standings list grow naturally and let the page scroll so every player (especially "you") is visible without hidden inner clipping.

3. **N3 (MEDIUM) — Unknown route returns raw JSON `{"error":"Not found."}`:**
   - Keep the true HTTP `404` status, and return a small branded Frantic HTML 404 page with a clear `"Go home"` link (Light/Dark aware).

4. **Quick low-effort nits (while touching those components):**
   - At `320px`, ensure the `"How to play"` circle does not overlap the `FRANTIC` logo by 4px.
   - Keep `"15 of 113 words found"` together cleanly on narrow phones and match punctuation between `"Already found."` and `"Not on the board."`.
   - Desktop `"IN PLAY"` / `"POINTS"` label stays visually paired with its number.

## Verification
- Fresh isolated blind review required across `1440×900`, `390×844`, `390×664`, `320×568` (Light & Dark) before shipping live.
