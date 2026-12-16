// Render the same photocopied poster and cat silhouettes as the game.
import { chromium } from "playwright";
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
  await page.setViewportSize({ width: 512, height: 512 });
  await page.evaluate(async () => {
    const cat = new Image();
    cat.src = "/cats/12.webp";
    await cat.decode();
    cat.style.width = "85%";
    document.querySelector("main").replaceChildren(cat);
  });
  await page.screenshot({ path: "public/icon.png" });
} finally {
  await browser.close();
}
