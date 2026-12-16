// Exercise both launch cuts with a browser that supports H.264 and AAC.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const origin = process.argv[2] || "http://127.0.0.1:8787";
const out = process.env.FRANTIC_EVIDENCE || "test-results";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
try {
  for (const mobile of [true, false]) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 };
    const cut = mobile ? "vertical" : "wide";
    const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile });
    const files = new Set();
    page.on("request", (req) => {
      if (req.resourceType() === "media") files.add(req.url());
    });
    await page.goto(origin, { waitUntil: "networkidle" });
    assert.equal(files.size, 0, "No trailer download on home");
    const button = (name) => page.getByRole("button", { name, exact: true });
    const press = (name) => mobile ? button(name).tap() : button(name).click();
    await page.screenshot({ path: out + "/" + cut + "-home.png", animations: "disabled" });
    for (const muted of [false, true]) {
      if (muted) await press("Mute sound");
      await press("Watch trailer");
      const video = page.locator("dialog[open] video");
      await video.evaluate((v) => {
        if (v.error) throw Error(v.error.message);
      });
      await page.waitForFunction(() => document.querySelector("video")?.currentTime > 0.5);
      assert.equal(files.size, 1);
      const state = await video.evaluate((v) => ({
        ratio: v.videoWidth / v.videoHeight,
        duration: v.duration,
        muted: v.muted,
        inline: v.playsInline,
        controls: v.controls,
        fits: v.getBoundingClientRect().bottom <= innerHeight,
      }));
      assert.deepEqual(state, {
        ratio: mobile ? 9 / 16 : 16 / 9,
        duration: 24,
        muted,
        inline: true,
        controls: true,
        fits: true,
      });
      if (!muted) {
        await page.screenshot({ path: out + "/" + cut + "-trailer.png" });
        // The first Safari probe asks for just the first two bytes.
        const probe = await page.request.get([...files][0], { headers: { Range: "bytes=0-1" } });
        assert.equal(probe.status(), 206);
        assert.equal((await probe.body()).length, 2);
        assert.match(probe.headers()["content-range"], /^bytes 0-1\/\d+$/);
        await video.evaluate((v) => (v.currentTime = 20));
        await page.waitForFunction(() => document.querySelector("video")?.currentTime > 20.5, null, {
          timeout: 8000,
        });
        await press("Close");
      } else await page.keyboard.press("Escape");
      await page.waitForFunction(() => {
        const v = document.querySelector("video");
        return !v || (v.paused && !v.hasAttribute("src") && v.readyState === 0);
      });
    }
    await press("Host a game");
    await page.locator("#nickname").waitFor();
    console.log("PASS", cut, ...files);
    await page.close();
  }
} finally {
  await browser.close();
}
