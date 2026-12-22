// Pack every cat from its high-resolution master (public/cats, public/tour-cats).
// One fingerprinted strip per cast keeps small portraits to a single request, and each
// master also becomes the PNG that resvg prints on share posters.
import sharp from "sharp";
import { createHash } from "node:crypto";
import { copyFile, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { MAX_SEATS } from "../public/capacity.js";
import { BAND_COUNT } from "../public/avatars.js";

const CELL = 192;
// The size ticket-core.js draws a Daily cat, so a poster never resamples the ink.
const POSTER = 460;
// Echo Cat is the headphones portrait from the main cast.
await copyFile("public/cats/8.webp", "public/tour-cats/0.webp");

let source = await readFile("public/avatars.js", "utf8");
for (const [folder, prefix, ticket, count] of [
  ["cats", "portraits", "", MAX_SEATS],
  ["tour-cats", "band", "tour-", BAND_COUNT],
]) {
  const masters = Array.from({ length: count }, (_, i) => `public/${folder}/${i}.webp`);
  const cells = await Promise.all(
    masters.map(async (file, i) => ({
      input: await sharp(file).resize(CELL, CELL).png().toBuffer(),
      left: i * CELL,
      top: 0,
    })),
  );
  const strip = await sharp({
    create: { width: CELL * count, height: CELL, channels: 4, background: "#0000" },
  })
    .composite(cells)
    .webp({ quality: 60, alphaQuality: 80, effort: 6 })
    .toBuffer();
  const name = `${prefix}-${createHash("sha256").update(strip).digest("hex").slice(0, 10)}.webp`;
  const old = new RegExp(`${prefix}-[0-9a-f]{10}\\.webp`, "g");
  for (const file of await readdir("public/" + folder))
    if (file.match(old)) await unlink(`public/${folder}/${file}`);
  await writeFile(`public/${folder}/${name}`, strip);
  source = source.replace(old, name);
  await Promise.all(
    masters.map((file, i) =>
      sharp(file)
        .resize(POSTER)
        .sharpen({ sigma: 0.8, m1: 1.5, m2: 3 })
        .png({ palette: true, colours: 128, dither: 0.2 })
        .toFile(`public/tickets/${ticket}${i}.png`),
    ),
  );
  console.log(name, strip.length);
}
await writeFile("public/avatars.js", source);
