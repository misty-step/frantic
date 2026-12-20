// A replayable six-wide show with Quake Cat in the first shop and The Heckler on the bill.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { letters, preview } from "../public/tour-engine.js";
import { solve, common } from "../public/rules.js";
const base = process.argv[2] || "http://localhost:8792";
assert.equal(new URL(base).hostname, "localhost");
const out = process.env.FRANTIC_EVIDENCE || "../remix";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const viewport = { width: 390, height: 844 };
const ctx = await browser.newContext({
  viewport,
  hasTouch: true,
  isMobile: true,
  colorScheme: "dark",
  recordVideo: process.env.FRANTIC_VIDEO ? { dir: out, size: viewport } : undefined,
});
const p = await ctx.newPage();
p.setDefaultTimeout(8000);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("response", (r) => {
  if (r.status() >= 400) errors.push([r.status(), r.url()]);
});
const state = () => p.evaluate(() => JSON.parse(localStorage.getItem("frantic.tour.active")));
const tap = (key, i = 0) =>
  p
    .locator('[data-action="' + key + '"]:visible')
    .nth(i)
    .tap();
const wait = (ms) => p.waitForTimeout(ms);
const shot = async (name, ms = 470) => {
  await wait(ms);
  await p.screenshot({ path: out + "/" + name + ".png" });
  assert(
    await p.evaluate(
      () =>
        document.body.scrollWidth <= innerWidth &&
        Array.from(document.querySelectorAll("dialog[open],.merch,.tour-gig")).every(
          (el) => el.scrollWidth <= el.clientWidth,
        ),
    ),
    name + " overflow",
  );
};
async function trace(path) {
  const pts = await p.locator(".gig-tile").evaluateAll((nodes) =>
    nodes.map((b) => {
      const r = b.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    }),
  );
  await p.mouse.move(...pts[path[0]]);
  await p.mouse.down();
  for (const id of path.slice(1)) {
    await p.mouse.move(...pts[id], { steps: 4 });
    await wait(65);
  }
  await p.mouse.up();
}
async function clearGig() {
  for (let j = 0; j < 5; j++) {
    const s = await state();
    if (s.phase === "shop") return;
    const [best] = [...solve(letters(s))]
      .filter(([w]) => common(w) && !s.words.includes(w))
      .map(([word, path]) => ({ word, path, score: preview(s, path)?.total || 0 }))
      .sort((a, b) => b.score - a.score);
    await trace(best.path);
    if (!j) await shot("score-" + s.gig, 480);
    await p.locator(".console.scoring").waitFor({ state: "detached" });
    const now = await state();
    assert.equal(now.last, best.word);
    assert.equal(now.lastScore, best.score);
    console.log(s.gig, best.word, best.score);
  }
}
try {
  await p.goto(base, { waitUntil: "networkidle" });
  await tap("solo");
  await p.locator(".tour-setup summary").tap();
  await p.locator('.tour-setup label:has(input[value="5"])').tap();
  await p.locator(".tour-setup label.toggle").tap();
  await shot("setup");
  await tap("tour-configured");
  await p.locator(".gig-board").waitFor();
  assert.equal(await p.locator(".gig-tile").count(), 25);
  assert.equal((await state()).remix, true);
  await shot("five");
  await tap("tour-menu");
  await tap("tour-leave");
  await tap("solo");
  await tap("tour-code");
  await p.locator("#tour-form input").fill("fran8e-6r");
  await p.locator("#tour-form button").tap();
  await tap("tour-replace");
  await p.locator(".gig-board").waitFor();
  await shot("six");
  const start = await state();
  assert.equal(start.size, 6);
  assert.equal(start.bag.length, 72);
  assert.equal(await p.locator(".gig-tile").count(), 36);
  await trace([0, 1, 2]);
  await shot("miss", 160);
  assert.match(await p.locator(".console").innerText(), /Not in dictionary/i);
  assert.deepEqual(await state(), start);
  await wait(400);
  const [, path] = [...solve(letters(start))].find(
    ([word, ids]) => word.length === 3 && common(word) && ids.every((i) => !start.board[i].mod),
  );
  await trace(path);
  await p.locator(".console.scoring").waitFor({ state: "detached" });
  await trace(path);
  await shot("duplicate", 180);
  assert.match(await p.locator(".console").innerText(), /Already played/i);
  assert.equal((await state()).count, 1);
  await wait(350);
  await clearGig();
  await shot("shop");
  assert.match(await p.locator(".trade .primary").innerText(), /Gig 2 of 3/i);
  await p.locator(".payout summary").tap();
  await shot("receipt");
  await p.locator(".payout summary").tap();
  for (const [i, name] of [
    [2, "zine"],
    [4, "cut"],
    [5, "pack"],
    [1, "quake"],
  ]) {
    await tap("tour-offer", i);
    await shot(name, 720);
    if (i !== 1) await tap("close");
  }
  assert.match(await p.locator(".sleeve").innerText(), /×1.6/);
  await tap("tour-buy");
  await tap("tour-next");
  await tap("tour-pin");
  await tap("tour-shake");
  await wait(550);
  await clearGig();
  await shot("headliner");
  const issue = p.locator(".offer.zine").first();
  const level = await issue.locator("small").innerText();
  await issue.tap();
  await tap("tour-buy");
  assert(await issue.isDisabled());
  assert.equal(await issue.locator("small").innerText(), level);
  await shot("sold");
  assert.match(await p.locator(".trade .primary").innerText(), /Play The Heckler/i);
  await p.locator(".claims summary").tap();
  await shot("preview");
  const list = await p.locator(".claims del").allTextContents();
  await tap("tour-next");
  await shot("boss");
  assert.deepEqual(list, (await state()).marks);
  const live = await state();
  const banned = solve(letters(live)).get(list[0]);
  await trace(banned);
  await shot("cancelled", 120);
  await p.locator(".console.scoring").waitFor({ state: "detached" });
  assert.equal((await state()).lastScore, 0);
  assert.equal((await state()).words.length, 1);
  await p.reload({ waitUntil: "networkidle" });
  await p.locator(".gig-board").waitFor();
  assert.equal((await state()).board.length, 36);
  await tap("tour-menu");
  await tap("tour-end");
  await tap("tour-bow");
  await p.locator(".tour-poster").waitFor();
  await p.locator(".tour-poster").evaluate((img) => img.decode());
  await shot("poster");
  const link = await p.locator(".tour-poster").getAttribute("src");
  assert.match(link, /^\/tour\/[0-9a-f]{32}\.png$/);
  await p.goto(base + link.slice(0, -4), { waitUntil: "networkidle" });
  await tap("tour-new");
  await p.locator(".gig-board").waitFor();
  assert.deepEqual((await state()).board, start.board);
  assert.deepEqual(errors, []);
  console.log(
    "PASS setup, 5×5 and 6×6 Remix, rejected words, purchases, previews, cancellation, resume and poster replay",
  );
} catch (e) {
  await p.screenshot({ path: out + "/error.png" });
  console.log(errors);
  throw e;
} finally {
  await ctx.close();
  await browser.close();
}
