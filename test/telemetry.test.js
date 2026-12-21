import { test } from "node:test";
import assert from "node:assert/strict";
import { browserEvent, enabled, failure, metric, source } from "../telemetry.js";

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
  assert.equal(calls.length, 7);
  const [pageview, ...funnel] = calls.map((call) => JSON.parse(call.body));
  assert.equal(pageview.event, "$pageview");
  assert.equal(pageview.properties.$pathname, "/");
  assert.equal(pageview.properties.$current_url, "https://frantic.mistystep.io/");
  assert.equal(pageview.distinct_id, visit);
  assert.deepEqual(
    funnel.map((body) => body.event),
    [
      "game_opened",
      "daily_preview",
      "round_started",
      "results_viewed",
      "score_shared",
      "daily_start_accepted",
    ],
  );
  for (const [i, call] of calls.entries()) {
    assert.equal(call.url, "https://us.i.posthog.com/i/v0/e/");
    assert.equal(call.redirect, "manual");
    const body = JSON.parse(call.body);
    assert.equal(body.api_key, "project");
    assert.equal(body.properties.$host, "frantic.mistystep.io");
    assert.equal(body.properties.project, "frantic");
    assert.equal(body.properties.repo, "misty-step/frantic");
    assert.equal(body.properties.environment, "production");
    assert.equal(body.properties.traffic_source, undefined);
    if (i > 0) assert.equal(body.properties.size, 5);
    assert.equal(body.properties.runtime, i === 6 ? "worker" : "browser");
    assert.equal(body.distinct_id, i === 6 ? "frantic-worker" : visit);
    assert(!call.body.includes("secret"));
  }
});

test("pageviews keep only the page kind, never codes, invites or score ids", async (t) => {
  const { calls, ctx, done } = recorder(t);
  const paths = ["/i/SECRET", "/s/secret-score", "/tour/secret", "/secret", 42, undefined];
  for (const path of paths) browserEvent(env, ctx, { event: "game_opened", visit, path });
  await done();
  const pageviews = calls.map((c) => JSON.parse(c.body)).filter((b) => b.event === "$pageview");
  assert.deepEqual(
    pageviews.map((b) => b.properties.$pathname),
    ["/i/", "/s/", "/tour/", "/", "/", "/"],
  );
  assert(!JSON.stringify(calls).toLowerCase().includes("secret"));
});

test("local, workers.dev and non-production traffic sends nothing", async (t) => {
  const { calls, ctx, done } = recorder(t);
  const live = (url, headers = {}) => source(new Request(url, { headers }));
  const silent = [
    [env, live("http://localhost:8787/api/telemetry")],
    [env, live("http://127.0.0.1:8787/api/telemetry")],
    [env, live("http://[::1]:8787/api/telemetry")],
    [env, live("https://frantic.misty.workers.dev/api/telemetry")],
    [{ ...env, ENVIRONMENT: "preview" }, live("https://frantic.mistystep.io/api/telemetry")],
    [{ ...env, ENVIRONMENT: "development" }, undefined],
  ];
  for (const [scope, from] of silent) {
    assert.deepEqual(enabled(scope, from), { metrics: false, errors: false });
    assert(browserEvent(scope, ctx, { event: "game_opened", visit }, from));
    browserEvent(scope, ctx, { event: "error", visit, type: "TypeError" }, from);
    metric(scope, ctx, "room_created", undefined, from);
    failure(scope, ctx, "alarm", new TypeError("x"), undefined, from);
  }
  await done();
  assert.equal(calls.length, 0);
  const production = live("https://frantic.mistystep.io/api/telemetry");
  assert.deepEqual(enabled(env, production), { metrics: true, errors: true });
  assert.deepEqual(enabled({ ...env, ENVIRONMENT: "production" }, production), {
    metrics: true,
    errors: true,
  });
});

test("Misty Step automation is tagged by its declared user agent", async (t) => {
  const { calls, ctx, done } = recorder(t);
  const agents = {
    "Mozilla/5.0 (X11; Linux x86_64) Chrome/140 MistyStep-Simulacra/1.0": "simulacra",
    "MistyStep-QA/2.1 (+https://mistystep.io)": "qa",
    "Mozilla/5.0 (iPhone) Safari/604.1": undefined,
  };
  for (const agent of Object.keys(agents)) {
    const from = source(
      new Request("https://frantic.mistystep.io/api/telemetry", {
        headers: { "User-Agent": agent },
      }),
    );
    browserEvent(env, ctx, { event: "round_started", visit }, from);
    metric(env, ctx, "room_joined", undefined, from);
    failure(env, ctx, "/api/table", new TypeError("x"), undefined, from);
  }
  await done();
  const posthog = calls.filter((c) => c.url.includes("posthog")).map((c) => JSON.parse(c.body));
  const sentry = calls.filter((c) => c.url.includes("envelope"));
  assert.equal(posthog.length, 9);
  assert.equal(sentry.length, 3);
  for (const [i, expected] of Object.values(agents).entries()) {
    for (const body of posthog.slice(i * 3, i * 3 + 3)) {
      assert.equal(body.properties.traffic_source, expected);
      assert.equal(body.properties.$host, "frantic.mistystep.io");
    }
    const event = JSON.parse(sentry[i].body.split("\n")[2]);
    assert.equal(event.tags.traffic_source, expected);
  }
});

test("Sentry envelopes follow the DSN and the envelope wire format", async (t) => {
  const { calls, ctx, done } = recorder(t);
  const dsn = { SENTRY_DSN: "https://abc123@o42.ingest.us.sentry.io/4507", RELEASE: "sha" };
  failure(dsn, ctx, "room cleanup", new RangeError("secret"));
  failure({ SENTRY_DSN: "https://abc@self.example/sentry/9" }, ctx, "alarm");
  for (const bad of [
    "http://abc@o42.ingest.us.sentry.io/1",
    "https://o42.ingest.us.sentry.io/1",
    "https://abc@o42.ingest.us.sentry.io/",
    "https://a-b@o42.ingest.us.sentry.io/1",
  ])
    failure({ SENTRY_DSN: bad }, ctx, "alarm");
  await done();
  assert.equal(calls.length, 2);
  const [call, selfHosted] = calls;
  assert.equal(call.url, "https://o42.ingest.us.sentry.io/api/4507/envelope/?sentry_key=abc123");
  assert.equal(selfHosted.url, "https://self.example/sentry/api/9/envelope/?sentry_key=abc");
  assert.equal(call.method, "POST");
  assert.equal(call.headers["Content-Type"], "application/x-sentry-envelope");
  const lines = call.body.split("\n");
  assert.equal(lines.length, 3);
  const [header, item, event] = lines.map((line) => JSON.parse(line));
  assert.match(header.event_id, /^[a-f0-9]{32}$/);
  assert.equal(header.event_id, event.event_id);
  assert(!Number.isNaN(Date.parse(header.sent_at)));
  assert.deepEqual(item, { type: "event" });
  assert.equal(event.timestamp, header.sent_at);
  assert.equal(event.release, "sha");
  assert.equal(event.environment, "production");
  assert.equal(event.platform, "javascript");
  assert.equal(event.level, "error");
  assert.deepEqual(event.tags, {
    runtime: "worker",
    operation: "room cleanup",
    repo: "misty-step/frantic",
  });
  assert.equal(event.exception.values[0].type, "RangeError");
  assert.equal(event.exception.values[0].value, "Frantic worker: room cleanup");
  assert(!call.body.includes("secret"));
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
