// Only the Worker talks to vendors. Build each payload from a closed vocabulary;
// never forward request bodies, URLs, credentials, exception messages or player text.
const products = [
  "game_opened",
  "daily_preview",
  "round_started",
  "results_viewed",
  "score_shared",
];
const types = [
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "URIError",
  "AggregateError",
];
const files = [
  "account",
  "api",
  "app",
  "avatars",
  "board",
  "daily",
  "definitions",
  "feel",
  "film",
  "friends",
  "invites",
  "menu",
  "passkeys",
  "picker",
  "play",
  "profile",
  "reminder",
  "results",
  "round",
  "rules",
  "scorecard",
  "stickers",
  "tour",
  "tour-engine",
  "tour-music",
  "ui",
  "worker",
];
// Pages that load the game, collapsed so codes, invites and score ids never leave.
const pages = ["/s/", "/i/", "/tour/"];
const position = (n) => (Number.isInteger(n) && n > 0 && n < 1000000 ? n : undefined);
const projectKey = (env) => env.POSTHOG_PROJECT_TOKEN || env.POSTHOG_API_KEY || env.POSTHOG_KEY;
const environment = (env) => env.ENVIRONMENT || "production";

// Where an event came from: the serving host and any declared Misty Step automation.
export function source(request) {
  const agent = request.headers.get("user-agent") || "";
  return {
    host: new URL(request.url).hostname,
    traffic: /MistyStep-Simulacra/i.test(agent)
      ? "simulacra"
      : /MistyStep-QA/i.test(agent)
        ? "qa"
        : undefined,
  };
}

// Only production on the real domain reports. Local, workers.dev and other
// environments stay silent so dev and preview traffic never pollute vitals.
function live(env, from) {
  if (environment(env) !== "production") return false;
  return !/^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$|\.workers\.dev$/i.test(from?.host || "");
}

export function enabled(env, from) {
  if (!live(env, from)) return { metrics: false, errors: false };
  return { metrics: !!projectKey(env), errors: !!(projectKey(env) || env.SENTRY_DSN) };
}

function send(ctx, vendor, url, body, contentType = "application/json") {
  ctx.waitUntil(
    (async () => {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": contentType },
          body,
          redirect: "manual",
          signal: AbortSignal.timeout(3000),
        });
        if (!res.ok) console.warn(vendor, "returned", res.status);
        await res.body?.cancel();
      } catch {
        console.warn(vendor, "unreachable");
      }
    })(),
  );
}

function capture(env, ctx, event, properties, visit, from) {
  const api_key = projectKey(env);
  if (!api_key || !live(env, from)) return;
  const host = env.POSTHOG_HOST || "https://us.i.posthog.com";
  if (!/^https:\/\/[a-z\d.-]+\/?$/i.test(host) || !URL.canParse(host)) return;
  send(
    ctx,
    "PostHog",
    new URL("/i/v0/e/", host),
    JSON.stringify({
      api_key,
      event,
      distinct_id: visit || "frantic-worker",
      properties: {
        ...properties,
        $host: "frantic.mistystep.io",
        project: "frantic",
        repo: "misty-step/frantic",
        environment: environment(env),
        traffic_source: from?.traffic,
        release: env.RELEASE,
        $process_person_profile: false,
        $geoip_disable: true,
      },
    }),
  );
}

export function metric(env, ctx, event, size, from) {
  capture(env, ctx, event, { runtime: "worker", size }, undefined, from);
}

export function failure(env, ctx, operation, error, browser, from) {
  if (!enabled(env, from).errors) return;
  const type = types.includes(error?.name) ? error.name : "Error";
  const runtime = browser ? "browser" : "worker";
  const value = "Frantic " + runtime + ": " + operation;
  const frame = browser || /worker\.js:(\d+):(\d+)/.exec(error?.stack);
  const filename = browser ? files.find((f) => f + ".js" === browser.file) : frame && "worker";
  const lineno = position(browser ? browser.line : Number(frame?.[1]));
  const colno = position(browser ? browser.column : Number(frame?.[2]));
  const tags = { runtime, operation, repo: "misty-step/frantic" };
  if (from?.traffic) tags.traffic_source = from.traffic;
  const exception = { type, value };
  if (filename && lineno) {
    exception.stacktrace = {
      frames: [{ filename: filename + ".js", lineno, colno, in_app: true }],
    };
  }
  capture(
    env,
    ctx,
    "$exception",
    {
      ...tags,
      $exception_type: type,
      $exception_message: value,
      $exception_list: [exception],
    },
    browser?.visit,
    from,
  );
  if (!env.SENTRY_DSN) return;
  let dsn;
  try {
    dsn = new URL(env.SENTRY_DSN);
  } catch {
    return;
  }
  const path = /^(.*)\/([1-9]\d*)\/?$/.exec(dsn.pathname);
  if (!path || dsn.protocol !== "https:" || !/^[a-z0-9]+$/i.test(dsn.username)) return;
  const url = new URL(dsn.origin);
  url.pathname = path[1] + "/api/" + path[2] + "/envelope/";
  url.searchParams.set("sentry_key", dsn.username);
  const event_id = crypto.randomUUID().replaceAll("-", "");
  const timestamp = new Date().toISOString();
  const body = [
    { event_id, sent_at: timestamp },
    { type: "event" },
    {
      event_id,
      timestamp,
      release: env.RELEASE,
      environment: environment(env),
      platform: "javascript",
      level: "error",
      tags,
      exception: { values: [exception] },
      fingerprint: [runtime, operation, type, filename || "", String(lineno || "")],
    },
  ]
    .map((part) => JSON.stringify(part))
    .join("\n");
  send(ctx, "Sentry", url, body, "application/x-sentry-envelope");
}

export function browserEvent(env, ctx, body, from) {
  if (typeof body?.visit !== "string" || !/^[a-f0-9]{32}$/.test(body.visit)) return false;
  const { event, visit, mode, size } = body;
  if (event === "error" || event === "unhandledrejection") {
    failure(env, ctx, event, { name: body.type }, body, from);
  } else if (products.includes(event)) {
    if (event === "game_opened") {
      // The static page never wakes the Worker, so the opening beacon is the pageview.
      const $pathname = pages.find((page) => body.path?.startsWith?.(page)) || "/";
      capture(
        env,
        ctx,
        "$pageview",
        {
          runtime: "browser",
          $pathname,
          $current_url: "https://frantic.mistystep.io" + $pathname,
        },
        visit,
        from,
      );
    }
    capture(
      env,
      ctx,
      event,
      {
        runtime: "browser",
        mode: ["daily", "solo", "party"].includes(mode) ? mode : undefined,
        size: [4, 5, 6].includes(size) ? size : undefined,
      },
      visit,
      from,
    );
  } else return false;
  return true;
}
