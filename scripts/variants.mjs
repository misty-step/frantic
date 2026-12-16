// Real time probes for party variants. Use isolated guest profiles.
import { chromium } from "playwright";
import { solve, quake, score } from "../public/rules.js";
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
const url = process.argv[2] || "http://127.0.0.1:8787";
const dir = process.env.FRANTIC_EVIDENCE || "test-results";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
const errors = [];
async function player(width) {
  const page = await browser.newPage({
    viewport: { width, height: 780 },
    isMobile: true,
    hasTouch: true,
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.goto(url);
  return page;
}
const action = (p, k) => p.locator('[data-action="' + k + '"]').tap();
const snap = (p, file) => p.screenshot({ path: dir + "/" + file + ".png", fullPage: true });
const letters = async (p) =>
  (await p.locator(".live .tile span").allTextContents()).map((t) => t.toUpperCase());
async function word(page, path) {
  for (const i of path.concat(path.at(-1))) await page.locator('.live [data-i="' + i + '"]').tap();
}
const select = (p, k, v) =>
  k === "size"
    ? p.locator('[data-field="size"][data-value="' + v + '"]').tap()
    : p.locator('select[name="' + k + '"]').selectOption(String(v));
const enter = async (p, n) => {
  await p.locator("#nickname").fill(n);
  await p.locator("#entry .primary").tap();
  await p.locator("#lobby").waitFor();
};
try {
  const [a, b] = await Promise.all([player(375), player(385)]);
  await action(a, "host");
  await enter(a, "Go");
  const code = await a.locator(".invite h1").textContent();
  await action(b, "join");
  await b.locator("[name=code]").fill(code.toLowerCase());
  await enter(b, "Swift");
  await action(a, "edit");
  for (const [k, v] of Object.entries({ size: 5, min: 4, mode: "dibs", rounds: 1, seconds: 60 }))
    await select(a, k, v);
  await a.locator(".extras summary").tap();
  for (const k of ["fog", "golden", "bounty", "quake"]) await a.locator("[name=" + k + "]").check();
  await snap(a, "twists");
  await action(a, "saveRules");
  await a
    .locator("#setup")
    .getByText(/First Dibs.*5×5/)
    .waitFor();
  await action(a, "start");
  await Promise.all([a, b].map((p) => p.locator(".live").waitFor()));
  const board = await letters(a);
  assert.equal(board.length, 25);
  assert.deepEqual(await letters(b), board);
  assert.equal(await a.locator(".tile.fog").count(), 3);
  const g = Number(await a.locator(".gold").getAttribute("data-i"));
  const choices = [...solve(board, 4)];
  const [w, path] = choices.find(([w, path]) => path.includes(g)) || choices[0];
  await word(a, path);
  await b.locator("#list").getByText(w, { exact: false }).waitFor();
  const points = Number(await a.locator("#points").textContent());
  const base = score(w) * (path.includes(g) ? 2 : 1);
  assert.ok(points === base || points === base + 10);
  await word(b, path);
  await b
    .locator("#phrase")
    .getByText(/Already claimed/)
    .waitFor();
  assert.equal(await b.locator("#points").textContent(), "0");
  await snap(b, "claimed");
  console.log("First Dibs claim, 5×5, fog, bonus check", w, points, "gold path", path.includes(g));
  await action(a, "rotate");
  await a.waitForTimeout(450);
  await word(a, choices[1][0] === w ? choices[0][1] : choices[1][1]);
  await a.locator("#list .find").nth(1).waitFor();
  await snap(a, "rotated");
  await a.waitForFunction(
    (letters) =>
      [...document.querySelectorAll(".live .tile span")]
        .map((v) => v.textContent.toUpperCase())
        .join("") === letters,
    quake(board).join(""),
    { timeout: 49000 },
  );
  assert.deepEqual(await letters(a), quake(board));
  await a.locator(".results").waitFor({ timeout: 19000 });
  await a.locator("#bonus button").tap();
  await a.locator(".review .end").waitFor();
  await snap(a, "bounty");
  await action(a, "close");
  for (const p of [a, b]) await p.locator("#again button[data-action=home]").tap();
  assert.deepEqual(errors, []);
  console.log("PASS rotation, quake, reveal, bounty replay, exit");
} finally {
  await browser.close();
}
