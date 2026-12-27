// Load representative saved gigs, then drive the same buttons and gestures as a player.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { run, deal, letters, play, preview, move } from "../public/tour-engine.js";
import { solve } from "../public/rules.js";

const base = process.argv[2] || "http://localhost:8792";
assert.equal(new URL(base).hostname, "localhost");
const out = process.env.FRANTIC_EVIDENCE || "../tour-layout";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const phone = { width: 375, height: 667 };
const p = await browser.newPage({
  userAgent: "Mozilla/5.0 Chrome/" + browser.version() + " MistyStep-QA/1.0",
  viewport: phone,
  isMobile: true,
  hasTouch: true,
  colorScheme: "dark",
  recordVideo: process.env.FRANTIC_VIDEO ? { dir: out, size: phone } : undefined,
});
const cdp = await p.context().newCDPSession(p);
p.setDefaultTimeout(5000);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const wait = (n) => p.waitForTimeout(n);
const shot = (name) => p.screenshot({ path: out + "/" + name + ".png", animations: "disabled" });
const tap = (name) =>
  p
    .locator('[data-action="tour-' + name + '"]:visible')
    .first()
    .tap();
const close = () => p.locator('dialog [data-action="close"]').first().tap();
const cat = (i) => p.locator(".band-cat").nth(i);
const state = () => p.evaluate(() => JSON.parse(localStorage.getItem("frantic.tour.active")));
const ids = async () => (await state()).band.map((c) => c.id);
function gig(city, size) {
  const s = run("FRANTC", { size, remix: true });
  s.gig = 3;
  s.city = city;
  s.pocket = [4, 2];
  s.band = [0, 1, 8, 2, 7].map((id) => ({ id, power: 0 }));
  deal(s);
  return s;
}
async function resume(s) {
  await p.evaluate((s) => {
    localStorage.setItem(
      "frantic.tour.active",
      JSON.stringify({ ...s, token: crypto.randomUUID(), version: 1 }),
    );
  }, s);
  await p.goto(base + "/?tour=resume");
  await p.locator(".lineup").waitFor();
  await p.evaluate(() => document.fonts.ready);
}
async function fits() {
  const result = await p.evaluate(() => {
    const issues = [];
    const root = document.documentElement;
    if (root.scrollHeight > innerHeight + 1 || root.scrollWidth > innerWidth || scrollY)
      issues.push(["page", root.scrollWidth, root.scrollHeight, scrollY]);
    for (const el of document.querySelectorAll(
      ".gig-board:not(.old-stage), .tour-gig button, .console",
    )) {
      if (el.closest(".old-stage") || (el.closest(".tour-wide") && !el.offsetWidth)) continue;
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2,
        y = r.y + r.height / 2;
      if (
        r.bottom > innerHeight + 1 ||
        r.right > innerWidth + 1 ||
        r.top < -1 ||
        r.left < -1 ||
        !r.width ||
        !r.height ||
        (!el.disabled && !el.contains(document.elementFromPoint(x, y)))
      )
        issues.push([el.className, r.x, r.y, r.width, r.height]);
    }
    return [innerWidth, innerHeight, issues];
  });
  assert.deepEqual(result[2], [], JSON.stringify(result));
}
async function drag(from, to, cancel = false) {
  const a = await cat(from).boundingBox();
  const b = await cat(to).boundingBox();
  const send = (type, f) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        f == null ? [] : [{ x: a.x + a.width / 2 + f * (b.x - a.x), y: a.y + a.height / 2 }],
    });
  await send("touchStart", 0);
  for (let j = 1; j <= 8; j++) await send("touchMove", j / 8);
  await wait(155);
  if (!cancel) await shot("drag");
  await send(cancel ? "touchCancel" : "touchEnd");
  await wait(130);
  assert.equal(await p.locator("dialog[open]").count(), 0);
  assert.equal(await p.locator(".lifted").count(), 0);
}
try {
  await p.goto(base);
  const busy = gig(7, 6);
  await resume(busy);
  await fits();
  await shot("headliner");
  await tap("boss");
  assert.deepEqual(await p.locator("dialog .claims del").allTextContents(), busy.marks);
  await close();
  await cat(3).tap();
  assert.match(await p.locator(".ability").innerText(), /3 letters \+3/i);
  await shot("minimalist");
  await close();
  await drag(0, 3, true);
  assert.deepEqual(await ids(), [0, 1, 8, 2, 7]);
  const expected = structuredClone(busy);
  move(expected, 3, -3);
  const [word, path] = [...solve(letters(busy))].find(
    ([w, path]) => w.length === 3 && preview(busy, path)?.total !== preview(expected, path)?.total,
  );
  for (const i of path) await p.locator(".gig-tile").nth(i).tap();
  const matches = async (s) => {
    const score = preview(s, path).total;
    assert.equal(await p.locator(".console b").textContent(), word);
    assert.equal(
      await p.locator(".console span").textContent(),
      score.toLocaleString("en-US") + " pts",
    );
    return score;
  };
  const before = await matches(busy);
  await drag(3, 0);
  assert.deepEqual(await ids(), [2, 0, 1, 8, 7]);
  const after = await matches(expected);
  assert.notEqual(after, before);
  await fits();
  await shot("drop");
  await tap("submit");
  await p.locator(".console.scoring").waitFor({ state: "detached" });
  assert.equal((await state()).lastScore, after);
  await p.reload();
  await p.locator(".lineup").waitFor();
  assert.deepEqual(await ids(), [2, 0, 1, 8, 7]);
  await p.getByRole("button", { name: "Razor" }).tap();
  await shot("razor");
  for (const [width, height] of [
    [320, 465],
    [568, 320],
    [740, 291],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    const overflow = await p.locator("dialog").evaluate((el) => el.scrollHeight - el.clientHeight);
    assert.equal(overflow, 0, "Razor scroll at " + width + "x" + height);
    if (width === 568) await shot("razor-sideways");
  }
  await p.setViewportSize(phone);
  await tap("use");
  await fits();
  await p.locator(".gig-tile").first().tap();
  assert.deepEqual((await state()).pocket, [2]);
  assert.equal((await state()).bag.length, busy.bag.length - 1);
  await shot("used");
  console.log(
    "PASS Razor, claims, cancel, tap, drag, reload and live preview",
    word,
    before,
    after,
  );

  const shop = run("FRANTC");
  play(shop, solve(letters(shop)).get("UPLIFTS"));
  shop.band = busy.band;
  await resume(shop);
  await p.setViewportSize({ width: 1280, height: 800 });
  await cat(0).dragTo(cat(4));
  assert.deepEqual(await ids(), [1, 8, 2, 7, 0]);
  await cat(4).focus();
  await p.keyboard.press("Enter");
  await tap("left");
  assert.deepEqual(await ids(), [1, 8, 2, 0, 7]);
  console.log("PASS Merch Table mouse and keyboard");

  const sizes = [
    [320, 465],
    [320, 568],
    [360, 640],
    [375, 530],
    [375, 667],
    [390, 664],
    [390, 844],
    [412, 915],
    [430, 932],
    [480, 320],
    [568, 320],
    [667, 375],
    [740, 291],
    [844, 390],
    [932, 430],
    [768, 1024],
    [1024, 768],
    [1280, 800],
    [1366, 900],
  ];
  for (let city = 1; city <= 8; city++) {
    for (const side of [4, 5, 6]) {
      const s = gig(city, side);
      s.words = ["TOUR", "ROCK", "SOLO", "STAGE"];
      s.score = s.goal - 1;
      await resume(s);
      assert.equal(await p.locator(".use-cut").count(), 2);
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height });
        await fits();
        if (city === 7 && side === 6) await shot(width + "x" + height);
      }
    }
    console.log("PASS city", city, "across", 3 * sizes.length, "layouts");
  }
  assert.deepEqual(errors, []);
} finally {
  await p.close();
  await browser.close();
}
