// resvg consumes PNG. Encode the existing transparent cat portraits and logo once.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { MAX_SEATS } from "../public/capacity.js";
import { generateMarks } from "./mark.mjs";

await mkdir("public/tickets", { recursive: true });
await generateMarks();
for (const name of ["wordmark", ...Array.from({ length: MAX_SEATS }, (_, i) => i)]) {
  const file = typeof name === "number" ? "cats/" + name : name;
  await sharp("public/" + file + ".webp")
    .resize({ width: typeof name === "number" ? 512 : 580, withoutEnlargement: true })
    .png({ palette: true, colours: 128, dither: 0.2 })
    .toFile("public/tickets/" + name + ".png");
}
