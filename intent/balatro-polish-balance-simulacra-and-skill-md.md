# Balatro Polish, Expressive Cat Personas, Balance Simulacra & Canonical SKILL.md

Elevate Frantic's visual craft, tactile game feel, card clarity, and endgame balance per Phaedrus's live review, add a canonical project-owned `SKILL.md`, and run an empirical power-player balance evaluation in an isolated Boat harness.

1. Each bandmate is recognizable at a glance in either theme.
2. Browse adjacent cats with buttons or arrow keys and leave with a visible, tactile control.
3. Follow the scoring beats, feel pins and shakes and preview length bonuses with the accessible calculator.
4. Protect earned high rolls and playable boards with a seeded comparison of runaway combos and lockouts.
5. The root `SKILL.md` keeps the game, craft, balance and release checks reproducible.

## Outcomes

1. **Distinct, Expressive Cat Personas (Zero Generic Top-Hat Clones)**
   - Audit every cat illustration/avatar across the roster and modal views so each cat reads immediately as its persona at thumbnail and full scale — e.g., Pyro Cat must unmistakably feel fiery and pyromaniacal (warm ember/flame character energy, distinct silhouette/prop/expression), not a generic cat in a top hat with a slight tint.
   - Maintain crisp brand coherence with Frantic's visual system and clean transparent/consistent backgrounds across both Light and Dark OS themes (`prefers-color-scheme`, reacting live to theme changes).

2. **Modal Navigation & Tactile Controls**
   - Inside the cat detail modal, add smooth **Previous / Next cat** navigation (buttons plus Left/Right arrow keyboard support) so players can browse the entire roster without closing and reopening the modal.
   - Convert stray plain-text navigation links (including `"Go Home"` and comparable action links) into real tactile buttons with proper hover, active-press, focus-visible, and disabled states.

3. **Game Feel, Balatro-Style Scoring Tally & Accessible Word-Length Calculator**
   - Add crisp, juicy **pin** and **shake** micro-animations (respecting `prefers-reduced-motion`) when tiles are locked, scored, rejected, or triggered by cat abilities.
   - Build a **Balatro-style transparent score and multiplier tallying animation** on submitted words so players can watch base score, letter/tile bonuses, cat multipliers, and final word score step up cleanly in readable sequence instead of snapping straight to a total.
   - Expose an accessible, easy-to-find **word-length score calculator / breakdown** (keyboard and screen-reader friendly) so players can preview how length scaling and multipliers interact before committing a move.

4. **Power-Player Simulacra Balance Evaluation & Empirical Tuning**
   - In an isolated Boat test harness (reusing Frantic's existing deterministic replay / simulation tooling where helpful), run a power-player Simulacra stress test specifically targeting two community-reported balance edges:
     - **Bounty Cat × Copycat runaway combo:** measure score/economy explosion frequency, ceiling, and variance relative to healthy synergies.
     - **Scorched Earth headliner + reroll-burn cats:** measure dead-board / unplayable-hand rates and run-ending lockouts.
   - Tune balance cleanly **only where supported by simulation evidence** and re-run the identical simulation seeds blind before/after to prove both runaway ceilings and unplayable-board lockouts are resolved without flattening fun synergies. Record baseline vs. post-tune distributions in a concise proof artifact.

5. **Canonical Root `SKILL.md`**
   - Create a concise, accurate root `SKILL.md` documenting Frantic's product promise, architecture boundaries, design/motion invariants, simulation/eval workflow, telemetry hygiene, and live verification steps.

## Verification & Done Criteria
- Verify every modified flow on desktop (`1280px+`) and phone (`390px`) in **both Light and Dark OS themes**.
- Capture crisp visual proofs (screenshots + short walkthrough or motion capture showing cat modal prev/next navigation, expressive Pyro Cat & roster, tactile buttons, pin/shake juice, Balatro-style tally animation, and word-length calculator).
- Require an independent blind reviewer with fresh context and zero builder context before merging or releasing.
- Bump release cleanly from `master` and confirm live behavior and `/api/health` (if applicable) once shipped.
