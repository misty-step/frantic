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
  await p.locator("#daily-alert").check();
  await p.locator("#notify-at").waitFor();
  await shot("reminder");
  const time = await p.evaluate(() => new Date(Date.now() + 125000).toTimeString().slice(0, 5));
  await p.locator("#notify-at").fill(time);
  await p.locator(".reminder-controls .primary").click();
  await Promise.race([settings(), p.locator(".reminder-controls .error:not(:empty)").waitFor()]);
  if (await p.locator(".reminder-controls .error:not(:empty)").count())
    throw new Error(await p.locator(".error").innerText());
  console.log("Saved daily reminder", time, new Date().toISOString());
  await tap("daily-reminder");
  await p.locator("#notify-at").waitFor();
  assert.equal(await p.locator("#notify-at").inputValue(), time);
  await shot("enabled");
  let notification;
  for (let i = 0; i < 167 && !notification; i++) {
    await p.waitForTimeout(1000);
    notification = await p.evaluate(async () => {
      const r = await navigator.serviceWorker.ready;
      const [n] = await r.getNotifications();
      return n && [n.title, n.body, n.tag];
    });
  }
  assert(notification, "Expected a browser notification");
  console.log("Received", notification, new Date().toISOString());
  assert.equal(notification[2], "frantic-daily");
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
  console.log("PASS Web Push on the selected local minute and opt-out");
} finally {
  await ctx.close();
}
