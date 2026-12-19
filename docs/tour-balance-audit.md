# Tour balance audit

December 2026. Covers the Tour engine in `public/tour-engine.js` on a 4×4 board with plain type unless noted. Reproduce every number here with the two scripts below.

```sh
node scripts/tour-cli.mjs new M3WJ5X      # play it yourself: words, play, shake, buy, reroll, move, bill
node scripts/tour-audit.mjs               # 500 seeds × 8 cities; exits 1 on any softlock
node scripts/tour-audit.mjs --lab         # each cat alone on identical City 5 gigs
```

**Evidence.** The 500-seed Monte Carlo sweeps use a greedy player that sees every exact score, has a seeded random taste in cats and orders its band sensibly. One sweep plays only familiar words and shakes when behind pace. Variants spend every shake before the first word (`--shakes early`), know the whole lexicon (`--vocab all`) or chase one build (`--taste`). Two reasoning agents then played full tours through the CLI, trying to break the game. Agent A chased the Bounty Cat × Copycat report on seed `M3WJ5X`. Agent B ran Quake Cat and Pyro Cat into Scorched Earth on `F258BE`, where it plays in City 1, and on `M3WJ5X`, where it plays in City 8.

## Verdict

Tour is fair for an ordinary strong player and broken for an expert one. The greedy sweep reaches the end of Brooklyn in 62.6% of runs. Each headliner is the hardest gig in its city, and the median gig finishes at only 1.12–1.48× its target, so late cities stay tense. A frontier player won every gig from City 2 gig 2 onward with a single word. That player hit 4,452,650 on one word in Memphis and finished with 13.7M. Three multiplicative levers and an overflowing wallet remove the ceiling. Fix the levers and leave the curve alone.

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

Scorched Earth is still the hardest headliner. Its clear rate is 83.6%, against 94.7–99.1% for the others. Agent B searched about 640k burn sequences and found no stuck position. A sweep helps whether or not you held a shake, so saving shakes never earns a worse redeal. Killing a board on purpose costs three cheap words, which roughly buys one extra full-board shake. We accept that.

**Telegraphing gaps.**
1. The Scorched Earth text never said shakes skip burnt spaces. Fixed: it now reads "Shakes skip burnt spaces", from the Merch Table before that city begins through the live gig ticket.
2. Nothing on Quake Cat's card connects spending shakes to a headliner that punishes an empty hand. *Recommend:* when Scorched Earth is this city's headliner, add a short note to Quake Cat's shop card: "Scorched Earth tonight: burnt spaces stay put."
3. A shake re-rolls the bounty tile, even when you pin it. *Recommend:* add "A shake moves the mark" to Bounty Cat's card.

## Cheap auto-wins

| Lever | Measured | Why it's cheap |
|---|---|---|
| **Copycat → Bounty Cat** | ×12.25 and $8 on the marked word. All 29 of the sweep's 5× spikes had both cats. 34% of gigs with the pair end on one word, against 18% overall. | Costs $11. Agent A had it running by City 3 gig 1, after one $4 reroll. The $8 per gig feeds interest and buys every later upgrade. |
| **Glass at the ends of a word with Echo Cat or Double-Take** | Every repeat doubles the multiplier again. One glass end with Echo is ×4. Double-Take with Copycat plays each glass tile three times, ×8 per tile. | Glass comes from $4 Type Packs. RETORT scored 460k from two glass tiles with no bounty. |
| **Copycat → Quake Cat** | ×2.56 after three shakes. | $11 again. From City 2 gig 2, single words beat the target before Bounty Cat arrived. |
| **Economy** | Peak cash has a median of $115 and a 90th percentile of $187. The Bounty chaser's median is $195. | Interest caps at $5 a gig, so cash above $25 earns nothing extra, yet the late shop has nothing left to buy. |

**Builds to keep, because they're earned.** Pyro Cat at +8: charging it takes cheap words and it keeps the charge between gigs. Its lab factor is ×1.36 at the cap, and pairs with it clear 98–99% of gigs with few spikes. Quake Cat turns a risky habit into a plan. Spending shakes early wins only 14.2% of tours without it, but 37.8% when chasing Quake and Pyro. Steady play wins 62.6%. Anthem Cat is the strongest solo cat at ×1.57, and it rewards long words. These are the Balatro-style high rolls worth protecting.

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

Pick rates aren't a meaningful signal from a seeded random buyer. Every cat was taken 69–78% of the times it was offered. The lab factors and spike counts above carry the signal.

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

Re-run `node scripts/tour-audit.mjs` and `--taste 8,7` after any change. Then replay `M3WJ5X` through the CLI with the reasoning-agent brief. Expert single-word clears should start around City 5, not City 2.

## Limits

The greedy player doesn't buy Type Packs on purpose or charge Pyro Cat, so its spikes understate what an expert can do. The agent playthroughs cover that ceiling. The Remix and 5×5 sweeps ran 100 seeds each. The lexicon accepts some technical strings, such as STDIO, which experts can exploit.
