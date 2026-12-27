// Exercise both home shortcuts. Only local previews create a disposable passkey.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const origin = process.argv[2] || "http://localhost:8787";
const local = ["localhost", "127.0.0.1"].includes(new URL(origin).hostname);
const out = process.env.FRANTIC_EVIDENCE || "test-results/navigation";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
const errors = [];
try {
  for (const mobile of [true, false]) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1366, height: 860 };
    const format = mobile ? "phone" : "desktop";
    const page = await browser.newPage({
      userAgent: "Mozilla/5.0 Chrome/" + browser.version() + " MistyStep-QA/1.0",
      viewport,
      isMobile: mobile,
      hasTouch: mobile,
      colorScheme: mobile ? "light" : "dark",
      recordVideo: process.env.FRANTIC_VIDEO ? { dir: out, size: viewport } : undefined,
    });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => errors.push(error.message));
    const dialog = page.getByRole("dialog");
    const action = (id) => dialog.locator('[data-action="' + id + '"]');
    const go = (id) => action(id).click();
    const back = () => dialog.getByRole("button", { name: "Back", exact: true }).click();
    const shot = async (name) => {
      await page.waitForTimeout(420);
      assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), name);
      await page.screenshot({ path: out + "/" + format + "-" + name + ".png" });
    };
    await page.goto(origin, { waitUntil: "networkidle" });
    // Hover right at the lower edge: the cutout must not move its own hit target.
    const cover = page.locator(".cover");
    const cat = cover.locator("img");
    const rest = await cat.boundingBox();
    await page.mouse.move(rest.x + rest.width / 2, rest.y + rest.height - 1);
    await cat.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const raised = await cat.boundingBox();
    assert.deepEqual(await cover.boundingBox(), rest);
    assert.equal(raised.width, rest.width);
    if (mobile) assert.deepEqual(raised, rest);
    else {
      assert(rest.y > raised.y && rest.y - raised.y <= 4);
      await page.emulateMedia({ reducedMotion: "reduce" });
      assert.deepEqual(await cat.boundingBox(), rest);
      await page.mouse.move(0, 0);
      await page.emulateMedia({ reducedMotion: "no-preference" });
    }
    await page.getByRole("button", { name: "My games" }).click();
    await dialog.locator(".guest-label").waitFor();
    await shot("games");
    const titleY = (await action("prefs").boundingBox()).y;
    await go("prefs");
    await shot("settings");
    assert.equal(Math.round((await action("games").boundingBox()).y), Math.round(titleY));
    await go("daily-key");
    await action("daily-register").waitFor();
    await back();
    await go("games");
    await dialog.locator(".guest-label").waitFor();
    await go("close");

    // Settings must remain usable without loading any account data.
    await page.context().setOffline(true);
    await page.getByRole("button", { name: "Settings" }).click();
    await dialog.getByRole("button", { name: "Dark" }).click();
    assert(await page.locator("html").evaluate((el) => el.classList.contains("night")));
    await dialog.locator("[name=sound]").uncheck();
    await dialog.locator("[name=haptic]").uncheck();
    await dialog.getByRole("button", { name: "Done" }).click();
    if (!mobile)
      assert.equal(await page.evaluate(() => document.activeElement.dataset.action), "prefs");
    await page.getByRole("button", { name: "Enable sound" }).waitFor();
    await page.context().setOffline(false);
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Settings" }).click();
    assert.equal(await dialog.locator("[name=sound]").isChecked(), false);
    assert.equal(await dialog.locator("[name=haptic]").isChecked(), false);
    assert.equal(
      await dialog.getByRole("button", { name: "Dark" }).getAttribute("aria-pressed"),
      "true",
    );
    await dialog.getByRole("button", { name: "System" }).click();

    if (local) {
      const cdp = await page.context().newCDPSession(page);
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
      await go("daily-key");
      await go("daily-register");
      await action("daily-edit").waitFor();
      await go("daily-edit");
      await dialog.locator("#costume").waitFor();
      await back();
      await go("daily-edit");
      await dialog.getByLabel("Display name").fill("Cleo");
      await dialog.getByLabel("Handle").fill("cleo_" + crypto.randomUUID().slice(0, 5));
      await dialog.getByRole("button", { name: "Save profile" }).click();
      await action("daily-reminder").waitFor();
      await page.locator("#notice.shown").waitFor({ state: "hidden" });
      await shot("member-settings");
      await go("daily-reminder");
      await dialog.locator("#daily-alert").waitFor();
      await shot("notifications");
      await back();
      await go("daily-key");
      await action("daily-logout").waitFor();
      await shot("account");
      await back();
      await go("games");
      await dialog.getByText("Cleo", { exact: true }).waitFor();
      await shot("member-games");
      await go("daily-friends");
      await dialog.locator("#find-handle").waitFor();
      assert(await action("close").evaluate((el) => el === document.activeElement));
      await go("daily-reminder");
      await dialog.locator("#score-alert").waitFor();
      await back();
      await dialog.locator("#find-handle").waitFor();
      assert(await action("close").evaluate((el) => el === document.activeElement));
      await go("games");
      await action("daily-friends").waitFor();
      await go("prefs");
      if (mobile) {
        await page.setViewportSize({ width: 320, height: 568 });
        await shot("small");
        await page.setViewportSize(viewport);
      }
    }
    // Changing view while history loads must not steal the player back.
    let resume;
    const gate = new Promise((resolve) => (resume = resolve));
    await page.route("**/api/account", async (route) => {
      if (route.request().postDataJSON().type === "history") await gate;
      await route.continue();
    });
    const received = page.waitForResponse(
      (r) => r.url().endsWith("/api/account") && r.request().postDataJSON().type === "history",
    );
    await go("games");
    await dialog.locator(".loading-sheet").waitFor();
    await go("prefs");
    resume();
    await received;
    await page.waitForTimeout(250);
    assert.equal(
      await dialog
        .locator("#mt")
        .innerText()
        .then((s) => s.toLowerCase()),
      "settings",
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.close();
    console.log(
      "PASS",
      format,
      local ? "guest and member" : "guest",
      "navigation, back, offline settings and late history",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
