// node scripts/smoke.mjs http://127.0.0.1:8787 [--quick] [--large]
// This plays in real time. --quick plays one 30-second board instead of three.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { common, score, solve } from "../public/rules.js";

const args = process.argv.slice(2);
const origin = new URL(args.find((arg) => !arg.startsWith("--")) || "http://127.0.0.1:8787").origin;
const rounds = args.includes("--quick") ? 1 : 3;
const size = args.includes("--large") ? 6 : 4;
const min = size === 6 ? 6 : 3;
const out = process.env.FRANTIC_EVIDENCE || "test-results";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || undefined,
});
const contexts = [],
  errors = [];
const action = (page, id) => page.locator('[data-action="' + id + '"]');
const capture = (page, name) => page.screenshot({ path: join(out, name + ".png"), fullPage: true });

async function phone(width, height, colorScheme, reducedMotion) {
  const viewport = { width, height };
  const context = await browser.newContext({
    userAgent: "Mozilla/5.0 Chrome/" + browser.version() + " MistyStep-QA/1.0",
    viewport,
    colorScheme,
    reducedMotion,
    isMobile: true,
    hasTouch: true,
    recordVideo: process.env.FRANTIC_VIDEO === "1" ? { dir: out, size: viewport } : undefined,
  });
  contexts.push(context);
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on("pageerror", (error) => errors.push(error.message));
  return page;
}

async function enter(page, name) {
  await page.locator("#nickname").fill(name);
  await page.locator("#entry .primary").tap();
  await page.locator("#lobby").waitFor();
  await page.locator(".qr svg").waitFor();
  const code = await page.locator(".invite h1").textContent();
  assert.match(code, /^[A-Z2-9]{4}$/);
  return code;
}

async function invitation(host, code) {
  // Read the actual copy action in an isolated browser. The manual-copy
  // dialog is also a valid result on a phone that denies clipboard access.
  await host.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  await action(host, "copy").tap();
  await host.waitForFunction(
    () =>
      document.querySelector("#modal[open] input[readonly]") ||
      document.querySelector("#notice").textContent.includes("copied"),
  );
  const manual = host.locator("#modal[open] input[readonly]");
  const url = (await manual.count())
    ? await manual.inputValue()
    : await host.evaluate(() => navigator.clipboard.readText());
  if (await manual.count()) await action(host, "close").tap();
  assert.equal(url, origin + "/?room=" + code);
  return url;
}

async function readBoard(page) {
  const cells = page.locator(".live .tile span");
  await cells.nth(size * size - 1).waitFor();
  const letters = (await cells.allTextContents()).map((v) => v.toUpperCase());
  assert.equal(letters.length, size * size);
  return letters;
}

async function find(page, word) {
  await page.locator("#list").getByText(word, { exact: true }).waitFor();
}

async function swipe(page, [word, path]) {
  await page.locator(".live").scrollIntoViewIfNeeded();
  const points = await page.locator(".live .tile").evaluateAll((tiles) =>
    tiles.map((tile) => {
      const box = tile.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    }),
  );
  const touch = await page.context().newCDPSession(page);
  try {
    for (const [n, i] of path.entries()) {
      await touch.send("Input.dispatchTouchEvent", {
        type: n ? "touchMove" : "touchStart",
        touchPoints: [points[i]],
      });
    }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await touch.detach();
  }
  await find(page, word);
}

async function tapWord(page, [word, path]) {
  for (const i of [...path, path.at(-1)]) await page.locator('.live [data-i="' + i + '"]').tap();
  await find(page, word);
}

async function inspect(page, [word, path]) {
  await page.locator("#archive .crossed").getByText(word, { exact: true }).tap();
  await page.locator("#modal.review").waitFor();
  assert.equal(await page.locator("#mt").textContent(), word);
  await action(page, "replay").tap();
  await page.waitForFunction(
    (n) => document.querySelectorAll(".review .marked").length === n,
    path.length,
  );
  const traced = await page.locator(".review polyline").getAttribute("points");
  assert.equal(
    traced,
    path
      .map((i) =>
        [(((i % size) + 0.5) * 100) / size, ((Math.floor(i / size) + 0.5) * 100) / size].join(","),
      )
      .join(" "),
  );
  await page.waitForFunction(
    () => !document.querySelector("#def").textContent.startsWith("Looking up"),
  );
  await capture(page, "path");
  await action(page, "close").tap();
}

async function leave(page) {
  await page.locator('header [data-action="home"]').tap();
  await action(page, "quit").tap();
  await action(page, "host").waitFor();
  assert.equal(new URL(page.url()).search, "");
}

try {
  const host = await phone(390, 844, "light", "no-preference");
  const guest = await phone(360, 800, "dark", "reduce");
  await host.goto(origin);
  await action(host, "host").waitFor();
  await capture(host, "home");
  await action(host, "host").tap();
  const code = await enter(host, "Rae");
  const link = await invitation(host, code);
  await guest.goto(link);
  assert.equal(await guest.locator('[name="code"]').inputValue(), code);
  assert.equal(await enter(guest, "Kit"), code);
  await host.locator(".roster li").nth(1).waitFor();
  assert.equal(await action(guest, "start").count(), 0);
  const portraits = (page, parent) =>
    page
      .locator(parent + " .avatar")
      .evaluateAll((nodes) => nodes.map((n) => getComputedStyle(n).objectPosition));
  const lineup = await portraits(host, ".roster");
  assert.equal(new Set(lineup).size, 2);
  assert.deepEqual(await portraits(guest, ".roster"), lineup);
  await action(host, "edit").tap();
  await host.locator('[data-field="size"][data-value="' + size + '"]').tap();
  for (const [field, value] of Object.entries({ mode: "classic", min, seconds: 30, rounds })) {
    await host.locator('select[name="' + field + '"]').selectOption(String(value));
  }
  await capture(host, "rules");
  await action(host, "saveRules").tap();
  await guest
    .locator("#setup")
    .getByText(/Classic.*0:30/)
    .waitFor();
  await capture(host, "lobby");
  await action(host, "start").tap();
  let total = 0;
  for (let round = 1; round <= rounds; round++) {
    const [letters, second] = await Promise.all([readBoard(host), readBoard(guest)]);
    assert.deepEqual(second, letters);
    const answers = [...solve(letters, min)].sort(
      ([a], [b]) =>
        Number(common(b)) - Number(common(a)) || Math.abs(a.length - 5) - Math.abs(b.length - 5),
    );
    const [shared, solo] = answers;
    assert.ok(solo, "A playable board needs at least two words");
    await Promise.all([swipe(host, shared), tapWord(guest, shared)]);
    await swipe(host, solo);
    total += score(solo[0]);
    if (round === 1) {
      await host.reload();
      assert.deepEqual(await readBoard(host), letters);
      await find(host, shared[0]);
      await find(host, solo[0]);
      assert.deepEqual(await portraits(host, "#field"), lineup.slice(1));
      await capture(host, "reconnected");
      await capture(guest, "guest");
    }
    assert.deepEqual(await guest.locator("#list .find").allTextContents(), [shared[0]]);
    console.log("Round", round, "shared", shared[0], "private", solo[0], "waiting for the bell");
    await Promise.all(
      [host, guest].map(async (page) => {
        await page.locator(".results").waitFor({ timeout: 43_000 });
        if (page === host && round === 1) {
          await host.locator(".spot.clash").waitFor();
          await capture(host, "clash");
          if (await action(host, "skip").isVisible()) await action(host, "skip").tap();
        }
        assert.equal(await page.locator("#archive .crossed b").textContent(), shared[0]);
        assert.equal(
          (await page.locator(".word-tally").textContent()).replaceAll("\u00a0", " "),
          `This round · 2 of ${answers.length} words found`,
        );
        assert.deepEqual(await page.locator(".scores li > b").allTextContents(), [
          String(total),
          "0",
        ]);
        assert.equal(await page.locator(".scores strong").first().textContent(), "Rae");
        assert.deepEqual(await portraits(page, ".scores"), lineup);
        await page.locator("#awards").getByText("Clash!", { exact: true }).waitFor();
      }),
    );
    if (round === 1) await inspect(guest, shared);
    if (round < rounds) await action(host, "next").tap();
  }
  await capture(guest, "final");
  await action(host, "rematch").tap();
  for (const phone of [host, guest]) {
    await phone.locator(".roster li").nth(1).waitFor();
    assert.equal(await phone.locator(".invite h1").textContent(), code);
  }
  await leave(host);
  await action(guest, "start").waitFor();
  assert.equal(await guest.locator(".roster li").count(), 1);
  await leave(guest);
  for (const page of [host, guest]) {
    await action(page, "games").tap();
    const rows = page.locator(".past-game summary");
    await rows.first().waitFor();
    assert.equal(await rows.count(), 1);
    await rows.first().tap();
    assert.match(
      await page.locator(".past-game[open]").innerText(),
      new RegExp("Match total · " + (page === host ? total : 0) + " pts"),
    );
  }
  await capture(host, "party-history");
  assert.deepEqual(errors, []);
  console.log("PASS", { origin, rounds, size, min, total, out });
} catch (error) {
  for (const [i, context] of contexts.entries()) {
    const page = context.pages()[0];
    if (page) await capture(page, "failure-" + i).catch(() => {});
  }
  if (errors.length) console.error(errors);
  throw error;
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
