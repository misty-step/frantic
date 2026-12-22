// Draw the same spot-ink cutouts on screen and in the score poster.
// Coordinates are in a 200px photo. Each portrait has its own eye line.
export const moods = [
  "Natural",
  "Starstruck",
  "Crush",
  "Furious",
  "Waterworks",
  "Spiraling",
  "Knocked out",
  "Wink",
  "Laser focus",
  "Side-eye",
];
export const frames = [
  "Bare",
  "Round",
  "Cat eye",
  "Shades",
  "Pixel",
  "Hearts",
  "Monocle",
  "Racer",
  "Stars",
  "Nerd",
];
export const hats = [
  "Bare",
  "Crown",
  "Beanie",
  "Sorcerer",
  "Halo",
  "Bow",
  "Cap",
  "Horns",
  "Sprout",
  "Top hat",
];
export const inks = [
  "Lime",
  "Punch",
  "Sky",
  "Mango",
  "Lilac",
  "Flamingo",
  "Mint",
  "Cream",
  "Electric",
  "Orange",
];
export const colors = [
  "#d0fb37",
  "#ff4945",
  "#57deff",
  "#ffcc36",
  "#caa4ff",
  "#ff83cd",
  "#45edac",
  "#fffdf1",
  "#7773ff",
  "#ff8239",
];
export const validLook = (v) =>
  Array.isArray(v) &&
  v.length === 4 &&
  [moods, frames, hats, inks].every(
    (all, i) => Number.isInteger(v[i]) && v[i] >= 0 && v[i] < all.length,
  );

const eyes = [
  [120, 84, 34, -10],
  [111, 94, 34, -4],
  [102, 78, 33, -6],
  [88, 97, 27, 14],
  [112, 98, 30, 5],
  [110, 109, 32, -4],
  [96, 116, 28, 0],
  [97, 111, 30, 0],
  [111, 102, 35, 0],
  [124, 100, 28, 0],
  [115, 104, 30, -5],
  [94, 108, 32, 2],
  [107, 103, 33, -2],
  [99, 102, 29, 0],
  [110, 101, 32, -10],
  [105, 84, 35, 0],
  [116, 103, 28, 0],
  [104, 78, 30, 0],
  [84, 100, 30, 0],
  [118, 96, 30, -8],
  [99, 93, 35, -5],
  [104, 90, 30, -1],
  [112, 79, 28, 0],
  [112, 99, 32, -10],
];
const black = "#11110f",
  white = "#fffdf1";
const path = (d, fill = "none", sw = 4, stroke = black) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const oval = (x, y, rx, ry, fill, sw = 0, stroke = black) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const g = (transform, inner) => `<g transform="${transform}">${inner}</g>`;
const move = (x, y) => `translate(${x} ${y})`;
const pair = (shape) => shape + g("scale(-1 1)", shape);
const star = "M0-24L7-8 25-8 11 4 16 22 0 12-16 22-11 4-25-8-7-8Z";
const heart = "M0 20C-8 11-25 5-24-10Q-21-31 0-15C17-32 32-12 20 2Z";
const shine = "M0-17Q2-2 14 0Q2 1 0 17Q-2 2-14 0Q-2-1 0-17Z";
const eye = (shape) => pair(g(move(-34, 0), shape));
const cross = (shape, width = 5) =>
  path(shape, "none", width + 6, white) + path(shape, "none", width);

function expression(index, c) {
  const round = oval(0, 0, 22, 22, white, 4);
  switch (index) {
    case 1:
      return eye(path(star, c, 5) + g("scale(.5)", path(star, black)));
    case 2:
      return eye(path(heart, c, 5) + path("M-17-7Q-16-15-10-14", "none", 5, white));
    case 3:
      return eye(
        path("M-25-12L21 0Q16 34-19 12Z", white) +
          oval(6, 6, 7, 7, black) +
          cross("M-25-26L23-5", 8),
      );
    case 4:
      return eye(
        round +
          oval(0, -3, 17, 17, black) +
          oval(-5, -10, 6, 6, white) +
          oval(5, 1, 3, 3, white) +
          path("M-23 7Q-42 28-26 31Q-13 31-23 7Z", c, 3),
      );
    case 5:
      return eye(round + path("M0 0Q3-6 6 0T0 10C-15 10-17-13 0-14Q15-15 16 1", "none", 4));
    case 6:
      return eye(cross("M-15-14L15 14M-14 16L14-16", 10));
    case 7:
      return (
        g(move(-34, 0), cross("M-17-13L17 1-17 13", 8)) +
        g(move(34, 0), round + oval(3, 0, 13, 16, black) + oval(-2, -7, 4, 5, white))
      );
    case 8:
      return eye(oval(0, 0, 21, 21, c, 5) + oval(0, 0, 6, 20, black) + oval(-6, -8, 4, 4, white));
    case 9:
      return (
        pair(path("M-58-5H-10Q-12 17-34 17T-58-5", white)) +
        [-44, 24].map((x) => oval(x, 3, 7, 9, black)).join("")
      );
    default:
      return "";
  }
}

function marks(index, c) {
  switch (index) {
    case 1:
      return pair(g(move(-64, 25), path(shine, c, 3)));
    case 2:
    case 7:
      return pair(path("M-60 29l-5 9m14-9-5 9m14-9-5 9", "none", 5, c));
    case 3:
      return g(
        "translate(-63 -33) rotate(-20)",
        cross("M-16-4q12 0 12-12M4-16q0 12 12 12M16 4Q4 4 4 16m-8 0Q-4 4-16 4", 5),
      );
    case 4:
      return pair(
        path("M-54 17Q-48 37-56 57Q-49 73-38 60L-39 19Z", "#57deff", 3) +
          path("M-47 27v20", "none", 3, white),
      );
    case 5:
      return g("translate(61 -31) scale(.62)", path(star, c));
    case 6:
      return path("M-16 42H16V65Q12 86-7 74Q-17 70-16 42Z", c) + path("M0 45v14");
    case 8:
      return pair(path("M-49 26l-14 13h11l-10 21 26-28h-13l8-6Z", c, 3));
    case 9:
      return g("translate(64 -24)", path("M0-22Q-24 9-1 10Q17 10 0-22Z", "#6be6f7", 3));
    default:
      return "";
  }
}

function eyewear(n, c) {
  const join = path("M-12-3Q0-14 12-3", "none", 7);
  const glint = path("M-12-6l7-7m0 13 12-12", "none", 3, white);
  if (!n) return "";
  switch (n) {
    case 1:
      return join + eye(oval(0, 0, 29, 28, "none", 11) + oval(0, 0, 29, 28, "none", 5, c) + glint);
    case 2:
      return (
        join +
        pair(
          path("M-70-23Q-34-19-5-7Q-9 24-34 21T-70-23Z", c) +
            path("M-56-10L-16-2Q-29 27-51 3Z", black) +
            path("M-42 5l9-10", "none", 4, white),
        )
      );
    case 3:
      return join + eye(path("M-32-15Q0-23 30-14Q26 25 0 24Q-28 26-32-15Z", black, 4, c) + glint);
    case 4:
      return g(
        "translate(0 -2)",
        pair(
          path("M0-10H-77V1h11v10h9v9h35v-8h8V2H0Z", black, 3, white) +
            path("M-59-5h8v8h8v8h-8V3h-8ZM-42-5h8v8h8v8h-8V3h-8Z", c, 0),
        ),
      );
    case 5:
      return (
        join + eye(g("scale(1.18)", path(heart, black, 9) + path(heart, "none", 5, c) + glint))
      );
    case 6:
      return (
        path("M59 3Q84 32 45 69", "none", 4, c) +
        oval(35, 0, 28, 28, "none", 11) +
        oval(35, 0, 28, 28, "none", 5, c) +
        g(move(35, 0), glint)
      );
    case 7:
      return (
        path("M-76-15Q0-25 76-15L58 18H17L0 4-17 18H-58Z", c, 6) +
        path("M-51 9l15-19m-1 19 15-19M29 9l15-19", "none", 6, white)
      );
    case 8:
      return (
        join +
        eye(
          g(
            "scale(1.27)",
            path(star, black, 7) + path(star, "none", 4, c) + g("scale(.38)", path(shine, white)),
          ),
        )
      );
    case 9:
      return (
        join +
        eye(
          path("M-28-19H28V7Q28 23 8 23H-11Q-28 23-28 7Z", "none", 11) +
            path("M-28-19H28V7Q28 23 8 23H-11Q-28 23-28 7Z", "none", 5, c) +
            glint,
        )
      );
  }
}

function headwear(n, c) {
  switch (n) {
    case 1:
      return g(
        "rotate(-9)",
        path("M-43 3L-58-43-22-24 0-58 23-24 57-45 43 3Z", c, 5) +
          path("M-45 3H45V14H-45Z", c, 5) +
          g("translate(0 -18) scale(.49)", path(star, black)) +
          pair(oval(-58, -45, 6, 6, white, 4)),
      );
    case 2:
      return g(
        "rotate(7)",
        oval(0, -45, 14, 14, c, 5) +
          path("M-58 0C-54-64 52-62 58 0Z", c, 5) +
          pair(path("M-26-1Q-22-30-6-40M-43-1Q-36-25-22-34", "none", 3)) +
          path("M-60-5Q0-18 60-5L61 13Q0 1-61 13Z", c, 5) +
          path("M-8-10h24V7H-8Z", white, 3) +
          path("M1 2l7-8"),
      );
    case 3:
      return g(
        "rotate(8)",
        path("M-46 4L-25-40 10-62 43-42 15-44 42 3Z", black, 4, white) +
          path("M-40-10L35-19 43-1-46 9Z", c) +
          oval(0, 4, 69, 9, black, 4, white) +
          g("translate(-7 -36) scale(.6)", path(shine, c, 0)),
      );
    case 4:
      return g(
        "rotate(-9)",
        oval(0, -16, 61, 15, "none", 14) +
          oval(0, -16, 61, 15, "none", 7, c) +
          g("translate(51 -26)", path(shine, white, 2)),
      );
    case 5:
      return g(
        "translate(33 -5) rotate(24)",
        pair(path("M0-3Q-57-60-52-6T0 1Z", c, 5) + path("M-30-10L-6 0-33 6", "none", 3)) +
          oval(0, 0, 13, 14, c, 5),
      );
    case 6:
      return g(
        "rotate(-10)",
        path("M-50 4Q-45-45 2-43T56 3Z", c, 5) +
          path("M-50 4Q0-9 56 3Q93 22 34 16Z", black, 4, white) +
          g("translate(10 -22) scale(.53)", path(star, white, 6)),
      );
    case 7:
      return pair(
        path("M-47 9Q-79-2-65-49Q-60-19-25-12Q-15 6-47 9Z", c, 5) +
          path("M-60-12Q-59-7-52-4", "none", 4, white),
      );
    case 8:
      return (
        path("M0 10Q9-15-11-42", "none", 6) +
        path("M-1-18Q-45 1-58-46Q-17-58-1-18ZM0-10Q8-54 55-39Q46 5 0-10Z", c, 5) +
        path("M28-30L4-12M-34-36L-1-18")
      );
    case 9:
      return g(
        "rotate(-11)",
        path("M-37 5L-47-56H47L37 5Z", black, 4, white) +
          path("M-40-13H40L38 2H-38Z", c) +
          oval(0, 4, 60, 7, black, 4, white),
      );
    default:
      return "";
  }
}

export function sticker(cat, look, image) {
  const [mood, glasses, hat, ink] = look,
    c = colors[ink];
  const [x, y, w, angle] = eyes[cat];
  const features = expression(mood, c) + eyewear(glasses, c) + marks(mood, c);
  const face = g(`translate(${x} ${y}) rotate(${angle}) scale(${w / 34})`, features);
  const top = g(`translate(100 ${Math.min(53, y - 44)})`, headwear(hat, c));
  const sparks =
    g("translate(22 131) rotate(-12)", path(shine, c, 3)) +
    g("translate(179 58) rotate(18) scale(.9)", path(shine, c, 3));
  return g(
    hat ? "translate(15 32) scale(.85)" : "translate(5 5) scale(.95)",
    image + face + top + sparks,
  );
}
