// A disposable virtual authenticator exercises the browser's actual WebAuthn
// registration and signature checks. Never export its keys or reuse a profile.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const origin = process.argv[2] || "http://localhost:8787";
assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
const out = process.env.FRANTIC_EVIDENCE || "test-results/accounts";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
const errors = [];
async function device(dark = false) {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    colorScheme: dark ? "dark" : "light",
  });
  p.setDefaultTimeout(6500);
  p.on("pageerror", (e) => errors.push(e.message));
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await p.goto(origin, { waitUntil: "networkidle" });
  return { p, cdp, authenticatorId };
}

const tap = (p, id) => p.locator(`[data-action="${id}"]:visible`).first().tap();
async function snap(p, file) {
  await p.waitForTimeout(400);
  await p.screenshot({ path: out + "/" + file + ".png" });
}
const history = async (p) => p.locator(".profile strong").innerText();
const raw = (p, fields) =>
  p.evaluate(async (fields) => {
    const res = await fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    return { status: res.status, room: (await res.json()).room };
  }, fields);
try {
  const a = await device(),
    p = a.p;
  await tap(p, "daily");
  await tap(p, "daily-start");
  await p.locator(".live .tile").first().waitFor();
  await tap(p, "finish");
  await tap(p, "end");
  await p.locator("[data-action=daily-share]").waitFor();
  await tap(p, "home");
  await tap(p, "games");
  const guest = await history(p);
  const saved = await p.evaluate(() => localStorage.getItem("frantic.account"));
  await snap(p, "guest");
  await tap(p, "daily-key");
  await snap(p, "create");
  await tap(p, "daily-register");
  await p.locator(".profile").waitFor();
  await snap(p, "register");
  assert.equal(await history(p), guest);
  assert.equal(await p.locator(".game-row").count(), 1);
  const handle = await p.evaluate(() => localStorage.getItem("frantic.member"));
  assert(handle);
  const cookies = await p.context().cookies();
  const session = cookies.find((c) => c.name === "__Host-frantic");
  assert(session?.httpOnly && session.secure && session.sameSite === "Strict");
  assert.equal((await raw(p, { type: "history", key: saved })).status, 401);
  const { credentials } = await a.cdp.send("WebAuthn.getCredentials", {
    authenticatorId: a.authenticatorId,
  });
  assert.equal(credentials.length, 1);
  await p.reload();
  await tap(p, "games");
  assert.equal(await history(p), guest);
  await p.locator("dialog [data-action=prefs]").tap();
  await tap(p, "daily-key");
  await p.locator("[data-action=daily-logout]").waitFor();
  await snap(p, "account");
  await tap(p, "daily-logout");
  await p.locator("dialog.preferences [data-action=games]").tap();
  assert.notEqual(await history(p), guest);
  assert.equal(await p.locator(".game-row").count(), 0);
  const b = await device(true),
    q = b.p;
  await q.context().addCookies([session]);
  assert.equal((await raw(q, { key: "member." + handle, type: "history" })).status, 401);
  await q.context().clearCookies();
  await b.cdp.send("WebAuthn.addCredential", {
    authenticatorId: b.authenticatorId,
    credential: credentials[0],
  });
  await tap(q, "games");
  const other = await history(q);
  await tap(q, "daily-key");
  await snap(q, "sign-in");
  await tap(q, "daily-login");
  assert.equal(await history(q), guest);
  await snap(q, "welcome");
  assert.equal(await q.locator(".game-row").count(), 1);
  await q.locator(".game-row[data-action=daily-open]").waitFor();
  await tap(q, "close");
  await tap(q, "daily");
  await q.locator("[data-action=daily-open]").waitFor();
  assert.equal(await q.locator("[data-action=daily-start]").count(), 0);
  await snap(q, "played");
  await tap(q, "close");
  await tap(q, "prefs");
  await tap(q, "daily-key");
  await tap(q, "daily-logout");
  await q.locator("dialog.preferences [data-action=games]").tap();
  assert.equal(await history(q), other);
  assert.deepEqual(errors, []);
  console.log(
    "PASS created passkey from guest, recovered history and played state in a fresh profile, rejected old key and revoked session, restored separate guest.",
  );
} finally {
  await browser.close();
}
