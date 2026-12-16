// Exercise the cold path on the same simulated 4 Mbps phone link for every run.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
try {
  for (let trial = 1; trial <= 3; trial++) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const session = await p.context().newCDPSession(p);
    await session.send("Network.enable");
    await session.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 120,
      downloadThroughput: 500000,
      uploadThroughput: 250000,
    });
    await p.goto(process.argv[2] || "http://127.0.0.1:8787", { waitUntil: "networkidle" });
    const stats = await p.evaluate(async () => {
      const t = performance.now();
      document.querySelector("[data-action=host]").click();
      const trigger = document.querySelector("#portrait button");
      trigger.click();
      const imgs = Array.from(document.querySelectorAll("#cats img"));
      await Promise.all(imgs.map((img) => img.decode()));
      const elapsed = Math.round(performance.now() - t);
      const files = performance
        .getEntriesByType("resource")
        .filter((r) => new URL(r.name).pathname.startsWith("/cats/"));
      return {
        elapsed,
        count: imgs.length,
        requests: files.length,
        bytes: files.reduce((sum, r) => sum + r.encodedBodySize, 0),
      };
    });
    console.log(trial, stats);
    assert.equal(stats.count, 24);
    await p.close();
  }
} finally {
  await browser.close();
}
