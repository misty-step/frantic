import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { MAX_SEATS } from "../public/capacity.js";
import { avatar } from "../public/avatars.js";
import { allocateSeat, parseSeatIndex } from "../vendor/parlor/core.ts";

test("every Parlor seat has its own portrait, including the last seat", () => {
  assert.equal(MAX_SEATS, 24);
  const seats = [];
  const portraits = new Set();
  for (let i = 0; i < MAX_SEATS; i++) {
    assert.equal(parseSeatIndex(i).ok, true);
    assert.equal(allocateSeat(seats).value, i);
    seats.push(i);
    const path = "/cats/" + i + ".webp";
    const image = readFileSync(new URL("../public" + path, import.meta.url));
    assert.equal(image.toString("ascii", 8, 12), "WEBP");
    portraits.add(createHash("sha256").update(image).digest("hex"));
  }
  assert.equal(portraits.size, MAX_SEATS);
  const cells = seats.map((i) => avatar(i).match(/object-position:([0-9.]+)%/)[1]);
  assert.equal(new Set(cells).size, MAX_SEATS);
  assert.equal(cells[0], "0");
  assert.equal(cells.at(-1), "100");
  const [, sprite] = avatar(0).match(/src="([^"]+)"/);
  const strip = readFileSync(new URL("../public" + sprite, import.meta.url));
  assert.equal(
    createHash("sha256").update(strip).digest("hex").slice(0, 10),
    sprite.split("-")[1].split(".")[0],
  );
  assert.ok(strip.length < 160000);
  // Home shows no portrait, so preloading the strip only earns a console warning.
  assert.ok(
    !readFileSync(new URL("../public/index.html", import.meta.url), "utf8").includes(sprite),
  );
  assert.equal(parseSeatIndex(MAX_SEATS).ok, false);
  assert.equal(allocateSeat(seats).error.capacity, MAX_SEATS);
});

test("every Tour bandmate has a distinct persona-matched portrait in the band sprite and poster PNGs", async () => {
  const { BAND_SPRITE, BAND_COUNT, bandAvatar } = await import("../public/avatars.js");
  const seen = new Set();
  for (let i = 0; i < BAND_COUNT; i++) {
    const webp = readFileSync(new URL(`../public/tour-cats/${i}.webp`, import.meta.url));
    assert.equal(webp.toString("ascii", 8, 12), "WEBP");
    seen.add(createHash("sha256").update(webp).digest("hex"));
    const png = readFileSync(new URL(`../public/tickets/tour-${i}.png`, import.meta.url));
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  }
  assert.equal(seen.size, BAND_COUNT);
  const strip = readFileSync(new URL("../public" + BAND_SPRITE, import.meta.url));
  assert.equal(
    createHash("sha256").update(strip).digest("hex").slice(0, 10),
    BAND_SPRITE.split("-").at(-1).split(".")[0],
  );
  assert.ok(strip.length < 180000);
  const cells = Array.from({ length: BAND_COUNT }, (_, i) =>
    bandAvatar(i).match(/object-position:([0-9.]+)%/)[1],
  );
  assert.equal(new Set(cells).size, BAND_COUNT);
  assert.equal(cells[0], "0");
  assert.equal(cells.at(-1), "100");
});
