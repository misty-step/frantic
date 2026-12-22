import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { legalResponse, notFoundResponse } from "../legal.js";

test("root LICENSE publishes Frantic under the MIT License for Misty Step", () => {
  const text = readFileSync(new URL("../LICENSE", import.meta.url), "utf8");
  assert.match(text, /MIT License/);
  assert.match(text, /Copyright \(c\) 2026 Misty Step/);
  assert.match(text, /Permission is hereby granted, free of charge/);
});

test("/privacy and /terms serve plain-English HTML with Tennessee law, contact, themes, and redirects", async () => {
  for (const route of ["/privacy", "/terms"]) {
    const res = legalResponse(new Request("https://frantic.mistystep.io" + route));
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /^text\/html/);
    assert.ok(res.headers.get("content-security-policy"));
    const html = await res.text();
    assert.match(html, /Misty Step/);
    assert.match(html, /hello@mistystep\.io/);
    assert.match(html, /theme-init\.js/);
    assert.match(html, /legal\.css/);
    assert.match(html, /id="theme-cycle"/);

    const slash = legalResponse(new Request("https://frantic.mistystep.io" + route + "/"));
    assert.equal(slash.status, 308);
    assert.equal(slash.headers.get("location"), "https://frantic.mistystep.io" + route);

    const bad = legalResponse(new Request("https://frantic.mistystep.io" + route, { method: "POST" }));
    assert.equal(bad.status, 405);
  }

  const privacy = await legalResponse(new Request("https://frantic.mistystep.io/privacy")).text();
  assert.match(privacy, /passkey/i);
  assert.match(privacy, /Daily reminders/i);
  assert.match(privacy, /PostHog|Sentry/);
  assert.match(privacy, /no online service can promise absolute security/i);

  const terms = await legalResponse(new Request("https://frantic.mistystep.io/terms")).text();
  assert.match(terms, /Tennessee/);
  assert.match(terms, /MIT License/);
});

test("a dead address answers with a real 404 page that leads home", async () => {
  const res = notFoundResponse(new Request("https://frantic.mistystep.io/nope"));
  assert.equal(res.status, 404);
  assert.match(res.headers.get("content-type"), /^text\/html/);
  const html = await res.text();
  assert.match(html, /theme-init\.js/);
  assert.match(html, /href="\/">Go home/);
});
