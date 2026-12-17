// Render the same printable ticket the player sees in the share sheet.
// No letters, answers, private player names or account keys go into the image.
export async function draw(r, date) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d");
  const p = r.players[0];
  const cat = new Image(),
    logo = new Image();
  cat.src = "/cats/" + p.cat + ".webp";
  logo.src = "/wordmark.webp";
  await Promise.all([
    logo.decode(),
    cat.decode(),
    document.fonts.load("100px Race"),
    document.fonts.ready,
  ]);
  const ink = "#11110f",
    lime = "#d0fb37",
    violet = "#4541df",
    paper = "#fffef9";
  function block(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function label(text, x, y, size, color, font = "Race", max = 940) {
    ctx.font = size + "px " + font;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y, max);
  }
  function burst(x, y, radius) {
    ctx.beginPath();
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16,
        d = radius * (i % 2 ? 0.69 : 1);
      ctx.lineTo(x + d * Math.cos(a), y + d * Math.sin(a));
    }
    ctx.closePath();
    ctx.fillStyle = paper;
    ctx.fill();
  }
  block(0, 0, 1080, 1080, lime);
  ctx.fillStyle = "#16191a23";
  for (let x = 0; x < 1080; x += 16)
    for (let y = 0; y < 1080; y += 16) {
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, 2 * Math.PI);
      ctx.fill();
    }
  for (let x = 0; x < 40; x++) {
    block(27 * x, 27 * (x % 2), 27, 27, ink);
    block(27 * x, 1053 - 27 * (x % 2), 27, 27, ink);
  }
  ctx.save();
  ctx.translate(330, 166);
  ctx.rotate(-0.066);
  const h = (503 * logo.height) / logo.width;
  ctx.drawImage(logo, -251, -h / 2, 503, h);
  ctx.restore();
  label("DAILY", 814, 127, 85, ink);
  label(date.toUpperCase(), 814, 198, 38, ink, "monospace");
  ctx.save();
  ctx.translate(540, 438);
  ctx.rotate(-0.045);
  block(-580, -156, 1160, 309, ink);
  label(p.points, 170, -48, 228, lime, "Race", 505);
  label(p.points === 1 ? "POINT" : "POINTS", 174, 92, 74, paper);
  burst(-262, -5, 208);
  ctx.drawImage(cat, -448, -187, 372, 372);
  ctx.restore();
  const longest = Math.max(0, ...r.words.map((w) => w.word.length));
  for (const [i, [n, k]] of [
    [p.count, p.count === 1 ? "WORD" : "WORDS"],
    [longest, "LONGEST"],
    [r.streak, "DAY STREAK"],
  ].entries()) {
    label(n, 218 + 322 * i, 716, 106, ink);
    label(k, 218 + 322 * i, 790, 36, ink, "monospace");
  }
  const beats = Array(24).fill(0);
  for (const w of r.words)
    beats[Math.floor(((w.at - r.starts) / (r.settings.seconds * 1000)) * beats.length)]++;
  const high = Math.max(1, ...beats);
  beats.forEach((v, i) => {
    const height = 10 + (75 * v) / high;
    block(62 + 40 * i, 915 - height, 32, height, v ? violet : ink);
  });
  label("frantic.mistystep.io", 540, 973, 48, ink, "monospace");
  return canvas;
}
