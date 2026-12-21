// Process Tour bandmate portraits into transparent 512x512 WebP cutouts,
// a single fingerprinted sprite strip for fast loading, and PNGs for resvg share posters.
import sharp from "sharp";
import { createHash } from "node:crypto";
import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const BAND_COUNT = 12;
const CELL = 160;
const RAW_DIR = process.env.TOUR_CATS_RAW || "";
const RAW_NAMES = [
  null,
  "1-alley.png",
  "2-minimalist.png",
  "3-anthem.png",
  "4-chain.png",
  "5-heavyweight.png",
  "6-doubletake.png",
  "7-bounty.png",
  "8-copycat.png",
  "9-pyro.png",
  "10-vowel.png",
  "11-quake.png",
];

// Clean background knockout:
// 1. Identify definite ink pixels (luminance < 228) and close small gaps between whiskers/stipples
//    with a small dilation radius so the flood fill from the borders can NEVER leak into bright
//    white cheek/muzzle fur or inside ears.
// 2. Flood-fill from the image borders through the open exterior background.
// 3. Gently feather the 1px boundary so cutouts look like crisp zine stickers on any colored stock.
async function cutout(srcPath) {
  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const n = w * h;

  const lum = new Uint8Array(n);
  const sat = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    const o = p * 4;
    const r = data[o],
      g = data[o + 1],
      b = data[o + 2];
    lum[p] = Math.round((r + g + b) / 3);
    sat[p] = Math.max(r, g, b) - Math.min(r, g, b);
  }

  // Ink barrier: any pixel darker than 215 or carrying spot-color saturation (real print ink, NOT faint paper shadow).
  // Dilate ink by R=5 pixels to bridge whisker gaps and dotted halftone contours so interior white fur stays sealed!
  const ink = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (lum[p] < 215 || sat[p] > 28) ink[p] = 1;
  }
  const R = 5;
  // Separable 1D dilation (horizontal then vertical) for fast exact morphological barrier
  const dilH = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    let run = 0;
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (ink[row + x]) run = R + 1;
      if (run > 0) {
        dilH[row + x] = 1;
        run--;
      }
    }
    run = 0;
    for (let x = w - 1; x >= 0; x--) {
      if (ink[row + x]) run = R + 1;
      if (run > 0) {
        dilH[row + x] = 1;
        run--;
      }
    }
  }
  const barrier = new Uint8Array(n);
  for (let x = 0; x < w; x++) {
    let run = 0;
    for (let y = 0; y < h; y++) {
      if (dilH[y * w + x]) run = R + 1;
      if (run > 0) {
        barrier[y * w + x] = 1;
        run--;
      }
    }
    run = 0;
    for (let y = h - 1; y >= 0; y--) {
      if (dilH[y * w + x]) run = R + 1;
      if (run > 0) {
        barrier[y * w + x] = 1;
        run--;
      }
    }
  }

  // BFS from borders across non-barrier pixels -> guaranteed exterior background!
  const bg = new Uint8Array(n);
  const q = new Int32Array(n);
  let head = 0,
    tail = 0;
  const push = (p) => {
    if (!bg[p] && !barrier[p]) {
      bg[p] = 1;
      q[tail++] = p;
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + (w - 1));
  }
  while (head < tail) {
    const p = q[head++];
    const x = p % w,
      y = (p - x) / w;
    if (x > 0) push(p - 1);
    if (x + 1 < w) push(p + 1);
    if (y > 0) push(p - w);
    if (y + 1 < h) push(p + w);
  }

  // Now shrink the R-pixel white cushion back down to the actual ink silhouette (R passes)
  // peeling only bright background pixels (lum >= 220) touching bg, never penetrating past ink!
  let frontier = [];
  for (let p = 0; p < n; p++) {
    if (bg[p]) continue;
    const x = p % w,
      y = (p - x) / w;
    if (
      (x > 0 && bg[p - 1]) ||
      (x + 1 < w && bg[p + 1]) ||
      (y > 0 && bg[p - w]) ||
      (y + 1 < h && bg[p + w])
    )
      frontier.push(p);
  }
  for (let pass = 0; pass < R; pass++) {
    const next = [];
    for (const p of frontier) {
      if (bg[p]) continue;
      if (lum[p] >= 224 && sat[p] <= 24) {
        bg[p] = 1;
        const x = p % w,
          y = (p - x) / w;
        if (x > 0 && !bg[p - 1]) next.push(p - 1);
        if (x + 1 < w && !bg[p + 1]) next.push(p + 1);
        if (y > 0 && !bg[p - w]) next.push(p - w);
        if (y + 1 < h && !bg[p + w]) next.push(p + w);
      }
    }
    frontier = next;
  }

  // Compose transparent RGBA with 1px smooth anti-aliasing on foreground edge pixels
  const out = Buffer.from(data);
  for (let p = 0; p < n; p++) {
    const o = p * 4;
    if (bg[p]) {
      out[o + 3] = 0;
    } else {
      const x = p % w,
        y = (p - x) / w;
      const onEdge =
        (x > 0 && bg[p - 1]) ||
        (x + 1 < w && bg[p + 1]) ||
        (y > 0 && bg[p - w]) ||
        (y + 1 < h && bg[p + w]);
      if (onEdge && lum[p] > 205 && sat[p] <= 24) {
        out[o + 3] = Math.max(0, Math.min(255, Math.round(((248 - lum[p]) / 43) * 255)));
      }
    }
  }

  // Find bounding box of visible foreground pixels
  let minX = w,
    minY = h,
    maxX = 0,
    maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (out[(y * w + x) * 4 + 3] > 40) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const cw = Math.max(1, maxX - minX + 1);
  const ch = Math.max(1, maxY - minY + 1);
  const cropped = await sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: minX, top: minY, width: cw, height: ch })
    .resize(468, 468, { fit: "inside", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  const meta = await sharp(cropped).metadata();
  const left = Math.round((512 - meta.width) / 2);
  const top = Math.round((512 - meta.height) * 0.54);
  return sharp({
    create: { width: 512, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: cropped, left, top }])
    .webp({ quality: 86, effort: 6 })
    .toBuffer();
}

await mkdir("public/tour-cats", { recursive: true });
await mkdir("public/tickets", { recursive: true });

if (RAW_DIR) {
  // Portrait 0 (Echo Cat) keeps the iconic DJ headphones cutout (public/cats/8.webp)
  const echoBuf = await sharp("public/cats/8.webp")
    .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 86, effort: 6 })
    .toBuffer();
  await writeFile("public/tour-cats/0.webp", echoBuf);

  for (let i = 1; i < BAND_COUNT; i++) {
    const rawPath = `${RAW_DIR}/${RAW_NAMES[i]}`;
    if (!existsSync(rawPath)) throw new Error("Missing raw portrait: " + rawPath);
    const buf = await cutout(rawPath);
    await writeFile(`public/tour-cats/${i}.webp`, buf);
    console.log(`Processed tour-cats/${i}.webp (${buf.length} bytes)`);
  }
}

for (const f of await readdir("public/tour-cats")) {
  if (/^band-[0-9a-f]+\.webp$/.test(f)) await unlink("public/tour-cats/" + f);
}

const cells = await Promise.all(
  Array.from({ length: BAND_COUNT }, async (_, i) => ({
    input: await sharp(`public/tour-cats/${i}.webp`)
      .resize(CELL, CELL)
      .png()
      .toBuffer(),
    left: i * CELL,
    top: 0,
  })),
);
const strip = await sharp({
  create: { width: CELL * BAND_COUNT, height: CELL, channels: 4, background: "#0000" },
})
  .composite(cells)
  .webp({ quality: 82, effort: 6 })
  .toBuffer();
const name = "band-" + createHash("sha256").update(strip).digest("hex").slice(0, 10) + ".webp";
await writeFile("public/tour-cats/" + name, strip);

for (let i = 0; i < BAND_COUNT; i++) {
  await sharp(`public/tour-cats/${i}.webp`)
    .resize({ width: 512, withoutEnlargement: true })
    .png({ palette: true, colours: 128, dither: 0.2 })
    .toFile(`public/tickets/tour-${i}.png`);
}

console.log("SPRITE", name, strip.length);
