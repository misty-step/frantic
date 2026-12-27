# Frantic — Dark Phaedrus R2 Polish (Two-Player Results & Input Cues)

1. Every digit fits in the standings.
2. Awards tell the truth about ties and use the correct singular and plural.
3. An unreachable keystroke is visible and blocks submission of a shorter word.
4. Long names, chips, history and volume controls fit small screens.

## Why
Dark Phaedrus Round 2 rated live `https://frantic.mistystep.io` (v1.10.0) **8/10** (up from 7/10; 10 PASS, 2 PARTIAL, 0 FAIL). Every Cycle-1 blocker passed, and the audit said three small polish fixes on the two-player payoff screen and input feedback would freeze the game at ≥8.5/10.

## Pure User Outcomes
1. **Unclipped standings scores:**
   - On two-player (and multi-player) results screens at desktop (`1440×900`) and mobile (`390×844`), every player's total score — including the runner-up's right-overhanging italic digit and two- or three-digit totals — renders completely unclipped with breathing room on the right edge.
2. **Honest tied awards & proper pluralization:**
   - When players tie on a highlight/award (such as `"Most words"` or `"Most clashes"`), name every tied player or omit the award — never hand a tied award to only one player.
   - Pluralize rate labels correctly (`"1 word per minute"`, `"2 words per minute"` — never `"1 words per minute"`).
3. **Clear unreachable-keystroke cue:**
   - When a desktop player types a letter that cannot extend the current board path (e.g., typing `LAWZ` when there is no `Z`), show a brief, clear inline cue (such as a shake/flash and `"Not on the board"`) so a dropped typo never silently submits a different word on `Enter`.
4. **Breathing room & small-screen polish:**
   - Give found-word chips at least `8px` of vertical gap below `Clear` / `Submit` (currently `2px`).
   - Wrap long player names cleanly without mid-word breaks (like `"PHAEDRUSHOS / T"`) at `390px` in the highlights list.
   - When `My Games` contains only a single game, omit the redundant summary stat box above the row so the dialog stays tight and balanced.
   - Make the Settings volume slider hit area `>=44px` tall.
   - Keep solo play fitting comfortably at `320×568` and `1280×720` with minimal/no vertical clipping of `Finish round`, and avoid unnecessary clipping of found-word chips on mobile where space allows.

## Done Means Seen
Verified independently in a fresh browser across `1440×900` and `390×844` in both OS Light and Dark themes, including a real two-player round with a tie and a 1-word-per-minute highlight: standings totals are unclipped for both players, tied awards never pick a lone winner, singular `"1 word per minute"` reads cleanly, unreachable typed keys show a cue, chips sit `>=8px` below `Clear`/`Submit`, zero horizontal overflow, and zero console/page errors.
