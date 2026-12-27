import engine from "./public/frantic-8424bf22e1b5.wasm";
import { installBlood } from "./public/blood.js";
import { DurableObject } from "cloudflare:workers";
import { deliver, initReminders, reminder, reminderHealth, schedule } from "./reminders.js";
import { newRoom, move, availability } from "./game.js";
import { initialize, records, profile } from "./records.js";
import { initIdentity, resolveOwner, link, legacyPasskey } from "./identity.js";
import { soloSession, tourSession } from "./headless-sessions.js";
import { failure } from "./telemetry.js";
import { RuleError } from "./public/round.js";
import { sharedPage } from "./ticket.js";
import { handleRequest } from "./router.js";

// All Durable Objects and the router share the precompiled Cloudflare module.
installBlood(engine);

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

  legacyPasskey(id) {
    return legacyPasskey(this.ctx.storage.sql, id);
  }

  link(userId, guest) {
    const db = this.ctx.storage;
    return db.transactionSync(() => profile(db.sql, link(db.sql, userId, guest)));
  }

  // Signing out stops this browser's alerts. The account keeps its choices.
  async signOut(session, handle, device) {
    const db = this.ctx.storage;
    if (session) db.sql.exec("DELETE FROM reminders WHERE session=?", session);
    if (typeof device === "string" && handle)
      db.sql.exec(
        "DELETE FROM reminders WHERE device=? AND owner IN (SELECT owner FROM members WHERE handle=?)",
        device,
        handle,
      );
    await schedule(db);
    return { signedOut: true };
  }

  async request(proof, cmd) {
    const db = this.ctx.storage;
    try {
      if (["reminder", "setReminder", "disableReminder", "testPush"].includes(cmd.type)) {
        return { room: await reminder(db, proof, cmd) };
      }
      const room = db.transactionSync(() =>
        records(db.sql, resolveOwner(db.sql, proof), cmd, Date.now()),
      );
      if (["start", "finish", "accept"].includes(cmd.type)) await schedule(db);
      return { room };
    } catch (e) {
      if (e instanceof RuleError) return { error: e.message };
      throw e;
    }
  }

  async solo(proof, cmd) {
    const db = this.ctx.storage;
    try {
      return db.transactionSync(() =>
        soloSession(db.sql, resolveOwner(db.sql, proof), cmd, Date.now()),
      );
    } catch (e) {
      if (e instanceof RuleError) return { error: e.message };
      throw e;
    }
  }

  async tour(proof, cmd) {
    const db = this.ctx.storage;
    try {
      return db.transactionSync(() =>
        tourSession(db.sql, resolveOwner(db.sql, proof), cmd, Date.now()),
      );
    } catch (e) {
      if (e instanceof RuleError) return { error: e.message };
      throw e;
    }
  }
}

export default {
  async fetch(request, env, ctx) {
    return handleRequest(request, env, ctx, { sharedPage });
  },
};
