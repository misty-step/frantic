// Headliner stickers, in the same order as bosses in tour-engine.js.
// Each contour doubles as the cutting die and the offset black print.
const ink = "#11110f",
  paper = "#fffdf1";

const path = (d, fill = ink, width = 0, stroke = ink) =>
  `<path d="${d}" fill="${fill}"${width ? ` stroke="${stroke}" stroke-width="${width}"` : ""}/>`;
const line = (d, width, color = ink) => path(d, "none", width, color);
const group = (transform, art) => `<g transform="${transform}">${art}</g>`;
const pair = (art) => art + group("translate(120 0) scale(-1 1)", art);
const dot = (x, y, r, fill = ink) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
// A taper of halftone dots, small enough to blend at ticket size.
const dots = (x, y, angle = 0, color = ink) =>
  group(
    `translate(${x} ${y}) rotate(${angle}) scale(.88)`,
    line("M0 0h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1", 1.8, color) +
      line("M2 3h.1m3.9 0h.1m3.9 0h.1", 1.4, color) +
      line("M4 6h.1m3.9 0h.1", 1, color),
  );

function cut(d, fill = ink) {
  return (
    group("translate(1.8 2.6)", path(d, ink, 14)) + path(d, paper, 14, paper) + path(d, fill, 5)
  );
}

function shortCircuit() {
  const lime = "#d0fb37";
  return (
    cut(
      "M22 47L14 15 39 27 47 24 53 9 82 9 73 26 103 13 96 45 109 38 103 60 110 59 95 79 96 87 76 91 50 108 52 96 28 90 29 82 10 66 18 65 8 46Z",
    ) +
    path("M20 23L36 31 27 40ZM97 21L92 35 84 29Z", lime) +
    path("M23 28L29 34 27 36ZM95 24L91 32 89 30Z", paper) +
    group(
      "rotate(-9 60 62)",
      pair(
        line("M26 44L40 58M40 42L26 58", 6.5, paper) +
          path("M20 60L31 67 21 66 29 75 15 64 23 65Z", lime),
      ) +
        path("M32 69Q59 65 90 69L85 82Q60 92 35 82Z", paper) +
        line("M50 67L51 87M71 67L69 87", 4),
    ) +
    path("M54 10L80 10 60 41 71 39 47 68 52 51 39 53Z", lime, 3.5) +
    path("M57 14H73L57 18 48 37Z", paper) +
    dots(52, 33, -56) +
    path("M54 93L72 90 52 104 59 96Z", lime)
  );
}

function censor() {
  const pink = "#ff78c7";
  return (
    cut(
      "M17 49L19 12 43 28Q59 22 74 27L98 10 100 35 109 33 106 43 110 52 100 56 97 74 85 85 91 97 72 98 59 108 46 99 27 100 32 86 20 76 10 78 13 66 8 51Z",
    ) +
    path("M23 56L24 21 42 35Q60 28 76 33L93 19 94 56 88 75Q61 101 31 78Z", pink) +
    path("M28 30L40 39 29 44ZM90 28L80 38 89 41ZM45 32L53 39 52 30 61 38 64 28Z") +
    path("M11 54L105 35 102 45 107 52 14 74 17 66Z", ink, 4, paper) +
    path("M55 60L65 45 68 47 88 41 85 48 90 49 77 57Z", pink) +
    path("M60 56Q75 39 85 48Q78 59 60 56Z", paper) +
    dot(73, 51.5, 5) +
    dot(75, 49, 1.4, paper) +
    path("M17 58L44 51 39 54ZM23 62L35 59 31 61ZM86 54L100 49 96 52Z", paper) +
    path("M36 72Q60 77 84 61Q78 81 59 84Q45 84 36 72Z") +
    path("M43 73.5L50 80 53 73.5ZM70 68.2L76 73 78 64.8Z", paper) +
    dots(63, 35, -7) +
    path("M34 94L38 89 44 94ZM51 94L67 94 59 102ZM75 93L81 87 84 92Z", pink)
  );
}

function quake() {
  const mint = "#49f5bb";
  return (
    cut(
      "M18 46L19 23 26 16 88 12 98 18 99 33 108 28 104 45 110 45 100 67 102 87 92 98 32 105 22 98 21 83 12 89 15 69 8 70Z",
    ) +
    path("M12 65L19 48 18 60 22 59 16 79 17 64ZM107 49L101 64 101 52 98 54 104 34 103 50Z", mint) +
    group(
      "rotate(-5 60 60)",
      path("M25 21L94 20 94 91 88 96 25 96Z", mint) +
        path("M29 25H90V90H29Z") +
        pair(dot(33, 30, 2, paper)) +
        dot(60, 59, 28, paper) +
        dot(60, 59, 24) +
        path("M37 47L57 55Q43 64 37 47ZM63 55L83 47Q77 64 63 55Z", mint) +
        path("M41 62L50 66 53 62 61 68 65 63 69 66 79 61Q61 89 41 62Z", paper) +
        path("M50 21L56 35 49 34 60 49 58 39 66 40 58 20Z") +
        path("M46 21L52 33 46 31 59 48 55 37 62 38 53 20Z", mint) +
        dots(65, 38, 20, paper) +
        group(
          "translate(120 0) scale(-1 1)",
          path("M23 60Q39 111 82 78L74 75 97 63 97 88 90 83Q39 126 23 60Z", mint, 3.6),
        ),
    )
  );
}

function scorchedEarth() {
  const red = "#ff5034";
  return (
    cut(
      "M60 106L45 101 40 88C9 78 7 61 15 38Q17 53 24 48C16 27 46 28 41 9Q57 16 51 39Q67 32 66 19L73 26Q82 20 81 10C102 25 83 46 94 50L102 37Q115 71 80 88L75 101Z",
      red,
    ) +
    path(
      "M21 62Q29 68 28 57C28 41 48 40 45 20Q55 35 40 48Q55 45 62 38Q63 48 68 45Q86 39 86 24Q92 34 84 49Q82 61 98 59Q100 76 77 88L58 95 33 83Z",
    ) +
    path(
      "M44 82Q18 73 36 55Q45 50 56 49L54 54Q74 46 83 57Q100 76 76 82L73 97 59 101 46 97Z",
      paper,
      4,
    ) +
    path(
      "M36 60L56 68C54 85 33 79 36 60ZM64 68L85 58C88 80 66 85 64 68ZM60 75L54 85 60 83 65 85Z",
    ) +
    path("M42 67L51 71Q46 77 42 67ZM70 71L79 66Q75 77 70 71Z", red) +
    path("M51 100L52 88 56 89 57 102ZM62 102L63 89 67 88 68 100Z") +
    path("M39 80L43 101 59 105 75 100 80 83 72 96 60 99 47 96Z") +
    dots(41, 57, -12) +
    path("M34 33Q44 25 43 16Q47 26 34 33ZM84 19Q90 26 87 32Z", paper)
  );
}

function heckler() {
  const orange = "#ff873d";
  return (
    cut(
      "M18 56L10 28 31 35 21 14 49 24 56 10 68 23 93 12 88 36 106 30 98 48 109 52 98 58Q96 75 82 84C100 102 74 118 54 99Q27 99 21 73L9 74 16 64 8 59Z",
    ) +
    path("M27 44L19 36 32 41 38 36 72 32 85 22 81 38 95 38 87 50 82 62 31 72 23 60Z", orange) +
    path("M35 25L52 33 57 19 62 33 45 39Z", paper) +
    path("M21 55L40 48 31 42 52 48 36 52 46 53 24 59ZM59 47L74 33 71 41 85 42 65 45 72 47Z") +
    path("M25 66C40 54 62 51 88 51Q92 79 56 89Q32 90 25 66Z", ink, 3) +
    path("M28 66Q51 52 85 53L79 67 72 59 67 65 61 61 48 64 44 73 37 65 34 69Z", paper) +
    path("M39 83Q45 69 59 71C74 60 72 87 87 91Q87 108 71 106Q57 105 50 90Z", orange, 4) +
    dots(44, 81, -30) +
    path("M56 73C68 75 64 88 78 97Q63 91 56 73Z") +
    path(
      "M55 90Q65 102 74 101Q62 104 55 90ZM13 59L22 60 19 63ZM13 71L18 65 21 66ZM92 53L101 51 95 56Z",
      paper,
    )
  );
}

function metronome() {
  const blue = "#57deff";
  return (
    cut(
      "M14 97L17 81 24 78 32 42 24 12 49 20 68 20 90 11 88 28 101 32 95 42 106 49 97 64 86 60 91 79 98 81 101 99 94 105 23 105Z",
    ) +
    path("M31 20L39 25 35 30ZM84 19L75 25 81 30Z", paper) +
    path("M28 81L41 26 74 26 86 81Z", blue) +
    path("M36 31L79 31 69 46 57 52 37 45Z") +
    path("M42 37L54 43Q43 47 42 37ZM60 43L73 37Q70 47 60 43Z", paper) +
    path("M52 55L63 55 57 60Z") +
    dots(47, 71, -29) +
    line("M36 58H43M34 65H50M32 72H42M70 72H83", 3.4) +
    path("M22 85H94V99H22Z", blue) +
    path(
      "M21 84H29V92H21ZM29 92H36V100H29ZM36 84H43V92H36ZM43 92H50V100H43ZM66 84H73V92H66ZM73 92H80V100H73ZM80 84H87V92H80ZM87 92H95V100H87Z",
    ) +
    group(
      "rotate(35 58 85)",
      path("M54 86V22H62V86Z", paper, 3.5) +
        path("M45 32L71 32 69 50 47 50Z", blue, 4) +
        line("M51 38H65", 2.5, paper) +
        line("M52 44H64", 2.5),
    ) +
    dot(58, 85, 13) +
    dot(58, 85, 8, paper) +
    line("M55 88L61 82", 3.5)
  );
}

function stageFright() {
  const lilac = "#caa4ff";
  return (
    cut(
      "M14 53L8 43 17 36 12 19 30 27 39 10 49 20Q59 15 72 21L84 11 91 29 104 22 101 39 110 48 102 57C112 75 98 85 91 82L99 101 76 95 61 108 45 97 22 103 27 83Q7 83 14 53Z",
    ) +
    path(
      "M24 50L19 29 35 39Q60 11 85 40L98 32 92 52 87 77 91 94 76 88 61 101 46 90 30 96 35 76Z",
      paper,
    ) +
    path(
      "M27 44L22 34 35 41Q52 26 68 31Q34 34 34 58ZM32 91L39 71 47 87 41 84ZM73 84Q92 52 79 37L94 38 83 65 87 90Z",
      lilac,
    ) +
    path(
      "M31 50Q44 33 56 46Q64 38 75 43Q90 48 83 63Q79 71 71 68Q74 92 59 93Q47 92 47 69Q31 69 31 50Z",
    ) +
    pair(
      dot(46, 55, 9, paper) +
        dot(47, 55, 4.5) +
        dot(46, 53, 1.5, paper) +
        path("M16 54Q21 42 29 52L39 70Q40 83 27 80Q12 76 16 54Z", lilac, 4) +
        line("M20 55L24 63M25 54L29 61", 2.7) +
        path("M14 45L20 41 25 46ZM36 28L39 16 43 24Z", lilac),
    ) +
    dots(74, 34, 159) +
    path("M53 65H66L60 71Z", paper) +
    path("M53 85Q60 75 67 85Q60 95 53 85Z", lilac)
  );
}

function blackout() {
  const violet = "#9481ff";
  return (
    cut(
      "M21 36L14 12 40 20Q61 8 81 20L103 10 99 36Q111 57 101 74L107 96 78 104 76 97Q31 111 15 74L8 61 14 64Q12 44 21 36Z",
    ) +
    path("M19 57A41 41 0 1 1 60 98Q33 98 19 57Z", violet) +
    dot(53, 53, 37) +
    path("M17 45L18 18 48 33 99 15 86 46 63 84 42 87 25 71Z") +
    path("M23 23L36 28 26 36ZM93 23L82 29 90 34Z", violet) +
    path("M21 51Q20 39 42 33Q29 39 21 51ZM23 55Q29 43 38 42Z", paper) +
    path("M63 34L69 45 83 44 73 53 76 67 64 59 51 67 55 52 45 44 58 45Z", violet) +
    path("M65 39L67 47 77 47 69 51 71 59 65 54 57 59 60 51 53 47 62 48Z", paper) +
    path("M29 56L49 51Q45 67 29 56Z", paper) +
    path("M34 67Q58 74 78 65Q62 91 34 67Z", paper) +
    path("M44 68L47 74 52 69 60 76 64 69 69 73 72 65Z") +
    dots(34, 70, 41, violet) +
    path("M29 77Q41 91 64 89Q42 94 29 77ZM94 45Q100 59 90 72Q95 55 94 45Z", paper) +
    group(
      "rotate(-13 87 85)",
      path("M75 74H101V98H75Z", violet, 4) +
        path("M80 79H96V93H80Z") +
        path("M81 80H93L84 82 81 88Z", paper),
    )
  );
}

const acts = [
  shortCircuit,
  censor,
  quake,
  scorchedEarth,
  heckler,
  metronome,
  stageFright,
  blackout,
];

export function badge(id, size = 54) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">${acts[id]()}</svg>`;
}
