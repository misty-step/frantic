// Two virtual passkeys exchange invitations through real links in separate sessions.
// Never insert test scores into the public game.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { solve, score } from "../public/rules.js";
const base = process.argv[2] || "http://localhost:8787";
assert.equal(new URL(base).hostname, "localhost");
const out = process.env.FRANTIC_EVIDENCE || "test-results/invites";
await mkdir(out, { recursive: true });
const opts = {
  headless: true,
  executablePath: process.env.CHROME_PATH,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  timezoneId: "America/Los_Angeles",
};
const browser = await chromium.launch({ headless: true, executablePath: opts.executablePath });
const a = await browser.newPage(opts),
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
async function prepare(p) {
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
  await p.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: async (data) => (window.shared = data) });
    Object.defineProperty(navigator, "canShare", { value: () => true });
  });
}
async function profile(p, i) {
  await p.locator("[name=nickname]").fill(i ? "Rocket" : "Nova");
  await p.locator("[name=handle]").fill(handles[i]);
  for (const [part, option] of (i ? [7, 3, 2, 2, 3] : [1, 2, 1, 1, 5]).entries()) {
    await p.locator('[data-part="' + part + '"]').tap();
    await p.locator('[data-pick="' + option + '"]').tap();
  }
  await p.locator("#costume button[type=submit]").tap();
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

const panel = (p) => p.locator(".invite-target button");
const state = (p, label) => panel(p).filter({ hasText: label }).waitFor();
async function shareLink(p, action) {
  await tap(p, action);
  const payload = await p.evaluate(() => window.shared);
  assert.deepEqual(Object.keys(payload), ["url"]);
  return payload.url;
}
try {
  await Promise.all([prepare(a), prepare(b)]);
  await a.goto(base);
  await tap(a, "games");
  await tap(a, "daily-key");
  await tap(a, "daily-register");
  await tap(a, "daily-friends");
  await a.locator(".pick-handle").tap();
  await profile(a, 0);
  await a.locator("#new-friend").waitFor();
  await shot(a, "friends");
  await a.locator(".invite-open").tap();
  const url = await shareLink(a, "daily-send-invite");
  assert.match(url.slice(base.length), /^\/i\/[a-f0-9]{32}$/);
  await a.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await tap(a, "daily-copy-invite");
  assert.equal(await a.evaluate(() => navigator.clipboard.readText()), url);
  await shot(a, "code");
  await a.locator(".friend-code").screenshot({ path: out + "/qr.png" });
  const preview = await (await fetch(url)).text();
  assert(preview.includes('property="og:title" content="Add me on Frantic"'));
  assert(!preview.includes(handles[0]));
  await b.goto(url);
  await state(b, "Add friend");
  await shot(b, "guest");
  await panel(b).tap();
  await tap(b, "daily-register");
  await profile(b, 1);
  await state(b, "Add friend");
  assert.match(await b.locator(".invite-by").innerText(), new RegExp(handles[0]));
  await panel(b).tap();
  await state(b, "Request sent");
  await shot(b, "pending");
  await panel(b).tap();
  await b.locator("[data-contact=cancelInvite]").tap();
  await b.locator("[data-contact=cancelInvite]").waitFor({ state: "detached" });
  await tap(a, "close");
  await finish(a, 2);
  await tap(a, "daily-share");
  const scoreLink = await shareLink(a, "daily-send");
  assert.match(scoreLink.slice(base.length), /^\/s\/[a-f0-9]{32}$/);
  await b.goto(scoreLink);
  await state(b, "Add friend");
  await shot(b, "challenge");
  await panel(b).tap();
  await state(b, "Request sent");
  await b.locator("[data-action=daily-start]").waitFor();
  await a.goto(base);
  await tap(a, "games");
  await tap(a, "daily-friends");
  await a.locator("[data-contact=accept]").tap();
  await a.locator("[data-contact=removeFriend]").waitFor();
  await b.reload();
  await state(b, "Friends");
  await shot(b, "accepted");
  await a.locator(".invite-open").tap();
  await a.locator(".reset-invite summary").tap();
  await a.locator(".reset-invite button").tap();
  await a.locator(".reset-invite[open]").waitFor({ state: "detached" });
  assert.notEqual(await shareLink(a, "daily-send-invite"), url);
  await b.goto(url);
  await b.getByText("Invite unavailable").waitFor();
  await b.goto(scoreLink);
  await b.locator("[data-action=daily-start]").waitFor();
  assert.equal(await panel(b).count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS · share and clipboard, onboarding, request, withdrawal, score link, acceptance, revocation, fresh attempt",
  );
} catch (e) {
  for (const p of [a, b])
    console.log(
      await p
        .locator("dialog")
        .innerText()
        .catch(() => ""),
      errors,
    );
  throw e;
} finally {
  await browser.close();
}
