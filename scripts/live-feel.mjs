// Local complement to Supercortex's deployed HTTPS probe. Exercise a scrolled
// cover and real game controls. No persistent profile or public scores.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { bloodPath } from "../public/blood.js";
import { solve, score } from "../public/rules.js";
import { CAT_SPRITE, BAND_SPRITE } from "../public/avatars.js";

const origin = new URL(process.argv[2] || "http://localhost:8787").origin;
assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
const out = process.env.FRANTIC_EVIDENCE || "test-results/live-feel";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
});
try {
  for (const width of [1440, 390]) {
    const mobile = width === 390;
    const page = await browser.newPage({
      viewport: { width, height: mobile ? 844 : 900 },
      hasTouch: mobile,
      isMobile: mobile,
      colorScheme: "light",
      userAgent: "Mozilla/5.0 Chrome/" + browser.version() + " MistyStep-QA/1.0",
    });
    let documents = 0;
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (response) => {
      if (response.status() >= 400) {
        errors.push(response.status() + " " + new URL(response.url()).pathname);
      }
    });
    page.on("request", (req) => {
      if (req.resourceType() === "document") documents++;
    });
    page.setDefaultTimeout(10000);
    await page.goto(origin, { waitUntil: "networkidle" });
    const load = await page.evaluate((engine) => {
      const [nav] = performance.getEntriesByType("navigation");
      const resources = performance.getEntriesByType("resource");
      const find = (path) => resources.filter((r) => new URL(r.name).pathname === path);
      const cover = find("/copy-cats.webp");
      return {
        ttfb: Math.round(nav.responseStart - nav.requestStart),
        covers: cover.length,
        coverStart: cover[0].startTime,
        appEnd: find("/app.js")[0].responseEnd,
        engineStart: find(engine)[0].startTime,
        dictionaryStart: find("/words.js")[0].startTime,
        font: document.querySelector('link[as="font"]').getAttribute("href"),
      };
    }, bloodPath);
    assert.equal(load.covers, 1);
    assert(load.engineStart <= load.dictionaryStart, "Engine should not wait for the word list");
    assert(load.coverStart < load.appEnd, "Cover must not wait for the module graph");
    for (const path of [load.font, CAT_SPRITE, BAND_SPRITE, bloodPath]) {
      const url = origin + path;
      const response = await page.request.get(url);
      assert.equal(response.status(), 200);
      const { etag, "cache-control": cache } = response.headers();
      assert.match(cache, /max-age=31536000/);
      assert.match(cache, /\bimmutable\b/);
      assert.doesNotMatch(cache, /no-cache|no-store/);
      assert(etag);
      const check = await page.request.get(url, { headers: { "If-None-Match": etag } });
      assert.equal(check.status(), 304, path);
      if (path === bloodPath) assert.equal(response.headers()["content-type"], "application/wasm");
    }
    const shot = async (label) => {
      await page.evaluate(() => document.fonts.ready);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: out + "/" + width + "-" + label + ".png", animations: "disabled" });
    };
    const act = async (id) => {
      const button = page.locator('[data-action="' + id + '"]:visible').first();
      await (mobile ? button.tap() : button.click());
    };
    await shot("light");
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await shot("dark");
    await page.evaluate(() => {
      scrollTo(0, 10);
      window.maxJump = 0;
      const start = scrollY;
      window.onscroll = () => { window.maxJump = Math.max(window.maxJump, Math.abs(scrollY - start)); };
      window.feedback = {};
      window.addEventListener("click", (e) => {
        const id = e.target.closest("[data-action]")?.dataset.action;
        queueMicrotask(() => {
          if (document.querySelector("dialog[open]")) window.feedback[id] = performance.now() - e.timeStamp;
        });
      });
    });
    // A loading message counts as immediate feedback, even if a request later
    // fails. Require the usable destination separately before closing the sheet.
    const destinations = {
      host: '#entry[data-kind="host"] #nickname',
      join: ".code-input",
      daily: "[data-action=daily-start]",
      solo: "[data-action=tour-start]",
      games: ".guest-label",
      prefs: "[data-action=daily-key]",
    };
    const dialog = page.locator("dialog[open]");
    for (const [id, selector] of Object.entries(destinations)) {
      await act(id);
      await dialog.locator(selector).waitFor();
      if (["solo", "daily", "games"].includes(id)) await shot(id);
      await act("close");
      await dialog.waitFor({ state: "hidden" });
    }
    const checks = await page.evaluate(() => ({ jump: window.maxJump, timings: window.feedback, y: scrollY }));
    console.log(width, load, checks);
    assert.equal(checks.jump, 0);
    assert.equal(checks.y, 10);
    assert.deepEqual(Object.keys(checks.timings), Object.keys(destinations));
    assert(Math.max(...Object.values(checks.timings)) < 100);
    await page.evaluate(() => scrollTo(0, 0));
    await act("solo");
    await act("classic");
    await act("practice");
    const cells = page.locator(".live .tile span");
    await cells.nth(15).waitFor();
    const [word, path] = solve((await cells.allTextContents()).map((l) => l.toUpperCase())).entries().next().value;
    const engine = await page.evaluate(async () => {
      const { blood, bloodPath } = await import("/blood.js");
      const requests = performance.getEntriesByName(location.origin + bloodPath);
      return { loaded: !!blood, requests: requests.length, ms: requests[0]?.duration };
    });
    assert(engine.loaded);
    assert.equal(engine.requests, 1);
    await page.evaluate(() => {
      const y = scrollY;
      window.maxJump = 0;
      window.onscroll = () => { window.maxJump = Math.max(window.maxJump, Math.abs(scrollY - y)); };
    });
    const finish = page.locator("#finish button");
    const before = await finish.boundingBox();
    for (const i of [...path, path.at(-1)]) {
      const tile = page.locator('.live [data-i="' + i + '"]');
      await (mobile ? tile.tap() : tile.click());
    }
    await page.locator("#list").getByText(word, { exact: true }).waitFor();
    assert.equal(await page.locator("#points").textContent(), String(score(word)));
    await shot("practice");
    assert.deepEqual(await finish.boundingBox(), before);
    const spellingJump = await page.evaluate(() => window.maxJump);
    console.log(width, { engine, spellingJump, documents });
    assert.equal(spellingJump, 0);
    assert.equal(documents, 1);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
