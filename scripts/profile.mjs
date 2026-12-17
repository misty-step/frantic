// Guest upgrade, two competing public identities and one share. Local only.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
const base = process.argv[2] || "http://localhost:8787";
assert.equal(new URL(base).hostname, "localhost");
const out = process.env.FRANTIC_EVIDENCE || "test-results/profile";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
const errors = [];
const tap = (p, id) => p.locator(`[data-action="${id}"]:visible`).first().tap();
const shot = async (p, name) => {
  await p.waitForTimeout(500);
  await p.screenshot({ path: out + "/" + name + ".png" });
};
const handle = "paw_" + crypto.randomUUID().slice(0, 6);
async function device(dark = false) {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    colorScheme: dark ? "dark" : "light",
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(10000);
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
  await tap(p, "daily-edit");
  return p;
}
try {
  const a = await device();
  await shot(a, "editor");
  const choose = async (part, i) => {
    await a.locator("[data-part='" + part + "']").tap();
    await a.locator("[data-pick='" + i + "']").tap();
  };
  await a.getByRole("button", { name: "Randomize cat" }).tap();
  await a.getByRole("button", { name: "Undo cat changes" }).tap();
  await a.locator("[name=nickname]").fill("Nova");
  await a.locator("[name=handle]").fill(handle.toUpperCase());
  const top = async () => (await a.locator(".parts").boundingBox()).y;
  const y = await top();
  await choose(0, 1);
  await choose(1, 2);
  await choose(2, 1);
  await choose(4, 5);
  await choose(3, 1);
  await shot(a, "cat");
  assert(Math.abs((await top()) - y) < 2);
  await a.locator("#costume button[type=submit]").tap();
  await a.locator(".profile").waitFor();
  assert.equal(await a.locator(".profile strong").innerText(), "Nova");
  assert.equal(await a.locator(".profile small").innerText(), "@" + handle);
  await shot(a, "saved");
  await a.reload();
  await tap(a, "daily");
  await a.locator(".edit-public").waitFor();
  await shot(a, "daily");
  assert((await a.locator(".edit-public").innerText()).includes(handle));
  await tap(a, "daily-start");
  await a.locator(".live .tile").first().waitFor();
  const racer = await a.locator(".meter svg.avatar").boundingBox(),
    meter = await a.locator(".meter i").boundingBox();
  assert(Math.abs(racer.y + racer.height / 2 - meter.y - meter.height / 2) < 1);
  assert(Math.abs(racer.x + racer.width / 2 - meter.x - meter.width) < 5);
  await tap(a, "finish");
  await tap(a, "end");
  await tap(a, "daily-share");
  await a.locator("#download:visible").waitFor();
  await shot(a, "share");
  const url = await a.locator("#card img").getAttribute("src");
  const html = await (await a.request.get(url.slice(0, -4))).text();
  assert(!html.includes(handle) && !html.includes("Nova"));
  await tap(a, "close");
  await tap(a, "daily-leaders");
  await a.locator(".my-rank").waitFor();
  await shot(a, "leaderboard");
  assert(
    await a
      .locator(".standings .avatar")
      .evaluateAll((avatars) => avatars.every((el) => el.clientWidth === el.clientHeight)),
  );
  assert((await a.locator(".my-rank").innerText()).includes("@" + handle));
  const b = await device(true);
  await b.locator("[name=handle]").fill(handle);
  await b.locator("#costume button[type=submit]").tap();
  await b.locator(".error").waitFor();
  assert.match(await b.locator(".error").innerText(), /taken/);
  await shot(b, "taken");
  await b.locator("[name=handle]").fill(handle + "_2");
  await b.locator("[name=nickname]").fill("Nova");
  await b.locator("#costume button[type=submit]").tap();
  await b.locator(".profile").waitFor();
  await b.locator("dialog [data-action=daily]").tap();
  await tap(b, "daily-leaders");
  assert((await b.locator(".standings").innerText()).includes("@" + handle));
  await b.locator("dialog [data-action=games]").tap();
  await tap(b, "daily-edit");
  await b.locator(".remove-profile").tap();
  await b.locator(".remove-profile").tap();
  await b.locator(".profile").waitFor();
  assert.notEqual(await b.locator(".profile strong").innerText(), "Nova");
  assert.deepEqual(errors, []);
  console.log("PASS dress, claim, reload, score, private share, leaderboard, collision, reset");
} finally {
  await browser.close();
}
