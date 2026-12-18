import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { releases } from "../releases.js";

const origin = process.argv[2] || "http://localhost:8787";
const out = process.env.FRANTIC_EVIDENCE || "test-results/releases";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
try {
  for (const mobile of [true, false]) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 };
    const cut = mobile ? "vertical" : "wide";
    const page = await browser.newPage({
      viewport,
      hasTouch: mobile,
      isMobile: mobile,
      colorScheme: mobile ? "dark" : "light",
      permissions: ["clipboard-read", "clipboard-write"],
      recordVideo: process.env.FRANTIC_VIDEO ? { dir: out, size: viewport } : undefined,
    });
    const videos = new Set(),
      errors = [];
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (req) => {
      if (req.url().endsWith(".mp4")) videos.add(req.url());
    });
    await page.addInitScript((isMobile) => {
      Object.defineProperty(navigator, "share", {
        value: isMobile
          ? async (data) => {
              window.sent = data;
            }
          : undefined,
      });
      Object.defineProperty(navigator, "canShare", { value: () => true });
    }, mobile);
    const shot = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: out + "/" + cut + "-" + name + ".png",
        fullPage: !name.includes("watch"),
        animations: "disabled",
      });
    };
    await page.goto(origin, { waitUntil: "networkidle" });
    assert.equal(videos.size, 0);
    const footer = page.locator('footer a[href="/releases"]');
    assert((await footer.boundingBox()).y >= viewport.height);
    await shot("home");
    await footer.click();
    await page.waitForURL(origin + "/releases");
    await page.waitForLoadState("networkidle");
    assert.equal(await page.locator("article").count(), releases.length);
    await shot("archive");
    assert.equal(videos.size, 0);
    for (const entry of releases) {
      const item = page.locator('[data-release="' + entry.slug + '"]');
      const path = origin + "/releases/" + entry.slug;
      const before = videos.size;
      await item.locator(".read").click();
      await page.waitForURL(path);
      await page.waitForLoadState("networkidle");
      assert.equal(await page.title(), entry.title + " · Frantic");
      assert.equal(await page.locator("li").count(), entry.notes.length);
      assert.equal(
        await page.locator("link[rel=canonical]").getAttribute("href"),
        path.replace(origin, "https://frantic.mistystep.io"),
      );
      assert.equal(videos.size, before);
      if (entry.play) {
        const play = page.locator("article .read");
        assert.equal(await play.getAttribute("href"), entry.play.href);
        assert.equal((await play.textContent()).trim(), entry.play.label);
      }
      await shot(entry.slug);
      await page.locator(".share-note").click();
      if (mobile) assert.deepEqual(await page.evaluate(() => window.sent), { url: path });
      else assert.equal(await page.evaluate(() => navigator.clipboard.readText()), path);
      if (entry.film) {
        await page.locator(".screen").click();
        const video = page.locator("video");
        await page.waitForFunction(() => document.querySelector("video")?.currentTime > 0.25);
        assert.equal(videos.size, before + 1);
        const expected = origin + "/media/" + entry.slug + "/" + entry.film[cut];
        assert.equal(await video.evaluate((v) => v.currentSrc), expected);
        await video.evaluate((v) => {
          v.textTracks[0].mode = "showing";
          v.currentTime = v.duration - 3;
        });
        await page.waitForFunction(() => {
          const v = document.querySelector("video");
          return v.currentTime > v.duration - 2.85 && v.textTracks[0].activeCues?.length > 0;
        });
        assert.deepEqual(
          await video.evaluate((v) => [
            v.duration,
            v.videoWidth / v.videoHeight,
            v.controls,
            v.playsInline,
          ]),
          [entry.film.seconds, mobile ? 9 / 16 : 16 / 9, true, true],
        );
        await shot(entry.slug + "-watch");
        const probe = await page.request.get(expected, { headers: { Range: "bytes=0-1" } });
        assert.equal(probe.status(), 206);
        assert.equal((await probe.body()).length, 2);
        assert.match(probe.headers()["content-range"], /^bytes 0-1\/\d+$/);
        if (mobile) await page.getByRole("button", { name: "Close" }).tap();
        else await page.keyboard.press("Escape");
        await page.waitForFunction(() => {
          const v = document.querySelector("video");
          return !v || (v.paused && !v.hasAttribute("src"));
        });
      }
      await page.locator(".return").click();
      await page.waitForURL(origin + "/releases");
      console.log(
        "PASS",
        cut,
        entry.slug,
        "permalink, share, playback, captions, seek, close and back",
      );
    }
    const feed = await (await page.request.get(origin + "/releases.xml")).text();
    const guids = await page.evaluate(
      (xml) =>
        Array.from(
          new DOMParser().parseFromString(xml, "application/xml").querySelectorAll("item guid"),
          (n) => n.textContent,
        ),
      feed,
    );
    assert.deepEqual(
      guids,
      releases.map((r) => "https://frantic.mistystep.io/releases/" + r.slug),
    );
    for (const width of [320, 375, 810, 850, 1024, 1110, 1450]) {
      await page.setViewportSize({ width, height: 844 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.locator(".play-link").click();
    await page.locator(".home").waitFor();
    assert.deepEqual(errors, []);
    await page.context().close();
  }
  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto(origin + "/releases/friends");
  assert.match(await plain.locator("article").innerText(), /score alerts/);
  assert.equal(await plain.getByRole("button", { name: "Share" }).count(), 0);
  console.log("PASS feed, narrow layouts and no-script notes");
} finally {
  await browser.close();
}
