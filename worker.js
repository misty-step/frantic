import { filmResponse, releaseResponse } from "./releases.js";
import { legalResponse } from "./legal.js";
import { deliver, initReminders, reminder, reminderHealth, schedule } from "./reminders.js";
import { DurableObject } from "cloudflare:workers";
import { parseRoomCode, roomCodeFromBytes } from "./vendor/parlor/core.ts";
import { newRoom, move, availability } from "./game.js";
import { initialize, records } from "./records.js";
import {
  begin,
  finish,
  initIdentity,
  expired,
  resolveOwner,
  sessionAge,
  challengeAge,
} from "./identity.js";
import { sharedPage } from "./ticket.js";
import { browserEvent, enabled, failure, metric, source } from "./telemetry.js";
import { RuleError } from "./public/round.js";

const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

async function command(body, limit = 2048) {
  const reader = body?.getReader();
  if (!reader) return null;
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
    return JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)));
  } catch {
    return null;
  }
}

export class Table extends DurableObject {
  async alarm() {
    try {
      const room = this.ctx.storage.kv.get("room");
      if (room && room.expires > Date.now()) await this.ctx.storage.setAlarm(room.expires);
      else await this.ctx.storage.deleteAll();
    } catch (e) {
      failure(this.env, this.ctx, "room cleanup", e);
      throw e;
    }
  }

  async play(code, playerId, cmd) {
    // No awaits between read and commit. First Dibs has a single winner even
    // when two requests for the same word arrive in the same millisecond.
    const db = this.ctx.storage;
    const now = Date.now();
    let state = db.kv.get("room");
    if (state?.expires <= now) state = undefined;
    if (cmd.type === "create") {
      if (state) return { collision: true };
      state = newRoom(code, now);
    } else if (!state) {
      return { error: "No open room with that code." };
    }
    try {
      if (cmd.type === "cats") return { room: availability(state, playerId) };
      const room = move(state, playerId, cmd, now);
      if (!state.members.some((m) => !m.left)) db.kv.delete("room");
      else db.kv.put("room", state);
      if (cmd.type === "create") await db.setAlarm(state.expires);
      return { room };
    } catch (error) {
      if (error instanceof RuleError) return { error: error.message };
      throw error;
    }
  }
}

export class Ledger extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    initialize(ctx.storage.sql);
    initIdentity(ctx.storage.sql);
    initReminders(ctx.storage.sql);
  }

  async alarm() {
    try {
      await deliver(this.ctx.storage, async (endpoint, options) => {
        try {
          const res = await fetch(endpoint, options);
          if (!res.ok && res.status !== 410 && res.status !== 404)
            failure(this.env, this.ctx, "push HTTP " + res.status);
          return res;
        } catch (e) {
          failure(this.env, this.ctx, "push connection", e);
          throw e;
        }
      });
    } catch (e) {
      failure(this.env, this.ctx, "notification alarm", e);
      throw e;
    }
  }

  health() {
    return reminderHealth(this.ctx.storage, Date.now());
  }

  card(id) {
    const row = [
      ...this.ctx.storage.sql.exec(
        "SELECT card FROM tickets WHERE id=? UNION ALL SELECT card FROM portrait_tickets WHERE id=?",
        id,
        id,
      ),
    ][0];
    return row ? JSON.parse(row.card) : null;
  }

  tourCard(id) {
    const row = [...this.ctx.storage.sql.exec("SELECT card FROM tour_tickets WHERE id=?", id)][0];
    return row ? JSON.parse(row.card) : null;
  }

  async auth(origin, proof, flow, session, cmd) {
    const db = this.ctx.storage;
    try {
      if (cmd.type === "logout") {
        db.sql.exec("DELETE FROM reminders WHERE session=?", proof.session);
        if (typeof cmd.device === "string" && proof.handle)
          db.sql.exec(
            "DELETE FROM reminders WHERE device=? AND owner IN (SELECT owner FROM members WHERE handle=?)",
            cmd.device,
            proof.handle,
          );
        db.sql.exec("DELETE FROM sessions WHERE hash=?", proof.session);
        db.sql.exec("DELETE FROM challenges WHERE hash=?", flow);
        await schedule(db);
        return { room: { signedOut: true } };
      }
      if (cmd.type === "verify") {
        return { room: await finish(db, origin, proof, flow, cmd.response, session) };
      }
      return { room: await begin(db, origin, cmd.type, proof, flow) };
    } catch (e) {
      if (!(e instanceof RuleError))
        failure(this.env, this.ctx, "passkey", e, undefined, { host: new URL(origin).hostname });
      return {
        error: e instanceof RuleError ? e.message : "Couldn’t verify this passkey. Try again.",
      };
    }
  }

  async request(proof, cmd) {
    const db = this.ctx.storage;
    try {
      if (["reminder", "setReminder", "disableReminder", "testPush"].includes(cmd.type)) {
        return { room: await reminder(db, proof, cmd) };
      }
      const room = db.transactionSync(() =>
        records(db.sql, resolveOwner(db.sql, proof, Date.now()), cmd, Date.now()),
      );
      if (["start", "finish", "accept"].includes(cmd.type)) await schedule(db);
      return { room };
    } catch (e) {
      if (e instanceof RuleError) return { error: e.message };
      throw e;
    }
  }
}

const guestKey = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

// Static assets can return the entire MP4 even for Safari’s initial two-byte probe.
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
  // The local assets binding can omit Content-Length. Derive it from the bytes then.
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

async function digest(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
}
const sessionName = "__Host-frantic";
const flowName = "__Host-frantic-flow";
function cookie(request, name) {
  return (
    (request.headers.get("cookie") || "")
      .split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith(name + "="))
      ?.slice(name.length + 1) || ""
  );
}
function set(response, name, value, seconds) {
  response.headers.append(
    "Set-Cookie",
    name + "=" + value + "; Max-Age=" + seconds + "; Path=/; HttpOnly; Secure; SameSite=Strict",
  );
}

async function accountCall(request, url, env, ctx, cmd, auth) {
  const handle = /^member\.([a-zA-Z0-9_-]{16,96})$/.exec(cmd.key)?.[1];
  if (!handle && !guestKey.test(cmd.key)) return reply({ error: "Start a new session." }, 400);
  const token = cookie(request, sessionName);
  const proof = {
    session: token ? await digest("session:" + token) : "",
    guest: handle ? "" : await digest("account:" + cmd.key),
    handle,
  };
  delete cmd.key;
  const db = env.LEDGER.getByName("frantic");
  if (!auth) {
    const result = await db.request(proof, cmd);
    if (!result.error && cmd.type === "start")
      metric(env, ctx, "daily_start_accepted", result.room.settings.size, source(request));
    if (!result.error && cmd.type === "share")
      metric(env, ctx, "score_link_requested", undefined, source(request));
    return reply(result, result.error === expired ? 401 : result.error ? 409 : 200);
  }
  const starting = ["register", "login"].includes(cmd.type);
  const flow = starting ? crypto.randomUUID() : cookie(request, flowName);
  const key = crypto.randomUUID();
  const result = await db.auth(
    url.origin,
    proof,
    await digest("flow:" + flow),
    await digest("session:" + key),
    cmd,
  );
  const response = reply(result, result.error ? 409 : 200);
  if (!result.error) {
    set(response, flowName, starting ? flow : "", starting ? challengeAge : 0);
    if (!starting)
      set(
        response,
        sessionName,
        cmd.type === "verify" ? key : "",
        cmd.type === "verify" ? sessionAge : 0,
      );
  }
  return response;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const route = ["/api/account", "/api/table", "/api/auth", "/api/telemetry"].includes(
      url.pathname,
    )
      ? url.pathname
      : "page";
    try {
      const response = await game.fetch(request, env, ctx);
      if (response.status >= 500)
        failure(
          env,
          ctx,
          route + " HTTP " + response.status,
          undefined,
          undefined,
          source(request),
        );
      return response;
    } catch (e) {
      failure(env, ctx, route, e, undefined, source(request));
      throw e;
    }
  },
};

const game = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const from = source(request);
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
      return sharedPage(request, env, ctx);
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
    const account = url.pathname === "/api/account";
    const auth = url.pathname === "/api/auth";
    const telemetry = url.pathname === "/api/telemetry";
    if (telemetry && request.method === "GET") return reply(enabled(env, from));
    if (!auth && !account && !telemetry && url.pathname !== "/api/table")
      return reply({ error: "Not found." }, 404);
    if (
      request.method !== "POST" ||
      request.headers.get("origin") !== url.origin ||
      request.headers.get("content-type")?.split(";")[0].trim() !== "application/json"
    ) {
      return reply({ error: "Invalid request." }, 400);
    }
    const key = request.headers.get("CF-Connecting-IP") || "local";
    if (telemetry) {
      if (!enabled(env, from).errors) return new Response(null, { status: 204 });
      if (!(await env.ENTRIES.limit({ key: "metrics:" + key })).success)
        return new Response(null, { status: 429 });
      const accepted = browserEvent(env, ctx, await command(request.body, 512), from);
      return new Response(null, { status: accepted ? 204 : 400 });
    }
    if (!(await env.TRAFFIC.limit({ key })).success) {
      return reply({ error: "Too many requests. Try again shortly." }, 429);
    }
    const cmd = await command(request.body, account ? 32768 : auth ? 16384 : 2048);
    if (
      typeof cmd?.key !== "string" ||
      (!account && !auth && !guestKey.test(cmd.key)) ||
      typeof cmd.type !== "string"
    ) {
      return reply({ error: "Start a new session." }, 400);
    }
    if (auth) {
      if (!["register", "login", "verify", "logout"].includes(cmd.type))
        return reply({ error: "Invalid request." }, 400);
      if (!(await env.ENTRIES.limit({ key: "auth:" + key })).success)
        return reply({ error: "Please wait a minute." }, 429);
      return accountCall(request, url, env, ctx, cmd, true);
    }
    if (account) {
      if (
        ![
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
      if (cmd.type === "invite" && !(await env.ENTRIES.limit({ key: "invite:" + key })).success)
        return reply({ error: "Too many requests. Try again in a minute." }, 429);
      if (!["sync", "word"].includes(cmd.type) && !(await env.PREVIEWS.limit({ key })).success)
        return reply({ error: "Please wait a moment." }, 429);
      return accountCall(request, url, env, ctx, cmd, false);
    }
    if (["join", "create"].includes(cmd.type) && !(await env.ENTRIES.limit({ key })).success) {
      return reply({ error: "Too many tries. Wait one minute." }, 429);
    }
    if (cmd.type === "cats" && !(await env.PREVIEWS.limit({ key })).success) {
      return reply({ error: "Too many previews. Try again shortly." }, 429);
    }
    const secret = cmd.key;
    delete cmd.key;
    for (let retry = 0; retry < 5; retry++) {
      const code =
        cmd.type === "create"
          ? roomCodeFromBytes(crypto.getRandomValues(new Uint8Array(4)))
          : parseRoomCode(cmd.code);
      if (!code.ok) return reply({ error: "Check the four-character room code." }, 400);
      // A room only stores a per-room digest. The client capability never
      // appears in the room log, saved state or any command response.
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(code.value + ":" + secret),
      );
      const playerId = btoa(String.fromCharCode(...new Uint8Array(digest)));
      const table = env.ROOMS.getByName(code.value);
      const result = await table.play(code.value, playerId, cmd);
      if (!result.collision) {
        if (!result.error && ["create", "join"].includes(cmd.type))
          metric(env, ctx, cmd.type === "create" ? "room_created" : "room_joined", undefined, from);
        return reply(result, result.error ? 409 : 200);
      }
    }
    return reply({ error: "Could not open a room. Try again." }, 503);
  },
};
