// Run a full table against a real Worker. Two phones and 22 additional guest sessions.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { MAX_SEATS } from "../public/capacity.js";
import { solve, score } from "../public/rules.js";

const origin = new URL(process.argv[2] || "http://127.0.0.1:8787").origin;
const dir = process.env.FRANTIC_EVIDENCE || "test-results";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
const errors = [];
async function phone(width, colorScheme) {
  const viewport = { width, height: 844 };
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    colorScheme,
    viewport,
    recordVideo: process.env.FRANTIC_VIDEO && width === 390 ? { dir, size: viewport } : undefined,
  });
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => errors.push(e.message));
  return page;
}
const host = await phone(390, "light"),
  last = await phone(360, "dark");
const snap = async (page, name) => {
  await page.waitForTimeout(530);
  await page.screenshot({ path: dir + "/" + name + ".png" });
};
const names =
  "Jules Nori Felix Ember Ghost Theo Suki Cricket Kiki Pippin Fern Lin Domino Maisy Captain Cora Spike Ozzy Bubbles Poppy Mochi Fig Ace Ziggy".split(
    " ",
  );
const keys = names.map(() => crypto.randomUUID());
let code,
  roundId = 0;
async function send(i, type, extra = {}) {
  const res = await fetch(origin + "/api/table", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ type, key: keys[i], code, roundId, ...extra }),
  });
  const body = await res.json();
  assert.ok(res.ok, body.error);
  return body.room;
}
const tap = (p, action) =>
  p
    .locator('[data-action="' + action + '"]')
    .first()
    .tap();
async function enter(p, i) {
  await p.fill("#nickname", names[i]);
  await p.tap("#entry .primary");
  await p.waitForSelector(".roster");
  code = await p.textContent(".invite h1");
  keys[i] = await p.evaluate((id) => localStorage.getItem("frantic.seat." + id), code);
}
async function portraits(p, selector) {
  const cats = await p.locator(selector + " .avatar").evaluateAll(async (imgs) => {
    await Promise.all(imgs.map((img) => img.decode()));
    return imgs.map((img) => img.src);
  });
  assert.equal(new Set(cats).size, MAX_SEATS);
  return cats;
}
try {
  await host.goto(origin);
  await snap(host, "home");
  await tap(host, "pass");
  for (let i = 2; i < MAX_SEATS; i++) await tap(host, "more");
  assert.ok(await host.isDisabled("[data-action=more]"));
  const cast = await portraits(host, "#people");
  await snap(host, "pass");
  await tap(host, "close");
  await tap(host, "host");
  await enter(host, 0);
  await tap(host, "edit");
  for (const [key, value] of [
    ["rounds", "1"],
    ["seconds", "30"],
  ])
    await host.selectOption('select[name="' + key + '"]', value);
  await tap(host, "saveRules");
  for (let i = 1; i < MAX_SEATS - 1; i++) {
    const room = await send(i, "join", { name: names[i] });
    assert.equal(room.me, i);
    if ([8, 10, 12].includes(i + 1)) console.log(room.players.length, "players joined");
  }
  await last.goto(origin + "/?room=" + code);
  await enter(last, MAX_SEATS - 1);
  await host
    .locator(".roster li")
    .nth(MAX_SEATS - 1)
    .waitFor();
  for (const p of [host, last])
    assert.deepEqual(new Set(await portraits(p, ".roster")), new Set(cast));
  const lastCat = await last.locator(".roster [aria-current] img").getAttribute("src");
  for (const p of [host, last]) {
    const mine = await p.locator(".roster [aria-current]").boundingBox();
    const roster = await p.locator(".roster").boundingBox();
    assert.ok(mine.y >= roster.y - 1 && mine.y + mine.height <= roster.y + roster.height + 1);
  }
  await snap(host, "lobby");
  await snap(last, "arrival");
  await tap(host, "start");
  await last.waitForSelector(".live");
  const room = await send(0, "sync");
  roundId = room.roundId;
  assert.equal(room.players.filter((p) => p.playing).length, MAX_SEATS);
  const [[word, path], [extra, second]] = solve(room.board);
  await Promise.all(keys.map((_, i) => send(i, "word", { path })));
  const own = await send(MAX_SEATS - 1, "word", { path: second });
  assert.equal(own.words.length, 2);
  await last.reload();
  await last.waitForSelector(".live");
  assert.equal(await last.locator(".meter img").getAttribute("src"), lastCat);
  assert.equal(await last.locator("#list .find").count(), 2);
  await snap(last, "reconnected");
  await tap(last, "rotate");
  const upright = await last.locator(".tile span").evaluateAll((letters) =>
    letters.every((el) => {
      const grid = el.closest(".grid");
      const deg = (node) => parseFloat(getComputedStyle(node).rotate) || 0;
      return (
        (deg(el) + deg(el.parentElement) + deg(grid)) % 360 === 0 &&
        getComputedStyle(el).fontStyle === "normal"
      );
    }),
  );
  assert.ok(upright);
  await snap(last, "rotated");
  await host.waitForSelector(".results", { timeout: 40000 });
  const result = await send(0, "sync");
  assert.equal(result.words.filter((w) => w.clash && w.points === 0).length, MAX_SEATS);
  assert.equal(result.players.at(-1).total, score(extra));
  assert.equal(await host.locator(".scores strong").first().textContent(), names.at(-1));
  await portraits(host, ".scores");
  await snap(host, "result");
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    origin,
    MAX_SEATS,
    "distinct cats. Everyone found",
    word,
    "and only the last seat found",
    extra,
  );
} finally {
  await host.close();
  await last.close();
  await browser.close();
  if (code) await Promise.allSettled(keys.map((_, i) => send(i, "leave")));
}
