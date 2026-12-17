import { calendar } from "./calendar.js";
import { compareScores, encryptPush, sendScores } from "./score-push.js";
import { check } from "./public/round.js";
import { resolveOwner } from "./identity.js";

const DAY = 86400000;
const NO_TIMER = 8640000000000000;
const first = (sql, q, ...args) => [...sql.exec(q, ...args)][0];

export function initReminders(sql) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS reminders (
      device TEXT PRIMARY KEY, owner TEXT NOT NULL, session TEXT NOT NULL,
      endpoint TEXT NOT NULL UNIQUE, zone TEXT NOT NULL, time TEXT NOT NULL,
      due INTEGER NOT NULL, last TEXT, retries INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS score_devices(
      device TEXT PRIMARY KEY REFERENCES reminders(device) ON DELETE CASCADE, since INTEGER NOT NULL,
      p256dh TEXT NOT NULL, auth TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS score_alerts(
      run INTEGER NOT NULL, device TEXT NOT NULL REFERENCES score_devices(device) ON DELETE CASCADE,
      friendship TEXT NOT NULL, due INTEGER NOT NULL,retries INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(run,device)
    );
    CREATE INDEX IF NOT EXISTS score_clock ON score_alerts(due);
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

export function schedule(db) {
  const due = first(
    db.sql,
    `SELECT min(next) AS due FROM (
    SELECT min(due) next FROM reminders UNION ALL SELECT min(due) FROM finishes UNION ALL SELECT min(due) FROM score_alerts
  )`,
  )?.due;
  if (due && due < NO_TIMER) return db.setAlarm(due);
  return db.deleteAlarm();
}

function checkKeys({ p256dh, auth } = {}) {
  check(
    typeof p256dh === "string" &&
      /^[A-Za-z0-9_-]{87}=?$/.test(p256dh) &&
      typeof auth === "string" &&
      /^[A-Za-z0-9_-]{22}(==)?$/.test(auth),
    "Reconnect your notifications.",
  );
}

// Test only the signed-in player's saved subscription. Daily-only subscriptions
// supply their encryption keys for this request without enrolling in score alerts.
async function testPush({ sql, kv }, owner, { device, endpoint, keys, testId }, send) {
  const registered = () =>
    first(
      sql,
      "SELECT 1 FROM reminders WHERE owner=? AND device=? AND endpoint=?",
      owner,
      device,
      endpoint,
    );
  const reconnect = "Turn notifications off and back on for this device, then try again.";
  check(pushUrl(endpoint) && registered(), reconnect);
  check(typeof testId === "string" && /^[a-f0-9-]{36}$/.test(testId), "Retry the test.");
  checkKeys(keys || {});
  const now = Date.now();
  const cooldown = "push-test:" + owner;
  check(!(kv.get(cooldown) > now), "Wait 15 seconds between tests.");
  kv.put(cooldown, now + 15000);
  let body;
  try {
    body = await encryptPush(keys, { testId });
  } catch {
    check(false, reconnect);
  }
  const auth = await authorization(kv, new URL(endpoint).origin, now);
  check(registered(), reconnect);
  const status = await post(send, endpoint, auth, body, 60, "high");
  check(status !== 404 && status !== 410, reconnect);
  check(
    status >= 200 && status < 300,
    "The push service didn’t confirm the test. Try again shortly.",
  );
  return { accepted: true };
}

export async function reminder(db, proof, cmd, send = fetch) {
  const { sql, kv } = db;
  const { device, time, zone, endpoint } = cmd;
  check(!proof.guest, "Sign in to set a reminder.");
  check(typeof device === "string" && /^[a-f0-9-]{36}$/.test(device), "Check this device.");
  const owner = resolveOwner(sql, proof, Date.now());
  if (cmd.type === "testPush") return testPush(db, owner, cmd, send);
  if (cmd.type === "reminder") {
    const publicKey = (await signingKeys(kv)).public;
    const current = first(
      sql,
      `SELECT time,zone,due FROM reminders WHERE device=? AND owner=?`,
      device,
      owner,
    );
    return {
      publicKey,
      enabled: !!current,
      time: current?.time,
      zone: current?.zone,
      daily: !!current && current.due !== NO_TIMER,
      scores: !!current && !!first(sql, "SELECT 1 FROM score_devices WHERE device=?", device),
    };
  }
  if (cmd.type === "disableReminder") {
    sql.exec("DELETE FROM reminders WHERE device=? AND owner=?", device, owner);
  } else {
    check(
      cmd.type === "setReminder" && pushUrl(endpoint),
      "This browser’s push service is unavailable.",
    );
    const daily = cmd.daily !== false;
    const scores = cmd.scores === true;
    check(daily || scores, "Choose which notifications to receive.");
    const { p256dh, auth } = cmd.keys || {};
    if (scores) checkKeys({ p256dh, auth });
    calendar(zone);
    const next = nextTime(Date.now(), time, zone);
    const due = daily ? next : NO_TIMER;
    db.transactionSync(() => {
      check(
        !first(
          sql,
          "SELECT 1 FROM reminders WHERE (device=? OR endpoint=?) AND owner<>?",
          device,
          endpoint,
          owner,
        ),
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
      if (scores)
        sql.exec(
          `INSERT INTO score_devices VALUES(?,?,?,?)
        ON CONFLICT(device) DO UPDATE SET p256dh=excluded.p256dh,auth=excluded.auth,
          since=CASE WHEN score_devices.auth=excluded.auth THEN score_devices.since ELSE excluded.since END`,
          device,
          Date.now(),
          p256dh,
          auth,
        );
      else sql.exec("DELETE FROM score_devices WHERE device=?", device);
    });
  }
  await schedule(db);
  return { enabled: cmd.type === "setReminder" };
}

// Existing Daily reminders are empty signals. Only an explicit score opt-in
// registers encryption keys and enables a personalized notification.
async function post(send, endpoint, auth, body, ttl, urgency = "normal") {
  try {
    const result = await send(endpoint, {
      method: "POST",
      redirect: "manual",
      headers: {
        Authorization: auth,
        TTL: String(ttl),
        Urgency: urgency,
        ...(body.length
          ? { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream" }
          : { Topic: "frantic-daily" }),
      },
      body,
      signal: AbortSignal.timeout(6000),
    });
    await result.body?.cancel();
    return result.status;
  } catch (e) {
    console.warn("Push connection failed", e.name);
    return 503;
  }
}

export async function deliver(db, send = fetch, clock = Date.now) {
  const { sql, kv } = db;
  const due = [...sql.exec("SELECT * FROM reminders WHERE due<=? ORDER BY due LIMIT 24", clock())];
  try {
    compareScores(db, clock());
    await sendScores(
      db,
      async (endpoint, body, ttl) => {
        const auth = await authorization(kv, new URL(endpoint).origin, clock());
        return post(send, endpoint, auth, body, ttl);
      },
      clock,
    );
    for (const row of due) {
      const origin = new URL(row.endpoint).origin;
      const auth = await authorization(kv, origin, clock());
      const { date, midnight } = calendar(row.zone);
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
      const status = await post(
        send,
        row.endpoint,
        auth,
        new Uint8Array(),
        Math.min(3600, Math.ceil((midnight(now) - now) / 1000)),
      );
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
