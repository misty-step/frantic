# Frantic Deterministic Daily Replay Verification & Adversarial Balance Simulation Bots

1. Daily ranking requires a successful deterministic replay against the saved ruleset.
2. Four seeded play styles expose runaway scoring and forced dead ends before balance changes ship.

## Why
Real player feedback from Phaedrus's playtesters surfaced two concrete balance traps in Frantic Tour:
1. **"Bounty Cat × Copy Cat combo is too broken"** (million-point runaway boards on a single word!).
2. **Scorched Earth headliner soft-locks** when paired with reroll-spending cats (*"I took the cat that gives 1.6x if you blow your rerolls, got major punished not realizing the headliner was Scorched Earth lol ended up with an unplayable board"*).

Simultaneously, Daily leaderboards need deterministic server-side replay integrity (inspired by `tibo.dog`, `X:2117043478140276847`) so leaderboard scores are backed by verifiable input replays rather than trusting client-posted totals.

## User Stories & Architecture Invariants

### 1. Pure Deterministic Replay Engine & Server Daily Verification
- Extract/enforce a **strictly pure simulation contract**: `(seed, inputs, rulesetVersion) -> score` completely decoupled from rendering, CSS transitions, WebAudio, and hitstop timers.
- Store `rulesetVersion` alongside Daily submissions so future balance updates never retroactively break or invalidate prior Daily replays.
- Verify submitted Daily runs server-side by replaying the recorded move sequence deterministically against the day's seed + `rulesetVersion` before recording official leaderboard ranks (rejecting tampered scores honestly).

### 2. Diverse & Adversarial Headless Balance Simulation Bots
- Build a fast headless simulation suite running **multiple distinct bot policies** (not a single greedy heuristic!):
  - *Greedy Word Bot* (highest-value immediate words)
  - *Synergy-Chaser Bot* (aggressively hunting **Bounty Cat × Copy Cat** and multiplicative stacks)
  - *Reroll-Burner Bot* (explicitly testing reroll-depleting cats into **Scorched Earth** and other punitive headliners)
  - *Casual / Short-Word Bot* (baseline average player survival curve)
- Measure real Tour survival rates, median/p95/p99 scores per city, unplayable-board soft-lock rate on **Scorched Earth**, and **Bounty Cat × Copy Cat** win/score multiplier dominance across hundreds of seeded runs.
- Tune **Bounty Cat × Copy Cat** scaling (preserving the joy of discovering a killer combo while preventing trivial infinite/million-point blowouts) and add fair **Scorched Earth** telegraphing/guardrails so players see the upcoming headliner cleanly and cannot hit an unavoidable zero-move soft-lock.
- Emit a concise balance telemetry report (`docs/balance-report.md` or run artifact) showing before vs after distributions across all 4 bot policies.

## Acceptance Criteria
- Automated tests prove `(seed, inputs, rulesetVersion) -> score` determinism across repeated runs, server rejection of spoofed Daily scores, and clean compatibility with stored `rulesetVersion`s.
- Headless 4-policy balance bot suite passes cleanly showing controlled **Bounty Cat × Copy Cat** p95/p99 curves and zero unavoidable **Scorched Earth** unplayable soft-locks.
- Zero regression to Frantic `v1.5.0` WebAudio synth, combo hitstop, verified `og:image` share cards, or OS Light/Dark parity on desktop & mobile.
