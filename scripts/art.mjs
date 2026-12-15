// Render the shipping artwork with the same font, ink and mascot as home.
import { chromium } from "playwright";
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  await page.goto(process.argv[2] || "http://127.0.0.1:8787");
  await page.waitForSelector(".runner");
  await page.addStyleTag({
    content: `
 header,.actions,.side{display:none}
 main{padding:0}
 .start h2{font-size:53px}
 .start:after{content:"FRANTIC.MISTYSTEP.IO";font:500 20px var(--mb-mono);letter-spacing:2px}
 `,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "public/share.png" });
  await page.setViewportSize({ width: 512, height: 512 });
  await page.addStyleTag({
    content: `
 header,footer,.cover h1,.start,.runner svg,.runner:before,body:before,body:after{display:none}
 .front,.cover,.runner,main,.home{width:512px!important;max-width:512px!important;height:512px;padding:0!important;margin:0;position:static;overflow:hidden}
 .runner img{width:1010px!important;position:absolute;top:-36px;left:-251px}
 `,
  });
  await page.screenshot({ path: "public/icon.png" });
} finally {
  await browser.close();
}
