// Scout a finishable tour, then repeat the entire itinerary in Chrome via real board gestures.
import { chromium } from "playwright";
import { writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { run, letters, play, preview, buy, next, shake } from "../public/tour-engine.js";
import { solve, common } from "../public/rules.js";
const base = process.argv[2] || "http://localhost:8792";
assert.equal(new URL(base).hostname, "localhost");
const out = process.env.FRANTIC_EVIDENCE || "../encore";
await mkdir(out, { recursive: true });
function scout(seed) {
  const s = run(seed),
    plan = [];
  while (s.city <= 9) {
    if (s.phase === "over") return;
    if (s.phase !== "play") {
      if (s.phase === "milestone") {
        plan.push({ event: "milestone", city: s.city });
        next(s);
      }
      const order = [9, 1, 3, 11, 4, 6, 7, 0, 10, 5, 8, 2];
      const items = [0, 1].sort(
        (a, b) => order.indexOf(s.shop.items[a].id) - order.indexOf(s.shop.items[b].id),
      );
      for (const j of items)
        if (order.indexOf(s.shop.items[j].id) < 7 && buy(s, j)) plan.push({ event: "buy", j });
      for (const j of [2, 3])
        if (s.shop.items[j].id > 3 && buy(s, j)) plan.push({ event: "buy", j });
      plan.push({ event: "next" });
      next(s);
      continue;
    }
    const options = [...solve(letters(s))]
      .filter(([w]) => common(w) && !s.words.includes(w))
      .map(([word, path]) => ({ word, path, points: preview(s, path)?.total || 0 }))
      .sort((a, b) => b.points - a.points);
    if (
      s.shakes &&
      (!options.length || options[0].points < (s.goal - s.score) / (5 - s.words.length))
    ) {
      if (!shake(s)) return;
      plan.push({ event: "shake" });
      continue;
    }
    if (!options[0]?.points) return;
    const best = options[0];
    plan.push({ event: "word", city: s.city, gig: s.gig, ...best });
    play(s, best.path);
  }
  return plan;
}
let plan, seed;
for (const option of [
  "M8TDFV",
  "FRANTC",
  "MEWMEW",
  "BAND23",
  "GAT2TT",
  "CATCAT",
  "JCDR2J",
  "3R6B9S",
  "B4NDS2",
]) {
  if ((plan = scout(option))) {
    seed = option;
    break;
  }
}
assert(plan);
console.log("Playing", seed, plan.length, "actions");
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const viewport = { width: 390, height: 844 };
const ctx = await browser.newContext({
  viewport,
  isMobile: true,
  hasTouch: true,
  recordVideo: process.env.FRANTIC_VIDEO ? { dir: out, size: viewport } : undefined,
});
const p = await ctx.newPage();
const errors = [];
p.setDefaultTimeout(10000);
p.on("pageerror", (e) => errors.push(e.message));
p.on("response", (r) => {
  if (r.status() >= 400) errors.push([r.status(), r.url()]);
});
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
if (process.env.FRANTIC_VIDEO)
  await p.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      createGain() {
        const gain = super.createGain();
        if (!window.captured) {
          window.captured = true;
          const dest = this.createMediaStreamDestination();
          gain.connect(dest);
          window.mix = [];
          const rec = (window.rec = new MediaRecorder(dest.stream));
          rec.ondataavailable = (e) => window.mix.push(e.data);
          rec.start();
        }
        return gain;
      }
    };
  });
async function click(id, i = 0) {
  await p
    .locator('[data-action="tour-' + id + '"]:visible')
    .nth(i)
    .click();
}
async function shot(name) {
  await p.waitForTimeout(330);
  await p.screenshot({ path: out + "/" + name + ".png" });
}
try {
  await p.goto(base + "/?tour=" + seed, { waitUntil: "networkidle" });
  await click("new");
  await p.locator(".gig-board").waitFor();
  await click("speed");
  await click("speed");
  for (const x of plan) {
    if (x.city === 10) break;
    if (x.event === "word") {
      const pts = await p.locator(".gig-board:not(.old-stage) button").evaluateAll((cells) =>
        cells.map((b) => {
          const r = b.getBoundingClientRect();
          return [r.left + r.width / 2, r.top + r.height / 2];
        }),
      );
      if (x.gig === 3) {
        await p.locator(".gig-boss.live > svg").waitFor();
        await shot("boss" + x.city);
      }
      await p.mouse.move(...pts[x.path[0]]);
      await p.mouse.down();
      for (const i of x.path.slice(1)) await p.mouse.move(...pts[i]);
      await p.mouse.up();
      await p.locator(".console.scoring").waitFor({ state: "detached" });
      const state = await p.evaluate(() => JSON.parse(localStorage.getItem("frantic.tour.active")));
      console.log(x.city, x.gig, x.word, x.points, state?.phase);
      assert.equal(state?.last, x.word);
      assert.equal(state?.lastScore, x.points);
    } else if (x.event === "shake") {
      await click("pin");
      await click("shake");
    } else if (x.event === "buy") {
      await click("offer", x.j);
      await click("buy");
    } else {
      if (x.event === "milestone") {
        await p.locator(".tour-poster").evaluate((img) => img.decode());
        await shot("after" + x.city);
      }
      await click("next");
    }
  }
  await shot("encore");
  await click("menu");
  await click("end");
  await click("bow");
  await p.locator(".tour-poster").evaluate((img) => img.decode());
  await shot("done");
  if (process.env.FRANTIC_VIDEO) {
    const audio = await p.evaluate(async () => {
      const ended = new Promise((resolve) => (rec.onstop = resolve));
      rec.stop();
      await ended;
      const reader = new FileReader();
      const data = new Promise((resolve) => (reader.onload = () => resolve(reader.result)));
      reader.readAsDataURL(new Blob(mix));
      return data;
    });
    await writeFile(out + "/audio.webm", Buffer.from(audio.split(",")[1], "base64"));
  }
  assert.deepEqual(errors, []);
  console.log("PASS eight cities and Encore");
} catch (e) {
  console.log(errors);
  await shot("error");
  throw e;
} finally {
  await ctx.close();
  await browser.close();
}
