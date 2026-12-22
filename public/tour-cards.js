import { icon, esc } from "./ui.js";
import { bandAvatar, BAND_SPRITE } from "./avatars.js";
import { art } from "./tour-art.js";
import { bands, finishes, headliner, tier, quakeFactors, pyroCap, minimalistBonus } from "./tour-engine.js";

export { BAND_SPRITE, bandAvatar };
const inks = [
  "#96eadf", // 0 Echo Cat (studio cyan)
  "#ff966d", // 1 Alley Cat (street brick peach)
  "#96eadf", // 2 Minimalist (clean gallery mint)
  "#ff9cce", // 3 Anthem Cat (stadium neon pink)
  "#bdb1ff", // 4 Chain Cat (electric lilac)
  "#d0fb37", // 5 Heavyweight (championship chartreuse)
  "#ffcc41", // 6 Double-Take (flash gold)
  "#ffcc41", // 7 Bounty Cat (wanted-poster gold)
  "#bdb1ff", // 8 Copycat (xerox lilac)
  "#361319", // 9 Pyro Cat (scorched volcanic ember)
  "#d0fb37", // 10 Vowel Hoarder (cash chartreuse)
  "#ff966d", // 11 Quake Cat (seismic orange)
];
const parts = [
  "Keys",
  "Bass",
  "Kick",
  "Brass",
  "Delay",
  "Fuzz",
  "Snare",
  "Bells",
  "Pluck",
  "Organ",
  "Flute",
  "Toms",
];
const tint = (id) => inks[id % inks.length];
export const portrait = (id, large) =>
  `<span class="cat-print" style="--stock:${tint(id)}">${bandAvatar(id, large)}</span>`;
const cat = (id) => bandAvatar(id, true);
const badges = (...values) =>
  `<div class="backline">${values.map((v) => `<b>${v}</b>`).join("")}</div>`;
const sample = (word, bright) =>
  `<div class="example" aria-label="${word}">${[...word].map((x, i) => `<i class="${bright.includes(i) ? "hit" : ""}" style="--delay:${i * 55}ms">${x}</i>`).join("")}</div>`;
function sleeve(type, id, tag, effect, description, example = "") {
  return `<section class="sleeve ${type}" style="--stock:${type === "cat" ? tint(id) : type === "cut" ? "#ffb27c" : type === "zine" ? "#bdb1ff" : "#91eee3"}">
  <div class="sleeve-art">${type === "cat" ? cat(id) : art(type, id, 114)}<small>${tag}</small></div>
  <div class="ability">${effect}<p>${description}</p>${example}</div></section>`;
}
export function card(s, id, index) {
  const live = s.phase === "play" && index !== undefined;
  const next = s.band[index + 1];
  const power = s.band[index]?.power || 0;
  const lead = s.words.at(-1)?.at(-1);
  const chainMult = s.phase === "play" ? 1 + s.chain * 0.5 : 1;
  const nextChain = Math.min(3, chainMult + 0.5);
  const effects = [
    [
      badges("Play twice", "First + last"),
      "Score both ends of every word twice, including Foil, Mosh, and Hot Ink (Glass still doubles once per tile).",
      sample("ENCORE", [0, 5]),
    ],
    [
      badges("+1 mult", "Per edge tile"),
      "Trace the outer ring. Three tiles on the edge add 3 to your multiplier.",
    ],
    [
      badges(`3 letters +${minimalistBonus(3)}`, `4 letters +${minimalistBonus(4)}`),
      "Add to your multiplier for short words. Five or more letters score normally.",
      sample("AMP", [0, 1, 2]),
    ],
    [
      badges("+10 pts", "+2 mult"),
      "Get both bonuses for every letter after the fourth. Six letters earn both twice.",
      sample("GUITAR", [4, 5]),
    ],
    [
      badges("×1.5", "×2", "×2.5", "×3"),
      "Start with the last word’s final letter for +0.5× each link. Breaking the chain keeps your current stacks; resets next gig.",
      live
        ? badges(
            "Now ×" + chainMult + " mult",
            lead
              ? chainMult < 3
                ? "Start with " + esc(lead) + " → ×" + nextChain
                : "Max ×3 active"
              : "First word sets letter",
          )
        : sample("RAP→POP", [2, 4]) + badges("Now ×" + chainMult + " mult"),
    ],
    [
      badges("+30 pts", "×1.5"),
      "Every one of these letters adds points and boosts your multiplier.",
      sample("QZXJKVW", [0, 1, 2, 3, 4, 5, 6]),
    ],
    [
      badges("Play twice", "+3 mult"),
      "Find a double letter anywhere in the word. All its tiles score twice (Glass still doubles once per tile).",
      sample("BOOM", [1, 2]),
    ],
    [
      badges("×3.5", "+$4"),
      "Match the tile and length once per gig. Shakes move the mark. With Copycat: ×5.25 and $4 total.",
      live
        ? badges(
            s.claimed ? "Claimed" : s.hunt ? `◎ ${s.hunt.length} letters` : "Shake for a target",
          )
        : "",
    ],
    [
      badges("Copy", icon("arrow", 19), "Next cat"),
      "Copy the cat on the right. Last place gives no bonus. Copying Bounty adds ×1.5 but no extra cash.",
      index !== undefined ? badges(next ? "Copying " + bands[next.id].name : "Move me left") : "",
    ],
    [
      badges("+1 per play", "+" + pyroCap + " max"),
      "Replace the last tile you play. Keep the extra multiplier from gig to gig.",
      badges("Next play +" + Math.min(power + 1, pyroCap) + " mult"),
    ],
    [
      badges("+$1 each", "$5 max"),
      "Get paid for each unplayed vowel still on the board when you clear the gig.",
      sample("AEIOU", [0, 1, 2, 3, 4]),
    ],
    [
      badges(
        ...quakeFactors
          .slice(1)
          .map((n, i) => `<small>${i + 1} ${i ? "shakes" : "shake"}</small>×${n}`),
      ),
      headliner(s.seed, s.city + Number(s.phase === "shop" && s.gig === 3)) === 3
        ? "Boost every word after a shake this gig. Scorched Earth in gig 3: shakes skip burnt tiles."
        : "Each shake boosts every word you play from then on. The bonus resets next gig.",
      live ? badges("Now ×" + quakeFactors[3 - s.shakes]) : "",
    ],
  ];
  return sleeve("cat", id, `No. ${String(id + 1).padStart(2, "0")} · ${parts[id]}`, ...effects[id]);
}
export function cutCard(s, id) {
  const tips = [
    "Touch the two letters in either order.",
    "Pick a letter. The star fills in the best matching word.",
    "Choose the original, then a touching tile to overwrite.",
    "Choose a plain tile to get Foil, Hot Ink, Glass or Lead Type.",
    `Remove one tile for good and draw another. Leave at least ${s.board.length} in the bag.`,
  ];
  return sleeve(
    "cut",
    id,
    "Cutout · One use",
    badges(
      ["Swap tiles", "Wild tile", "Copy tile", "New finish", "Remove tile"][id],
      id < 3 ? "This gig" : "Permanent",
    ),
    tips[id],
  );
}
export function feature(s, type, id) {
  if (type === "cat") return card(s, id);
  if (type === "cut") return cutCard(s, id);
  if (type === "pack")
    return sleeve(
      type,
      0,
      "Type Pack",
      badges("Pick 1 of 3"),
      "Tap a tile to buy it for your Print Bag. It joins the mix next gig.",
    );
  const t = tier(s, id);
  return sleeve(
    type,
    id,
    `Zine · ${t.name}`,
    badges(
      `<small>Level ${t.level}</small>${t.p} × ${t.m}`,
      icon("arrow", 17),
      `<small>Level ${t.level + 1}</small>${t.p + t.dp} × ${t.m + t.dm}`,
    ),
    `Every ${id}${id === 7 ? "+" : ""}-letter word starts with <b>${t.dp} more points</b> and <b>+${t.dm} mult</b> for the rest of the tour.`,
  );
}
export function packChoice(x) {
  const [name, desc, symbol] = finishes[x.mod] || [
    "Linked letters",
    "Play the whole tile in one step.",
    "",
  ];
  return `<b class="ink-${x.mod || "plain"}">${x.mod === "wild" ? "★" : x.letter}</b><span><strong>${symbol} ${name}</strong>${desc}</span>${icon("arrow", 17)}`;
}
