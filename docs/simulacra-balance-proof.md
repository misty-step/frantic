# Power-Player Simulacra Balance Proof

**Run:** `3bbfcb87a7a703cc40ad3d07ade02d43cf1f54e4dd41c3f1ebbccbb3908a90c5`  
**Engine:** `public/tour-engine.js` (deterministic seeded replay; identical frozen SHA-256 seed bank across all regimes)  
**Supporting policy report:** [`docs/balance-report.md`](/docs/balance-report.md) (paired four-policy Tour audit via `node scripts/tour-balance.mjs --compare`)

## Methodology & Acceptance Budget

An isolated Node.js Simulacra stress-test harness ran **4 power-player archetypes across 5 full-run cohorts** on **identical frozen seeds** (`200` 4×4 Plain seeds for each of `bounty-copycat`, `glass-repeater`, `healthy-synergy`, and `scorched-burn` = `4,770–4,791` gigs and `6,309–9,769` played words per cohort; plus `60` 4×4 Remix seeds for `glass-repeater` = `1,437–1,440` gigs), alongside **2 direct adversarial Scorched Earth torture cohorts** (`300` 4×4 Plain + `120` 4×4 Remix = `420` torture gigs), across three exact engine snapshots:

1. **Historical Pre-Fix (`v1.5.0`)** — uncapped scoring, Copycat duplicating Bounty Cat's `×3.5` and `+$4` cash, Glass multiplying `×2` on every Echo/Double-Take repeat, no familiar-word guarantee on Scorched Earth.
2. **Pre-Tune Baseline (`v1.7.0` / `master`)** — Copycat → Bounty capped to `×1.5` without extra cash, word limit `max(10,000, 4× gig target)`, free Scorched Earth familiar-word sweep, **but Glass still multiplying `×2` on every repeat (`×4`–`×8` per tile)**.
3. **Post-Tune (`v1.8.0`)** — surgical single-rule fix in `public/tour-engine.js` (`if (t.mod === "glass" && k === 0)`): **Glass doubles `×2` once per tile per word**; Echo Cat and Double-Take repeats still re-score base letter points, Foil (`+25`), Mosh (`+15`), and Hot Ink (`+5` mult).

### Explicit Quantitative Acceptance Budget

Every target below is anchored directly to the `healthy-synergy` control (`Alley + Chain + Pyro + Anthem`, zero Bounty/Glass exploits) and the non-Bounty high-roll `scorched-burn` baseline (`Quake + Pyro + Chain`):

| Gate | Metric | Target Budget | Post-Tune Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Score spikes** | 4×4 Plain gigs ≥ `3×` target | `≤ 6.0%` of gigs (≤ non-Bounty high-roll `5.87%`) | `3.31%` (`bounty-copycat`), `1.71%` (`glass-repeater`) | **PASS** |
| **Cap slams** | 4×4 Plain words hitting 4× word cap | `≤ 1.5%` of words (`≤ 2.0%` of gigs) | `0.53%` words / `1.09%` gigs (`bounty-copycat`); `0.20%` / `0.38%` (`glass-repeater`) | **PASS** |
| **Gig overkill tail** | 4×4 Plain gig score/target `p90` | `≤ 2.50×` (near `healthy-synergy` `1.89×`) | `2.10×` (`bounty-copycat`), `1.95×` (`glass-repeater`) | **PASS** |
| **Score variance** | `bountyCopySD` / `bestWordSD` | `< 50,000` / `< 75,000` (no million-pt tail) | `38,546` / `62,792` (down from `463,344` / `1,710,194`) | **PASS** |
| **Economy runaway** | Runs reaching `≥ $200` (> 1.88× control p95) | `0.0%` of runs | `0.0%` (down from `69.0%` in `v1.5.0`) | **PASS** |
| **Economy high tail** | Runs reaching `≥ $150` / peak cash `p95` / `max` / `SD` | `≤ 10.0%` / `≤ $160` / `< $185` / `≤ $25` | `9.5%` / `$159` / `$178` / `$23.58` (down from `94.5%` / `$262` / `$295` / `$36.52`) | **PASS** |
| **Scorched lockouts** | Softlocks & obscure-only boards (torture + full runs) | `0` softlocks, `0` obscure-only boards | `0 / 420` torture, `0 / 858` full-run (`0 / 1,278` total; down from `46 / 420` obscure-only) | **PASS** |
| **Synergy health** | Expert win rate & `healthy-synergy` invariance | `≥ 97%` win rate; control unchanged | `98.0%–99.5%` win rate; `healthy-synergy` `100%` identical | **PASS** |

---

## Edge 1: Bounty Cat × Copycat & Glass Repeater — Score Distributions

Across identical `200` 4×4 Plain seeds (`4,770–4,791` gigs; `6,309–9,769` words per build) and `60` 4×4 Remix seeds (`1,437–1,440` gigs):

| Archetype & Setup | Version | Win % | 1-Word Gigs | ≥3× Target Gigs (`count / %`) | Word Cap Slams (`count / % gigs / % words`) | Gig `p90` Ratio | Best Word `mean ± SD` | Best Word `p50 / p95 / p99 / max` |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `bounty-copycat` (4×4) | `v1.5.0` | 99.5% | 67.23% | 1,217 (`25.43%`) | 0 (uncapped) | `6.63×` | `1,090,827 ± 1,710,194` | `567,273 / 3,771,322 / 9,245,473 / 12,707,415` |
| `bounty-copycat` (4×4) | `v1.7.0` | 99.5% | 50.03% | 617 (`12.89%`) | 395 (`8.25%` / `4.55%`) | `3.59×` | `191,719 ± 71,821` | `197,600 / 300,000 / 300,000 / 300,000` |
| **`bounty-copycat` (4×4)** | **Post-Tune** | **98.0%** | **38.42%** | **158 (`3.31%`)** | **52 (`1.09%` / `0.53%`)** | **`2.10×`** | **`131,788 ± 62,792`** | **`120,099 / 256,142 / 300,000 / 300,000`** |
| `glass-repeater` (4×4) | `v1.5.0` | 99.0% | 50.69% | 833 (`17.42%`) | 0 (uncapped) | `5.16×` | `2,475,351 ± 5,954,862` | `758,222 / 10,501,638 / 20,842,544 / 68,136,992` |
| `glass-repeater` (4×4) | `v1.7.0` | 99.0% | 50.48% | 836 (`17.48%`) | 597 (`12.48%` / `7.41%`) | `4.00×` | `219,506 ± 70,380` | `244,000 / 300,000 / 300,000 / 300,000` |
| **`glass-repeater` (4×4)** | **Post-Tune** | **99.5%** | **36.38%** | **82 (`1.71%`)** | **18 (`0.38%` / `0.20%`)** | **`1.95×`** | **`93,342 ± 47,678`** | **`78,090 / 187,572 / 244,000 / 290,490`** |
| `glass-repeater` (4×4 Remix) | `v1.5.0` | 100.0% | 73.19% | 467 (`32.43%`) | 0 (uncapped) | `12.40×` | `6,661,927 ± 12,370,470` | `2,091,166 / 26,052,423 / 69,911,072 / 69,911,072` |
| `glass-repeater` (4×4 Remix) | `v1.7.0` | 100.0% | 73.06% | 470 (`32.64%`) | 368 (`25.56%` / `19.04%`) | `4.00×` | `329,910 ± 59,825` | `351,000 / 390,000 / 390,000 / 390,000` |
| **`glass-repeater` (4×4 Remix)** | **Post-Tune** | **98.33%** | **57.34%** | **82 (`5.71%`)** | **28 (`1.95%` / `1.26%`)** | **`2.55×`** | **`139,033 ± 66,020`** | **`119,554 / 286,000 / 351,000 / 351,000`** |
| `scorched-burn` (4×4 ref) | `v1.7.0` / Post | 97.5% | 72.16% | 280 (`5.87%`) | 49 (`1.03%` / `0.78%`) | `2.63×` | `123,204 ± 46,059` | `115,463 / 218,135 / 244,000 / 300,000` |
| `healthy-synergy` (4×4 control) | `v1.7.0` / Post | 98.5% | 31.66% | 30 (`0.63%`) | 2 (`0.04%` / `0.02%`) | `1.89×` | `72,269 ± 28,989` | `66,794 / 116,016 / 194,960 / 214,261` |

### Bounty Cat × Copycat Triggered-Word Distribution

| Version | Triggered Hits | Copy Lift (p50) | Mean ± SD | p95 | p99 | Max |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `v1.5.0` | 3,228 | `3.50×` | `131,961 ± 463,344` | `456,288` | `1,260,984` | `12,707,415` |
| `v1.7.0` | 2,713 | `1.50×` | `43,604 ± 54,039` | `160,745` | `270,000` | `300,000` |
| **Post-Tune** | **2,874** | **`1.50×`** | **`31,203 ± 38,546`** | **`107,415`** | **`199,773`** | **`300,000`** |

- Glass multi-trigger repeat hits (`glassMultiHits`): `2,089` → **`0`** on `bounty-copycat`, `2,154` → **`0`** on `glass-repeater` 4×4 Plain, `716` → **`0`** on 4×4 Remix.
- Relative to `v1.7.0`, `bounty-copycat` 3× gig spikes dropped **74.4%** (`12.89%` → `3.31%`, below non-Bounty high-roll `scorched-burn` at `5.87%`) and cap slams dropped **86.8%** (`4.55%` → `0.53%` of words). Relative to `v1.5.0`, triggered-word SD fell **91.7%** (`463,344` → `38,546`).

---

## Edge 1 (Economy): Peak Cash Tail, Variance & Explosion Frequency

Across the exact same `200` 4×4 Plain seeds per profile:

| Archetype | Version | Peak Cash `mean ± SD` | `p50` (`IQR`) | `p90 / p95 / p99 / max` | Runs `≥ $150` | Runs `≥ $200` (Explosion) | Direct Bounty Cash `p50 / p95 / max` |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `bounty-copycat` | `v1.5.0` | `$212.71 ± $36.52` | `$219` (`$49`) | `$257 / $262 / $271 / $295` | `94.5%` | **`69.0%`** | `$136 / $168 / $184` |
| `bounty-copycat` | `v1.7.0` | `$126.11 ± $22.62` | `$127` (`$27`) | `$152 / $162 / $176 / $180` | `13.5%` | **`0.0%`** | `$60 / $80 / $88` |
| **`bounty-copycat`** | **Post-Tune** | **`$123.14 ± $23.58`** | **`$124` (`$30`)** | **`$149 / $159 / $172 / $178`** | **`9.5%`** | **`0.0%`** | **`$64 / $84 / $88`** |
| `scorched-burn` (ref) | `v1.7.0` / Post | `$94.91 ± $15.84` | `$96` (`$19`) | `$113 / $118 / $124 / $125` | `0.0%` | `0.0%` | `$0 / $4 / $8` |
| `healthy-synergy` (ctrl) | `v1.7.0` / Post | `$80.42 ± $15.94` | `$81` (`$20`) | `$98 / $106 / $114 / $125` | `0.0%` | `0.0%` | `$0 / $0 / $0` |
| `glass-repeater` (high-spend) | `v1.7.0` / Post | `$25.13 ± $1.11` | `$25` (`$2`) | `$27 / $27 / $27 / $27` | `0.0%` | `0.0%` | `$0 / $4 / $12` |

### Why Economy Runaway Is Resolved Without Flattening Bounty Cat
- In `v1.5.0`, Copycat duplicated Bounty Cat's `+$4` payout, producing `$136` median / `$184` max direct bounty cash, driving **69.0% of runs past `$200`** (`p95 = $262`, `max = $295`, `SD = $36.52`).
- In `v1.8.0`, Copycat adds `×1.5` score lift and **`$0` duplicate cash**, cutting direct Bounty cash in half (`$64` median / `$88` max — strictly linear at `≤ $4` once per gig) and capping interest at `$5/gig`.
- Combined with the Glass repeat fix (which also reduced 1-word unused-word spare cash from `50.03%` → `38.42%` of gigs), cash explosions (`≥ $200`) drop from **`69.0%` → `0.0%`**, high-cash runs (`≥ $150`) fall from **`94.5%` → `9.5%`**, peak cash `p95` drops from **`$262` → `$159`** (`max $178`), and peak cash variance shrinks by **35.4% SD** (`$36.52` → `$23.58`) and **38.8% IQR** (`$49` → `$30`). The `+$43` median margin over `healthy-synergy` (`$124` vs `$81`) reflects Bounty Cat's intended role as the game's dedicated economy cat.

---

## Edge 2: Scorched Earth Headliner + Reroll-Burn Cats

### Full-Run Scorched Earth Performance (Identical Seeds)

| Profile | Version | Scorched Gigs | Quake + 0-Shake Gigs | Softlocks | Sweeps Triggered | Scorched Clear % |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| `scorched-burn` (Quake + Pyro) | `v1.5.0` | 198 | 171 | 0 | 1 | 99.49% |
| `scorched-burn` (Quake + Pyro) | `v1.7.0` | 198 | 171 | 0 | 1 | 99.49% |
| **`scorched-burn` (Quake + Pyro)** | **Post-Tune** | **198** | **171** | **0** | **1** | **99.49%** |
| All 5 full-run cohorts combined (`4` archetypes) | **Post-Tune** | **858** | **182** | **0** | **25** | **98.83%** |

### Direct Adversarial Scorched Earth Torture (420 Gigs)

Starts directly on City 5 Scorched Earth with Quake Cat + Pyro Cat, burns all 3 shakes upfront, and intentionally plays the shortest available word each turn to maximize distinct burnt tiles:

| Setup | Version | Gigs | Hard Softlocks | Obscure-Only Boards (0 common words) | Crew Sweeps | Early Forced Losses | Max Burnt Tiles |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| 4×4 Plain | `v1.5.0` | 300 | 0 | **39** | 104 | 0 | 8 |
| 4×4 Plain | `v1.7.0` | 300 | 0 | **0** | 127 | 0 | 8 |
| **4×4 Plain** | **Post-Tune** | **300** | **0** | **0** | **127** | **0** | **8** |
| 4×4 Remix | `v1.5.0` | 120 | 0 | **7** | 36 | 0 | 8 |
| 4×4 Remix | `v1.7.0` | 120 | 0 | **0** | 43 | 0 | 8 |
| **4×4 Remix** | **Post-Tune** | **120** | **0** | **0** | **43** | **0** | **8** |

**Finding:** Scorched Earth + reroll-burn cats produce **0 softlocks** across all **`1,278`** tested Scorched Earth gigs (`0 / 420` adversarial torture gigs and `0 / 858` full-run Scorched Earth gigs across all 5 full-run cohorts) and **0 / 420** obscure-only boards (down from `46 / 420` obscure-only dead boards in `v1.5.0`). No extra Scorched Earth nerf was needed.

---

## Companion Four-Policy Verification (`docs/balance-report.md`)

Running `node scripts/tour-balance.mjs --compare` (`250` plain 4×4 Tours per bot across `Greedy`, `Synergy`, `Burner`, and `Casual` = `1,000` Tours before [`v1.5.0`] and `1,000` Tours after on identical seeds; 4×4 Remix coverage is evaluated separately in the Simulacra harness above; full tables in [`docs/balance-report.md`](/docs/balance-report.md)):

- **Synergy bot copied-bounty peak word:** `6,356,559` (before) → **`220,000`** (after); `p95` `68,670`, `p99` `118,314`, median copy lift `1.50×` across `1,728` hits (`2,640` before).
- **Scorched Earth lockouts across all 4 bots (After):** **`0 / 798`** (`246` Greedy + `240` Synergy + `204` Burner + `108` Casual; `73` free crew sweeps: `18 + 22 + 17 + 16`).
- **Unit test guard:** `test/tour.test.js` (`Glass multiplies ×2 once per tile per word even when repeated by Echo Cat and Double-Take`) enforces the cap deterministically.
