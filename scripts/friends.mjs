// Two virtual passkeys and a real Web Push to our own disposable browser.
// Never insert test scores into the public game.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { solve, score } from "../public/rules.js";
const base = process.argv[2] || "http://localhost:8787";
assert.equal(new URL(base).hostname, "localhost");
const out = process.env.FRANTIC_EVIDENCE || "test-results/friends";
await mkdir(out, { recursive: true });
const opts = {
  headless: true,
  executablePath: process.env.CHROME_PATH,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  timezoneId: "America/Los_Angeles",
};
const ctx = await chromium.launchPersistentContext("", {
  ...opts,
  permissions: ["notifications"],
  ignoreDefaultArgs: [
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-default-apps",
  ],
});
const browser = await chromium.launch({ headless: true, executablePath: opts.executablePath });
const a = ctx.pages()[0],
  b = await browser.newPage({ ...opts, colorScheme: "dark" });
const suffix = crypto.randomUUID().slice(0, 5);
const handles = ["nova_" + suffix, "rocket_" + suffix];
const tap = (p, id) =>
  p
    .locator('[data-action="' + id + '"]:visible')
    .first()
    .tap();
const shot = async (p, name) => {
  await p.waitForTimeout(450);
  await p.screenshot({ path: out + "/" + name + ".png" });
};
const errors = [];
async function register(p, i) {
  p.setDefaultTimeout(12500);
  p.on("pageerror", (e) => errors.push(e.message));
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await p.goto(base, { waitUntil: "networkidle" });
  await tap(p, "games");
  await tap(p, "daily-key");
  await tap(p, "daily-register");
  await tap(p, "daily-friends");
  await p.locator(".pick-handle").tap();
  await p.locator("[name=nickname]").fill(i ? "Rocket" : "Nova");
  await p.locator("[name=handle]").fill(handles[i]);
  for (const [part, option] of (i ? [7, 3, 2, 2, 3] : [1, 2, 1, 1, 5]).entries()) {
    await p.locator('[data-part="' + part + '"]').tap();
    await p.locator('[data-pick="' + option + '"]').tap();
  }
  await p.locator("#costume button[type=submit]").tap();
  await p.locator("#new-friend").waitFor();
}
async function finish(p, count) {
  await tap(p, "daily");
  await p.locator("[data-action=daily-start]").waitFor();
  if (count === 1) await shot(p, "local");
  await tap(p, "daily-start");
  await p.locator(".live .tile span").first().waitFor();
  const letters = await p
    .locator(".live .tile span")
    .evaluateAll((ns) => ns.map((n) => n.innerText.toUpperCase()));
  let points = 0;
  for (const [word, path] of [...solve(letters)]
    .sort(([a], [b]) => b.length - a.length)
    .slice(0, count)) {
    for (const i of path) await p.locator('.live [data-i="' + i + '"]').tap();
    await tap(p, "submit");
    points += score(word);
    await p.waitForFunction(
      (n) => document.querySelector("#points")?.textContent === String(n),
      points,
    );
  }
  await tap(p, "finish");
  await tap(p, "end");
  await p.locator('[data-action="daily-share"]').waitFor();
  return points;
}
try {
  await Promise.all([register(a, 0), register(b, 1)]);
  await a.locator("#find-handle").fill("@" + handles[1].toUpperCase());
  await a.locator("#new-friend button").tap();
  await a.locator("[data-contact=cancelInvite]").waitFor();
  await shot(a, "sent");
  await b.locator("dialog [data-action=games]").tap();
  await b.locator(".friends-entry b").waitFor();
  await shot(b, "badge");
  await tap(b, "daily-friends");
  await b.locator("[data-contact=accept]").waitFor();
  await shot(b, "request");
  await b.locator("[data-contact=accept]").tap();
  await b.locator("[data-contact=removeFriend]").waitFor();
  await shot(b, "connected");
  await tap(b, "close");
  await tap(a, "daily-reminder");
  await a.locator("#score-alert").check();
  assert.equal(await a.locator("#daily-alert").isChecked(), false);
  await shot(a, "alerts");
  await a.locator(".reminder-controls .primary").tap();
  await a.locator(".friends .friends-board").waitFor({ timeout: 60000 });
  await tap(a, "daily-reminder");
  await a.locator("#score-alert").waitFor();
  assert(await a.locator("#score-alert").isChecked());
  assert(!(await a.locator("#daily-alert").isChecked()));
  await tap(a, "close");
  console.log("PASS registered both, sent and accepted by handle, opted into only score pushes.");
  const first = await finish(a, 1);
  await tap(a, "daily-leaders");
  await tap(a, "daily-circle");
  await a.locator(".standings").waitFor();
  assert.equal(await a.locator(".standings li").count(), 1);
  const second = await finish(b, 2);
  assert(second > first);
  console.log("Posted", first, "then", second);
  await tap(b, "daily-leaders");
  await tap(b, "daily-circle");
  await b.locator(".standings li").nth(1).waitFor();
  await shot(b, "friends-dark");
  const result = await a.waitForFunction(
    async () => {
      const [n] = await (await navigator.serviceWorker.ready).getNotifications();
      return n ? [n.title, n.body, n.data] : null;
    },
    null,
    { polling: 500, timeout: 35000 },
  );
  const [title, body, day] = await result.jsonValue();
  assert.equal(title, "@" + handles[1] + " beat your score!");
  assert(body.startsWith(second + " points"));
  console.log(title, body, day);
  await a.goto(base + "/?friends=" + day);
  await a.locator(".standings li").nth(1).waitFor();
  assert.equal(await a.locator(".standings li").count(), 2);
  assert.equal(await a.locator(".my-rank b").first().innerText(), "#2");
  await shot(a, "friends");
  await tap(a, "daily-friends");
  await a.setViewportSize({ width: 320, height: 568 });
  await a.locator("[data-contact=removeFriend]").waitFor();
  await shot(a, "narrow");
  await a.locator("[data-contact=removeFriend]").tap();
  await a.locator("[data-confirm]").tap();
  await a.locator("[data-contact]").first().waitFor({ state: "detached" });
  await tap(a, "daily-circle");
  await a.locator(".my-rank").waitFor();
  assert.equal(await a.locator(".standings li").count(), 1);
  await tap(a, "daily-friends");
  await tap(a, "daily-reminder");
  await a.locator(".disable-reminder").tap();
  await a.locator(".friends .friends-board").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS encrypted push, matching leaderboard, recalculated ranks, unfriend and unsubscribe",
  );
} finally {
  await ctx.close();
  await browser.close();
}
