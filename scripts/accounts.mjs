// Real-browser accounts walkthrough against `node scripts/preview.mjs`: emailed
// links, a virtual WebAuthn authenticator, guest merge, sign-out, both themes.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const origin = process.argv[2] || "http://localhost:8787";
const out = process.env.FRANTIC_EVIDENCE || "test-results/accounts";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const agent = (await browser.newPage().then(async (p) => {
  const ua = await p.evaluate(() => navigator.userAgent);
  await p.close();
  return ua;
})) + " MistyStep-QA/1.0";
const errors = [];
let devices = 0;
const email = "walk+" + Date.now() + "@example.com";

async function device(width, scheme) {
  const context = await browser.newContext({
    viewport: { width, height: width > 800 ? 860 : 844 },
    colorScheme: scheme,
    userAgent: agent,
    // Separate devices, separate addresses, so sign-in rate limits don't collide.
    // Only a local Worker accepts a caller-supplied address.
    ...(origin.startsWith("http://localhost")
      ? { extraHTTPHeaders: { "cf-connecting-ip": "10.0.0." + ++devices } }
      : {}),
  });
  const p = await context.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(origin, { waitUntil: "networkidle" });
  return p;
}
const click = (p, id) => p.locator(`[data-action="${id}"]:visible`).first().click();
async function snap(p, name) {
  await p.waitForTimeout(450);
  await p.screenshot({ path: `${out}/${name}.png` });
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
}
async function playDaily(p) {
  await click(p, "daily");
  await click(p, "daily-start");
  await p.locator(".live .tile").first().waitFor();
  await click(p, "finish");
  await click(p, "end");
  await p.locator("[data-action=daily-share]").waitFor();
  await click(p, "home");
}
async function openAccount(p) {
  await p.goto(origin, { waitUntil: "networkidle" });
  await click(p, "prefs");
  await click(p, "daily-key");
  await p.locator(".account-sheet .auth-status").waitFor({ state: "attached" });
}
async function askForLink(p, address = email) {
  await p.locator(".email-signin input").fill(address);
  await p.locator(".email-signin button").click();
  await p.locator(".email-signin .sent").waitFor();
}
async function emailedLink() {
  const html = await (await fetch(origin + "/__mail")).text();
  return /href="([^"]*magic-link[^"]*)"/.exec(html)[1].replaceAll("&amp;", "&");
}
const memberOf = (p) => p.evaluate(() => localStorage.getItem("frantic.member"));
const signedIn = (p) => p.waitForFunction(() => localStorage.getItem("frantic.member"));
const history = (p) =>
  p.evaluate(async () => {
    const member = localStorage.getItem("frantic.member");
    const res = await fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "history",
        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        key: member ? "member." + member : localStorage.getItem("frantic.account"),
      }),
    });
    return { status: res.status, ...(await res.json()).room };
  });

try {
  // Phone: play as a guest first, then sign in by email.
  const phone = await device(390, "light");
  await playDaily(phone);
  assert.equal((await history(phone)).games, 1);
  await openAccount(phone);
  await snap(phone, "phone-light-guest-account");
  await askForLink(phone);
  await snap(phone, "phone-light-check-email");
  await phone.goto(await emailedLink(), { waitUntil: "networkidle" });
  await signedIn(phone);
  const account = await memberOf(phone);
  const before = await history(phone);
  assert.equal(before.games, 1);
  assert.equal(before.streak, 1, JSON.stringify([before.streak, before.items, before.active]));
  await openAccount(phone);
  await snap(phone, "phone-light-signed-in");

  // Desktop: separate guest play, merged on sign-in, once.
  const desktop = await device(1280, "dark");
  await playDaily(desktop);
  const guest = await desktop.evaluate(() => localStorage.getItem("frantic.account"));
  await desktop.evaluate(async (key) => {
    await fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "record",
        kind: "tour",
        key,
        token: crypto.randomUUID(),
        seed: "M3WJ5X",
        city: 3,
        gig: 1,
        word: "CAT",
        best: 90,
        points: 120,
        count: 4,
        won: false,
      }),
    });
  }, guest);
  await openAccount(desktop);
  await snap(desktop, "desktop-dark-guest-account");
  await askForLink(desktop);
  await snap(desktop, "desktop-dark-check-email");
  await desktop.goto(await emailedLink(), { waitUntil: "networkidle" });
  await signedIn(desktop);
  assert.equal(await memberOf(desktop), account);
  const merged = await history(desktop);
  assert.equal(merged.games, 2, "one Daily plus the merged Tour");
  assert.equal(merged.farthest, 3);
  assert.equal(merged.streak, 1);
  await desktop.reload({ waitUntil: "networkidle" });
  assert.equal((await history(desktop)).games, 2);
  assert.equal((await history(phone)).games, 2, "phone sees the merged record");
  await desktop.goto(origin, { waitUntil: "networkidle" });
  await click(desktop, "games");
  await desktop.locator("dialog .loading-sheet").waitFor({ state: "detached" });
  await snap(desktop, "desktop-dark-my-games");
  await openAccount(desktop);
  await snap(desktop, "desktop-dark-signed-in");
  await desktop.emulateMedia({ colorScheme: "light" });
  await snap(desktop, "desktop-light-signed-in");

  // Sign-out: a clean guest, no access to the account, account untouched.
  await click(desktop, "daily-logout");
  await desktop.waitForFunction(() => !localStorage.getItem("frantic.member"));
  await desktop.goto(origin, { waitUntil: "networkidle" });
  await click(desktop, "games");
  await desktop.locator("dialog .loading-sheet").waitFor({ state: "detached" });
  const cleared = await history(desktop);
  assert.equal(cleared.games, 0);
  await snap(desktop, "desktop-light-signed-out");
  const stale = await desktop.evaluate(async (key) => {
    const res = await fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "history", key }),
    });
    return res.status;
  }, "member." + account);
  assert.equal(stale, 401);
  assert.equal((await history(phone)).games, 2);

  // A link opened in a browser that didn't ask for it needs consent.
  const tablet = await device(390, "dark");
  await playDaily(tablet);
  const asker = await device(1280, "light");
  await openAccount(asker);
  await askForLink(asker);
  await tablet.goto(await emailedLink(), { waitUntil: "networkidle" });
  await tablet.locator(".adopt").waitFor();
  await snap(tablet, "phone-dark-confirm");
  assert.equal(await memberOf(tablet), null);
  await click(tablet, "close");
  await tablet.waitForTimeout(800);
  assert.equal((await history(tablet)).games, 1, "declining leaves guest play alone");
  assert.equal(await (await tablet.request.get(origin + "/api/auth/get-session")).json(), null);

  // Passkey account: guest history kept, sign-out, sign back in.
  const key = await device(390, "dark");
  const cdp = await key.context().newCDPSession(key);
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
  await playDaily(key);
  await openAccount(key);
  await snap(key, "phone-dark-guest-account");
  await click(key, "daily-register");
  await signedIn(key);
  const passkeyUser = await memberOf(key);
  assert.equal((await history(key)).games, 1);
  await openAccount(key);
  await click(key, "daily-logout");
  await key.waitForFunction(() => !localStorage.getItem("frantic.member"));
  await openAccount(key);
  await click(key, "daily-login");
  await signedIn(key);
  assert.equal(await memberOf(key), passkeyUser);
  assert.equal((await history(key)).games, 1);

  await openAccount(phone);
  await phone.emulateMedia({ colorScheme: "dark" });
  await snap(phone, "phone-dark-signed-in");
  const wide = await device(1280, "light");
  await openAccount(wide);
  await snap(wide, "desktop-light-guest-account");

  assert.deepEqual(errors, []);
  console.log(
    "PASS guest play, email link, cross-device merge, idempotent re-sync, sign-out, consent, passkey.",
  );
} finally {
  await browser.close();
}
