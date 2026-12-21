// Generate Frantic's clean, bold Copycat cutout mark, app icons, and Light/Dark favicons
// directly from the real homepage artwork (public/copy-cats.webp). Zero glasses, zero crown,
// zero letter F, zero redrawn cartoon cat.
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const SOURCE = new URL("../public/copy-cats.webp", import.meta.url).pathname;
const PUBLIC = new URL("../public/", import.meta.url).pathname;

// Smooth Bezier contour isolating strictly the screaming Copycat head from copy-cats.webp (1254x888),
// excluding the left paw, right paw, lightning bolt, torn FRANTIC lettering, and stray top paper flaps.
const HEAD_MASK_PATH = `
  M 332 16
  C 358 17, 408 46, 468 113
  C 514 114, 570 105, 622 103
  C 674 101, 718 106, 748 112
  C 796 58, 845 14, 874 12
  C 891 14, 891 52, 881 116
  C 874 162, 866 202, 860 226
  C 882 246, 898 272, 906 300
  C 912 324, 904 352, 894 382
  C 884 414, 872 444, 850 472
  C 824 498, 788 518, 748 532
  C 716 543, 682 544, 646 534
  C 610 524, 574 508, 536 488
  C 492 468, 446 452, 404 422
  C 368 396, 338 364, 326 330
  C 316 302, 322 270, 344 242
  C 356 226, 362 208, 358 186
  C 338 130, 319 68, 322 28
  C 324 19, 327 16, 332 16
  Z
`;

// Exact 2-pass Felzenszwalb-Huttenlocher squared Euclidean distance transform for crisp,
// anti-aliased die-cut sticker outlines of any exact pixel radius.
function dilateAlphaExact(alphaRaw, w, h, radius) {
  const INF = 1e12;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = alphaRaw[i] >= 128 ? 0 : INF;

  const maxDim = Math.max(w, h);
  const v = new Int32Array(maxDim);
  const z = new Float32Array(maxDim + 1);
  const f = new Float32Array(maxDim);

  function edt1d(n) {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      const d = q - v[k];
      f[q] = d * d + f[v[k]];
    }
  }

  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    edt1d(h);
    for (let y = 0; y < h; y++) g[y * w + x] = f[y];
  }
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) f[x] = g[row + x];
    edt1d(w);
    for (let x = 0; x < w; x++) g[row + x] = f[x];
  }

  const out = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++) {
    const d = Math.sqrt(g[i]);
    if (d <= radius - 0.5) out[i] = 255;
    else if (d >= radius + 0.5) out[i] = 0;
    else out[i] = Math.round((radius + 0.5 - d) * 255);
  }
  return out;
}

async function colorFromMask(maskBuf, w, h, color) {
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    rgba[p] = color.r;
    rgba[p + 1] = color.g;
    rgba[p + 2] = color.b;
    rgba[p + 3] = maskBuf[i];
  }
  return sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toBuffer();
}

async function extractHeadCutout() {
  const { width: w, height: h } = await sharp(SOURCE).metadata();
  const maskSvg = Buffer.from(
    `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><path fill="#ffffff" d="${HEAD_MASK_PATH}"/></svg>`,
  );
  const masked = await sharp(SOURCE)
    .composite([{ input: maskSvg, blend: "dest-in" }])
    .png()
    .toBuffer();
  return sharp(masked).trim({ threshold: 10 }).png().toBuffer();
}

async function makeSticker(
  headBuf,
  canvasSize,
  {
    headScale = 0.78,
    whiteBorder = 17,
    inkOutline = 5,
    shadowDx = 7,
    shadowDy = 10,
    shadowColor = { r: 17, g: 17, b: 15 },
    outlineColor = { r: 17, g: 17, b: 15 },
    whiteColor = { r: 255, g: 254, b: 249 },
    contrast = "bold",
    offsetY = 2,
  } = {},
) {
  const { width: hw, height: hh } = await sharp(headBuf).metadata();
  const maxDim = Math.round(canvasSize * headScale);
  const scale = Math.min(maxDim / hw, maxDim / hh);
  const rw = Math.round(hw * scale);
  const rh = Math.round(hh * scale);

  let pipe = sharp(headBuf).resize(rw, rh, { kernel: "lanczos3" });
  if (contrast === "tiny") {
    pipe = pipe.linear(1.38, -42).sharpen({ sigma: 1.0, m1: 1.6, m2: 2.2 });
  } else if (contrast === "bold") {
    pipe = pipe.linear(1.18, -18).sharpen({ sigma: 0.75, m1: 1.2, m2: 1.6 });
  } else {
    pipe = pipe.linear(1.1, -10).sharpen({ sigma: 0.6, m1: 1.0, m2: 1.4 });
  }
  const resized = await pipe.png().toBuffer();

  const left = Math.round((canvasSize - rw) / 2);
  const top = Math.round((canvasSize - rh) / 2) + offsetY;

  const placed = await sharp({
    create: {
      width: canvasSize,
      height: canvasSize,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: resized, left, top }])
    .png()
    .toBuffer();

  // Smooth isolated 1px halftone specks on the alpha silhouette before dilating so the outer
  // die-cut sticker border stays razor-clean while preserving 100% of the cat's halftone fur.
  const alphaRaw = await sharp(placed)
    .extractChannel("alpha")
    .blur(2.2)
    .threshold(145)
    .raw()
    .toBuffer();
  const layers = [];
  const totalOuter = whiteBorder + inkOutline;

  if (shadowDx !== 0 || shadowDy !== 0) {
    const shadowMask = dilateAlphaExact(alphaRaw, canvasSize, canvasSize, Math.max(1, totalOuter));
    const shadowImg = await colorFromMask(shadowMask, canvasSize, canvasSize, shadowColor);
    const shifted = await sharp({
      create: {
        width: canvasSize,
        height: canvasSize,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([{ input: shadowImg, left: shadowDx, top: shadowDy }])
      .png()
      .toBuffer();
    layers.push({ input: shifted });
  }

  if (inkOutline > 0) {
    const inkMask = dilateAlphaExact(alphaRaw, canvasSize, canvasSize, totalOuter);
    layers.push({ input: await colorFromMask(inkMask, canvasSize, canvasSize, outlineColor) });
  }

  if (whiteBorder > 0) {
    const whiteMask = dilateAlphaExact(alphaRaw, canvasSize, canvasSize, whiteBorder);
    layers.push({ input: await colorFromMask(whiteMask, canvasSize, canvasSize, whiteColor) });
  }

  layers.push({ input: placed });

  return sharp({
    create: {
      width: canvasSize,
      height: canvasSize,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(layers)
    .png()
    .toBuffer();
}

function backgroundSvg(
  size,
  {
    bg,
    dotColor = "#11110f",
    dotOpacity = 0.22,
    radius = 0,
    borderColor = null,
    borderWidth = 0,
    glowColor = null,
    glowOpacity = 0,
  } = {},
) {
  const step = Math.max(8, Math.round(size / 20));
  const dots = [];
  if (dotOpacity > 0) {
    for (let y = step / 2; y < size; y += step) {
      for (let x = step / 2; x < size; x += step) {
        const d1 = Math.hypot(x / size, y / size);
        const d2 = Math.hypot(1 - x / size, 1 - y / size);
        const t = Math.max(Math.max(0, 1 - d1 / 0.56), Math.max(0, 1 - d2 / 0.48));
        if (t > 0.08) {
          const r = (step * 0.34 * t).toFixed(2);
          dots.push(
            `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${dotColor}" fill-opacity="${(dotOpacity * (0.45 + 0.55 * t)).toFixed(2)}"/>`,
          );
        }
      }
    }
  }
  const defs = [];
  if (radius > 0)
    defs.push(
      `<clipPath id="c"><rect width="${size}" height="${size}" rx="${radius}" ry="${radius}"/></clipPath>`,
    );
  if (glowColor && glowOpacity > 0) {
    defs.push(
      `<radialGradient id="g" cx="50%" cy="50%" r="48%"><stop offset="0%" stop-color="${glowColor}" stop-opacity="${glowOpacity}"/><stop offset="100%" stop-color="${glowColor}" stop-opacity="0"/></radialGradient>`,
    );
  }
  const inset = borderWidth / 2;
  const strokeRect =
    borderColor && borderWidth > 0
      ? `<rect x="${inset}" y="${inset}" width="${size - borderWidth}" height="${size - borderWidth}" rx="${Math.max(0, radius - inset)}" ry="${Math.max(0, radius - inset)}" fill="none" stroke="${borderColor}" stroke-width="${borderWidth}"/>`
      : "";
  return Buffer.from(`<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
    ${defs.length ? `<defs>${defs.join("")}</defs>` : ""}
    <g${radius > 0 ? ' clip-path="url(#c)"' : ""}>
      <rect width="${size}" height="${size}" fill="${bg}"/>
      ${glowColor && glowOpacity > 0 ? `<rect width="${size}" height="${size}" fill="url(#g)"/>` : ""}
      ${dots.join("")}
    </g>
    ${strokeRect}
  </svg>`);
}

async function buildFavicon(headBuf, size, mode) {
  const work = 256;
  const isTiny = size <= 16;
  const rx = Math.round(work * 0.21);
  const bw = isTiny ? Math.round(work * (1.1 / 16)) : Math.round(work * (1.5 / 32));

  const bg =
    mode === "light"
      ? backgroundSvg(work, {
          bg: "#d0fb37",
          dotOpacity: 0,
          radius: rx,
          borderColor: "#11110f",
          borderWidth: bw,
        })
      : backgroundSvg(work, {
          bg: "#19181b",
          dotOpacity: 0,
          radius: rx,
          borderColor: "#d0fb37",
          borderWidth: Math.round(bw * 1.15),
          glowColor: "#4541df",
          glowOpacity: 0.25,
        });

  const sticker = await makeSticker(headBuf, work, {
    headScale: isTiny ? (mode === "light" ? 0.8 : 0.76) : 0.77,
    whiteBorder: mode === "dark" ? (isTiny ? 15 : 13) : isTiny ? 0 : 8,
    inkOutline: mode === "light" && !isTiny ? 3 : 0,
    shadowDx: 0,
    shadowDy: mode === "light" && !isTiny ? 4 : 0,
    contrast: "tiny",
    offsetY: isTiny ? 1 : 2,
  });

  const composed = await sharp(bg).composite([{ input: sticker }]).png().toBuffer();
  return sharp(composed)
    .resize(size, size, { kernel: "lanczos3" })
    .sharpen({ sigma: isTiny ? 0.5 : 0.6, m1: 1.0, m2: 1.4 })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

export async function generateMarks() {
  mkdirSync(PUBLIC + "tickets", { recursive: true });
  const head = await extractHeadCutout();

  // 1. Standalone die-cut Copycat mark (256x256 WebP for live nav lockups + PNG for resvg posters)
  // Bold white paper die-cut edge + crisp carbon ink hairline & hard offset drop shadow reads
  // cleanly on chartreuse (#d0fb37), warm newsprint (#fffef9), and dark carbon (#19181b / #252429).
  const mark512 = await makeSticker(head, 512, {
    headScale: 0.78,
    whiteBorder: 18,
    inkOutline: 5,
    shadowDx: 7,
    shadowDy: 10,
    shadowColor: { r: 17, g: 17, b: 15 },
    outlineColor: { r: 17, g: 17, b: 15 },
    contrast: "bold",
    offsetY: 2,
  });

  await sharp(mark512)
    .resize(256, 256, { kernel: "lanczos3" })
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(PUBLIC + "copycat-mark.webp");

  await sharp(mark512)
    .resize(256, 256, { kernel: "lanczos3" })
    .png({ compressionLevel: 9 })
    .toFile(PUBLIC + "tickets/copycat-mark.png");

  // 2. Full-bleed Light app icon (512x512, 192x192, 180x180 Apple touch icon)
  const appBgLight = backgroundSvg(512, {
    bg: "#d0fb37",
    dotColor: "#11110f",
    dotOpacity: 0.22,
    glowColor: "#fffec4",
    glowOpacity: 0.55,
  });
  const appStickerLight = await makeSticker(head, 512, {
    headScale: 0.78,
    whiteBorder: 18,
    inkOutline: 5,
    shadowDx: 7,
    shadowDy: 11,
    shadowColor: { r: 17, g: 17, b: 15 },
    outlineColor: { r: 17, g: 17, b: 15 },
    contrast: "bold",
    offsetY: 2,
  });
  const iconLight512 = await sharp(appBgLight)
    .composite([{ input: appStickerLight }])
    .flatten({ background: "#d0fb37" })
    .png({ compressionLevel: 9 })
    .toBuffer();

  await sharp(iconLight512).toFile(PUBLIC + "icon.png");

  await sharp(iconLight512)
    .resize(192, 192, { kernel: "lanczos3" })
    .sharpen({ sigma: 0.5, m1: 0.8, m2: 1.1 })
    .png({ compressionLevel: 9 })
    .toFile(PUBLIC + "icon-192.png");

  await sharp(iconLight512)
    .resize(180, 180, { kernel: "lanczos3" })
    .sharpen({ sigma: 0.5, m1: 0.8, m2: 1.1 })
    .png({ compressionLevel: 9 })
    .toFile(PUBLIC + "apple-touch-icon.png");

  // 3. Android maskable PWA icon (512x512 with generous safe-zone margin so ears/chin never clip)
  const maskableSticker = await makeSticker(head, 512, {
    headScale: 0.64,
    whiteBorder: 15,
    inkOutline: 4,
    shadowDx: 6,
    shadowDy: 9,
    shadowColor: { r: 17, g: 17, b: 15 },
    outlineColor: { r: 17, g: 17, b: 15 },
    contrast: "bold",
    offsetY: 2,
  });
  await sharp(appBgLight)
    .composite([{ input: maskableSticker }])
    .flatten({ background: "#d0fb37" })
    .png({ compressionLevel: 9 })
    .toFile(PUBLIC + "icon-maskable.png");

  // 4. Dark app icon counterpart (512x512)
  const appBgDark = backgroundSvg(512, {
    bg: "#19181b",
    dotColor: "#d0fb37",
    dotOpacity: 0.28,
    glowColor: "#5146f7",
    glowOpacity: 0.32,
  });
  const appStickerDark = await makeSticker(head, 512, {
    headScale: 0.78,
    whiteBorder: 20,
    inkOutline: 0,
    shadowDx: 7,
    shadowDy: 12,
    shadowColor: { r: 5, g: 5, b: 6 },
    contrast: "bold",
    offsetY: 2,
  });
  await sharp(appBgDark)
    .composite([{ input: appStickerDark }])
    .flatten({ background: "#19181b" })
    .png({ compressionLevel: 9 })
    .toFile(PUBLIC + "icon-dark.png");

  // 5. Optically tuned Light & Dark 16px and 32px browser-tab favicons
  const favicons = [
    ["favicon-32-light.png", 32, "light"],
    ["favicon-32-dark.png", 32, "dark"],
    ["favicon-16-light.png", 16, "light"],
    ["favicon-16-dark.png", 16, "dark"],
  ];
  for (const [name, size, mode] of favicons) {
    const buf = await buildFavicon(head, size, mode);
    await sharp(buf).toFile(PUBLIC + name);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await generateMarks();
  console.log("Generated Copycat mark, app icons, and Light/Dark favicons in public/");
}
