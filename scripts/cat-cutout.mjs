// Cut a sheet of redrawn cats, printed on flat blue (#0000ff), into transparent masters.
// node scripts/cat-cutout.mjs <sheet.png> <columns> <cats|tour-cats> <id,id,-,…> [frame=0.86] [screen=0]
// "-" skips a cell. frame is the share of a cell the old portrait filled, so a redrawn cat
// lands where the last one sat and dressed looks keep their eye line. screen adds halftone.
import sharp from "sharp";
import { writeFile } from "node:fs/promises";

export const MASTER = 800;
const [, , sheet, columns, folder, list, frame = "0.86", screen = "0"] = process.argv;
const n = Number(columns);
const { width } = await sharp(sheet).metadata();
const cell = width / n;
const cut = Math.round(cell);

for (const [at, id] of list.split(",").entries()) {
  if (id === "-") continue;
  const { data } = await sharp(sheet)
    .extract({
      left: Math.min(width - cut, Math.round((at % n) * cell)),
      top: Math.min(width - cut, Math.round(Math.floor(at / n) * cell)),
      width: cut,
      height: cut,
    })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(cut * cut * 4);
  const box = [cut, cut, 0, 0];
  for (let p = 0; p < cut * cut; p++) {
    const [r, g, b] = data.subarray(p * 3, p * 3 + 3);
    // Ink is grey or warm, so blue above the other channels can only be background.
    const alpha = Math.min(1, Math.max(0, (1 - (b - Math.max(r, g)) / 255 - 0.08) / 0.8));
    if (!alpha) continue;
    const x = p % cut,
      y = Math.floor(p / cut);
    const color = [r, g, b - (1 - alpha) * 255].map((v) => Math.min(255, Math.max(0, v / alpha)));
    const warm = color[0] - color[2] > 40;
    if (!warm) {
      // Two-ink photocopy: harden the contrast and drop mid-tones onto a 45° dot screen.
      const u = ((x + y) * Math.PI) / 5,
        v = ((x - y) * Math.PI) / 5;
      const tone = Math.max(color[0], color[1]) / 255;
      const mid = 4 * tone * (1 - tone);
      const inked = tone + Number(screen) * mid * 0.25 * (Math.cos(u) + Math.cos(v));
      const level = Math.min(1, Math.max(0, (inked - 0.08) / 0.84));
      // The scissor edge is paper. Keep the blue from printing a dark hairline there.
      const paper = alpha < 0.95 && tone > 0.35 ? 1 : level;
      color.fill(17 + 238 * paper);
    }
    out.set([...color, alpha * 255], p * 4);
    if (alpha > 0.5) {
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    }
  }
  // Keep the old frame. Widen it only when the paper edge would be clipped.
  const half = cut / 2;
  const reach = Math.max(half - box[0], half - box[1], box[2] - half, box[3] - half) + 6;
  const side = Math.round(2 * Math.max((cut * Number(frame)) / 2, reach));
  const pad = Math.max(0, Math.ceil((side - cut) / 2));
  const from = Math.round((cut + 2 * pad - side) / 2);
  const padded = await sharp(out, { raw: { width: cut, height: cut, channels: 4 } })
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: "#0000" })
    .png()
    .toBuffer();
  await writeFile(
    `public/${folder}/${id}.webp`,
    await sharp(padded)
      .extract({ left: from, top: from, width: side, height: side })
      .resize(MASTER, MASTER, { kernel: "lanczos3" })
      .webp({ quality: 82, alphaQuality: 90, effort: 6 })
      .toBuffer(),
  );
  console.log(folder, id, "box", box.join(" "), "frame", (side / cut).toFixed(3));
}
