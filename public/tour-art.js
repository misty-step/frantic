// Printable at any size. Keep the ink, paper and misregistered black edge
// inside the viewBox so several cutouts can share a row without clipping.
const ink = "#11110f",
  paper = "#fffdf1",
  lime = "#d0fb37",
  violet = "#5242e8",
  lilac = "#c2abff",
  peach = "#ff876a",
  gold = "#ffda39",
  blue = "#82e4fc";

const path = (d, fill = ink, width = 0, stroke = ink) =>
  `<path d="${d}" fill="${fill}"${width ? ` stroke="${stroke}" stroke-width="${width}"` : ""}/>`;
const line = (d, width = 3, color = ink) => path(d, "none", width, color);
const group = (transform, art) => `<g transform="${transform}">${art}</g>`;
const spot = (x, y, r, fill = ink, width = 0) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${ink}" stroke-width="${width}"/>`;
const backing = (d) => group("translate(2 3)", path(d, ink, 12)) + path(d, paper, 12, paper);
const spark = (x, y, scale = 1, fill = gold) =>
  group(
    `translate(${x} ${y}) scale(${scale})`,
    path("M0-14Q2-2 12 0Q2 2 0 14Q-2 2-12 0Q-2-2 0-14Z", fill, 2.5),
  );
const star = "M0-19L5-6 19-6 8 3 12 17 0 10-12 17-8 3-19-6-5-6Z";
const bolt = "M-6-24H14L3-5 17-6-11 26-5 5-17 6Z";
const dots = (x, y, color = ink) =>
  group(
    `translate(${x} ${y})`,
    line(
      "M0 0h.1m6 0h.1m6 0h.1m6 0h.1M3 5h.1m6 0h.1m6 0h.1M0 10h.1m6 0h.1m6 0h.1M3 15h.1m6 0h.1",
      2.5,
      color,
    ),
  );

// Hand-cut, condensed type for the five mastheads. Counters use evenodd.
const type = {
  A: "M0 16L2.7 0H8L10 16H6.5L6 13H4L3.6 16ZM4 10H6L5.2 4Z",
  C: "M10 6H6V3H4L3.8 13H6L6.2 9H10L9.5 14 7.6 16H2L0 14 .3 2 2.5 0H8L10 2Z",
  E: "M.2 0H10L9.6 3.6H4V6H9V9.6H4L3.8 12.5H10V16H0Z",
  F: "M.4 0H10L9.8 4H4V6.7H9V10H3.8L3.6 16H0Z",
  H: "M0 0H4V6H6.2L6.4 0H10L9.6 16H6V9.5H3.8V16H0Z",
  I: "M.4 0H6L5.7 16H0Z",
  K: "M0 0H4L3.8 6 6.4 0H10L7 7 10 16H6L4 9 3.8 16H0Z",
  M: "M0 16L.2 0H4L6 6 8 0H12L11.8 16H8.4V7L6 13 3.5 7V16Z",
  N: "M0 16V0H3.8L6.6 8 6.5 0H10V16H6.5L3.5 8V16Z",
  O: "M0 14V2L2 0H8L10 2 9.8 14 7.8 16H2ZM4 3.4L3.8 12.5H6L6.2 3.4Z",
  R: "M0 16L.3 0H8L10 2V8L8 10 10 16H6L4.6 10H3.8V16ZM4 3V7H6V3Z",
  S: "M0 14V10.5H3.8V13H6V10L0 7V2L2 0H8L10 2V5.4H6V3H4V5.5L10 8.6V14L8 16H2Z",
  T: "M0 0H10V4H7L6.7 16H2.8L3 4H0Z",
  U: "M0 0H4L3.8 12.5H6L6.2 0H10L9.8 14 8 16H2L0 14Z",
  V: "M0 0H4L5 11 6.3 0H10L7.6 16H2Z",
};
function title(word, color) {
  let x = 0;
  const letters = [...word].map((letter) => {
    const glyph = group(`translate(${x} 0)`, path(type[letter], color));
    x += (letter === "I" ? 6 : letter === "M" ? 12 : 10) + 1.4;
    return glyph;
  });
  return group(`translate(30 20) skewX(-7) scale(${67 / (x - 1.4)} 1.25)`, letters.join(""));
}

const covers = [
  [
    "RIFF",
    violet,
    lime,
    -7,
    path(
      "M25 49L49 56 41 43 63 58 93 46 80 67 97 75 78 78 83 96 62 85 39 99 42 83 24 89 37 68Z",
      peach,
    ) +
      dots(27, 48) +
      group("translate(61 72) rotate(8)", path(bolt, ink, 8)) +
      group(
        "translate(59 69) rotate(8)",
        path(bolt, gold, 3.5) + path("M-4-21H8L-3-18-9-8Z", paper),
      ) +
      spark(84, 58, 0.77, paper) +
      spark(34, 80, 0.6, lime),
  ],
  [
    "HOOK",
    peach,
    gold,
    5,
    dots(29, 77) +
      path("M60 96C46 86 17 70 30 53Q43 38 58 57Q76 34 90 53C101 69 72 85 60 96Z", paper, 3.5) +
      group(
        "rotate(-10 60 71)",
        path(
          "M51 54L81 49V78C81 88 62 90 63 80Q64 73 75 73V62L57 65V81C57 93 37 94 38 84Q39 77 51 76Z",
          violet,
          3.5,
        ) + line("M56 58L76 55", 2, paper),
      ) +
      spark(34, 61, 0.62) +
      spark(89, 81, 0.7),
  ],
  [
    "VERSE",
    blue,
    paper,
    -5,
    dots(27, 48, violet) +
      dots(78, 78, violet) +
      path("M34 82Q26 67 42 52L44 63Q58 54 58 42Q76 50 73 64L83 54Q92 71 80 83Z", peach, 3.5) +
      path("M49 76Q48 67 61 57Q73 67 68 77Z", gold) +
      path("M27 71L61 79 94 70 91 93 60 99 30 94Z", violet, 3) +
      path("M31 66Q47 64 60 74Q73 65 90 66L86 88Q71 87 60 95Q48 88 35 89Z", paper, 3.5) +
      line("M60 75V93M40 74L52 77M41 81L53 84M68 77L81 73M68 84L80 80", 2.5),
  ],
  [
    "CHORUS",
    lime,
    peach,
    6,
    path(
      "M60 66L30 45 44 65 23 62 39 73 23 85 49 81 26 100 62 82 89 100 77 79 99 85 84 69 99 55 78 61 86 45Z",
      violet,
    ) +
      path("M37 72L34 46 51 55Q61 52 70 55L87 46 83 73Q85 96 61 97Q36 95 37 72Z", ink, 2) +
      line("M43 67L52 63M69 63L78 67M32 72L46 74M74 74L91 72", 3.5, paper) +
      path("M55 69H66L61 74Z", peach) +
      path("M48 77Q60 80 73 77Q68 100 55 90Q49 85 48 77Z", peach) +
      path("M49 77L52 84 56 78M65 78L69 84 72 77", paper) +
      path("M53 88Q61 82 68 88Q61 97 53 88Z", gold),
  ],
  [
    "ANTHEM",
    gold,
    lime,
    -6,
    dots(29, 78, peach) +
      dots(72, 48, peach) +
      path(
        "M32 57L47 64 38 50 48 53 54 66 67 51 67 66 94 54 82 70 99 81 77 79 82 97 61 84 41 99 44 81 25 83 41 72Z",
        peach,
      ) +
      group(
        "rotate(-18 59 72)",
        path("M42 77L52 94H63L56 74Z", violet, 4) +
          path("M32 67H47L79 56V88L47 81H32Q24 74 32 67Z", paper, 4) +
          path("M32 67H47V81H32Z", violet, 3) +
          line("M55 75L72 79", 3, peach) +
          path("M77 55Q89 56 87 74Q86 91 77 88Q69 70 77 55Z", ink),
      ) +
      line("M86 54L93 48M90 64L97 62M88 73L95 76", 3.5),
  ],
];

function zine(id) {
  const [word, stock, headline, angle, picture] = covers[id - 3] || covers[0];
  const edge = "M17 13L99 12 103 106 21 108 18 103Z";
  return group(
    `translate(2 1) scale(.97) rotate(${angle} 60 60)`,
    backing(edge) +
      path(edge, paper, 4) +
      path("M17 13L99 12 100 100 18 102Z", stock, 4) +
      path("M20 14L99 13 99 42 81 45 63 43 49 45 18 44Z") +
      title(word, headline) +
      picture +
      line("M24 17L25 99M24 104L82 103", 1.8) +
      line("M20 34L24 33M20 83L24 82", 2.4, paper) +
      path("M84 99L99 85 100 100Z", paper, 2) +
      line("M92 96L97 91M95 97L97 95", 1.3) +
      path("M24 17H47L33 18ZM89 41H99L94 40ZM37 99L53 97 42 99Z", paper),
  );
}

function scissors() {
  const edge =
    "M24 17Q48 29 60 50Q75 27 97 17Q92 44 70 62L79 70C110 63 108 111 80 104Q64 99 67 81L60 73 52 81C54 116 11 109 19 82Q24 66 41 70L50 62Q30 43 24 17Z";
  const handle =
    path("M57 69L50 80C54 104 30 113 21 96C12 79 28 65 41 71L50 62Z", peach, 4) +
    path("M39 81C46 88 36 101 30 93C25 87 32 77 39 81Z", paper, 3.5) +
    line("M24 82Q28 74 35 75", 2.5, paper);
  return group(
    "translate(2 1) scale(.97) rotate(10 60 60)",
    backing(edge) +
      path("M44 74L60 50Q76 26 97 17Q93 41 69 63L52 76Z", blue, 4) +
      path("M83 34L66 53 91 25Z", paper) +
      path("M76 74L60 50Q44 26 24 17Q27 41 51 63L68 76Z", paper, 4) +
      path("M31 28L59 59Q43 52 31 28Z", blue) +
      handle +
      group("translate(120 0) scale(-1 1)", handle) +
      spot(60, 61, 7.5, gold, 3.5) +
      line("M58 63L62 59", 2.5) +
      line("M60 33V13M50 29L46 20M70 29L74 20", 4),
  );
}

function whiteOut() {
  const edge = "M44 15Q58 10 77 15V41Q94 47 94 61V96Q94 109 60 108Q26 107 26 97V60Q26 48 44 41Z";
  return group(
    "translate(0 -2) rotate(12 60 60)",
    backing(edge) +
      path(edge, paper, 4.5) +
      path("M48 38H74Q94 47 94 60V93Q94 104 74 105L78 58Q78 47 48 38Z", lilac) +
      path("M42 15Q60 10 78 15V41Q60 46 42 41Z", violet, 4) +
      line("M48 21V37M54 20V35M60 19V35M66 19V35M72 20V36", 2.5, lilac) +
      line("M35 55L42 49", 3, lilac) +
      path("M26 57Q59 66 94 57V94Q59 103 26 94Z", gold, 4) +
      dots(31, 66, peach) +
      dots(70, 75, peach) +
      group("translate(60 79) rotate(-12)", path(star, ink, 2)) +
      path("M45 67L76 63 65 67 40 70Z", paper) +
      spark(90, 32, 0.95, paper) +
      spark(24, 72, 0.72, paper),
  );
}

function photocopy() {
  const sheet = (stock, tone) =>
    path("M0 0H44L59 15V72H0Z", stock, 4) +
    path("M44 0L43 16 59 15Z", tone, 3) +
    path("M7 8H37V43H7Z", tone, 2.5) +
    group("translate(12 12) scale(1.95 1.68)", path(type.A)) +
    line("M9 51H49M9 57H50M9 63H33", 2.8) +
    line("M45 26H51M45 32H51M45 38H51", 2.2);
  return (
    backing("M11 23L53 12 72 22 72 29 98 37 106 54 88 105 39 91 26 95Z") +
    group("translate(11 23) rotate(-14)", sheet(lilac, paper)) +
    group("translate(56 23) rotate(18)", sheet(paper, lime)) +
    line("M38 99L32 108M24 102L15 106M86 20L91 11M97 26L106 21", 3.5)
  );
}

function inkWash() {
  const edge = "M33 42L34 30 82 29 83 42 99 55 98 94 91 102 30 102 20 94 20 56Z";
  return group(
    "translate(2 2) rotate(-9 60 60)",
    backing(edge) +
      path(
        "M37 39Q21 27 9 31Q12 20 37 25Q19 18 26 10Q36 6 44 23Q45 12 51 18Q55 21 52 28L61 29Q65 10 75 12Q83 15 71 25Q96 9 99 22Q101 29 88 28Q75 29 72 38Z",
        violet,
        3.5,
      ) +
      spot(15, 17, 3) +
      spot(104, 13, 4.5, violet, 3) +
      spot(97, 37, 3) +
      path(edge, violet, 4.5) +
      path("M20 56L36 43 79 44 98 56 87 61H32Z", lilac, 3.5) +
      path("M34 44V31Q57 25 83 31V44Q59 49 34 44Z", lilac, 3.5) +
      path("M34 32Q61 27 83 32Q67 35 54 35L52 46Q49 51 46 46V36Z", ink, 2.5) +
      line("M28 65V87M34 54L40 50", 3.5, paper) +
      path("M36 60H84V96H36Z", gold, 3) +
      dots(40, 68, peach) +
      path("M60 63C58 69 46 78 49 85Q51 92 60 92Q72 92 71 81Q70 76 60 63Z", ink, 1.7) +
      line("M54 82Q54 86 57 86", 2.5, paper) +
      path("M74 36Q78 39 78 47Q77 57 88 60V77Q96 87 96 72V57L80 43V37Z") +
      spark(97, 60, 0.75, paper),
  );
}

function razor() {
  const edge = "M17 32H103V41H97V49H103V71H97V79H103V88H17V79H23V71H17V49H23V41H17Z";
  return group(
    "translate(1 2) scale(.96) rotate(-34 60 60)",
    backing(edge) +
      path(edge, blue, 4.5) +
      path("M19 35H101V40H19ZM19 80H101V85H19Z", paper) +
      path("M26 74L48 43H59L37 74ZM42 74L64 43H69L47 74ZM68 74L90 43H94L72 74Z", paper) +
      line("M24 41H95M24 79H95", 2.8) +
      line("M32 60H88", 6) +
      spot(39, 60, 6) +
      spot(81, 60, 6) +
      path("M50 60L60 50 70 60 60 70Z", ink, 4) +
      spot(60, 60, 4, lilac) +
      line("M77 75L83 69M83 75L89 69M89 75L95 69", 2.4) +
      spark(82, 33, 1.1) +
      spark(36, 86, 0.75, paper),
  );
}

const cuts = [scissors, whiteOut, photocopy, inkWash, razor];

function tile(stock, mark) {
  return (
    path("M3 1L36 0Q40 0 40 5V36Q40 40 36 40H4Q0 40 0 36V5Z", ink, 4) +
    path("M3 0H36Q39 0 39 4V32Q39 37 35 37H4Q0 37 0 33V5Z", stock, 3.5) +
    (mark === "A"
      ? group("translate(8 5) scale(2.25 1.68)", path(type.A))
      : group("translate(22 15) scale(.66)", path(star)))
  );
}

function pack() {
  const edge =
    "M18 15L25 11 31 15 37 11 43 15 49 11 55 15 61 11 67 15 73 11 79 15 85 11 91 15 97 11 101 14 98 28 101 65 99 90 102 105 96 108 90 104 84 108 78 104 72 108 66 104 60 108 54 104 48 108 42 104 36 108 30 104 24 108 18 105 21 89 18 64 21 28Z";
  const seal =
    path("M21 0H98L99 8H20Z", lilac, 2.5) +
    line(
      "M25 1V7M31 1V7M37 1V7M43 1V7M49 1V7M55 1V7M61 1V7M67 1V7M73 1V7M79 1V7M85 1V7M91 1V7M96 1V7",
      2.4,
    );
  return group(
    "translate(3 2) scale(.95) rotate(-7 60 60)",
    backing(edge) +
      path(edge, violet, 4) +
      path("M22 39L36 23H56L20 65ZM21 72L63 25H71L22 82ZM52 92L98 39 99 60 72 94Z", lilac) +
      path("M23 44L40 24H46L21 55ZM71 93L99 60 98 68 77 93Z", blue) +
      path("M22 50L45 25H47L22 54ZM64 92L99 52 99 57 68 92Z", paper) +
      path("M21 28L44 38 31 28ZM98 27L83 36 89 26ZM21 91L40 78 29 91ZM98 89L91 73 90 91Z") +
      group("translate(0 18)", seal) +
      group("translate(0 92)", seal) +
      path(
        "M40 36L53 41 66 28 69 40 91 31 82 51 97 60 84 68 90 86 68 79 57 91 48 79 25 87 34 67 20 59 35 52 29 38Z",
        lime,
        3,
      ) +
      group("translate(42 34) rotate(8) scale(1.12)", tile(paper, "A")) +
      spark(98, 41, 1.1, paper) +
      spark(20, 77, 0.83, gold) +
      spark(13, 54, 0.55, paper),
  );
}

function bag() {
  const edge =
    "M25 21L54 9 66 12 89 16 95 30 89 44Q107 35 107 48L101 56 103 70Q110 85 98 99Q84 112 28 106Q-3 98 26 57L33 46 20 31Z";
  return (
    backing(edge) +
    group("translate(61 9) rotate(14) scale(.82)", tile(lime, "star")) +
    group("translate(20 19) rotate(-18) scale(.87)", tile(paper, "A")) +
    path(
      "M33 49L18 33Q36 32 45 40L58 34 69 39 95 30 83 50Q109 69 103 91Q99 109 60 107L27 106Q9 101 15 79Q19 63 33 49Z",
      gold,
      5,
    ) +
    path("M79 51Q106 78 101 91Q98 106 66 104L26 103 55 99Q92 96 84 78L92 84Z", peach) +
    line("M39 57Q33 63 29 73M73 56L79 63M79 48Q109 37 108 50Q108 60 82 53Q102 54 104 69", 5) +
    path("M33 44Q56 49 81 44Q89 48 81 55Q53 61 32 54Q26 50 33 44Z", paper, 5) +
    group("translate(56 80) rotate(9) scale(.72)", path(bolt, ink, 2.5))
  );
}

function cash() {
  const note = "M16 32H102V85H16Z";
  return group(
    "rotate(-12 60 60)",
    backing("M16 32L24 22 35 14 69 32H102L110 57 102 85 94 95 83 103 16 85 9 60Z") +
      group("rotate(30 59 59)", path(note, lime, 4) + line("M21 40V79H97V40", 2.5)) +
      group("rotate(15 59 59)", path(note, paper, 4) + line("M21 40V79H97V40", 2.5)) +
      path(note, lime, 4) +
      path("M32 38H86Q86 47 96 47V70Q86 70 86 79H32Q32 70 22 70V47Q32 47 32 38Z", "none", 2.5) +
      spot(31, 58, 4) +
      spot(87, 58, 4) +
      spot(59, 58, 19, paper, 3) +
      line("M66 51Q53 45 52 53Q52 57 59 58Q68 59 66 65Q64 70 52 66M59 45V71", 4.5) +
      spark(26, 23) +
      spark(99, 84, 0.75),
  );
}

// A few missing flecks in the ink, in one layer so light and dark stocks
// get the same worn print without filters or a shared pattern id.
const wear = `<g opacity=".52">${path(
  "M29 47l12-2-9 3zM37 48l3-1v1zM42 46h1v1h-1zM65 31l13-3-11 4zM71 32h1v2h-1zM38 69l7-1-5 2zM43 70h2v1h-2zM35 80h1v2h-1zM82 62l11-3-8 4zM86 63h2v1h-2zM47 86l13-2-7 2zM56 87h2v1h-2zM82 78h2v1h-2zM85 79h1v1h-1z",
  paper,
)}${path("M31 61h2v1h-2zM33 63h1v2h-1zM75 69l10-2-5 2zM72 69h1v1h-1zM49 44h1v2h-1zM52 43h2v1h-2zM37 76l9-1-6 2zM51 87h2v1h-2zM83 77h1v2h-1z")}</g>`;

export function art(kind, id = 0, size = 64) {
  const draw = { zine, cut: cuts[id], pack, bag, cash }[kind];
  const texture = kind === "cut" || kind === "cash" ? "" : wear;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true" fill-rule="evenodd" stroke-linejoin="round" stroke-linecap="round">${draw(id)}${texture}</svg>`;
}
