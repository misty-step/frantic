// Use a temporary persistent profile. Chrome doesn't provide a push
// subscription in an incognito context. Never run against production.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
const base = process.argv[2] || "http://localhost:8787";
assert.equal(new URL(base).hostname, "localhost");
const out = process.env.FRANTIC_EVIDENCE || "test-results/reminder";
await mkdir(out, { recursive: true });
const ctx = await chromium.launchPersistentContext("", {
  headless: true,
  executablePath: process.env.CHROME_PATH,
  permissions: ["notifications"],
  ignoreDefaultArgs: [
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-default-apps",
  ],
  viewport: { width: 390, height: 844 },
  recordVideo: process.env.FRANTIC_VIDEO
    ? { dir: out, size: { width: 390, height: 844 } }
    : undefined,
  isMobile: true,
  hasTouch: true,
  timezoneId: "America/Los_Angeles",
});
const p = ctx.pages()[0];
const tap = (id) =>
  p
    .locator('[data-action="' + id + '"]:visible')
    .first()
    .click();
const shot = async (name) => {
  await p.waitForTimeout(350);
  await p.screenshot({ path: out + "/" + name + ".png" });
};
const settings = () => p.locator("dialog.preferences .setting-link").first().waitFor();
p.setDefaultTimeout(55000);
p.on("pageerror", (e) => console.error(e.message));
try {
  const cdp = await ctx.newCDPSession(p);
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
  await tap("prefs");
  await tap("daily-key");
  await tap("daily-register");
  await settings();
  await tap("daily-reminder");
  await p.locator(".test-hint").waitFor();
  assert.equal(await p.locator(".test-push").count(), 0);
  await p.locator("#daily-alert").check();
  await p.locator("#notify-at").waitFor();
  await shot("reminder");
  const time = await p.evaluate(() => new Date(Date.now() + 125000).toTimeString().slice(0, 5));
  await p.locator("#notify-at").fill(time);
  const saving = p.waitForRequest(
    (r) => r.url().endsWith("/api/account") && r.postDataJSON()?.type === "setReminder",
  );
  await p.locator(".reminder-controls .primary").click();
  const saved = (await saving).postDataJSON();
  assert(saved.daily && !saved.scores && saved.keys?.p256dh && saved.keys.auth);
  await Promise.race([settings(), p.locator(".reminder-controls .error:not(:empty)").waitFor()]);
  if (await p.locator(".reminder-controls .error:not(:empty)").count())
    throw new Error(await p.locator(".error").innerText());
  console.log("Saved daily reminder", time, new Date().toISOString());
  await tap("daily-reminder");
  await p.locator("#notify-at").waitFor();
  assert.equal(await p.locator("#notify-at").inputValue(), time);
  await shot("enabled");
  const test = p.getByRole("button", { name: "Send test notification" });
  await p.locator("#score-alert").check();
  await test.click();
  await p
    .locator(".test-status.received")
    .waitFor({ timeout: 20000 })
    .catch(async (err) => {
      console.error("Test push:", await p.locator(".test-status").textContent());
      throw err;
    });
  await shot("received");
  assert(await p.locator("#score-alert").isChecked());
  const notificationTitle = await p.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    const tests = await registration.getNotifications({ tag: "frantic-test" });
    for (const n of tests) n.close();
    return tests.map((n) => n.title);
  });
  assert.deepEqual(notificationTitle, ["Frantic · Test notification"]);
  await tap("sheet-back");
  await tap("daily-reminder");
  await p.locator("#notify-at").waitFor();
  assert.equal(await p.locator("#notify-at").inputValue(), time);
  assert.equal(await p.locator("#score-alert").isChecked(), false);
  console.log("PASS received one real test push, saved reminder unchanged, draft kept separate");
  let notification;
  for (let i = 0; i < 167 && !notification; i++) {
    await p.waitForTimeout(1000);
    notification = await p.evaluate(async () => {
      const r = await navigator.serviceWorker.ready;
      const [n] = await r.getNotifications({ tag: "frantic-daily" });
      return n && [n.title, n.body, n.tag, n.data];
    });
  }
  assert(notification, "Expected a browser notification");
  console.log("Received", notification, new Date().toISOString());
  assert.equal(notification[0], "Frantic Daily");
  assert.equal(notification[2], "frantic-daily");
  assert.equal(notification[3], "daily");
  await p.locator(".disable-reminder").click();
  await settings();
  assert.equal(
    await p.evaluate(
      async () => !!(await (await navigator.serviceWorker.ready).pushManager.getSubscription()),
    ),
    false,
  );
  await tap("daily-reminder");
  await p.locator("#daily-alert").waitFor();
  assert(!(await p.locator("#daily-alert").isChecked()));
  assert.equal(await p.locator(".disable-reminder").count(), 0);
  assert.equal(await p.locator(".test-push").count(), 0);
  console.log("PASS Web Push on the selected local minute and opt-out");
} finally {
  await ctx.close();
}
