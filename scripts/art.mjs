// Render the photocopied share card and generate the clean Copycat mark, icons, and favicons.
import { chromium } from "playwright";
import sharp from "sharp";
import { generateMarks } from "./mark.mjs";

await generateMarks();
// resvg consumes PNG, so the share posters need their own copy of the torn wordmark.
await sharp("public/wordmark.webp")
  .resize({ width: 580, withoutEnlargement: true })
  .png({ palette: true, colours: 128, dither: 0.2 })
  .toFile("public/tickets/wordmark.png");

const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  await page.goto(process.argv[2] || "http://127.0.0.1:8787");
  await page.locator(".cover img").evaluate((img) => img.decode());
  await page.addStyleTag({
    content: `
 header,.actions,.side,footer{display:none}
 main{padding:0}
 .home{padding:0;grid-template-columns:1.5fr 1fr;gap:48px}
 .start h2{font-size:59px}
 .start:after{content:"FRANTIC.MISTYSTEP.IO";font:500 20px var(--mb-mono);letter-spacing:2px}
 `,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "public/share.png" });
} finally {
  await browser.close();
}
