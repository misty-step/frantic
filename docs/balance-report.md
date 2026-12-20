# Tour balance: copied bounties and burnt boards

**Synergy bot’s peak copied bounty: 6,356,559 → 300,000 points.** No stranded boards in 799 Scorched Earth gigs under the new rules. Copycat still boosts the marked play, but now adds ×1.5 instead of another ×3.5. Scorched Earth now also redeals boards with only obscure words, even with no shakes left.

Each bot plays 250 plain 4×4 Tours from Seattle through Brooklyn, using the same seeds and real shop, deals and scoring before (v1.5.0) and after. Reproduce with `node scripts/tour-balance.mjs --compare`. These are stress tests, not predictions of human win rates.

- **Greedy:** best immediate score across the dictionary; shake when behind pace.
- **Synergy:** hunt Bounty Cat with Copycat on its left, repeated tiles and Glass. Take a marked word worth at least half the best available score.
- **Burner:** seek Quake Cat and Pyro Cat. Spend all three shakes before the first play, even against Scorched Earth.
- **Casual:** favor familiar words of five letters or fewer, stretch if behind after two plays, and skip shop rerolls.

## Survival and Scorched Earth

A win clears all 24 gigs. A lock means no legal word, shake or helpful Cutout, or a forced loss before turn five. Sweeps count free redeals after a play. Quake tests count Scorched Earth encounters with Quake Cat and all shakes spent.

| Bot | Rules | Tour win | Locks / Scorched Earth gigs | Sweeps | Quake tests | Best word |
|---|---|---|---|---|---|---|
| greedy | Before | 77.2% | 0/246 | 9 | 22 | 229492 |
| greedy | After | 77.6% | 0/246 | 18 | 22 | 94689 |
| synergy | Before | 82.8% | 0/245 | 8 | 41 | 6356559 |
| synergy | After | 80.0% | 0/241 | 9 | 44 | 300000 |
| burner | Before | 56.4% | 0/207 | 11 | 181 | 368676 |
| burner | After | 50.4% | 0/204 | 17 | 178 | 162897 |
| casual | Before | 1.2% | 0/105 | 8 | 0 | 89119 |
| casual | After | 0.4% | 0/108 | 16 | 0 | 44247 |

## Does copying Bounty Cat dominate?

A copied bounty requires Copycat immediately left of Bounty Cat. Clear rates compare gigs with the active pair against all other gigs from Oakland on. Purchases depend on survival, so this is not a controlled comparison. For each marked hit across **all** cities, lift compares that exact play with Copycat removed. The p95 and p99 columns give the scores at or below which 95% and 99% of those hits fell.

| Bot | Rules | Pair / other clear | Hits | Median lift | p95 | p99 | Max |
|---|---|---|---|---|---|---|---|
| greedy | Before | 98.4% / 98.7% | 377 | 3.50× | 108817 | 175359 | 229492 |
| greedy | After | 97.9% / 98.8% | 247 | 1.50× | 64512 | 84483 | 94689 |
| synergy | Before | 99.0% / 99.3% | 2640 | 3.50× | 212574 | 483030 | 6356559 |
| synergy | After | 98.7% / 100.0% | 1723 | 1.50× | 118755 | 206325 | 300000 |
| burner | Before | 97.8% / 97.6% | 705 | 3.50× | 162445 | 228967 | 368676 |
| burner | After | 95.8% / 97.4% | 525 | 1.50× | 75970 | 107671 | 134266 |
| casual | Before | 91.6% / 80.7% | 187 | 3.50× | 52479 | 74652 | 89119 |
| casual | After | 88.5% / 80.4% | 148 | 1.50× | 22491 | 38981 | 44247 |

## Survival and city scores

Survival is the share of all starts that cleared the city. Points sum that city’s gigs only, including failed attempts, among players who reached it. Percentiles use nearest rank. A dash means nobody reached that city.

| Bot | City | Before: survival · median / p95 / p99 | After: survival · median / p95 / p99 |
|---|---|---|---|
| greedy | Seattle | 100.0% · 4614 / 6718 / 10343 | 100.0% · 4578 / 6384 / 9054 |
| greedy | Portland | 99.6% · 14322 / 21735 / 33402 | 100.0% · 13899 / 20611 / 23517 |
| greedy | Oakland | 98.8% · 32680 / 43779 / 75717 | 98.8% · 32680 / 42081 / 47901 |
| greedy | Austin | 96.8% · 57362 / 75287 / 101631 | 96.4% · 56580 / 70554 / 76175 |
| greedy | Memphis | 94.0% · 88281 / 117447 / 129571 | 93.2% · 87692 / 113914 / 123693 |
| greedy | Nashville | 90.4% · 128475 / 170013 / 225805 | 90.0% · 127460 / 151973 / 178015 |
| greedy | Detroit | 84.4% · 174101 / 220071 / 289319 | 84.0% · 173036 / 202701 / 220978 |
| greedy | Brooklyn | 77.2% · 238532 / 285495 / 329265 | 77.6% · 238032 / 276279 / 297585 |
| synergy | Seattle | 100.0% · 4602 / 6840 / 10468 | 100.0% · 4578 / 6454 / 9311 |
| synergy | Portland | 99.6% · 14406 / 30793 / 43641 | 100.0% · 13412 / 19304 / 25147 |
| synergy | Oakland | 97.6% · 35391 / 83127 / 196258 | 98.0% · 30897 / 52201 / 62808 |
| synergy | Austin | 96.0% · 67901 / 249640 / 428021 | 94.4% · 59557 / 107849 / 140313 |
| synergy | Memphis | 92.8% · 114081 / 486047 / 944374 | 89.6% · 99153 / 197341 / 261759 |
| synergy | Nashville | 90.8% · 173958 / 574982 / 843893 | 87.6% · 140668 / 279084 / 334461 |
| synergy | Detroit | 89.2% · 240347 / 672595 / 1120844 | 83.2% · 196088 / 379240 / 456461 |
| synergy | Brooklyn | 82.8% · 288066 / 825718 / 2876816 | 80.0% · 267352 / 532193 / 687334 |
| burner | Seattle | 94.4% · 4395 / 6972 / 10666 | 94.8% · 4390 / 6860 / 9923 |
| burner | Portland | 89.6% · 16111 / 33502 / 48978 | 90.8% · 15281 / 25678 / 35507 |
| burner | Oakland | 86.8% · 38190 / 82962 / 110799 | 87.6% · 37388 / 62016 / 75949 |
| burner | Austin | 83.6% · 67057 / 124499 / 166326 | 82.4% · 64289 / 107681 / 119554 |
| burner | Memphis | 78.8% · 104317 / 185228 / 259224 | 75.6% · 100818 / 144177 / 171315 |
| burner | Nashville | 72.0% · 147700 / 249604 / 384709 | 68.4% · 143749 / 188709 / 216005 |
| burner | Detroit | 65.2% · 197994 / 304690 / 438021 | 61.2% · 188481 / 250347 / 295849 |
| burner | Brooklyn | 56.4% · 260329 / 403546 / 672397 | 50.4% · 251554 / 327166 / 354019 |
| casual | Seattle | 86.4% · 3559 / 4350 / 4896 | 87.2% · 3552 / 4333 / 4883 |
| casual | Portland | 72.4% · 11689 / 17733 / 26128 | 70.8% · 11575 / 13861 / 15888 |
| casual | Oakland | 40.8% · 26865 / 34498 / 50134 | 38.4% · 26771 / 32248 / 38402 |
| casual | Austin | 20.8% · 48336 / 58655 / 79999 | 19.6% · 48676 / 58889 / 60778 |
| casual | Memphis | 9.6% · 77089 / 102632 / 114961 | 8.4% · 76521 / 86068 / 87527 |
| casual | Nashville | 4.0% · 95561 / 140605 / 148845 | 2.4% · 72116 / 121369 / 124339 |
| casual | Detroit | 1.6% · 146771 / 169963 / 169963 | 1.2% · 156751 / 169963 / 169963 |
| casual | Brooklyn | 1.2% · 222941 / 228845 / 228845 | 0.4% · 202585 / 225800 / 225800 |
