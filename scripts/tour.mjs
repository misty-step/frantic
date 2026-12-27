import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { solve, common } from "../public/rules.js";
import { preview, letters } from "../public/tour-engine.js";
const base = process.argv[2] || "http://localhost:8792";
assert.equal(new URL(base).hostname, "localhost");
const out = process.env.FRANTIC_EVIDENCE || "../tour-qa";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const errors = [];
async function check(phone, theme) {
  const label = (phone ? "phone" : "desktop") + "-" + theme;
  const viewport = phone ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const dir = out + "/" + label;
  await mkdir(dir, { recursive: true });
  const ctx = await browser.newContext({
    viewport,
    isMobile: phone,
    hasTouch: phone,
    colorScheme: theme,
    recordVideo: process.env.FRANTIC_VIDEO ? { dir, size: viewport } : undefined,
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.on("requestfailed", (r) => errors.push(r.url() + " " + r.failure().errorText));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  const pause = (ms) => p.waitForTimeout(ms);
  const shot = async (name) => {
    await pause(300);
    await p.screenshot({ path: dir + "/" + name + ".png" });
    const overflow = await p.evaluate(() =>
      Array.from(document.querySelectorAll("body,main,dialog[open],.tour-gig,.merch")).map(
        (e) => e.scrollWidth - e.clientWidth,
      ),
    );
    assert(Math.max(...overflow) <= 0, name + " overflow " + overflow);
  };
  const click = async (name, i = 0) =>
    p
      .locator('[data-action="' + name + '"]:visible')
      .nth(i)
      .click();
  const t = (name, i) => click("tour-" + name, i);
  const state = () => p.evaluate(() => JSON.parse(localStorage.getItem("frantic.tour.active")));
  async function swipe(path) {
    const pts = await p.locator(".gig-board:not(.old-stage) button").evaluateAll((cells) =>
      cells.map((b) => {
        const r = b.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      }),
    );
    await p.mouse.move(...pts[path[0]]);
    await p.mouse.down();
    for (const i of path.slice(1)) await p.mouse.move(...pts[i], { steps: 4 });
    await p.mouse.up();
  }
  try {
    await p.addInitScript(() =>
      Object.defineProperty(navigator, "share", {
        value: async ({ url }) => {
          window.shared = url;
        },
      }),
    );
    await p.goto(base, { waitUntil: "networkidle" });
    await shot("cover");
    assert((await p.locator("footer").boundingBox()).y >= viewport.height);
    assert(
      await p.evaluate(
        () => document.querySelector(".home").getBoundingClientRect().bottom <= innerHeight,
      ),
    );
    await click("solo");
    await shot("choice");
    await t("start");
    await p.locator(".gig-board").waitFor();
    assert.equal(await p.locator(".band-cat").count(), 0);
    assert.equal(await p.locator(".band-slot").count(), 5);
    const initial = await state();
    assert(await p.evaluate(async () => !!(await import("/blood.js")).blood), "Blood WASM loaded");
    assert.deepEqual(initial.band, []);
    assert.equal(initial.goal, 400);
    await shot("stage");
    // Speed toggle is unmistakably labeled as animation speed and cycles cleanly with tooltip
    const speedBtn = p.locator('[data-action="tour-speed"]');
    assert.match(await speedBtn.innerText(), /1×\s*Speed/i);
    assert.match((await speedBtn.getAttribute("title")) || "", /Animation speed: 1×/i);
    assert.equal(await speedBtn.locator("svg").count(), 1);
    await speedBtn.click();
    assert.match(await speedBtn.innerText(), /2×\s*Speed/i);
    assert.match((await speedBtn.getAttribute("title")) || "", /Animation speed: 2×/i);
    await speedBtn.click();
    assert.match(await speedBtn.innerText(), /4×\s*Speed/i);
    await speedBtn.click();
    assert.match(await speedBtn.innerText(), /1×\s*Speed/i);
    await p.locator(".venue .city-scene svg").waitFor();
    // Single-tap Score Table & All Cats collection with vertically anchored inspector cycling
    await t("scores");
    await p.locator(".score-table").waitFor();
    await shot("score-table");
    await p.locator('dialog [data-action="tour-roster"]').click();
    assert.equal(await p.locator(".roster-card").count(), 12);
    await shot("roster");
    await p.locator(".roster-card").nth(4).click();
    await p.locator(".cat-inspector").waitFor();
    assert.match(await p.locator("dialog h2").innerText(), /Chain Cat/i);
    const chainText = await p.locator("dialog .ability").innerText();
    assert.match(chainText, /Now ×1 mult/i);
    assert.match(chainText, /Breaking the chain keeps/i);
    await shot("inspector-chain");
    // Verify Prev/Next cycling buttons never shift vertically across all 12 cats
    const prevY0 = (await p.locator('[data-action="tour-cat-prev"]').boundingBox()).y;
    const nextY0 = (await p.locator('[data-action="tour-cat-next"]').boundingBox()).y;
    for (let k = 0; k < 12; k++) {
      const prevY = (await p.locator('[data-action="tour-cat-prev"]').boundingBox()).y;
      const nextY = (await p.locator('[data-action="tour-cat-next"]').boundingBox()).y;
      assert(Math.abs(prevY - prevY0) <= 0.5, `Prev button shifted vertically at step ${k}: ${prevY0} -> ${prevY}`);
      assert(Math.abs(nextY - nextY0) <= 0.5, `Next button shifted vertically at step ${k}: ${nextY0} -> ${nextY}`);
      await t("cat-next");
    }
    assert.match(await p.locator("dialog h2").innerText(), /Chain Cat/i);
    await p.keyboard.press("ArrowLeft");
    assert.match(await p.locator("dialog h2").innerText(), /Anthem Cat/i);
    await click("close");
    await t("menu");
    const route = p.locator("dialog .route");
    assert.equal(await route.locator("svg").count(), 8);
    assert.match(await route.locator("[aria-current=step]").innerText(), /Seattle/i);
    await shot("route");
    await click("close");
    await t("pin");
    await p.locator(".gig-tile").nth(0).click();
    await shot("pin");
    await t("shake");
    await pause(500);
    assert.equal((await state()).board[0].id, initial.board[0].id);
    for (let j = 0; j < 6; j++) {
      const s = await state();
      if (s.phase === "shop") break;
      const choices = [...solve(letters(s))]
        .filter(([w]) => common(w) && !s.words.includes(w))
        .map(([word, path]) => ({ word, path, score: preview(s, path)?.total }))
        .filter((x) => x.score)
        .sort((a, b) => b.score - a.score);
      const best = (j === 0 && choices.find((x) => x.word.length === 4)) || choices[0];
      console.log(label, s.seed, best.word, best.score);
      await swipe(best.path);
      await pause(210);
      if (!j) await shot("cascade");
      await p.locator(".console.scoring").waitFor({ state: "detached" });
    }
    await p.locator(".tour-ticket .city-scene svg").waitFor();
    await shot("shop");
    const store = await state();
    assert.equal(store.phase, "shop");
    await t("offer", 0);
    await shot("offer");
    const firstShopCat = await p.locator("dialog h2").innerText();
    await t("cat-next");
    const secondShopCat = await p.locator("dialog h2").innerText();
    assert.notEqual(secondShopCat, firstShopCat);
    await t("cat-prev");
    await t("buy");
    await t("offer", 5);
    await shot("pack");
    await t("buy", 0);
    await p.locator("dialog").waitFor({ state: "hidden" });
    assert.equal((await state()).bag.length, 33);
    const afterPack = await state();
    if (afterPack.cash >= afterPack.shop.items[1].cost) {
      await t("offer", 1);
      await t("buy");
      const twoCats = (await state()).band.map((c) => c.id);
      assert.equal(twoCats.length, 2);
      await t("cat", 1);
      const movedCatTitle = await p.locator("dialog h2").innerText();
      await t("left");
      // Inspector must stay open on the same cat with updated slot and arrow states
      assert(await p.locator("dialog.cat-inspector[open]").isVisible());
      assert.equal(await p.locator("dialog h2").innerText(), movedCatTitle);
      assert.match(await p.locator("dialog .slot-caption").innerText(), /Slot 1 of 2/i);
      assert(await p.locator('dialog [data-action="tour-left"]').isDisabled());
      assert(!(await p.locator('dialog [data-action="tour-right"]').isDisabled()));
      assert.deepEqual(
        (await state()).band.map((c) => c.id),
        [twoCats[1], twoCats[0]],
      );
      await shot("inspector-reordered");
      await click("close");
    }
    // Reroll excludes currently displayed shop cats whenever affordable
    const preReroll = await state();
    if (preReroll.cash >= 4 + preReroll.shop.rolls) {
      const shownBefore = preReroll.shop.items.filter((x) => x.type === "cat").map((x) => x.id);
      await t("reroll");
      await pause(300);
      const shownAfter = (await state()).shop.items.filter((x) => x.type === "cat").map((x) => x.id);
      for (const id of shownAfter) assert(!shownBefore.includes(id));
    }
    const before = await state();
    await p.waitForLoadState("networkidle");
    await pause(600);
    await p.reload({ waitUntil: "networkidle" });
    await p.locator(".merch").waitFor();
    assert.deepEqual(await state(), before);
    await t("next");
    await pause(550);
    const gig2 = await state();
    assert.equal(gig2.gig, 2);
    await p.waitForLoadState("networkidle");
    await pause(600);
    await p.reload({ waitUntil: "networkidle" });
    await p.locator(".gig-board").waitFor();
    assert.deepEqual(await state(), gig2);
    await shot("second");
    await t("bag");
    await shot("bag");
    await click("close");
    await t("menu");
    await t("share");
    await p.locator(".tour-share-sheet .tour-poster").waitFor();
    await p.locator(".tour-share-sheet .tour-poster").evaluate((img) => img.decode());
    await shot("share-card");
    await click("tour-send");
    await p.waitForFunction(() => !!window.shared);
    const url = await p.evaluate(() => window.shared);
    assert.match(url, /\/tour\/[0-9a-f]{32}$/);
    const ogRes = await p.request.get(url + ".png?points=999999&score=999999");
    assert.equal(ogRes.status(), 200);
    assert.equal(ogRes.headers()["content-type"], "image/png");
    assert((await ogRes.body()).length > 20000);
    const badOgRes = await p.request.get(base + "/tour/ABCDEF-8-999999-abcde.png");
    assert.equal(badOgRes.status(), 404);
    await click("close");
    await t("menu");
    await t("leave");
    await click("solo");
    await t("start");
    await p.locator(".gig-board").waitFor();
    assert.deepEqual(await state(), gig2);
    await p.waitForLoadState("networkidle");
    await pause(600);
    await p.goto(url, { waitUntil: "networkidle" });
    await p.locator(".tour-poster").evaluate((img) => img.decode());
    await shot("invite");
    assert.deepEqual(await state(), gig2);
    await t("new");
    await t("replace");
    await p.locator(".gig-board").waitFor();
    assert.deepEqual((await state()).board, initial.board);
    await t("menu");
    await t("end");
    await t("bow");
    await p.locator(".tour-final .tour-poster").waitFor();
    await p.locator(".tour-final .tour-poster").evaluate((img) => img.decode());
    await shot("final");
    await t("leave");
    if (new URL(base).hostname === "localhost") {
      await click("games");
      await p.locator(".past-game").first().waitFor();
      await p.locator(".past-game summary").first().click();
      await shot("history");
      assert((await p.locator("dialog").innerText()).includes(initial.seed));
    }
    await p.waitForLoadState("networkidle");
    await pause(500);
    console.log("PASS", label, errors);
  } catch (e) {
    await p.screenshot({ path: dir + "/error.png" });
    console.log(errors);
    throw e;
  } finally {
    await ctx.close();
  }
}
try {
  for (const [phone, theme] of [
    [true, "light"],
    [false, "dark"],
    [true, "dark"],
    [false, "light"],
  ]) {
    await check(phone, theme);
    if (process.env.QUICK) break;
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
