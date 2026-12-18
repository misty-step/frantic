// One spot ink per stop, in tour order. The last plate is reused for every Encore.
const ink = "#11110f",
  paper = "#fffdf1";
const cut = (d, fill = ink, stroke = "none", width = 0) =>
  `<path d="${d}" fill="${fill}"${width ? ` stroke="${stroke}" stroke-width="${width}"` : ""}/>`;
const line = (d, color, width = 2) => cut(d, "none", color, width);
const circle = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const place = (transform, art) => `<g transform="${transform}">${art}</g>`;
const repeat = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join("");
const star = (x, y, size, color = paper) =>
  place(
    `translate(${x} ${y}) scale(${size}) rotate(9)`,
    cut("M0-1L.2-.2 1 0 .2.2 0 1-.2.2-1 0-.2-.2Z", color),
  );

// Staggered halftones, a torn lower edge and two thin slashes through the sun.
const halftone = repeat(
  7,
  (i) =>
    `<path d="M${-42 + (i % 2) * 2} ${-4 + 3 * i}h84" fill="none" stroke="${ink}" stroke-width="${0.65 + i * 0.29}" stroke-linecap="round" stroke-dasharray=".1 3.9"/>`,
);

function sunset(x, color) {
  return place(
    `translate(${x} 47)`,
    circle(0, 0, 41, color) +
      cut("M-37-18L-7-22-42-15ZM24-31L45-33 28-29ZM-43 1L-24 0-42 3ZM-11 17L49 11 48 16Z") +
      cut("M-39-20L-61-29-41-15ZM-45-10L-72-16-43-6ZM39-20L66-39 43-15ZM45-10L78-18 46-6Z", color) +
      place("rotate(-8)", halftone) +
      cut("M-32-23Q-25-37-8-38L-21-33Z", paper),
  );
}

const shore = (color) =>
  cut("M4 82L50 80 46 78 197 81 161 84 175 86 115 86 98 89 36 86 52 85Z", ink) +
  cut("M4 84L67 83 49 86ZM59 89L135 87 126 90ZM139 86L150 84 196 85ZM83 94L116 93 101 96Z", color) +
  cut("M27 89L52 88 43 90ZM114 83L146 82 121 85ZM133 92L162 89 158 92Z", paper);

const pine = (x, scale, color) =>
  place(
    `translate(${x} 81) scale(${scale})`,
    cut("M0-39L-7-23-4-24-10-13-5-15-14-1H14L6-14 10-13 4-24 7-23Z", ink, color, 1.8) +
      cut("M0-32L-4-22-1-24-6-13-2-16-8-5 0-10Z", color),
  );

function seattle(c) {
  return (
    sunset(80, c) +
    star(163, 14, 7) +
    star(30, 12, 4, c) +
    // Rainier and the waterfront
    cut("M36 72L100 51 115 45 132 31 141 32 146 37 152 38 165 50 192 68 178 82H36Z", paper) +
    cut(
      "M107 60L130 37 125 48 137 38 135 47 142 43 152 56 150 47 169 60 160 50 195 71 173 84H85Z",
    ) +
    cut(
      "M8 82V66H21V57H30V48H43V65H50V54H58V81M92 81V65H105V48H117V58H123V39H134V65H142V58H155V83",
      ink,
      c,
      2,
    ) +
    cut("M32 51H36L32 68ZM107 51H110V67H107ZM125 42H129L125 67ZM140 68H151V70H140Z", paper) +
    line("M38 54h3m-3 5h3m-3 5h3M51 61h4M114 62v8M131 48v10M15 73h6", c, 2.5) +
    // Space Needle
    cut(
      "M74 24L76 2 78 24 89 26 94 31 104 34Q99 41 84 43Q78 56 94 82H57Q73 55 67 43Q52 41 47 34L58 31 63 26Z",
    ) +
    cut(
      "M57 33L65 29 85 28 93 32ZM56 36L96 35 88 39 65 40ZM70 43H73Q75 61 65 76H62Q72 55 70 43ZM78 45L80 45Q81 62 89 76H85Q78 59 78 45Z",
      paper,
    ) +
    line("M65 36l1 4M72 36v4M79 36v4M86 36l-1 4", ink) +
    cut("M74 57L79 69H72ZM68 77H83L79 72H71Z", c) +
    pine(26, 0.65, paper) +
    pine(166, 1, c) +
    pine(181, 0.67, c) +
    shore(c)
  );
}

function portland(c) {
  const tower = (x) =>
    place(
      `translate(${x} 0)`,
      cut("M-14 82L-11 44-9 22-6 33H6L9 22 11 45 14 82Z", ink, paper, 1.8) +
        cut("M-5 62V47Q-5 42 0 39Q5 42 5 47V62ZM-6 81V72Q0 65 6 72V81Z", c) +
        line("M-9 43L-10 61M8 46L9 59", paper, 1.5),
    );
  return (
    sunset(111, c) +
    star(39, 15, 6, c) +
    star(181, 21, 6) +
    // Mount Hood above the St. Johns Bridge
    cut("M22 77L75 45 91 30 101 16 112 31 119 35 126 44 146 54 164 76Z", paper) +
    cut("M57 64L93 34 86 47 101 27 100 36 114 50 111 39 146 63 121 79H60Z") +
    line("M12 61Q41 54 54 36Q102 72 150 36Q167 56 191 60", paper, 4) +
    line("M12 61Q41 54 54 36Q102 72 150 36Q167 56 191 60", ink) +
    line(
      "M69 45V65M78 49V65M88 52V65M98 53V65M108 53V65M118 51V65M128 49V65M137 44V65M35 53V65M169 51V65",
      c,
      1.6,
    ) +
    tower(54) +
    tower(150) +
    cut("M9 62H192L187 69H14Z", ink, paper, 1.5) +
    line("M19 65H181", c, 1.5) +
    pine(21, 0.91, c) +
    pine(36, 0.58, c) +
    pine(180, 0.86, c) +
    shore(c)
  );
}

function oakland(c) {
  const crane = (x, y, s) =>
    place(
      `translate(${x} ${y}) scale(${s})`,
      cut(
        "M-19 59L-10 28H-22V22H-9L-4 1H3L10 22H16L45-4 49-1 19 29H12L21 59H13L7 39H-5L-11 59Z",
        ink,
        paper,
        1.7,
      ) +
        line("M-3 22L0 8 5 22ZM-7 32H10M-15 25H16L46-2", c, 2.5) +
        line("M-19 22L-3 3 26 13", ink, 2.5) +
        line("M33 10V26", paper, 3) +
        line("M33 10V26", ink, 1.5) +
        cut("M29 23H37V28H29Z", ink, paper, 1.3),
    );
  return (
    sunset(114, c) +
    star(37, 17, 7) +
    star(183, 39, 5, c) +
    cut(
      "M15 76L28 67H49V51H58V44H72V73H82V59H99V67H121V57H134V67H151V61H165V75H188V81H15Z",
      ink,
      c,
      2,
    ) +
    cut("M59 46H63V59H59ZM67 49H69V62H67ZM144 71H156V74H144Z", paper) +
    crane(139, 41, 0.69) +
    crane(88, 22, 1) +
    // Broad live oak on the near shore
    cut(
      "M28 82Q46 76 31 64Q23 67 19 62Q5 64 9 54Q7 46 18 45Q18 34 33 37Q41 27 52 37Q66 35 65 46Q76 52 68 60Q64 65 54 62L46 69Q44 77 53 82Z",
      ink,
      c,
      2.5,
    ) +
    cut("M25 47L32 55 38 58 36 41 42 58 56 47 45 62 41 72 39 64 25 56Z", paper) +
    cut("M15 54L21 49 27 50ZM44 38L53 40 47 42ZM58 53L65 51 61 55Z", c) +
    shore(c)
  );
}

function austin(c) {
  const bat = (x, y, size, angle, color) =>
    place(
      `translate(${x} ${y}) rotate(${angle}) scale(${size})`,
      cut(
        "M-18-8Q-9-9-3-2L-2-6 0-4 2-6 3-2Q10-10 18-8Q12-4 14 1Q8-1 7 5Q4 2 0 8Q-4 2-7 5Q-8-1-14 1Q-12-4-18-8Z",
        color,
      ),
    );
  return (
    sunset(108, c) +
    star(151, 15, 5) +
    // Texas Capitol and downtown
    cut(
      "M13 81V66H23V43L34 37V61H41V51H54V67H69V76H126V55H137V42H152V58H163V33H171V41H178V69H187V81Z",
      ink,
      c,
      2,
    ) +
    cut(
      "M26 46L31 43V59H26ZM15 69H19V74H15ZM24 65H36V67H24ZM143 70H160V74H143ZM44 55H50L44 65ZM141 46H145V66H141ZM165 36H169V59H165Z",
      paper,
    ) +
    cut(
      "M58 81V62H70V52H74V47Q74 33 90 28V21H93L95 11 97 21H100V28Q116 33 116 47V52H120V62H132V81Z",
      ink,
      paper,
      1.8,
    ) +
    cut(
      "M79 46Q79 35 92 31Q86 36 86 46ZM92 46L95 33 98 46ZM76 51H114V54H76ZM68 70L95 60 122 70Z",
      paper,
    ) +
    repeat(6, (i) => cut(`M${74 + i * 8} 72h4v9h-4Z`, c)) +
    line("M81 55v6M88 55v4M102 55v4M109 55v6", c, 3) +
    // Congress Avenue bats
    bat(39, 17, 0.98, -13, paper) +
    bat(69, 17, 0.47, -18, paper) +
    bat(125, 24, 0.71, 17, ink) +
    bat(133, 35, 0.38, -12, ink) +
    bat(175, 21, 0.58, -21, paper) +
    shore(c)
  );
}

function memphis(c) {
  return (
    sunset(82, c) +
    star(154, 14, 6) +
    star(179, 39, 5, c) +
    cut(
      "M17 77V61H26V46H39V57H52V71H110V49H117V42H126V36H138V52H151V47H162V59H182V76Z",
      ink,
      c,
      1.8,
    ) +
    line("M30 51h5M30 56h5M129 40v11M134 40v5M155 51v8", paper, 2.5) +
    // Pyramid
    cut("M26 72L75 16 129 72Z", ink, paper, 2) +
    cut("M75 20L76 71H32Z", paper) +
    cut("M73 26L73 62 42 62ZM82 33L111 63 97 55Z", c) +
    line("M67 31V58M60 40V57M52 49H74M60 40H74", ink, 1) +
    // Twin arches of the Hernando de Soto Bridge
    cut("M7 81V68Q51 29 96 67Q145 21 192 67V83Z") +
    line("M10 72Q51 32 97 72Q143 24 190 72M10 77H190", c, 4) +
    line(
      "M20 63V76M31 57V76M43 53V76M55 52V76M67 54V76M79 59V76M90 67V76M107 63V76M119 54V76M131 50V76M143 48V76M155 49V76M167 54V76M179 62V76",
      paper,
    ) +
    shore(c)
  );
}

function nashville(c) {
  return (
    sunset(117, c) +
    star(157, 11, 6, c) +
    star(44, 20, 5) +
    // Twin spires and Art Deco crown
    cut(
      "M12 82V60H35V51H50V69H76V55H91V46H100V35L105 8 110 31 116 28 121 23 126 28 132 31 137 8 142 35V53H152V62H159V38H177V63H188V82Z",
      ink,
      c,
      2,
    ) +
    cut(
      "M15 64H26V68H15ZM29 64H32V73H29ZM172 53H175V65H172ZM103 36L106 22 108 38V67H103ZM113 36L121 28 130 36ZM134 36L137 23 140 36V56H134ZM162 42H168L162 63Z",
      paper,
    ) +
    repeat(4, (i) => line(`M113 ${40 + i * 6}h17`, c, 2.6)) +
    cut("M90 80V69H98V59H103V66H120V73H129V61H143V71H151V82Z", ink, paper, 1.8) +
    // A neon guitar over Lower Broadway
    place(
      "translate(61 60) rotate(28)",
      cut(
        "M-6-16L-5-39-8-49 5-54 8-49 5-37 6-16Q21-22 16-8Q14-3 19 0C30 18 11 25 0 24C-14 26-29 15-18 0Q-14-4-17-10Q-21-21-6-16Z",
        ink,
        paper,
        2.5,
      ) +
        cut("M-3-13Q-18-19-13-9Q-9-4-14 3Q-24 21 0 20Q22 21 15 4Q9-3 13-9Q18-17 4-13Z", c) +
        circle(0, 0, 7, ink) +
        cut("M-2-39H2V-5H-2ZM-3-47L4-50 2-41H-3Z", paper) +
        line("M-7 12H7", ink, 3) +
        line("M-4-33H4M-4-26H4M-4-19H4", c),
    ) +
    shore(c)
  );
}

function detroit(c) {
  // The cylindrical towers of the Renaissance Center
  const cylinder = (x, y, w) =>
    place(
      `translate(${x} ${y})`,
      cut(`M0 ${77 - y}V5Q0-1 ${w / 2} 0Q${w} 0 ${w} 5V${77 - y}Z`, ink, paper, 2) +
        cut(`M3 5Q${w / 2} 1 ${w - 3} 5V8H3ZM4 12H8L4 43Z`, c) +
        repeat(4, (i) => line(`M9 ${14 + i * 6}h${w - 12}`, c, 2.5)),
    );
  return (
    sunset(86, c) +
    star(29, 12, 6) +
    star(157, 8, 5, c) +
    cut(
      "M11 80V64H26V45H35V39H44V56H63V74H117V46H131V36H144V55H156V49H169V69H187V81Z",
      ink,
      c,
      2.5,
    ) +
    cut("M29 49H34L29 65ZM136 39H139V51H136ZM158 53H163V63H158Z", paper) +
    cylinder(69, 15, 30) +
    cylinder(47, 31, 23) +
    cylinder(96, 28, 23) +
    // Chrome, whitewalls and a high tail fin
    cut("M46 79L49 67 72 63 96 48 132 48 152 60 184 51 178 66 183 76 166 80H59Z", ink, paper, 2.4) +
    cut("M77 64L99 51H111V62ZM116 51H130L145 60 117 62ZM54 69L173 61 140 68Z", c) +
    cut("M50 71H58L56 75H50ZM91 74L149 70 133 74ZM170 65H177V69H170Z", paper) +
    [74, 155]
      .map((x) => circle(x, 77, 11, ink) + circle(x, 77, 7, paper) + circle(x, 77, 4, ink))
      .join("") +
    cut("M8 84L65 86 30 88ZM83 84H144L110 88ZM165 84L195 82 183 86ZM61 93L141 91 116 95Z", c)
  );
}

function brooklyn(c) {
  return (
    sunset(94, c) +
    star(166, 9, 5) +
    star(46, 12, 6, c) +
    cut("M9 82V62H20V49H34V57H42V74H112V60H126V44H141V68H149V56H170V66H190V81Z", ink, c, 2) +
    line("M24 52v12M29 52v9M131 48v16M136 48v6M179 70v7", paper, 2.5) +
    // Water tank above the brownstones
    line("M152 58V39L169 56V39L152 58", c, 2.5) +
    cut("M145 28L160 18 176 28H172V43H149V28Z", ink, paper, 2) +
    cut("M149 28L159 21 156 28ZM152 31H158V40H152Z", c) +
    // Brooklyn Bridge fan cables and paired Gothic arches
    line(
      "M9 71L66 23 133 71M39 71L66 23 108 71M59 71L102 23 155 71M31 71L102 23 190 71",
      paper,
      2,
    ) +
    line("M12 73Q52 62 66 23M102 23Q124 62 191 70", c, 3) +
    cut("M57 82L60 28H58V21H63V17H104V21H110V28H108L111 82Z", ink, paper, 2.5) +
    cut("M67 70V43Q67 36 74 31Q81 36 81 43V70ZM87 70V43Q87 36 94 31Q101 36 101 43V70Z", c) +
    cut("M62 23H106L101 26H62ZM64 35L66 32 63 64ZM84 35L85 64H83Z", paper) +
    line("M5 73H195", ink, 8) +
    line("M5 72H195", c, 3.5) +
    line("M11 77H187", paper, 1.7) +
    shore(c)
  );
}

function encore(c) {
  // A stage light behind the final mic and a pit full of raised arms
  const fist = (x, y, angle) =>
    place(
      `translate(${x} ${y}) rotate(${angle})`,
      cut("M-6 17L-4 3-10-6-8-18-3-19-2-16 3-17 4-14 9-13 8-2 4 3 7 17Z", ink, paper, 2) +
        cut("M-6-15L-4-8-7-9ZM-2-12L5-11 4-8-3-9ZM5-7L3-3-1-2ZM-3-1L0 3-2 15Z", c),
    );
  return (
    cut(
      "M57 82L9 65 51 63 16 33 58 46 44 10 80 34 83 5 98 22 120 1 122 27 166 9 142 42 193 30 152 57 196 62 139 80Z",
      c,
    ) +
    star(29, 20, 9) +
    star(174, 22, 6) +
    star(58, 26, 6, ink) +
    star(140, 39, 4, ink) +
    place(
      "translate(110 30) rotate(32)",
      cut("M-15 12L-7 62H7L15 12Z", ink, paper, 2.5) +
        cut("M-10 18L-5 49-4 18ZM-4 54H5V57H-4Z", paper) +
        circle(0, 0, 25, paper) +
        circle(0, 0, 22, ink) +
        cut("M-18-4Q-15-18 0-18Q15-18 18-4Z", c) +
        line("M-22 0H22M-17 6H17M-13 11H13M-8 16H8", paper, 2.5) +
        line("M-11-13V-4M-4-18V-4M3-18V-4M10-14V-4", ink, 2.5),
    ) +
    fist(38, 62, -15) +
    fist(142, 66, 15) +
    cut(
      "M7 86L6 78Q15 67 27 81Q37 75 41 81Q48 56 65 75Q76 67 83 81Q93 59 104 76Q118 54 129 77Q143 69 154 80Q171 56 180 79L193 74 191 87 114 91Z",
    ) +
    cut(
      "M30 83Q44 79 43 85ZM47 73L53 68 60 70 52 71ZM108 73Q116 61 124 72L115 69ZM160 75Q168 64 174 74L166 71Z",
      paper,
    ) +
    cut("M12 88L92 85 61 91ZM69 96L166 90 143 95ZM143 85L195 83 161 88Z", c)
  );
}

const stops = [
  ["#d0fb37", seattle],
  ["#68eac2", portland],
  ["#ff9a55", oakland],
  ["#ff73b7", austin],
  ["#81e0ff", memphis],
  ["#ffda39", nashville],
  ["#ff816c", detroit],
  ["#bd9bff", brooklyn],
  ["#e2ff46", encore],
];

const stop = (city) => stops[city - 1] ?? stops.at(-1);

export function cityInk(city) {
  return stop(city)[0];
}

export function skyline(city) {
  const [color, draw] = stop(city);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100" aria-hidden="true" stroke-linejoin="round">${draw(color)}</svg>`;
}
