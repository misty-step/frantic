import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const read = (path) => readFileSync(new URL("../public" + path, import.meta.url));

test("the cover and versioned display font reuse the early downloads", () => {
  const page = read("/index.html").toString();
  const cover = read("/menu.js").toString().match(/<img src="([^"]+)"[^>]+fetchpriority="high"/)[1];
  assert(page.includes('rel="preload" href="' + cover + '" as="image"'));
  const font = page.match(/href="(\/fonts\/barlow-([0-9a-f]+)\.woff2)"/);
  assert(font);
  const bytes = read(font[1]);
  assert.equal(bytes.toString("ascii", 0, 4), "wOF2");
  assert.equal(font[2], createHash("sha256").update(bytes).digest("hex").slice(0, 12));
  assert(read("/style.css").toString().includes("url(" + font[1] + ")"));
});
