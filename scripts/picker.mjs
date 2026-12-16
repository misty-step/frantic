import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const url = process.argv[2] || "http://127.0.0.1:8787";
const dir = process.env.FRANTIC_EVIDENCE || "test-results";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
const errors = [];
async function phone(width, colorScheme = "light") {
  const viewport = { width, height: 844 };
  const p = await browser.newPage({
    viewport,
    isMobile: true,
    hasTouch: true,
    colorScheme,
    recordVideo: process.env.FRANTIC_VIDEO ? { dir, size: viewport } : undefined,
  });
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
const snap = async (p, name) => {
  await p.waitForTimeout(420);
  await p.screenshot({ path: dir + "/" + name + ".png" });
};
const choose = async (p, n) => p.tap('[data-cat="' + n + '"]');
const enter = async (p) => {
  await p.tap("#entry .primary");
  await p.waitForSelector("#lobby");
};
try {
  const host = await phone(390),
    a = await phone(375),
    b = await phone(360, "dark");
  await host.goto(url);
  await host.tap("[data-action=host]");
  await host.fill("#nickname", "Corey");
  await snap(host, "host");
  await host.tap("#portrait button");
  await snap(host, "choices");
  await choose(host, 12);
  await enter(host);
  const code = await host.textContent(".invite h1");
  await a.goto(url);
  await a.tap("[data-action=join]");
  await a.fill("[name=code]", code);
  await b.goto(host.url());
  for (const [p, name] of [
    [a, "Mika"],
    [b, "Ziggy"],
  ]) {
    await p.fill("#nickname", name);
    await p.tap("#portrait button");
    await p.waitForSelector('[data-cat="12"]:disabled');
    await snap(p, name);
    await choose(p, 5);
  }
  await enter(a);
  await b.tap("#entry .primary");
  await b.waitForSelector('[data-cat="5"]:disabled');
  assert.equal(await b.inputValue("#nickname"), "Ziggy");
  await snap(b, "conflict");
  await choose(b, 21);
  await enter(b);
  await b.reload();
  await b.waitForSelector("#lobby");
  await host.locator(".roster li").nth(2).waitFor();
  for (const p of [host, b]) {
    assert.deepEqual(
      await p.locator(".roster img").evaluateAll((els) => els.map((el) => el.getAttribute("src"))),
      [12, 5, 21].map((i) => "/cats/" + i + ".webp"),
    );
  }
  await snap(host, "lobby");
  for (const p of [a, b, host]) {
    await p.evaluate(async (code) => {
      const key = localStorage.getItem("frantic.seat." + code);
      await fetch("/api/table", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "leave", code, key }),
      });
    }, code);
  }
  assert.deepEqual(errors, []);
  console.log("PASS", url, "host, typed code, invitation, collision and recovery");
} finally {
  await browser.close();
}
