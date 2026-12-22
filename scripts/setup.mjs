// Walk through the home page, setup, a long-word round, and replay on a phone.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { common, solve, score } from "../public/rules.js";

const origin = process.argv[2] || "http://127.0.0.1:8787";
const out = process.env.FRANTIC_EVIDENCE || "test-results";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
const viewport = { width: 390, height: 844 };
const context = await browser.newContext({
  viewport,
  colorScheme: "light",
  isMobile: true,
  hasTouch: true,
  recordVideo: process.env.FRANTIC_VIDEO === "1" ? { dir: out, size: viewport } : undefined,
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.setDefaultTimeout(9000);
const pause = (ms) => page.waitForTimeout(ms);
const tap = (id) =>
  page
    .locator('[data-action="' + id + '"]')
    .first()
    .tap();
const snap = async (file, fullPage = false) => {
  await pause(340);
  await page.screenshot({ path: out + "/" + file + ".png", fullPage });
};
const select = (field, value) =>
  page.locator('select[name="' + field + '"]').selectOption(String(value));
const disclosure = page.locator(".extras summary");
async function progress() {
  // Sample the animated bar and racer on the same frame.
  const [box, bar, racer] = await page.evaluate(() =>
    [".meter", ".meter i", ".meter img"].map((selector) => {
      const { x, width } = document.querySelector(selector).getBoundingClientRect();
      return { x, width };
    }),
  );
  const x = racer.x + racer.width / 2;
  assert.ok(Math.abs(bar.x + bar.width - x) < 2);
  return (x - box.x) / box.width;
}
try {
  await page.goto(origin);
  await page.locator(".home").waitFor();
  await page.evaluate(() => document.fonts.ready);
  const footer = await page.locator("footer").boundingBox();
  assert.equal(footer.width, viewport.width);
  assert.ok(footer.y >= viewport.height);
  for (const height of [700, 915, viewport.height]) {
    await page.setViewportSize({ width: viewport.width, height });
    const edge = await page.locator("footer .flags").boundingBox();
    assert.ok(edge.y >= height, "The checkerboard belongs below the fold");
    assert.ok((await page.locator(".stage").boundingBox()).height >= height);
  }
  assert.equal(await page.locator("header .studio").count(), 0);
  await snap("home", true);
  await page.locator("footer").scrollIntoViewIfNeeded();
  await pause(650);
  await page.evaluate(() => scrollTo(0, 0));
  assert.deepEqual(await page.locator(".home button").allTextContents(), [
    "Host a game",
    "Join a game",
    "Daily puzzle",
    "Play solo",
    "Watch trailer",
  ]);
  await tap("solo");
  await tap("classic");
  await page.locator(".board-sizes").waitFor();
  assert.equal(await page.locator("[name=quake]").isVisible(), false);
  await snap("setup");
  await page.locator('[data-field="size"][data-value="6"]').tap();
  await select("min", 6);
  await select("seconds", 30);
  await disclosure.tap();
  assert.equal(await page.locator("[name=quake]").isDisabled(), true);
  await snap("extras");
  await disclosure.tap();
  await snap("six");
  await tap("practice");
  await page.locator("#countdown").waitFor();
  await snap("countdown");
  const panel = await page.locator(".count").boundingBox();
  assert.ok(Math.abs(panel.x + panel.width / 2 - viewport.width / 2) < 1);
  assert.ok(Math.abs(panel.y + panel.height / 2 - viewport.height / 2) < 1);
  await page.locator(".live .tile").nth(35).waitFor();
  const start = await progress();
  const letters = (await page.locator(".live .tile span").allTextContents()).map((t) =>
    t.toUpperCase(),
  );
  const answers = solve(letters, 6);
  const [played, path] = [...answers]
    .filter(([w]) => common(w))
    .sort(([a], [b]) => b.length - a.length)[0];
  const points = await page.locator(".live .tile").evaluateAll((nodes) =>
    nodes.map((node) => {
      const b = node.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }),
  );
  const touch = await context.newCDPSession(page);
  for (const [n, i] of path.entries()) {
    await touch.send("Input.dispatchTouchEvent", {
      type: n ? "touchMove" : "touchStart",
      touchPoints: [points[i]],
    });
    await pause(135);
  }
  await snap("trace");
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.locator("#list").getByText(played, { exact: true }).waitFor();
  assert.equal(await page.locator("#points").textContent(), String(score(played)));
  await snap("scored");
  const end = await progress();
  assert.ok(end > start);
  await tap("prefs");
  await page.locator('dialog [name="sound"]').waitFor();
  assert.equal(await page.locator("dialog .switch-view, dialog .setting-link").count(), 0);
  await snap("in-game-settings");
  await page.getByRole("button", { name: "Done" }).tap();
  assert.equal(await page.locator("#points").textContent(), String(score(played)));
  await tap("finish");
  await tap("end");
  const best = await page.locator("#missed > .chips b").allTextContents();
  await page.locator(".more-missed > summary").tap();
  await page.locator("#missed").evaluate((e) => e.scrollIntoView({ block: "start" }));
  await snap("missed");
  const groups = await page.locator(".word-group").evaluateAll((nodes) =>
    nodes.map((node) => ({
      count: parseInt(node.querySelector("summary").innerText, 10),
      words: [...node.querySelectorAll(".chip b")].map((n) => n.textContent),
    })),
  );
  const missed = [...answers.keys()]
    .filter((w) => w !== played)
    .sort((a, b) => b.length - a.length || a.localeCompare(b));
  assert.equal(best.length, Math.min(5, missed.length));
  assert.equal(best[0].length, missed[0].length);
  const expected = missed.filter((w) => !best.includes(w));
  assert.deepEqual(
    groups.flatMap((g) => g.words),
    expected,
  );
  assert.equal(
    await page.locator(".word-tally").textContent(),
    `1 of ${answers.size} words found`,
  );
  for (const g of groups) assert(g.words.every((w) => w.length === g.count));
  const first = page.locator(".word-group").first();
  await first.locator("summary").tap();
  assert.equal(await first.locator(".chip").first().isVisible(), false);
  await first.locator("summary").tap();
  await first.locator(".chip").first().tap();
  assert.equal(await page.locator("#mt").textContent(), expected[0]);
  await page.waitForFunction(
    (n) => document.querySelectorAll(".review .marked").length === n,
    answers.get(expected[0]).length,
  );
  assert.equal(
    await page.locator(".review .end").getAttribute("data-i"),
    String(answers.get(expected[0]).at(-1)),
  );
  await snap("replay");
  await tap("close");
  await tap("solo");
  assert.equal(await page.locator("select[name=min]").inputValue(), "6");
  assert.equal(
    await page.locator(".board-sizes [aria-pressed=true]").getAttribute("data-value"),
    "6",
  );
  await tap("close");
  await page.locator("header [data-action=home]").tap();
  await tap("games");
  const row = page.locator(".past-game summary").first();
  await row.tap();
  assert.match(await row.innerText(), /Practice/i);
  assert.match(await page.locator(".past-game[open]").innerText(), /6×6 · 6\+ letters/);
  await snap("practice-history");
  assert.deepEqual(errors, []);
  console.log("PASS", {
    origin,
    played,
    points: score(played),
    start,
    end,
    missed: missed.length,
    lengths: groups.map((g) => g.count),
    replayed: expected[0],
  });
} catch (error) {
  await snap("setup-failure");
  throw error;
} finally {
  await context.close();
  await browser.close();
}
