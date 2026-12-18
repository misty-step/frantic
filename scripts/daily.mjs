// Use an isolated local Worker. This test commits two ranked attempts.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { common, solve, score } from "../public/rules.js";
const origin = process.argv[2] || "http://127.0.0.1:8787";
assert(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
const out = process.env.FRANTIC_EVIDENCE || "test-results/daily";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
const errors = [];
async function phone(dark = false) {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    colorScheme: dark ? "dark" : "light",
    reducedMotion: dark ? "reduce" : "no-preference",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
const tap = (p, id) =>
  p
    .locator('[data-action="' + id + '"]:visible')
    .first()
    .tap();
const snap = async (p, name) => {
  await p.waitForTimeout(420);
  await p.screenshot({ path: out + "/" + name + ".png" });
};
const board = async (p) => {
  await p.locator(".live .tile").first().waitFor();
  return p
    .locator(".live .tile span")
    .evaluateAll((ns) => ns.map((n) => n.innerText.toUpperCase()));
};
try {
  const a = await phone(),
    b = await phone(true);
  await a.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async (payload) => {
      window.sent = payload;
    };
  });
  await a.goto(origin, { waitUntil: "networkidle" });
  await snap(a, "home");
  await tap(a, "daily");
  await b.goto(origin + "/?daily=1");
  for (const p of [a, b]) await p.locator('[data-action="daily-start"]').waitFor();
  const day = await a.locator('[data-action="daily-start"]').getAttribute("data-day");
  const big = new Date(day).getUTCDay() === 6;
  assert.equal((await a.locator(".day-poster").textContent()).includes("Big board!"), big);
  await snap(a, "daily");
  await snap(b, "dark");
  await Promise.all([tap(a, "daily-start"), tap(b, "daily-start")]);
  const [letters, second] = await Promise.all([board(a), board(b)]);
  assert.equal(letters.length, big ? 25 : 16);
  assert.deepEqual(letters, second);
  const [word, path] = [...solve(letters)]
    .filter(([w]) => common(w))
    .sort(([x], [y]) => y.length - x.length)[0];
  for (const i of path) await a.locator('.live [data-i="' + i + '"]').tap();
  await tap(a, "submit");
  await a.locator("#list .find").first().waitFor();
  await snap(a, "playing");
  const clock = await a.locator("#clock").innerText();
  await a.waitForTimeout(1050);
  await a.reload();
  assert.deepEqual(await board(a), letters);
  assert.ok((await a.locator("#clock").innerText()) < clock);
  assert.equal(await a.locator("#points").textContent(), String(score(word)));
  for (const p of [b, a]) {
    await tap(p, "finish");
    await tap(p, "end");
    await p.locator("[data-action=daily-share]").waitFor();
    assert.equal(await p.locator("[data-action=again]").count(), 0);
  }
  const total = solve(letters).size;
  assert.equal(await a.locator(".word-tally").textContent(), `1 found · ${total - 1} missed`);
  assert.equal(await b.locator(".word-tally").textContent(), `0 found · ${total} missed`);
  await snap(a, "result");
  await tap(a, "daily-share");
  await a.locator("#download:visible").waitFor();
  await snap(a, "card");
  await tap(a, "daily-copy");
  const text = await a.evaluate(() => navigator.clipboard.readText());
  assert(text.startsWith(origin + "/s/") && /^[a-f0-9]{32}$/.test(text.split("/").at(-1)));
  await tap(a, "daily-send");
  assert.deepEqual(await a.evaluate(() => window.sent), { url: text });
  const friend = await phone();
  await friend.goto(text);
  await friend.locator('[data-action="daily-start"]').waitFor();
  assert((await friend.locator(".challenge").innerText()).includes(score(word)));
  const unfurl = await friend.request.get(text);
  const html = await unfurl.text();
  assert(html.includes('property="og:image" content="' + text + '.png"'));
  assert(
    html.includes(
      'property="og:title" content="Can you beat ' +
        score(word) +
        (score(word) === 1 ? " point?" : " points?") +
        '"',
    ),
  );
  assert(!html.includes("/share.png"));
  const image = await friend.request.get(text + ".png");
  assert.equal(image.headers()["content-type"], "image/png");
  assert((await image.body()).length > 20000);
  await snap(friend, "invite");
  const download = a.waitForEvent("download");
  await a.locator("#download").tap();
  await (await download).saveAs(out + "/result-card.png");
  await tap(a, "close");
  await tap(a, "daily-leaders");
  await a.locator(".my-rank").waitFor();
  await snap(a, "leaders");
  await tap(a, "close");
  await tap(a, "home");
  await tap(a, "daily");
  await a.locator('[data-action="daily-open"]').waitFor();
  assert.equal(await a.locator("[data-action=daily-start]").count(), 0);
  await snap(a, "done");
  await a.locator("dialog [data-action=games]").tap();
  await a.locator(".game-row").first().waitFor();
  await snap(a, "history");
  await tap(a, "daily-key");
  await a.locator("summary").first().tap();
  await a.waitForFunction(() => document.querySelector(".key-box input").value.length > 0);
  const key = await a.getByLabel("Recovery key", { exact: true }).inputValue();
  const c = await phone();
  await c.goto(origin);
  await tap(c, "games");
  await tap(c, "daily-key");
  await c.locator("summary").last().tap();
  await c.locator("#restore-key").fill(key);
  await tap(c, "daily-restore");
  await tap(c, "daily-open");
  await c.locator("[data-action=daily-share]").waitFor();
  assert.equal(
    await c.locator(".results h1").textContent(),
    score(word) + (score(word) === 1 ? " point" : " points"),
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS shared grid, reload, score, rankings, spoiler-free share and cross-device recovery",
  );
} finally {
  await browser.close();
}
