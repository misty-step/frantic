// Pure Cloudflare Worker HTTP router (zero cloudflare:workers import so Node tests
// and headless CLI scripts can exercise the exact production HTTP contract directly).
import { filmResponse, releaseResponse } from "./releases.js";
import { legalResponse, notFoundResponse } from "./legal.js";
import { parseRoomCode, roomCodeFromBytes } from "./vendor/parlor/core.ts";
import { expired } from "./identity.js";
import { authResponse, readSession, sessionToken, signOutSession } from "./auth.js";
import { browserEvent, enabled, failure, metric, source } from "./telemetry.js";
import { RuleError } from "./public/round.js";
import { dailyVersion, replayDaily } from "./daily-replay.js";
import { replaySolo } from "./solo-engine.js";
import { verifyTourWithHash } from "./tour-session.js";
import { catalog } from "./catalog.js";
import { openapiResponse } from "./openapi.js";
import { llmsResponse } from "./llms.js";

const guestKey = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const memberKey = /^member\.([a-zA-Z0-9_-]{16,96})$/;
const hex32 = /^[a-f0-9]{32}$/;

const reply = (data, status = 200, extraHeaders = {}) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...extraHeaders },
  });

function allowedOrigin(request, url) {
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== url.origin) return false;
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin" && fetchSite !== "none") return false;
  return true;
}

function isJsonContentType(request) {
  return request.headers.get("content-type")?.split(";")[0].trim() === "application/json";
}

function extractKey(request, body) {
  if (typeof body?.key === "string" && body.key) return body.key;
  const headerKey = request.headers.get("x-frantic-key")?.trim();
  if (headerKey) return headerKey;
  const auth = request.headers.get("authorization") || "";
  const bearer = /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (bearer) return bearer[1].trim();
  return "";
}

async function readJsonBody(body, limit = 2048, { allowEmpty = false } = {}) {
  const reader = body?.getReader();
  if (!reader) return allowEmpty ? {} : null;
  const bytes = new Uint8Array(limit);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > bytes.length) {
        await reader.cancel();
        return null;
      }
      bytes.set(value, size);
      size += value.length;
    }
    if (size === 0) return allowEmpty ? {} : null;
    const parsed = JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function digest(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
}

// Static assets can return the entire MP4 even for Safari's initial two-byte probe.
async function trailer(request, assets) {
  const file = await assets.fetch(request);
  if (file.status !== 200 || file.headers.get("Content-Type") !== "video/mp4") return file;
  const headers = new Headers(file.headers);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") || "");
  if (request.method !== "GET" || !range || (!range[1] && !range[2])) {
    return new Response(file.body, { headers });
  }
  const length = Number(headers.get("Content-Length"));
  const stream = length && range[1] === "0" && !range[2];
  const data = stream ? null : await file.arrayBuffer();
  const size = data?.byteLength ?? length;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
  }
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  const body = data ? new Uint8Array(data, start, end - start + 1) : file.body;
  return new Response(body, { status: 206, headers });
}

async function resolveProof(request, env, key, { linking = false, allowImplicitSession = false } = {}) {
  let handle = memberKey.exec(key)?.[1];
  let account = null;
  if (!handle && !guestKey.test(key)) {
    if (allowImplicitSession && !key) {
      account = await readSession(request, env);
      if (account) handle = account.userId;
    }
    if (!handle) return { error: "Start a new session.", status: 400 };
  }
  if (!account && (handle || linking)) account = await readSession(request, env);
  const token = sessionToken(request);
  const proof = {
    session: token ? await digest("session:" + token) : "",
    guest: handle ? "" : await digest("account:" + key),
    handle,
    userId: account?.userId,
  };
  return { proof, account, handle };
}

function withCookies(response, account) {
  for (const value of account?.cookies ?? []) response.headers.append("Set-Cookie", value);
  return response;
}

async function accountCall(request, env, ctx, cmd, key) {
  const linking = cmd.type === "link";
  const signingOut = cmd.type === "signout";
  const resolved = await resolveProof(request, env, key, {
    linking,
    allowImplicitSession: signingOut,
  });
  if (resolved.error) return reply({ error: resolved.error }, resolved.status);
  const { proof, account, handle } = resolved;
  delete cmd.key;
  const db = env.LEDGER.getByName("frantic");
  const answer = (result, status) => withCookies(reply(result, status), account);
  if (linking) {
    if (!account) return answer({ error: expired }, 401);
    const who = await db.link(account.userId, proof.guest);
    return answer({ room: { handle: account.userId, email: account.email, who } }, 200);
  }
  if (signingOut) {
    const out = await db.signOut(proof.session, handle, cmd.device);
    const cleared = await signOutSession(request, env);
    const res = reply({ room: out }, 200);
    for (const value of cleared) res.headers.append("Set-Cookie", value);
    return res;
  }
  const result = await db.request(proof, cmd);
  if (!result.error && cmd.type === "start")
    metric(env, ctx, "daily_start_accepted", result.room.settings.size, source(request));
  if (!result.error && cmd.type === "share")
    metric(env, ctx, "score_link_requested", undefined, source(request));
  return answer(result, result.error === expired ? 401 : result.error ? 409 : 200);
}

async function handleTickets(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD")
    return reply({ error: "Method not allowed." }, 405, { Allow: "GET, HEAD" });
  const match = /^\/api\/tickets\/(daily|tour)\/([^/]+)$/.exec(url.pathname);
  if (!match) return reply({ error: "Not found." }, 404);
  const [, kind, id] = match;
  if (!hex32.test(id)) return reply({ error: "Invalid ticket ID." }, 400);
  const ledger = env.LEDGER.getByName("frantic");
  const card = kind === "daily" ? await ledger.card(id) : await ledger.tourCard(id);
  if (!card) return reply({ error: "Ticket not found." }, 404);
  const prefix = kind === "daily" ? "/s/" : "/tour/";
  return Response.json(
    {
      id,
      kind,
      card,
      url: `${url.origin}${prefix}${id}`,
      imageUrl: `${url.origin}${prefix}${id}.png`,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}

async function handleReplay(request, env, url, callerKey) {
  if (request.method !== "POST" || !allowedOrigin(request, url) || !isJsonContentType(request)) {
    return reply({ error: "Invalid request." }, 400);
  }
  if (!(await env.PREVIEWS.limit({ key: "replay:" + callerKey })).success) {
    return reply({ error: "Too many requests. Try again shortly." }, 429);
  }
  const body = await readJsonBody(request.body, 65536);
  if (!body) return reply({ error: "Invalid request." }, 400);
  try {
    if (url.pathname === "/api/replay/daily") {
      const version = body.rulesetVersion ?? dailyVersion;
      if (!Array.isArray(body.inputs)) return reply({ error: "Provide an array of inputs." }, 400);
      const result = replayDaily(body.seed, body.inputs, version);
      return reply({
        valid: true,
        seed: body.seed,
        rulesetVersion: version,
        ...result,
      });
    }
    if (url.pathname === "/api/replay/tour") {
      const verified = await verifyTourWithHash(body.seed, body.log);
      if (!verified) return reply({ valid: false, error: "Could not verify this tour." }, 400);
      return reply(verified);
    }
    if (url.pathname === "/api/replay/solo") {
      if (!Array.isArray(body.inputs)) return reply({ error: "Provide an array of inputs." }, 400);
      const result = replaySolo(body.seed, body.settings ?? {}, body.inputs);
      return reply({ valid: true, ...result });
    }
    return reply({ error: "Not found." }, 404);
  } catch (error) {
    if (error instanceof RuleError) return reply({ valid: false, error: error.message }, 409);
    throw error;
  }
}

function sessionStatus(result, okStatus, notFoundMessage) {
  if (!result.error) return okStatus;
  if (result.error === expired) return 401;
  if (result.error === notFoundMessage) return 404;
  return 409;
}

async function handleSolo(request, env, url, callerKey) {
  if (!(await env.TRAFFIC.limit({ key: callerKey })).success) {
    return reply({ error: "Too many requests. Try again shortly." }, 429);
  }
  const rest = url.pathname.slice("/api/solo/runs".length);
  const method = request.method;
  const isPost = method === "POST";
  if (!isPost && method !== "GET") {
    return reply({ error: "Method not allowed." }, 405, { Allow: "GET, POST" });
  }
  if (isPost && !allowedOrigin(request, url)) return reply({ error: "Invalid request." }, 400);

  let cmd;
  let okStatus = 200;
  let body = {};

  if (rest === "" || rest === "/") {
    if (method === "GET") {
      if (!(await env.PREVIEWS.limit({ key: callerKey })).success)
        return reply({ error: "Please wait a moment." }, 429);
      const limit = Number(url.searchParams.get("limit")) || 20;
      cmd = { type: "list", limit };
    } else {
      if (!(await env.PREVIEWS.limit({ key: callerKey })).success)
        return reply({ error: "Please wait a moment." }, 429);
      const hasBody = request.headers.get("content-type") !== null;
      if (hasBody && !isJsonContentType(request)) return reply({ error: "Invalid request." }, 400);
      body = await readJsonBody(request.body, 4096, { allowEmpty: true });
      if (!body) return reply({ error: "Invalid request." }, 400);
      cmd = {
        type: "create",
        settings: body.settings,
        seed: body.seed,
        countdownMs: body.countdownMs,
      };
      okStatus = 201;
    }
  } else {
    const match = /^\/([^/]+)(?:\/(words|finish))?$/.exec(rest);
    if (!match) return reply({ error: "Not found." }, 404);
    const [, token, sub] = match;
    if (!sub) {
      if (method !== "GET") return reply({ error: "Method not allowed." }, 405, { Allow: "GET" });
      cmd = { type: "get", token };
    } else if (sub === "words") {
      if (method !== "POST" || !isJsonContentType(request))
        return reply({ error: "Invalid request." }, 400);
      body = await readJsonBody(request.body, 2048);
      if (!body) return reply({ error: "Invalid request." }, 400);
      cmd = { type: "word", token, path: body.path, quaked: body.quaked };
    } else {
      if (method !== "POST") return reply({ error: "Method not allowed." }, 405, { Allow: "POST" });
      const hasBody = request.headers.get("content-type") !== null;
      if (hasBody && !isJsonContentType(request)) return reply({ error: "Invalid request." }, 400);
      body = await readJsonBody(request.body, 2048, { allowEmpty: true });
      if (!body) return reply({ error: "Invalid request." }, 400);
      cmd = { type: "finish", token };
    }
  }

  const key = extractKey(request, body);
  const resolved = await resolveProof(request, env, key, { allowImplicitSession: true });
  if (resolved.error) return reply({ error: resolved.error }, resolved.status);
  const result = await env.LEDGER.getByName("frantic").solo(resolved.proof, cmd);
  const status = sessionStatus(result, okStatus, "Solo run not found.");
  return withCookies(reply(result, status), resolved.account);
}

async function handleTour(request, env, url, callerKey) {
  if (!(await env.TRAFFIC.limit({ key: callerKey })).success) {
    return reply({ error: "Too many requests. Try again shortly." }, 429);
  }
  const rest = url.pathname.slice("/api/tour/runs".length);
  const method = request.method;
  const isPost = method === "POST";
  if (!isPost && method !== "GET") {
    return reply({ error: "Method not allowed." }, 405, { Allow: "GET, POST" });
  }
  if (isPost && !allowedOrigin(request, url)) return reply({ error: "Invalid request." }, 400);

  let cmd;
  let okStatus = 200;
  let body = {};

  if (rest === "" || rest === "/") {
    if (method === "GET") {
      if (!(await env.PREVIEWS.limit({ key: callerKey })).success)
        return reply({ error: "Please wait a moment." }, 429);
      const limit = Number(url.searchParams.get("limit")) || 20;
      cmd = { type: "list", limit };
    } else {
      if (!(await env.PREVIEWS.limit({ key: callerKey })).success)
        return reply({ error: "Please wait a moment." }, 429);
      const hasBody = request.headers.get("content-type") !== null;
      if (hasBody && !isJsonContentType(request)) return reply({ error: "Invalid request." }, 400);
      body = await readJsonBody(request.body, 4096, { allowEmpty: true });
      if (!body) return reply({ error: "Invalid request." }, 400);
      cmd = {
        type: "create",
        seed: body.seed,
        size: body.size,
        remix: body.remix,
        includeLog: body.includeLog,
      };
      okStatus = 201;
    }
  } else {
    const match = /^\/([^/]+)(?:\/(preview|actions|finish))?$/.exec(rest);
    if (!match) return reply({ error: "Not found." }, 404);
    const [, token, sub] = match;
    if (!sub) {
      if (method !== "GET") return reply({ error: "Method not allowed." }, 405, { Allow: "GET" });
      const includeLog = url.searchParams.get("includeLog") !== "false";
      const billDepth = Number(url.searchParams.get("billDepth")) || 3;
      cmd = { type: "get", token, includeLog, billDepth };
    } else if (sub === "preview") {
      if (method !== "POST" || !isJsonContentType(request))
        return reply({ error: "Invalid request." }, 400);
      body = await readJsonBody(request.body, 2048);
      if (!body) return reply({ error: "Invalid request." }, 400);
      cmd = { type: "preview", token, path: body.path };
    } else if (sub === "actions") {
      if (method !== "POST" || !isJsonContentType(request))
        return reply({ error: "Invalid request." }, 400);
      body = await readJsonBody(request.body, 4096);
      if (!body) return reply({ error: "Invalid request." }, 400);
      cmd = {
        type: "action",
        token,
        action: body.action,
        path: body.path,
        pins: body.pins,
        slot: body.slot,
        targets: body.targets,
        index: body.index,
        pick: body.pick,
        dir: body.dir,
        includeLog: body.includeLog,
      };
    } else {
      if (method !== "POST") return reply({ error: "Method not allowed." }, 405, { Allow: "POST" });
      const hasBody = request.headers.get("content-type") !== null;
      if (hasBody && !isJsonContentType(request)) return reply({ error: "Invalid request." }, 400);
      body = await readJsonBody(request.body, 2048, { allowEmpty: true });
      if (!body) return reply({ error: "Invalid request." }, 400);
      cmd = {
        type: "finish",
        token,
        share: body.share === true,
        includeLog: body.includeLog,
      };
    }
  }

  const key = extractKey(request, body);
  const resolved = await resolveProof(request, env, key, { allowImplicitSession: true });
  if (resolved.error) return reply({ error: resolved.error }, resolved.status);
  const result = await env.LEDGER.getByName("frantic").tour(resolved.proof, cmd);
  const status = sessionStatus(result, okStatus, "Tour run not found.");
  return withCookies(reply(result, status), resolved.account);
}

// A preview proxy serves a different hostname than the Worker sees. ORIGIN is
// never set in production.
function proxied(request, env) {
  if (!env.ORIGIN) return request;
  const { pathname, search } = new URL(request.url);
  return new Request(new URL(pathname + search, env.ORIGIN), request);
}

async function dispatch(request, env, ctx, hooks = {}) {
  const url = new URL(request.url);
  const from = source(request);
  const caller = request.headers.get("CF-Connecting-IP") || "local";

  if (url.pathname === "/openapi.json") return openapiResponse(request);
  if (url.pathname === "/llms.txt") return llmsResponse(request);
  if (url.pathname.startsWith("/media/")) return filmResponse(request, env.FILMS);
  if (url.pathname.startsWith("/releases")) return releaseResponse(request);
  if (
    url.pathname === "/privacy" ||
    url.pathname === "/privacy/" ||
    url.pathname === "/terms" ||
    url.pathname === "/terms/"
  )
    return legalResponse(request);
  if (
    url.pathname.startsWith("/tour/") ||
    url.pathname.startsWith("/s/") ||
    url.pathname.startsWith("/i/")
  )
    return hooks.sharedPage ? hooks.sharedPage(request, env, ctx) : reply({ error: "Not found." }, 404);
  if (url.pathname.startsWith("/trailer/")) return trailer(request, env.ASSETS);

  if (url.pathname === "/api/health") {
    let reminders = null;
    try {
      reminders = await env.LEDGER.getByName("frantic").health();
    } catch (e) {
      failure(env, ctx, "health reminders", e, undefined, from);
    }
    return reply({ service: "frantic", status: "ok", release: env.RELEASE || "dev", reminders });
  }
  if (url.pathname === "/api/catalog") {
    if (request.method !== "GET" && request.method !== "HEAD")
      return reply({ error: "Method not allowed." }, 405, { Allow: "GET, HEAD" });
    return Response.json(catalog(), {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  if (url.pathname.startsWith("/api/tickets/")) return handleTickets(request, env, url);
  if (url.pathname.startsWith("/api/replay/")) return handleReplay(request, env, url, caller);
  if (url.pathname === "/api/solo/runs" || url.pathname.startsWith("/api/solo/runs/"))
    return handleSolo(request, env, url, caller);
  if (url.pathname === "/api/tour/runs" || url.pathname.startsWith("/api/tour/runs/"))
    return handleTour(request, env, url, caller);

  const account = url.pathname === "/api/account";
  const telemetry = url.pathname === "/api/telemetry";
  if (telemetry && request.method === "GET") return reply(enabled(env, from));
  if (url.pathname.startsWith("/api/auth/")) {
    if (request.method === "POST" && !(await env.ENTRIES.limit({ key: "auth:" + caller })).success)
      return reply({ message: "Please wait a minute." }, 429);
    return authResponse(request, env);
  }
  if (!account && !telemetry && url.pathname !== "/api/table")
    return reply({ error: "Not found." }, 404);
  if (request.method !== "POST" || !allowedOrigin(request, url) || !isJsonContentType(request)) {
    return reply({ error: "Invalid request." }, 400);
  }
  if (telemetry) {
    if (!enabled(env, from).errors) return new Response(null, { status: 204 });
    if (!(await env.ENTRIES.limit({ key: "metrics:" + caller })).success)
      return new Response(null, { status: 429 });
    const accepted = browserEvent(env, ctx, await readJsonBody(request.body, 512), from);
    return new Response(null, { status: accepted ? 204 : 400 });
  }
  if (!(await env.TRAFFIC.limit({ key: caller })).success) {
    return reply({ error: "Too many requests. Try again shortly." }, 429);
  }
  const cmd = await readJsonBody(request.body, account ? 65536 : 2048);
  const key = extractKey(request, cmd);
  const implicitSignout = account && cmd?.type === "signout" && !key && !!sessionToken(request);
  if (
    !cmd ||
    typeof key !== "string" ||
    (!key && !implicitSignout) ||
    (!account && !guestKey.test(key)) ||
    typeof cmd.type !== "string"
  ) {
    return reply({ error: "Start a new session." }, 400);
  }
  if (account) {
    if (
      ![
        "link",
        "signout",
        "today",
        "start",
        "sync",
        "word",
        "finish",
        "history",
        "leaders",
        "record",
        "restore",
        "share",
        "friends",
        "rotateLink",
        "invite",
        "accept",
        "decline",
        "cancelInvite",
        "removeFriend",
        "profile",
        "resetProfile",
        "reminder",
        "setReminder",
        "disableReminder",
        "testPush",
      ].includes(cmd.type)
    )
      return reply({ error: "Unknown puzzle command." }, 400);
    if (cmd.type === "invite" && !(await env.ENTRIES.limit({ key: "invite:" + caller })).success)
      return reply({ error: "Too many requests. Try again in a minute." }, 429);
    if (!["sync", "word"].includes(cmd.type) && !(await env.PREVIEWS.limit({ key: caller })).success)
      return reply({ error: "Please wait a moment." }, 429);
    return accountCall(request, env, ctx, cmd, key);
  }
  if (["join", "create"].includes(cmd.type) && !(await env.ENTRIES.limit({ key: caller })).success) {
    return reply({ error: "Too many tries. Wait one minute." }, 429);
  }
  if (cmd.type === "cats" && !(await env.PREVIEWS.limit({ key: caller })).success) {
    return reply({ error: "Too many previews. Try again shortly." }, 429);
  }
  delete cmd.key;
  for (let retry = 0; retry < 5; retry++) {
    const code =
      cmd.type === "create"
        ? roomCodeFromBytes(crypto.getRandomValues(new Uint8Array(4)))
        : parseRoomCode(cmd.code);
    if (!code.ok) return reply({ error: "Check the four-character room code." }, 400);
    // A room only stores a per-room digest. The client capability never
    // appears in the room log, saved state or any command response.
    const digestBytes = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(code.value + ":" + key),
    );
    const playerId = btoa(String.fromCharCode(...new Uint8Array(digestBytes)));
    const table = env.ROOMS.getByName(code.value);
    const result = await table.play(code.value, playerId, cmd);
    if (!result.collision) {
      if (!result.error && ["create", "join"].includes(cmd.type))
        metric(env, ctx, cmd.type === "create" ? "room_created" : "room_joined", undefined, from);
      return reply(result, result.error ? 409 : 200);
    }
  }
  return reply({ error: "Could not open a room. Try again." }, 503);
}

export async function handleRequest(request, env, ctx, hooks = {}) {
  const url = new URL(request.url);
  const route = url.pathname.startsWith("/api/auth/")
    ? "/api/auth"
    : url.pathname.startsWith("/api/")
      ? url.pathname.split("/").slice(0, 3).join("/")
      : "page";
  try {
    const response = await dispatch(proxied(request, env), env, ctx, hooks);
    if (response.status >= 500)
      failure(env, ctx, route + " HTTP " + response.status, undefined, undefined, source(request));
    // People get a page for a dead address; API callers keep their JSON.
    if (response.status === 404 && !url.pathname.startsWith("/api/"))
      return notFoundResponse(request);
    return response;
  } catch (e) {
    failure(env, ctx, route, e, undefined, source(request));
    throw e;
  }
}
