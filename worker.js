import { DurableObject } from "cloudflare:workers";
import { parseRoomCode, roomCodeFromBytes } from "./vendor/parlor/core.ts";
import { newRoom, move, availability } from "./game.js";
import { initialize, records } from "./records.js";
import { RuleError } from "./public/round.js";

const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

async function command(body) {
  const reader = body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(2048);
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
    const room = this.ctx.storage.kv.get("room");
    if (room && room.expires > Date.now()) await this.ctx.storage.setAlarm(room.expires);
    else await this.ctx.storage.deleteAll();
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
  }

  request(owner, cmd) {
    const db = this.ctx.storage;
    try {
      return { room: db.transactionSync(() => records(db.sql, owner, cmd, Date.now())) };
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/trailer/")) return trailer(request, env.ASSETS);
    if (url.pathname === "/api/health") {
      return reply({ service: "frantic", status: "ok", release: env.RELEASE || "dev" });
    }
    const account = url.pathname === "/api/account";
    if (!account && url.pathname !== "/api/table") return reply({ error: "Not found." }, 404);
    if (
      request.method !== "POST" ||
      request.headers.get("origin") !== url.origin ||
      request.headers.get("content-type")?.split(";")[0].trim() !== "application/json"
    ) {
      return reply({ error: "Invalid request." }, 400);
    }
    const key = request.headers.get("CF-Connecting-IP") || "local";
    if (!(await env.TRAFFIC.limit({ key })).success) {
      return reply({ error: "Too many requests. Try again shortly." }, 429);
    }
    const cmd = await command(request.body);
    if (typeof cmd?.key !== "string" || !guestKey.test(cmd.key) || typeof cmd.type !== "string") {
      return reply({ error: "Start a new session." }, 400);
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
        ].includes(cmd.type)
      )
        return reply({ error: "Unknown puzzle command." }, 400);
      if (!["sync", "word"].includes(cmd.type) && !(await env.PREVIEWS.limit({ key })).success)
        return reply({ error: "Please wait a moment." }, 429);
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode("account:" + cmd.key),
      );
      delete cmd.key;
      const owner = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join(
        "",
      );
      const result = await env.LEDGER.getByName("frantic").request(owner, cmd);
      return reply(result, result.error ? 409 : 200);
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
      if (!result.collision) return reply(result, result.error ? 409 : 200);
    }
    return reply({ error: "Could not open a room. Try again." }, 503);
  },
};
