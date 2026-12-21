# Power-Player Simulacra Balance Proof

Empirical before/after stress test run in an isolated Boat test harness on identical frozen seeds across **v1.5.0** (pre-balance), **v1.7.0** (Copycat→Bounty `×1.5`, gig word cap, Scorched Earth obscure-board rescue), and **v1.8.0 Post-Tune** (single-trigger Glass `×2` once per tile per word).

## Empirical Finding & Surgical Tune

- **Scorched Earth + reroll-burn cats (`Quake Cat` + `Pyro Cat`):** Already fully resolved in `v1.7.0`. Across **1,278** Scorched Earth gigs (858 full-tour + 420 adversarial torture gigs burning all 3 shakes upfront and intentionally playing shortest words to burn 8 spaces), `v1.5.0` produced **46 obscure-only dead boards** while `v1.7.0` and `v1.8.0` produced **0 softlocks**, **0 obscure-only boards**, and **0 forced early losses** (170 automatic stage-crew ash sweeps).
- **Bounty Cat × Copycat & Glass Repeaters (`Echo Cat` / `Double-Take`):** Under power-player bots that actively buy Glass Type Packs and Photocopy/Ink Wash, `v1.7.0` still allowed Glass to double `×2` on *every* Echo/Double-Take repeat (`×4`–`×8` per glass tile). That drove `bounty-copycat` p95/p99 above budget (`160,745` / `270,000`) with **395** artificial Gig Limit slams, and drove `glass-repeater` to **597** Gig Limit slams on 4×4 Plain (**368** on Remix) and **836** 3×-target spikes (28× the healthy synergy baseline).
- **Change shipped:** In `public/tour-engine.js`, Glass applies `×2 mult` on the tile's first trigger (`k === 0`) per word. Echo Cat and Double-Take repeats still re-score base letter points, Foil (`+25`), Mosh (`+15`), and Hot Ink (`+5 mult`).

## Edge 1: Bounty Cat × Copycat & Glass Repeaters vs. Healthy Synergies

200 identical frozen seeds (4×4 Plain, Seattle through Brooklyn; plus 60 seeds on 4×4 Remix).

| Profile | Version | Win % | 1-word % | 3× spikes | Cap slams | Bounty p95 / p99 | Best word median | Gig p90 ratio | Peak cash med |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `bounty-copycat` | v1.5.0 | 99.5% | 67.2% | 1,217 | 0 | 456,288 / 1,260,984 | 567,273 | 6.63× | $219 |
| `bounty-copycat` | v1.7.0 | 99.5% | 50.0% | 617 | 395 | 160,745 / 270,000 | 197,600 | 3.59× | $127 |
| **`bounty-copycat`** | **Post-Tune** | **98.0%** | **38.4%** | **158** | **52** | **107,415 / 199,773** | **120,099** | **2.10×** | **$124** |
| `glass-repeater` (4×4) | v1.5.0 | 99.0% | 50.7% | 833 | 0 | — (max 68.1M) | 758,222 | 5.16× | $26 |
| `glass-repeater` (4×4) | v1.7.0 | 99.0% | 50.5% | 836 | 597 | — (2,154 multi-glass) | 244,000 | 4.00× | $26 |
| **`glass-repeater` (4×4)** | **Post-Tune** | **99.5%** | **36.4%** | **82** | **18** | **— (0 multi-glass)** | **78,090** | **1.95×** | **$25** |
| `glass-repeater` (Remix) | v1.5.0 | 100.0% | 73.2% | 467 | 0 | — (max 69.9M) | 2,091,166 | 12.40× | $26 |
| `glass-repeater` (Remix) | v1.7.0 | 100.0% | 73.1% | 470 | 368 | — (716 multi-glass) | 351,000 | 4.00× | $26 |
| **`glass-repeater` (Remix)** | **Post-Tune** | **98.3%** | **57.3%** | **82** | **28** | **— (0 multi-glass)** | **119,554** | **2.55×** | **$25** |
| `healthy-synergy` (control) | v1.5.0 → Post-Tune | 98.5% | 31.7% | 30 | 2 | — | 66,794 | 1.89× | $81 |

**Key takeaway:** Post-tune drops `bounty-copycat` 3× spikes by **74%** (`617 → 158`), cuts artificial cap slams by **87%** (`395 → 52`), brings copied-bounty tails cleanly within budget (`p95 = 107,415`, `p99 = 199,773`), drops `glass-repeater` cap slams by **97%** (`597 → 18`) and brings its gig p90 ratio (`1.95×`) directly in line with healthy synergies (`1.89×`) — while preserving **98.0%–99.5%** expert win rates and leaving `healthy-synergy` completely untouched.

## Edge 2: Scorched Earth + Reroll-Burn Cats (`Quake Cat` + `Pyro Cat`)

- **Full-tour `scorched-burn` (200 seeds, spends all 3 shakes upfront every gig):** 198 Scorched Earth gigs (171 with Quake Cat & 0 shakes left), **0 softlocks**, **99.5%** Scorched Earth clear rate, **97.5%** full-tour win rate.
- **Adversarial Scorched Earth torture (420 direct City 5 Headliner gigs with Quake Cat + Pyro Cat, 0 shakes left, deliberately playing shortest words to maximize burnt tiles):**

| Torture Setup | Version | Gigs | Hard Locks | Obscure-Only Boards | Stage-Crew Sweeps | Forced Early Losses | Max Burnt Tiles |
|---|---|---:|---:|---:|---:|---:|---:|
| 4×4 Plain | v1.5.0 | 300 | 0 | 39 | 104 | 0 | 8 |
| **4×4 Plain** | **Post-Tune** | **300** | **0** | **0** | **127** | **0** | **8** |
| 4×4 Remix | v1.5.0 | 120 | 0 | 7 | 36 | 0 | 8 |
| **4×4 Remix** | **Post-Tune** | **120** | **0** | **0** | **43** | **0** | **8** |

See also `docs/balance-report.md` (reproduced via `node scripts/tour-balance.mjs --compare`) for the standard 4-policy (`greedy`, `synergy`, `burner`, `casual`) 250-seed distributions.
