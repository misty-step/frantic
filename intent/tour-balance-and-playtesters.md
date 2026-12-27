# Tour Mode Balance Audit & Blind Playtesters

Give Frantic a fast, model-native game-balance workflow and real blind UI playtesters grounded in actual player feedback (such as `Bounty Cat × Copycat` snowballing to 1,036,497 pts on City 8 seed `M3WJ5X`, and `Quake Cat + Scorched Earth` creating an un-telegraphed unplayable board).

1. Reproduce a Tour by code in the CLI and check at least 500 seeds for lockouts and economy spikes.
2. Three distinct blind players test the UI for learning, strategy and mobile risk.

## 1. Thin Headless Engine CLI & Invariants
- Expose a clean, lightweight headless CLI over `public/tour-engine.js` so any reasoning agent can play full multi-city runs (shop, rerolls, Cutouts, band ordering, shakes, Headliner lookahead) without browser overhead or maintaining a brittle permanent bot framework.
- Check hard gameplay invariants across 500+ seeds:
  - **Zero unplayable board softlocks** (especially under `Scorched Earth` when shakes are exhausted).
  - **Combo & economy spike telemetry** measuring pick-rate/score distribution for every cat, two-cat synergy (including `Bounty Cat × Copycat` and `Double-Take`), and city target curve.
- Run adversarial frontier power-player exploration + a 500-seed Monte Carlo sweep and publish a concise, evidence-backed balance report (`docs/tour-balance-audit.md`) identifying:
  - Cheap auto-win combos vs. earned Balatro-style high-roll builds we should preserve,
  - Dead/trap cats,
  - Exact `Scorched Earth` softlock frequency and telegraphing gaps,
  - Specific recommended tuning and anti-softlock changes (do NOT nerf joy into blandness).

## 2. Blind Simulacra Playtesters (`automations/simulacra/*.md`)
Add concise, zero-rubric blind player personas under `automations/simulacra/` so Overmind Simulacra can playtest real Frantic UI builds across distinct human archetypes:
1. `casual-word-player.md` — First-time Wordle/Boggle fan playing intuitively; tests clarity, onboarding, and whether losses feel fair.
2. `balatro-grinder.md` — Min-maxing roguelike veteran who rearranges band order, reads tooltips, chases multiplicative breaks and economy snowballs, and tests whether late cities stay tense.
3. `risk-taker-mobile.md` — Mobile (390px) player who commits to aggressive shake/burn builds (`Quake Cat`, `Pyro Cat`) and tests whether upcoming Headliners (`Scorched Earth`) are clearly telegraphed before committing.
