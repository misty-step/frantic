# Tour balance audit

December 2026. Covers the Tour engine in `public/tour-engine.js` on a 4×4 board with plain type unless noted. Reproduce every number here with the two scripts below.

```sh
node scripts/tour-cli.mjs new M3WJ5X      # play it yourself: words, play, shake, buy, reroll, move, bill
node scripts/tour-audit.mjs               # 500 seeds × 8 cities; exits 1 on any softlock
node scripts/tour-audit.mjs --lab         # each cat alone on identical City 5 gigs
```

**Evidence.** The 500-seed Monte Carlo sweeps use a greedy player that sees every exact score, has a seeded random taste in cats and orders its band sensibly. One sweep plays only familiar words and shakes when behind pace. Variants spend every shake before the first word (`--shakes early`), know the whole lexicon (`--vocab all`) or chase one build (`--taste`). Two reasoning agents then played full tours through the CLI, trying to break the game. Agent A chased the Bounty Cat × Copycat report on seed `M3WJ5X`. Agent B ran Quake Cat and Pyro Cat into Scorched Earth on `F258BE`, where it plays in City 1, and on `M3WJ5X`, where it plays in City 8.

## Verdict

Tour is fair for an ordinary strong player and broken for an expert one. The greedy sweep reaches the end of Brooklyn in 62.6% of runs. Each headliner is the hardest gig in its city, and the median gig finishes at only 1.12–1.48× its target, so late cities stay tense. From City 2 gig 2 onward, a frontier player's best word beat the whole target in all 20 gigs. Sixteen of those gigs ended on that first word. In the other four (all of Austin and the Brooklyn headliner), the player spent cheap words on purpose to charge Pyro Cat or test burns. The same player hit 4,452,650 on one word in Memphis and finished with 13.7M. Three multiplicative levers and an overflowing wallet remove the ceiling. Fix the levers and leave the curve alone.

## Softlocks: Scorched Earth stranded about 1 headliner in 30

A softlock is a gig with no traceable word, no shake and no Cutout that helps. The gig can't continue and never ends, so the only way out is ending the tour.

| 500 seeds, before the fix | Scorched Earth gigs | Softlocks | Rate |
|---|---|---|---|
| Familiar words, shake when behind | 464 | 15 | 3.2% |
| Spend every shake first, as a Quake Cat chaser does | 319 | 11 | 3.4% |
| Whole lexicon | 490 | 3 | 0.6% |

Every Scorched Earth softlock followed the same pattern: four words played, eight burnt spaces and the remaining eight live tiles too scattered to spell anything. The whole-lexicon sweep also stranded one Censor gig (`K2LZTU`, City 7) with every tile live, so any headliner could strand a gig. The familiar-word sweep hit 18 more dead boards that only a shake rescued.

**Shipped fix.** A shake now tries up to eight seeded deals to give you at least one word. If the board ever has no word left, the stage crew sweeps away the ash and redeals every tile for free, whether or not you have shakes. After the fix:

| 500 seeds | Softlocks | Crew sweeps | Scorched Earth clear rate |
|---|---|---|---|
| Familiar words | 0 | 26 of 464 | 80.4% → 83.6% |
| Shakes first | 0 | 24 of 319 | 76.8% → 81.5% |
| Whole lexicon | 0 | 11 of 490 | — |
| Chasing Quake + Pyro, shakes first | 0 | 32 of 410 | 88.0% |
| Remix (100 seeds) and 5×5 (100 seeds) | 0 | 3 and 0 | — |

Scorched Earth is still the hardest headliner. Its clear rate is 83.6%, against 94.7–99.1% for the others. Agent B also tried to strand itself by hand and with its own throwaway burn search. It reported no stuck position, but that search isn't published, so the sweeps above are the evidence. A sweep helps whether or not you held a shake, so saving shakes never earns a worse redeal. Killing a board on purpose costs three cheap words, which roughly buys one extra full-board shake. We accept that.

**Telegraphing gaps.**
1. The Scorched Earth text never said shakes skip burnt spaces. Fixed: it now reads "Shakes skip burnt spaces", from the Merch Table before that city begins through the live gig ticket.
2. Nothing on Quake Cat's card connects spending shakes to a headliner that punishes an empty hand. *Recommend:* when Scorched Earth is this city's headliner, add a short note to Quake Cat's shop card: "Scorched Earth tonight: burnt spaces stay put."
3. A shake re-rolls the bounty tile, even when you pin it. *Recommend:* add "A shake moves the mark" to Bounty Cat's card.

## Cheap auto-wins

| Lever | Measured | Why it's cheap |
|---|---|---|
| **Copycat → Bounty Cat** | ×12.25 and $8 on the marked word. All 29 of the sweep's 5× spikes had both cats, 11 of them from City 3 onward. From City 3 on, 34% of the pair's gigs end on one word. For every cat other than Bounty Cat and Copycat, that rate is 5–9% over the same span (cat table). | Costs $11. Agent A had it running by City 3 gig 1, after one $4 reroll. The $8 per gig feeds interest and buys every later upgrade. |
| **Glass at the ends of a word with Echo Cat or Double-Take** | Every repeat doubles the multiplier again. One glass end with Echo is ×4. Double-Take with Copycat plays each glass tile three times, ×8 per tile. | Glass comes from $4 Type Packs. RETORT scored 460k from two glass tiles with no bounty. |
| **Copycat → Quake Cat** | ×2.56 after three shakes. | $11 again. From City 2 gig 2, single words beat the target before Bounty Cat arrived. |
| **Economy** | Peak cash has a median of $115 and a 90th percentile of $187. The Bounty chaser's median is $195. | Interest caps at $5 a gig, so cash above $25 earns nothing extra, yet the late shop has nothing left to buy. |

**Builds to keep, because they're earned.** Pyro Cat at +8: charging it takes cheap words and it keeps the charge between gigs. Its lab factor is ×1.36 at the cap, and pairs with it clear 98–99% of gigs with few spikes. Quake Cat turns a risky habit into a plan. In the 500-seed sweep that spends every shake first, 154 runs never owned Quake Cat and only 4.5% of them won. The 346 runs that bought it at some point won 18.5%. Players who chase Quake Cat and Pyro Cat from the start won 37.8%. Steady play wins 62.6%. Anthem Cat is the strongest solo cat at ×1.57, and it rewards long words. These are the Balatro-style high rolls worth protecting.

## Dead and trap cats

From the lab: each cat alone on the same 200 City 5 gigs, five words, every zine at level 3. A factor of 1.00 means no gain.

| Cat | Factor | Read |
|---|---|---|
| Anthem Cat | 1.57 | Strongest solo cat. Fine. |
| Heavyweight, Pyro Cat, Alley Cat | 1.33–1.36 | Healthy. |
| Echo Cat, Chain Cat, Double-Take | 1.24–1.27 | Healthy alone. Echo and Double-Take spike only with glass. Chain Cat goes dead for experts who win in one word. |
| Bounty Cat | 1.12 | **Trap alone, broken with Copycat.** Its value lives entirely in the pair. |
| Minimalist | 1.00 | **Dead.** Once the Riff and Hook zines level up, a strong player never prefers three- or four-letter words. Short Circuit cancels three-letter words outright. |
| Vowel Hoarder | 1.00 (cash only) | **Dead after City 3**, while money is already overflowing. Agent A sold it at City 3. |
| Quake Cat | 1.00 without shaking, ×1.6 with three | Correct by design. Its risk is telegraphing, not power. |

**Every cat in the 500-seed sweep** (familiar words, City 3 onward). Score columns divide the gig's final score by its target. "Best word p90" is the 90th percentile of the best single word over the target. A spike finishes at 5× the target or more.

| Cat | Offered | Bought when offered | Runs owning | Brooklyn win | Gig clear | Median | p90 | Max | Best word p90 | One-word clears | Spikes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Echo Cat | 1425 | starts in band | 500 | 62.6% | 97.3% | 1.17 | 1.49 | 5.67 | 0.93 | 7% | 2 |
| Alley Cat | 1748 | 75.3% | 365 | 63.6% | 97.8% | 1.17 | 1.48 | 8.82 | 0.95 | 7.6% | 2 |
| Minimalist | 1817 | 74.4% | 361 | 61.2% | 97.1% | 1.16 | 1.48 | 6.14 | 0.94 | 7% | 4 |
| Anthem Cat | 1690 | 71.3% | 345 | 64.6% | 98.1% | 1.18 | 1.53 | 7.54 | 1 | 8.3% | 3 |
| Chain Cat | 1657 | 77.9% | 374 | 63.9% | 97.5% | 1.18 | 1.53 | 6.05 | 0.91 | 5.3% | 1 |
| Heavyweight | 1862 | 73.2% | 350 | 60.9% | 97.2% | 1.16 | 1.47 | 8.82 | 0.89 | 5.5% | 4 |
| Double-Take | 1767 | 77.3% | 374 | 61.2% | 97.3% | 1.17 | 1.49 | 6.05 | 0.92 | 6.4% | 5 |
| Bounty Cat | 1732 | 69.4% | 338 | 62.1% | 97.6% | 1.17 | 1.6 | 8.82 | 1.38 | 15.4% | 11 |
| Copycat | 1756 | 73.8% | 355 | 62.8% | 97.6% | 1.18 | 1.67 | 8.82 | 1.31 | 13.7% | 11 |
| Pyro Cat | 1661 | 71.5% | 343 | 69.1% | 98.8% | 1.19 | 1.55 | 7.54 | 1.03 | 8.6% | 3 |
| Vowel Hoarder | 1832 | 71.7% | 345 | 62.6% | 97.2% | 1.16 | 1.46 | 6.05 | 0.85 | 5.4% | 2 |
| Quake Cat | 1693 | 73.7% | 355 | 67.6% | 98.4% | 1.16 | 1.48 | 8.82 | 0.92 | 6.6% | 7 |

The buyer's taste is a seeded shuffle, so every cat sells 69–78% of the time it's offered. The outcome columns carry the signal. Bounty Cat and Copycat stand out: their best-word p90 is well above the target (1.38 and 1.31, with Pyro Cat next at 1.03), and they're the only cats with double-digit one-word clear rates. Pyro Cat and Quake Cat lift Brooklyn wins to 67.6–69.1%, against 61–65% for the rest.

## City target curve

Greedy player, familiar words, 500 seeds. "Score / target" is the finishing score divided by the gig's target, measured on gigs that were cleared.

| City | Opening, Midnight, Headliner targets | Headliner clear rate | Average words used, Headliner | Median score / target |
|---|---|---|---|---|
| 1 Seattle | 540 · 1,050 · 1,700 | 100% | 1.9 | 1.37–1.48 |
| 2 Portland | 2,200 · 3,200 · 4,600 | 99.0% | 2.3 | 1.27–1.38 |
| 3 Oakland | 6,200 · 8,300 · 10,500 | 98.0% | 2.7 | 1.18–1.28 |
| 4 Austin | 12,500 · 15,200 · 18,200 | 96.7% | 3.1 | 1.18–1.19 |
| 5 Memphis | 21,000 · 24,000 · 27,800 | 94.0% | 3.3 | 1.15–1.19 |
| 6 Nashville | 31,500 · 35,400 · 40,000 | 94.7% | 3.4 | 1.13–1.18 |
| 7 Detroit | 44,300 · 49,400 · 55,000 | 92.1% | 3.7 | 1.12–1.17 |
| 8 Brooklyn | 61,000 · 67,500 · 75,000 | 88.7% | 3.8 | 1.12–1.15 |

The curve tightens smoothly. Opening and Midnight gigs clear about 99% of the time and headliners carry the risk. Leave the targets alone. Raising them to catch experts would crush everyone else.

## Recommended tuning

Ordered by impact. None of these is shipped yet.

1. **Copycat copies Bounty Cat's multiplier but not its $4.** This keeps the ×12.25 moment and cuts the money snowball in half.
2. **Glass doubles once per tile per word.** Echo Cat and Double-Take repeats still add the tile's points and Hot Ink, but don't double the multiplier again. This keeps glass at ×2 and removes the ×4–×8 stacking.
3. **Give late cash somewhere to go.** From City 5, sell one higher-tier offer at the Merch Table, such as a rare cat or a pre-finished glass tile, priced around $15–25. Or raise the reroll base by $1 per city.
4. **Minimalist:** change +3 and +1 mult into ×1.5 for three- and four-letter words. Short-word chains with Chain Cat and Pyro Cat then become a real strategy.
5. **Vowel Hoarder:** also add +1 mult for each unplayed vowel left on stage, up to +5. It keeps a late role without adding cash.
6. **Telegraphing:** add the Quake Cat and Bounty Cat notes from the Scorched Earth section.

After any change, re-run `node scripts/tour-audit.mjs`, then `node scripts/tour-audit.mjs --taste 8,7` for a player who chases Copycat and then Bounty Cat. `--taste` takes cat numbers in shop order: 0 Echo Cat, 1 Alley Cat, 2 Minimalist, 3 Anthem Cat, 4 Chain Cat, 5 Heavyweight, 6 Double-Take, 7 Bounty Cat, 8 Copycat, 9 Pyro Cat, 10 Vowel Hoarder and 11 Quake Cat. The Quake and Pyro chase is `--taste 11,9 --shakes early`. Then replay `M3WJ5X` through the CLI with the reasoning-agent brief. Expert single-word clears should start around City 5, not City 2.

## Limits

The greedy player doesn't buy Type Packs on purpose or charge Pyro Cat, so its spikes understate what an expert can do. The agent playthroughs cover that ceiling. The Remix and 5×5 sweeps ran 100 seeds each. The lexicon accepts some technical strings, such as STDIO, which experts can exploit.

## Appendix: every two-cat pairing

All 66 pairs of the 12 cats that shared a band from City 3 onward in the familiar-word sweep, sorted by best word p90. Echo Cat pairs are included because the starting cat can be sold. The columns match the cat table.

| Pair | Gigs | Clear | Median | p90 | Max | Best word p90 | One-word | Spikes |
|---|---|---|---|---|---|---|---|---|
| Bounty Cat × Copycat | 1035 | 97.7% | 1.2 | 2.37 | 8.82 | 2.35 | 34.4% | 11 |
| Bounty Cat × Pyro Cat | 1159 | 98.8% | 1.19 | 1.82 | 7.54 | 1.67 | 19.7% | 3 |
| Copycat × Pyro Cat | 1296 | 98.7% | 1.21 | 1.79 | 7.54 | 1.48 | 15.1% | 3 |
| Echo Cat × Bounty Cat | 1122 | 97.2% | 1.16 | 1.51 | 5.67 | 1.31 | 14.3% | 2 |
| Bounty Cat × Quake Cat | 1245 | 98.3% | 1.16 | 1.59 | 8.82 | 1.31 | 14.6% | 7 |
| Anthem Cat × Bounty Cat | 1177 | 98.3% | 1.18 | 1.57 | 7.54 | 1.29 | 13.7% | 3 |
| Alley Cat × Bounty Cat | 1173 | 98% | 1.16 | 1.52 | 8.82 | 1.28 | 15.5% | 2 |
| Double-Take × Bounty Cat | 1240 | 97.1% | 1.16 | 1.55 | 6.05 | 1.27 | 12.7% | 5 |
| Anthem Cat × Copycat | 1069 | 98% | 1.21 | 1.65 | 7.54 | 1.25 | 12.5% | 3 |
| Minimalist × Copycat | 1131 | 97% | 1.17 | 1.63 | 6.14 | 1.23 | 13.3% | 4 |
| Heavyweight × Copycat | 840 | 96.8% | 1.16 | 1.62 | 8.82 | 1.22 | 10.7% | 4 |
| Minimalist × Bounty Cat | 1200 | 96.8% | 1.16 | 1.51 | 6.14 | 1.2 | 12.8% | 4 |
| Echo Cat × Copycat | 1108 | 96.8% | 1.17 | 1.56 | 5.67 | 1.19 | 12.4% | 2 |
| Double-Take × Copycat | 1158 | 97.2% | 1.18 | 1.63 | 6.05 | 1.17 | 11% | 5 |
| Alley Cat × Copycat | 1102 | 97.4% | 1.18 | 1.62 | 8.82 | 1.16 | 12.5% | 2 |
| Copycat × Quake Cat | 1452 | 98.5% | 1.17 | 1.57 | 8.82 | 1.15 | 11.4% | 7 |
| Chain Cat × Bounty Cat | 1257 | 97.2% | 1.17 | 1.57 | 6.05 | 1.14 | 10.9% | 1 |
| Heavyweight × Bounty Cat | 953 | 97.2% | 1.15 | 1.52 | 8.82 | 1.14 | 11.4% | 4 |
| Copycat × Vowel Hoarder | 1062 | 97.1% | 1.16 | 1.55 | 6.05 | 1.11 | 10.4% | 2 |
| Bounty Cat × Vowel Hoarder | 1171 | 97.4% | 1.16 | 1.48 | 6.05 | 1.09 | 11.1% | 2 |
| Chain Cat × Copycat | 1259 | 97.5% | 1.19 | 1.64 | 6.05 | 1.08 | 8.9% | 1 |
| Anthem Cat × Pyro Cat | 1275 | 99.1% | 1.21 | 1.57 | 7.54 | 1.04 | 8.9% | 1 |
| Alley Cat × Anthem Cat | 1278 | 98% | 1.17 | 1.5 | 5.25 | 1.01 | 9% | 1 |
| Echo Cat × Anthem Cat | 1005 | 97.9% | 1.18 | 1.55 | 5.67 | 1 | 8.4% | 1 |
| Pyro Cat × Quake Cat | 1434 | 99.7% | 1.19 | 1.51 | 7.54 | 1 | 8.2% | 3 |
| Anthem Cat × Double-Take | 1227 | 98% | 1.18 | 1.55 | 3.8 | 0.99 | 7.3% | 0 |
| Minimalist × Chain Cat | 1117 | 96.8% | 1.18 | 1.54 | 4.28 | 0.96 | 6.3% | 0 |
| Anthem Cat × Chain Cat | 1190 | 97.9% | 1.19 | 1.56 | 4.36 | 0.96 | 6.6% | 0 |
| Anthem Cat × Quake Cat | 1487 | 98.8% | 1.18 | 1.56 | 7.54 | 0.95 | 7% | 2 |
| Chain Cat × Pyro Cat | 1485 | 98.9% | 1.2 | 1.57 | 4.71 | 0.94 | 5.6% | 0 |
| Double-Take × Pyro Cat | 1426 | 98.5% | 1.18 | 1.52 | 5.74 | 0.94 | 6.5% | 2 |
| Echo Cat × Minimalist | 996 | 96.6% | 1.16 | 1.48 | 5.67 | 0.93 | 6.3% | 2 |
| Echo Cat × Pyro Cat | 1271 | 98.7% | 1.19 | 1.51 | 3.85 | 0.93 | 6.1% | 0 |
| Minimalist × Anthem Cat | 1174 | 97.5% | 1.17 | 1.48 | 5.67 | 0.93 | 6.9% | 1 |
| Minimalist × Pyro Cat | 1149 | 98.3% | 1.19 | 1.54 | 4.71 | 0.93 | 6.2% | 0 |
| Anthem Cat × Heavyweight | 1033 | 97.8% | 1.16 | 1.51 | 3.8 | 0.93 | 5.5% | 0 |
| Pyro Cat × Vowel Hoarder | 1216 | 98.8% | 1.18 | 1.52 | 4.71 | 0.93 | 6.8% | 0 |
| Echo Cat × Alley Cat | 1228 | 97.5% | 1.16 | 1.47 | 4.55 | 0.91 | 7% | 0 |
| Echo Cat × Quake Cat | 1311 | 98% | 1.16 | 1.47 | 4.05 | 0.91 | 6.2% | 0 |
| Alley Cat × Pyro Cat | 1437 | 98.8% | 1.19 | 1.49 | 4.55 | 0.91 | 6.9% | 0 |
| Heavyweight × Pyro Cat | 1180 | 98.6% | 1.18 | 1.51 | 4.55 | 0.91 | 6% | 0 |
| Alley Cat × Chain Cat | 1307 | 97.5% | 1.18 | 1.51 | 3.6 | 0.9 | 5.2% | 0 |
| Alley Cat × Double-Take | 1220 | 97.3% | 1.16 | 1.45 | 4.55 | 0.9 | 5.7% | 0 |
| Alley Cat × Minimalist | 1067 | 97.4% | 1.16 | 1.42 | 2.78 | 0.89 | 6.4% | 0 |
| Double-Take × Quake Cat | 1414 | 98.4% | 1.16 | 1.47 | 5.74 | 0.89 | 5.7% | 2 |
| Echo Cat × Heavyweight | 943 | 97% | 1.16 | 1.48 | 4.05 | 0.87 | 4.6% | 0 |
| Alley Cat × Heavyweight | 956 | 97% | 1.16 | 1.44 | 8.82 | 0.87 | 5.5% | 1 |
| Chain Cat × Double-Take | 1301 | 96.8% | 1.18 | 1.5 | 6.05 | 0.87 | 3.5% | 1 |
| Echo Cat × Chain Cat | 1250 | 97.1% | 1.18 | 1.5 | 3.25 | 0.86 | 3.8% | 0 |
| Alley Cat × Quake Cat | 1283 | 98.7% | 1.16 | 1.45 | 8.82 | 0.86 | 5.4% | 2 |
| Echo Cat × Double-Take | 1302 | 96.5% | 1.16 | 1.47 | 5.41 | 0.85 | 5.5% | 1 |
| Minimalist × Heavyweight | 925 | 96.6% | 1.15 | 1.44 | 6.14 | 0.85 | 5% | 2 |
| Minimalist × Double-Take | 1062 | 96.3% | 1.15 | 1.45 | 5.41 | 0.85 | 4.7% | 1 |
| Anthem Cat × Vowel Hoarder | 1165 | 97.7% | 1.16 | 1.44 | 3.48 | 0.85 | 5.7% | 0 |
| Heavyweight × Quake Cat | 1018 | 97.7% | 1.15 | 1.45 | 8.82 | 0.84 | 3.5% | 3 |
| Double-Take × Vowel Hoarder | 1161 | 96.1% | 1.16 | 1.44 | 6.05 | 0.84 | 4.5% | 2 |
| Alley Cat × Vowel Hoarder | 1105 | 97.3% | 1.16 | 1.43 | 3.48 | 0.83 | 5.1% | 0 |
| Minimalist × Quake Cat | 1216 | 97.7% | 1.15 | 1.44 | 6.14 | 0.83 | 4.3% | 2 |
| Heavyweight × Double-Take | 1037 | 96.9% | 1.16 | 1.44 | 5.27 | 0.83 | 2.7% | 1 |
| Chain Cat × Heavyweight | 1044 | 96.6% | 1.17 | 1.45 | 2.76 | 0.82 | 3.2% | 0 |
| Chain Cat × Quake Cat | 1364 | 98.5% | 1.17 | 1.49 | 4.71 | 0.81 | 2.4% | 0 |
| Heavyweight × Vowel Hoarder | 1015 | 96.6% | 1.14 | 1.43 | 5.27 | 0.8 | 3.3% | 1 |
| Vowel Hoarder × Quake Cat | 1412 | 97.7% | 1.15 | 1.43 | 3.57 | 0.8 | 3.6% | 0 |
| Echo Cat × Vowel Hoarder | 1148 | 96.3% | 1.16 | 1.43 | 3.36 | 0.79 | 3.6% | 0 |
| Minimalist × Vowel Hoarder | 1131 | 96.9% | 1.15 | 1.42 | 4.71 | 0.78 | 4.2% | 0 |
| Chain Cat × Vowel Hoarder | 1226 | 97.1% | 1.17 | 1.49 | 6.05 | 0.78 | 2% | 1 |

**Which cat Copycat copies.** Copycat copies the cat on its right. The sweep seats it in front of the strongest multiplier.

| Copycat copies | Gigs | Clear | Median | p90 | Max | Best word p90 | One-word | Spikes |
|---|---|---|---|---|---|---|---|---|
| Bounty Cat | 1035 | 97.7% | 1.2 | 2.37 | 8.82 | 2.35 | 34.4% | 11 |
| Heavyweight | 153 | 96.1% | 1.14 | 1.5 | 2.13 | 0.95 | 8.5% | 0 |
| Chain Cat | 578 | 96.9% | 1.21 | 1.58 | 2.84 | 0.94 | 2.8% | 0 |
| Quake Cat | 1045 | 98.5% | 1.16 | 1.47 | 2.47 | 0.79 | 2.6% | 0 |

Copying Bounty Cat is the only copy that spikes. The sweep never seats Copycat in front of Double-Take, so that copy comes from the lab: Copycat → Double-Take scores ×1.53 against Double-Take alone, and glass tiles make it ×8 per tile, as shown under Cheap auto-wins.

## Evidence

Raw outputs live in [`tour-balance-evidence/`](tour-balance-evidence/). Each sweep file starts with a line of setup, run and invariant totals, followed by the curve, headliner, cat, pair and Copycat tables.

| File | What it shows |
|---|---|
| `frontier-m3wj5x-commands.txt`, `frontier-m3wj5x-replay.txt` | Agent A's 241 commands on `M3WJ5X`, and the CLI output from replaying them on a fresh state. The replay ends at City 8 gig 3 with a tour total of 13,738,482. INSERT scores 4,452,650, and its breakdown shows Bounty Cat triggering twice through Copycat. |
| `cli-session.txt` | A real CLI session on `M3WJ5X`: ranked words, two plays, the Merch Table, a purchase, reordering the band and the next gig. |
| `cli-stage-crew.txt` | `H2DFBE` piped through the CLI into a Scorched Earth gig. SEA leaves no word, the stage crew sweeps the board and EMERALD clears the gig. |
| `before-fix-steady.txt`, `before-fix-early.txt`, `before-fix-all.txt` | Sweeps on the engine before the fix, with the stranded gigs listed. |
| `sweep-familiar-words.txt`, `sweep-shakes-first.txt`, `sweep-whole-lexicon.txt` | The same three sweeps after the fix: 0 softlocks. |
| `sweep-chase-copycat-bounty.txt`, `sweep-chase-quake-pyro.txt` | Players chasing Copycat → Bounty Cat, and Quake + Pyro while spending shakes first. |
| `sweep-remix.txt`, `sweep-5x5.txt` | 100 seeds each on Remix and 5×5 boards. |
| `lab-solo-cats.txt` | Each cat and the key combos on identical City 5 gigs. |
