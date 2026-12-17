import { check } from "./public/round.js";
import { resolveOwner } from "./identity.js";

const DAY = 86400000;
const date = (now) => new Date(now).toISOString().slice(0, 10);
const first = (sql, q, ...args) => [...sql.exec(q, ...args)][0];

export function initReminders(sql) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS reminders (
      device TEXT PRIMARY KEY, owner TEXT NOT NULL, session TEXT NOT NULL,
      endpoint TEXT NOT NULL UNIQUE, zone TEXT NOT NULL, time TEXT NOT NULL,
      due INTEGER NOT NULL, last TEXT, retries INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS due_reminders ON reminders(due);
    CREATE INDEX IF NOT EXISTS player_devices ON reminders(owner);
    CREATE INDEX IF NOT EXISTS reminder_sessions ON reminders(session);
  `);
}

// Work in the calendar of the player's time zone. Recompute after each alert
// so 09:00 stays 09:00 across offset changes. Roll a skipped hour forward.
export function nextTime(now, time, zone) {
  check(
    typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
    "Choose a reminder time.",
  );
  check(typeof zone === "string" && zone.length <= 64, "Choose a time zone.");
  let format;
  try {
    format = new Intl.DateTimeFormat("en", {
      timeZone: zone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hourCycle: "h23",
    });
  } catch {
    check(false, "Check your device’s time zone.");
  }
  function wall(t) {
    const parts = Object.fromEntries(format.formatToParts(t).map((p) => [p.type, Number(p.value)]));
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  }
  const [hour, minute] = time.split(":").map(Number);
  const local = wall(now);
  let target = Math.floor(local / DAY) * DAY + (hour * 60 + minute) * 60000;
  if (target <= local) target += DAY;
  let candidate = now - (now % 60000) + target - local;
  for (let i = 0; i < 3; i++) {
    const corrected = candidate + target - wall(candidate);
    if (corrected === candidate) return candidate;
    if (i === 2) return Math.max(candidate, corrected);
    candidate = corrected;
  }
}

// The browser supplies a capability URL. Limit outbound requests to push
// services, disallow embedded credentials, nonstandard ports and redirects.
export function pushUrl(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 1500 || !URL.canParse(endpoint))
    return false;
  const u = new URL(endpoint);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    u.hash ||
    u.href !== endpoint
  )
    return false;
  const { hostname: h, pathname: p } = u;
  if (h === "fcm.googleapis.com" || h === "jmt17.google.com")
    return /^\/(?:fcm\/send|wp)\/[\w:-]+$/.test(p);
  if (h === "updates.push.services.mozilla.com") return /^\/wpush\/v[12]\/[\w=-]+$/.test(p);
  if (h === "web.push.apple.com") return /^\/[\w=-]+$/.test(p);
  return /^[a-z0-9-]+\.notify\.windows\.com$/.test(h) && p === "/w/" && u.searchParams.has("token");
}

function encode(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
const json = (value) => encode(new TextEncoder().encode(JSON.stringify(value)));
const curve = { name: "ECDSA", namedCurve: "P-256" };

// One stable VAPID identity per Ledger. Only the uncompressed public point is
// returned to subscribers. Private key material never leaves Durable Object storage.
async function signingKeys(kv) {
  const current = kv.get("webpush-identity");
  if (current) return current;
  const pair = await crypto.subtle.generateKey(curve, true, ["sign", "verify"]);
  const next = {
    public: encode(await crypto.subtle.exportKey("raw", pair.publicKey)),
    private: await crypto.subtle.exportKey("jwk", pair.privateKey),
  };
  const other = kv.get("webpush-identity");
  if (other) return other;
  kv.put("webpush-identity", next);
  return next;
}

export async function authorization(kv, origin, now) {
  const key = "vapid:" + origin;
  const cached = kv.get(key);
  if (cached?.until > now) return cached.header;
  const keys = await signingKeys(kv);
  const signer = await crypto.subtle.importKey("jwk", keys.private, curve, false, ["sign"]);
  const claims = {
    aud: origin,
    exp: Math.floor(now / 1000) + 43200,
    sub: "https://frantic.mistystep.io/",
  };
  const unsigned = json({ typ: "JWT", alg: "ES256" }) + "." + json(claims);
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    signer,
    new TextEncoder().encode(unsigned),
  );
  const header = "vapid t=" + unsigned + "." + encode(signature) + ", k=" + keys.public;
  kv.put(key, { header, until: now + 11 * 3600000 });
  return header;
}

function schedule(db) {
  const due = first(db.sql, "SELECT due FROM reminders ORDER BY due LIMIT 1")?.due;
  if (due) return db.setAlarm(due);
  return db.deleteAlarm();
}

export async function reminder(db, proof, cmd) {
  const { sql, kv } = db;
  const { device, time, zone, endpoint } = cmd;
  check(!proof.guest, "Sign in to set a reminder.");
  check(typeof device === "string" && /^[a-f0-9-]{36}$/.test(device), "Check this device.");
  const owner = resolveOwner(sql, proof, Date.now());
  if (cmd.type === "reminder") {
    const publicKey = (await signingKeys(kv)).public;
    const current = first(
      sql,
      "SELECT time,zone FROM reminders WHERE device=? AND owner=?",
      device,
      owner,
    );
    return { publicKey, enabled: !!current, ...current };
  }
  if (cmd.type === "disableReminder") {
    sql.exec("DELETE FROM reminders WHERE device=? AND owner=?", device, owner);
  } else {
    check(
      cmd.type === "setReminder" && pushUrl(endpoint),
      "This browser’s push service is unavailable.",
    );
    const due = nextTime(Date.now(), time, zone);
    db.transactionSync(() => {
      const active = first(
        sql,
        "SELECT owner FROM reminders WHERE device=? OR endpoint=?",
        device,
        endpoint,
      );
      check(
        !active || active.owner === owner,
        "Turn off the previous reminder on this device first.",
      );
      check(
        first(sql, "SELECT count(*) AS n FROM reminders WHERE owner=? AND device<>?", owner, device)
          .n < 10,
        "You already have ten devices.",
      );
      sql.exec(
        "DELETE FROM reminders WHERE endpoint=? AND device<>? AND owner=?",
        endpoint,
        device,
        owner,
      );
      sql.exec(
        `INSERT INTO reminders(device,owner,session,endpoint,zone,time,due) VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(device) DO UPDATE SET session=excluded.session, endpoint=excluded.endpoint,
        zone=excluded.zone, time=excluded.time, due=excluded.due, retries=0`,
        device,
        owner,
        proof.session,
        endpoint,
        zone,
        time,
        due,
      );
    });
  }
  await schedule(db);
  return { enabled: cmd.type === "setReminder" };
}

// A zero-byte push is the signal. The installed worker provides all copy and
// opens a fixed local URL. No names, device keys or results are sent in a body.
export async function deliver(db, send = fetch, clock = Date.now) {
  const { sql, kv } = db;
  const due = [...sql.exec("SELECT * FROM reminders WHERE due<=? ORDER BY due LIMIT 24", clock())];
  try {
    for (const row of due) {
      const origin = new URL(row.endpoint).origin;
      const auth = await authorization(kv, origin, clock());
      const now = clock(),
        day = date(now);
      const next = nextTime(now, row.time, row.zone);
      // Claim before the network await. Re-read after signing in case the user
      // disabled, changed the time or began today's puzzle in the meantime.
      const claimed = first(
        sql,
        `UPDATE reminders SET due=?, last=?, retries=0
        WHERE device=? AND due=? AND endpoint=? AND owner=? RETURNING device`,
        next,
        day,
        row.device,
        row.due,
        row.endpoint,
        row.owner,
      );
      if (
        !claimed ||
        row.last === day ||
        date(row.due) !== day ||
        now - row.due > 3600000 ||
        first(sql, "SELECT 1 FROM runs WHERE owner=? AND kind='daily' AND token=?", row.owner, day)
      )
        continue;
      let status;
      try {
        const result = await send(row.endpoint, {
          method: "POST",
          redirect: "manual",
          headers: {
            Authorization: auth,
            TTL: String(Math.min(3600, Math.ceil((DAY - (now % DAY)) / 1000))),
            Topic: "frantic-daily",
            Urgency: "normal",
          },
          body: new Uint8Array(),
          signal: AbortSignal.timeout(6000),
        });
        status = result.status;
        await result.body?.cancel();
      } catch (e) {
        status = 503;
        console.warn("Push connection failed", e.name);
      }
      if (status >= 300) console.warn("Push returned", status);
      const match = [row.device, row.endpoint, next];
      if (status === 404 || status === 410)
        sql.exec("DELETE FROM reminders WHERE device=? AND endpoint=? AND due=?", ...match);
      else if ((status === 429 || status >= 500) && row.retries < 2) {
        const retry = now + (row.retries + 1) * 300000;
        if (date(retry) === day && retry < next)
          sql.exec(
            "UPDATE reminders SET due=?, retries=?, last=NULL WHERE device=? AND endpoint=? AND due=?",
            retry,
            row.retries + 1,
            ...match,
          );
      }
    }
  } finally {
    await schedule(db);
  }
}
