import { test } from "node:test";
import assert from "node:assert/strict";
import { browserEvent, enabled, failure, metric } from "../telemetry.js";

const env = {
  POSTHOG_PROJECT_TOKEN: "project",
  SENTRY_DSN: "https://public@errors.example.org/123",
  RELEASE: "revision",
};
const visit = "ad".repeat(16);
function recorder(t) {
  const calls = [],
    pending = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    calls.push({ url: String(url), ...opts });
    return new Response(null, { status: 204 });
  });
  return { calls, ctx: { waitUntil: (p) => pending.push(p) }, done: () => Promise.all(pending) };
}

test("no credentials, no telemetry; each vendor can run on its own", async (t) => {
  const { calls, ctx, done } = recorder(t);
  assert.deepEqual(enabled({}), { metrics: false, errors: false });
  assert.deepEqual(enabled(env), { metrics: true, errors: true });
  for (const empty of [{}, { SENTRY_DSN: "not a URL" }]) {
    metric(empty, ctx, "room_created");
    failure(empty, ctx, "alarm", Error("secret"));
    browserEvent(empty, ctx, { event: "error", visit });
  }
  assert.equal(calls.length, 0);
  failure({ SENTRY_DSN: env.SENTRY_DSN }, ctx, "alarm", new RangeError("secret"));
  failure({ POSTHOG_API_KEY: "project" }, ctx, "alarm", new TypeError("secret"));
  await done();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://errors.example.org/api/123/envelope/?sentry_key=public");
  assert.equal(JSON.parse(calls[1].body).properties.$exception_type, "TypeError");
  assert(!JSON.stringify(calls).includes("secret"));
});

test("funnel uses a single anonymous visit and only known fields", async (t) => {
  const { calls, ctx, done } = recorder(t);
  for (const event of [
    "game_opened",
    "daily_preview",
    "round_started",
    "results_viewed",
    "score_shared",
  ])
    assert(browserEvent(env, ctx, { event, visit, mode: "daily", size: 5, name: "secret" }));
  assert(!browserEvent(env, ctx, { event: "room_created", visit }));
  assert(!browserEvent(env, ctx, { event: "$identify", visit }));
  assert(!browserEvent(env, ctx, { event: "game_opened", visit: "secret" }));
  metric(env, ctx, "daily_start_accepted", 5);
  await done();
  assert.equal(calls.length, 6);
  for (const [i, call] of calls.entries()) {
    assert.equal(call.url, "https://us.i.posthog.com/i/v0/e/");
    assert.equal(call.redirect, "manual");
    const body = JSON.parse(call.body);
    assert.equal(body.api_key, "project");
    assert.equal(body.properties.size, 5);
    assert.equal(body.properties.runtime, i === 5 ? "worker" : "browser");
    assert.equal(body.distinct_id, i === 5 ? "frantic-worker" : visit);
    assert(!call.body.includes("secret"));
  }
});

test("exceptions preserve a triage location without leaking free text or links", async (t) => {
  const { calls, ctx, done } = recorder(t);
  browserEvent(env, ctx, {
    event: "unhandledrejection",
    visit,
    file: "play.js",
    line: 42,
    column: 7,
    type: "ReferenceError",
    stack: "secret",
    message: "secret",
    url: "/i/secret",
  });
  browserEvent(env, ctx, { event: "error", visit, type: "secret", file: "secret.js", line: 1 });
  failure(env, ctx, "/api/account", new Error("secret"));
  await done();
  assert.equal(calls.length, 6);
  assert(!JSON.stringify(calls).includes("secret"));
  for (let i = 0; i < calls.length; i += 2) {
    const posthog = JSON.parse(calls[i].body);
    assert.equal(posthog.event, "$exception");
    const [header, item, event] = calls[i + 1].body.split("\n").map(JSON.parse);
    assert.equal(item.type, "event");
    assert.equal(header.event_id, event.event_id);
    assert.equal(event.tags.runtime, i === 4 ? "worker" : "browser");
    assert.equal(event.release, env.RELEASE);
    assert.deepEqual(event.exception.values, posthog.properties.$exception_list);
    const error = event.exception.values[0];
    if (i === 0) {
      assert.equal(error.type, "ReferenceError");
      assert.deepEqual(error.stacktrace.frames[0], {
        filename: "play.js",
        lineno: 42,
        colno: 7,
        in_app: true,
      });
    } else assert.equal(error.type, "Error");
  }
});

test("unreachable telemetry never rejects the request or background work", async (t) => {
  const log = t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("secret");
  });
  const pending = [];
  failure(env, { waitUntil: (p) => pending.push(p) }, "room cleanup");
  await Promise.all(pending);
  assert.equal(log.mock.calls.length, 2);
  assert(!JSON.stringify(log.mock.calls.map((c) => c.arguments)).includes("secret"));
});
