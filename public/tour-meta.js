export const cities = [
  "Seattle",
  "Portland",
  "Oakland",
  "Austin",
  "Memphis",
  "Nashville",
  "Detroit",
  "Brooklyn",
];

export const gigs = ["Opening Gig", "Midnight Set", "Headliner"];

export const cityColors = [
  "#d0fb37",
  "#68eac2",
  "#ff9a55",
  "#ff73b7",
  "#81e0ff",
  "#ffda39",
  "#ff816c",
  "#bd9bff",
  "#e2ff46",
];

export const bands = [
  ["Echo Cat", "Play the first and last tile twice (Glass doubles once per tile).", 5],
  ["Alley Cat", "+1 mult per tile on the outside edge.", 5],
  ["Minimalist", "Three letters give +3 mult. Four give +1. Longer words score normally.", 4],
  ["Anthem Cat", "+10 points and +2 mult per letter past four.", 6],
  [
    "Chain Cat",
    "Start with the last word’s final letter. Each link raises your bonus from ×1.5 to ×2, ×2.5 and ×3 this gig; breaking a link keeps your stacks until next gig.",
    5,
  ],
  ["Heavyweight", "+30 points and ×1.5 per Q, Z, X, J, K, V or W.", 4],
  ["Double-Take", "Double letters like OO play every tile twice and add +3 mult (Glass doubles once per tile).", 5],
  ["Bounty Cat", "Hit the marked tile and length for ×3.5 and $4 once a gig. Shakes reset the mark.", 5],
  ["Copycat", "Copy the cat on the right. Bounty adds ×1.5, no extra cash.", 6],
  ["Pyro Cat", "Replace the last tile. Gain +1 mult each play up to +8. Keep it between gigs.", 7],
  ["Vowel Hoarder", "Earn $1 per unplayed vowel left on stage, up to $5.", 5],
  ["Quake Cat", "One shake gives ×1.2 mult. Two give ×1.4. Three give ×1.6 until the gig ends.", 5],
].map(([name, desc, cost], id) => ({ name, desc, cost, id }));

export const bosses = [
  ["Short Circuit", "Three-letter words score zero."],
  [
    "The Censor",
    "Play beside a hidden tile to reveal it.",
    "Trace beside hidden tiles to reveal them.",
  ],
  [
    "The Quake",
    "After your second word, the outside tiles move one space clockwise.",
    "Outer ring shifts after word two.",
  ],
  [
    "Scorched Earth",
    "First and last tiles burn. Shakes skip them. Out of familiar words? Free reshuffle, ash cleared.",
    "Ends burn. Shakes skip ash. Free reshuffle if stuck.",
  ],
  [
    "The Heckler",
    "Claimed words use a turn and score zero. Each shake changes the list.",
    "Claimed words score zero.",
  ],
  [
    "The Metronome",
    "Match the previous word’s length and score half. Vary your word lengths.",
    "Same length in a row scores half.",
  ],
  [
    "Stage Fright",
    "Start on the outside edge and score half. Start inside for full points.",
    "Start on the edge for half points.",
  ],
  [
    "The Blackout",
    "Your last space goes dark. You can use it again after the next word.",
    "Last tile goes dark for one word.",
  ],
].map(([name, desc, hint = desc], id) => ({ name, desc, hint, id }));

export const cityName = (city) =>
  city >= 1 && city <= cities.length ? cities[city - 1] : city > cities.length ? `Encore ${city - cities.length}` : "—";

export const gigName = (gig) => gigs[gig - 1] || `Gig ${gig}`;
