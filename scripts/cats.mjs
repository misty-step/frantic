// Keep the high-resolution source portraits for artwork. Pack the in-game set
// as a single strip so tapping Change doesn't start 24 image requests.
import sharp from "sharp";
import { MAX_SEATS } from "../public/capacity.js";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
const side = 112;
const cells = await Promise.all(
  Array.from({ length: MAX_SEATS }, async (_, i) => ({
    input: await sharp("public/cats/" + i + ".webp")
      .resize(side, side)
      .png()
      .toBuffer(),
    left: i * side,
    top: 0,
  })),
);
const strip = await sharp({
  create: { width: side * MAX_SEATS, height: side, channels: 4, background: "#0000" },
})
  .composite(cells)
  .webp({ quality: 78, effort: 6 })
  .toBuffer();
const name = "portraits-" + createHash("sha256").update(strip).digest("hex").slice(0, 10) + ".webp";
await writeFile("public/cats/" + name, strip);
console.log(name, strip.length);
