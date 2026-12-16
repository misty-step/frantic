// The starting lineup. Draw everything at 64 units so the ink stays stout
// even in a short scoreboard row. All geometry is local to each SVG.
const ink = "#10162d";
const cream = "#fff2d4";
const blue = "#304bff";
const red = "#ff4832";
const gold = "#ffda42";
const mint = "#40dfaf";
const pink = "#ff91bd";
const sky = "#81dbff";
const violet = "#b191ff";

const path = (d, fill = "none", width = 3.4) =>
  `<path d="${d}" fill="${fill}" stroke-width="${width}"/>`;
const paint = (d, fill = ink) => path(d, fill, 0);
const circle = (x, y, r, fill, width = 3.4) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke-width="${width}"/>`;
const group = (transform, drawing) => `<g transform="${transform}">${drawing}</g>`;

// Pie-cut eyes and a little red tongue echo the stopwatch on the cover.
const eye = paint("M-3.6 0C-4-9 3-9 3.6-2L.4-.5 3.6 1C3.5 9-3.2 9-3.6 0Z");
const pair = group("translate(-5.8 0)", eye) + group("translate(5.8 0)", eye);
const eyes = {
  eager: pair,
  wink: path("M-10 2Q-7-5-2 0", "none", 3.2) + group("translate(6 0)", eye),
  fierce: pair + path("M-12-9L-3-6M3-6L12-9", "none", 3),
  laugh: path("M-10 1Q-6-8-2 1M2 1Q6-8 10 1"),
  shades:
    paint("M-16-5H16L14 3Q13 7 7 6Q2 6 2 0H-2Q-2 6-7 6Q-13 7-14 3Z") +
    paint("M-10-3H-6L-11 3H-13ZM7-3H11L6 3H4Z", cream),
};
const mouths = {
  cheer: paint("M-11 7Q-2 11 10 7C7 21-7 22-11 7Z") + paint("M-6 13Q-1 11 3 15Q-2 18-6 13", red),
  grin: path("M-10 8Q0 11 10 7C7 17-5 20-10 8Z", cream, 2.6),
  smirk: path("M-7 10Q1 15 9 7", "none", 3.1),
  gasp: paint("M-4 12C-4 5 5 5 5 12C5 19-4 19-4 12Z"),
};
function face(x, y, tilt, gaze, mouth, scale = 1) {
  return group(
    `translate(${x} ${y}) rotate(${tilt}) scale(${scale} ${Math.abs(scale)})`,
    eyes[gaze] + mouths[mouth],
  );
}

const lineup = [
  // Starter
  group(
    "rotate(-13 32 36)",
    path("M27 15V9H23V3H41V9H37V15M47 17L52 12L57 17L52 22", sky) +
      circle(32, 36, 24.8, blue) +
      circle(33.5, 35.5, 19.6, cream, 2.2) +
      path("M33 17V20M15 35H18M49 35H52M33 51V54", "none", 2.6) +
      face(35, 32, 15, "fierce", "cheer", 0.93),
  ),

  // High-top
  group(
    "rotate(-9 32 35)",
    path("M6 44L10 16Q11 10 17 13Q23 17 27 13L32 9Q36 8 38 13L43 31Q56 32 59 45V49H6Z", red) +
      path("M8 21L24 22M39 19L34 21M41 26L36 28", "none", 3) +
      path("M40 46Q43 34 49 33Q59 36 59 46", cream) +
      path("M5 45H60V50Q59 55 53 55H9Q4 55 5 45Z", cream) +
      face(26, 30, 7, "wink", "smirk", 0.9),
  ),

  // All-star
  group(
    "rotate(8 32 32)",
    path(
      "M29 6Q32 1 35 6L43 21L58 23Q64 24 59 29L48 40L51 56Q52 61 47 58L32 51L17 58Q12 61 13 56L16 40L5 29Q0 24 6 23L21 21Z",
      gold,
    ) + face(32, 30, -2, "shades", "grin"),
  ),

  // Tennis ace
  group(
    "rotate(-11 31 34)",
    circle(31, 34, 24, mint) +
      path("M8 30Q21 45 13 49M53 26Q42 41 50 48", "none", 2.5) +
      path("M46 21Q51 5 61 9L55 19L62 24Q57 30 46 27Z", red) +
      path("M6 21Q28 14 53 20L56 29Q30 23 5 31Z", cream) +
      paint("M7 22Q28 16 52 21L53 24Q30 20 7 26Z", red) +
      face(31, 35, 7, "laugh", "cheer", -1.04),
  ),

  // Letter tile
  group(
    "rotate(9 32 32)",
    path("M9 13L16 7H48Q57 7 57 16V48L51 56H15Q7 56 7 48Z", "#7956d6") +
      path("M8 15Q8 8 15 8H45Q52 8 52 15V45Q52 51 45 51H15Q8 51 8 44Z", violet) +
      paint("M12 14Q12 12 15 12H30L26 16H12Z", cream) +
      face(30, 28, -4, "eager", "gasp", -1.15),
  ),

  // Hot streak
  path("M7 34Q8 23 23 14Q29 10 27 3Q43 7 45 23L53 15Q54 23 58 31C67 72 0 68 7 34Z", red) +
    paint("M16 40Q17 29 30 21L37 31L45 27Q54 40 47 48Q33 61 20 49Q16 45 16 40Z", gold) +
    face(32, 36, -4, "fierce", "grin"),

  // Cup winner
  path("M17 13H4Q3 32 21 33M47 13H60Q61 32 43 33", gold) +
    path("M16 19H10Q12 25 18 27M48 19H54Q52 25 46 27", cream, 2) +
    path("M28 37V48L19 53H45L36 48V37Z", gold) +
    path("M12 7H52Q53 43 32 43Q11 43 12 7Z", gold) +
    path("M15 8H49", "none", 5) +
    path("M18 53H46V60H18Z", blue) +
    face(32, 22, -4, "laugh", "cheer", 1.03),

  // Speed helmet
  path("M56 26C54 0 11-3 6 27Q2 47 15 55L55 58Q62 56 58 46L51 38Z", sky) +
    paint("M10 30L34 8Q41 8 45 12L10 44Z", blue) +
    path("M55 23L30 25C16 26 18 44 31 44H58Q61 35 55 23Z", cream) +
    circle(15, 36, 5.5, red, 2.6) +
    group("translate(41 34) rotate(-4)", eyes.eager) +
    path("M40 50H50", "none", 2.7),

  // Bolt
  path("M29 4H55L41 24H58L20 61L24 43H5Z", gold) +
    paint("M32 8H45L41 13H29Z", cream) +
    face(31, 28, 12, "wink", "cheer", -0.9),

  // Referee's whistle
  group(
    "rotate(-13 31 34)",
    circle(10, 37, 6, cream) +
      path("M29 15H59V30L49 33C53 61 10 65 10 35Q10 16 29 15Z", pink) +
      path("M31 15V22H41V15Z", ink, 2) +
      path("M50 11L54 7M41 10V6", "none", 3) +
      face(29, 33, 5, "eager", "smirk", 1.06),
  ),

  // Hydration break
  group(
    "rotate(9 32 32)",
    path("M30 18L35 4H50V10H40L37 18Z", red) +
      path("M12 21H52L46 56Q46 60 40 60H24Q18 60 18 56Z", mint) +
      paint("M17 25H28L20 40ZM45 55H34L48 34Z", blue) +
      path("M8 21L11 14H53L56 21Z", cream) +
      face(32, 34, -9, "eager", "grin", 1.1),
  ),

  // Tailwind
  path("M18 52Q3 52 4 39Q4 29 14 26C11 9 33 3 41 18Q55 14 55 30C65 34 63 52 50 52Z", sky) +
    paint("M9 39Q9 31 18 30Q16 14 31 15Q21 17 22 33Q13 33 9 39Z", cream) +
    face(36, 31, -5, "wink", "cheer", -1.08) +
    path("M8 59H22M29 59H43", "none", 3.2),
];

export function avatar(seat) {
  const art = lineup[seat % lineup.length] ?? lineup[0];
  return `<svg class="avatar" aria-hidden="true" width="40" height="40" viewBox="0 0 64 64" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`;
}
