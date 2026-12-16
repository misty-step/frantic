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
    const [, path] = avatar(i).match(/src="([^"]+)"/);
    const image = readFileSync(new URL("../public" + path, import.meta.url));
    assert.equal(image.toString("ascii", 8, 12), "WEBP");
    portraits.add(createHash("sha256").update(image).digest("hex"));
  }
  assert.equal(portraits.size, MAX_SEATS);
  assert.equal(parseSeatIndex(MAX_SEATS).ok, false);
  assert.equal(allocateSeat(seats).error.capacity, MAX_SEATS);
});
