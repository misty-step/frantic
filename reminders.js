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
    CREATE TABLE IF NOT EXISTS daily_keys(
      device TEXT PRIMARY KEY REFERENCES reminders(device) ON DELETE CASCADE,
      p256dh TEXT NOT NULL, auth TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS score_devices(
      device TEXT PRIMARY KEY REFERENCES reminders(device) ON DELETE CASCADE, since INTEGER NOT NULL,
      p256dh TEXT NOT NULL, auth TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS score_alerts(
      run INTEGER NOT NULL, device TEXT NOT NULL REFERENCES score_devices(device) ON DELETE CASCADE,
      friendship TEXT NOT NULL, due INTEGER NOT NULL,retries INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(run,device)
    );
    CREATE TABLE IF NOT EXISTS reminder_daily_stats(
      day TEXT PRIMARY KEY,
      due INTEGER NOT NULL DEFAULT 0,
      delivered INTEGER NOT NULL DEFAULT 0,
      skipped_played INTEGER NOT NULL DEFAULT 0,
      skipped_other INTEGER NOT NULL DEFAULT 0,
      retried INTEGER NOT NULL DEFAULT 0,
      expired INTEGER NOT NULL DEFAULT 0,
      failed INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS push_prefs(
      owner TEXT PRIMARY KEY, daily INTEGER NOT NULL, scores INTEGER NOT NULL, time TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS score_clock ON score_alerts(due);
    CREATE INDEX IF NOT EXISTS due_reminders ON reminders(due);
    CREATE INDEX IF NOT EXISTS player_devices ON reminders(owner);
    CREATE INDEX IF NOT EXISTS reminder_sessions ON reminders(session);
  `);
  // Choices made before they were saved per account.
  sql.exec(`INSERT OR IGNORE INTO push_prefs(owner,daily,scores,time)
    SELECT owner, max(due<${NO_TIMER}),
      max(EXISTS(SELECT 1 FROM score_devices s WHERE s.device=reminders.device)), min(time)
    FROM reminders GROUP BY owner`);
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
// need no score enrollment, and testing never edits the saved subscription.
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
  // Fill in missing Daily encryption keys on a verified test without overwriting newer keys.
  if (!first(sql, "SELECT 1 FROM score_devices WHERE device=?", device)) {
    sql.exec("INSERT OR IGNORE INTO daily_keys(device,p256dh,auth) VALUES(?,?,?)", device, keys.p256dh, keys.auth);
  }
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
  const owner = resolveOwner(sql, proof);
  if (cmd.type === "testPush") return testPush(db, owner, cmd, send);
  if (cmd.type === "reminder") {
    const publicKey = (await signingKeys(kv)).public;
    // A returning browser can fill in missing keys for its matching active
    // subscription, never recreate a disabled subscription or overwrite newer keys.
    if (cmd.keys && pushUrl(endpoint)) {
      checkKeys(cmd.keys);
      sql.exec(
        `INSERT OR IGNORE INTO daily_keys(device,p256dh,auth)
         SELECT device,?,? FROM reminders WHERE device=? AND owner=? AND endpoint=?
         AND NOT EXISTS (SELECT 1 FROM score_devices WHERE device=?)`,
        cmd.keys.p256dh,
        cmd.keys.auth,
        device,
        owner,
        endpoint,
        device,
      );
    }
    const current = first(
      sql,
      `SELECT time,zone,due,endpoint FROM reminders WHERE device=? AND owner=?`,
      device,
      owner,
    );
    const saved = first(sql, "SELECT daily,scores,time FROM push_prefs WHERE owner=?", owner);
    const hasKeys = !!current && !!dailyKeys(sql, device);
    const endpointDrift = !!current && !!endpoint && current.endpoint !== endpoint;
    return {
      publicKey,
      enabled: !!current,
      time: current?.time ?? saved?.time,
      zone: current?.zone,
      // A device without its own alerts starts from the account's choices.
      daily: current ? current.due !== NO_TIMER : !!saved?.daily,
      scores: current
        ? !!first(sql, "SELECT 1 FROM score_devices WHERE device=?", device)
        : !!saved?.scores,
      synced: !current && !!saved,
      needsReconnect: !!current && (endpointDrift || !hasKeys),
    };
  }
  if (cmd.type === "disableReminder") {
    sql.exec("DELETE FROM reminders WHERE device=? AND owner=?", device, owner);
    // Turning off the last subscribed device turns the alerts off for the account.
    if (!first(sql, "SELECT 1 FROM reminders WHERE owner=?", owner))
      sql.exec("DELETE FROM push_prefs WHERE owner=?", owner);
  } else {
    check(
      cmd.type === "setReminder" && pushUrl(endpoint),
      "This browser’s push service is unavailable.",
    );
    const daily = cmd.daily !== false;
    const scores = cmd.scores === true;
    check(daily || scores, "Choose which notifications to receive.");
    const { p256dh, auth } = cmd.keys || {};
    checkKeys({ p256dh, auth });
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
        zone=excluded.zone, time=excluded.time, due=excluded.due, last=NULL, retries=0`,
        device,
        owner,
        proof.session,
        endpoint,
        zone,
        time,
        due,
      );
      // A dual subscription already stores its keys with the score opt-in.
      if (scores) {
        sql.exec("DELETE FROM daily_keys WHERE device=?", device);
        sql.exec(
          `INSERT INTO score_devices VALUES(?,?,?,?)
        ON CONFLICT(device) DO UPDATE SET p256dh=excluded.p256dh,auth=excluded.auth,
          since=CASE WHEN score_devices.auth=excluded.auth THEN score_devices.since ELSE excluded.since END`,
          device,
          Date.now(),
          p256dh,
          auth,
        );
      } else {
        sql.exec("DELETE FROM score_devices WHERE device=?", device);
        sql.exec("INSERT OR REPLACE INTO daily_keys VALUES(?,?,?)", device, p256dh, auth);
      }
      savePrefs(sql, owner, device, { daily, scores, time });
    });
  }
  await schedule(db);
  return { enabled: cmd.type === "setReminder" };
}

// The choices belong to the account: apply them to its other subscribed
// devices, each in its own time zone. Turning one of several off stays local to it.
function savePrefs(sql, owner, device, { daily, scores, time }) {
  sql.exec(
    "INSERT OR REPLACE INTO push_prefs VALUES(?,?,?,?)",
    owner,
    Number(daily),
    Number(scores),
    time,
  );
  const now = Date.now();
  for (const other of [
    ...sql.exec("SELECT device,zone FROM reminders WHERE owner=? AND device<>?", owner, device),
  ]) {
    const keys = dailyKeys(sql, other.device);
    sql.exec(
      "UPDATE reminders SET time=?, due=?, retries=0 WHERE device=?",
      time,
      daily ? nextTime(now, time, other.zone) : NO_TIMER,
      other.device,
    );
    if (!keys) continue; // An older subscription picks up score alerts when it next saves.
    const enrolled = !!first(sql, "SELECT 1 FROM score_devices WHERE device=?", other.device);
    if (scores && !enrolled) {
      sql.exec(
        "INSERT INTO score_devices VALUES(?,?,?,?)",
        other.device,
        now,
        keys.p256dh,
        keys.auth,
      );
      sql.exec("DELETE FROM daily_keys WHERE device=?", other.device);
    } else if (!scores && enrolled) {
      sql.exec("DELETE FROM score_devices WHERE device=?", other.device);
      sql.exec(
        "INSERT OR REPLACE INTO daily_keys VALUES(?,?,?)",
        other.device,
        keys.p256dh,
        keys.auth,
      );
    }
  }
}

// Include pre-upgrade dual subscriptions without changing score consent.
function dailyKeys(sql, device) {
  return first(
    sql,
    `SELECT p256dh,auth FROM score_devices WHERE device=?
    UNION ALL SELECT p256dh,auth FROM daily_keys WHERE device=? LIMIT 1`,
    device,
    device,
  );
}

// Push services may echo capability URLs or tokens. Keep a short diagnostic,
// not credentials, and never let a body read failure change retry policy.
async function rejection(response, endpoint) {
  let detail = "";
  let reader;
  try {
    reader = response.body?.getReader();
    if (reader) {
      const { value } = await reader.read();
      detail = new TextDecoder()
        .decode(value?.subarray(0, 512))
        .replaceAll(endpoint, "[endpoint]")
        .replace(/https?:\/\/[^\s"]+|[\w=-]{32,}/gi, "[redacted]")
        .replace(/[\x00-\x1f]/g, " ");
    }
  } catch {
    detail = "unreadable body";
  } finally {
    await reader?.cancel().catch(() => {});
  }
  console.warn("Push returned", response.status, detail);
}

async function post(send, endpoint, auth, body, ttl, urgency = "normal") {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new DOMException("The operation timed out.", "TimeoutError")),
    6000,
  );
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
          : {}),
      },
      body,
      signal: controller.signal,
    });
    if (result.status < 200 || result.status >= 300) await rejection(result, endpoint);
    else await result.body?.cancel();
    return result.status;
  } catch (e) {
    console.warn("Push connection failed", e.name);
    return 503;
  } finally {
    clearTimeout(timer);
  }
}

function recordDailyHealth(db, summary, now) {
  const { sql, kv } = db;
  const iso = new Date(now).toISOString();
  const utcDay = iso.slice(0, 10);
  const prev = kv.get("reminder-health") || {};
  const next = {
    lastAlarmAt: iso,
    lastDailyRun: summary.due > 0 ? { at: iso, ...summary } : prev.lastDailyRun || null,
  };
  kv.put("reminder-health", next);
  if (summary.due > 0) {
    sql.exec(
      `INSERT INTO reminder_daily_stats(day,due,delivered,skipped_played,skipped_other,retried,expired,failed)
       VALUES(?,?,?,?,?,?,?,?)
       ON CONFLICT(day) DO UPDATE SET
         due=due+excluded.due,
         delivered=delivered+excluded.delivered,
         skipped_played=skipped_played+excluded.skipped_played,
         skipped_other=skipped_other+excluded.skipped_other,
         retried=retried+excluded.retried,
         expired=expired+excluded.expired,
         failed=failed+excluded.failed`,
      utcDay,
      summary.due,
      summary.delivered,
      summary.skippedPlayed,
      summary.skippedOther,
      summary.retried,
      summary.expired,
      summary.failed,
    );
    const cutoff = new Date(now - 30 * DAY).toISOString().slice(0, 10);
    sql.exec("DELETE FROM reminder_daily_stats WHERE day<?", cutoff);
  }
}

export function reminderHealth(db, now = Date.now()) {
  const { sql, kv } = db;
  const activeDailyDevices =
    first(sql, "SELECT count(*) AS n FROM reminders WHERE due<?", NO_TIMER)?.n || 0;
  const missingKeysDevices =
    first(
      sql,
      `SELECT count(*) AS n FROM reminders r
       WHERE r.due<?
       AND NOT EXISTS (SELECT 1 FROM daily_keys d WHERE d.device=r.device)
       AND NOT EXISTS (SELECT 1 FROM score_devices s WHERE s.device=r.device)`,
      NO_TIMER,
    )?.n || 0;
  const nextDue = first(
    sql,
    `SELECT min(next) AS due FROM (
      SELECT min(due) next FROM reminders UNION ALL SELECT min(due) FROM finishes UNION ALL SELECT min(due) FROM score_alerts
    )`,
  )?.due;
  const saved = kv.get("reminder-health") || {};
  const recentDays = [
    ...sql.exec(
      `SELECT day,due,delivered,skipped_played AS skippedPlayed,skipped_other AS skippedOther,
              retried,expired,failed
       FROM reminder_daily_stats ORDER BY day DESC LIMIT 7`,
    ),
  ];
  return {
    activeDailyDevices,
    missingKeysDevices,
    nextAlarmAt: nextDue && nextDue < NO_TIMER ? new Date(nextDue).toISOString() : null,
    lastAlarmAt: saved.lastAlarmAt || null,
    lastDailyRun: saved.lastDailyRun || null,
    recentDays,
    checkedAt: new Date(now).toISOString(),
  };
}

export async function deliver(db, send = fetch, clock = Date.now) {
  const { sql, kv } = db;
  const due = [...sql.exec("SELECT * FROM reminders WHERE due<=? ORDER BY due LIMIT 24", clock())];
  const stats = {
    due: due.length,
    delivered: 0,
    skippedPlayed: 0,
    skippedOther: 0,
    retried: 0,
    expired: 0,
    failed: 0,
    lastStatus: null,
  };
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
      const keys = dailyKeys(sql, row.device);
      // Old daily-only rows have no keys until the browser returns. Keep
      // their empty wake-up signal; never send an unencrypted JSON payload.
      let body = new Uint8Array();
      if (keys) {
        try {
          body = await encryptPush(keys, { daily: true });
        } catch {
          console.warn("Invalid Daily subscription keys");
          body = null;
        }
        const current = dailyKeys(sql, row.device);
        if (current?.auth !== keys.auth || current.p256dh !== keys.p256dh) {
          stats.skippedOther++;
          continue;
        }
      }
      const { date, midnight } = calendar(row.zone);
      const now = clock(),
        day = date(now);
      const next = nextTime(now, row.time, row.zone);
      const alreadyPlayed = !!first(
        sql,
        "SELECT 1 FROM runs WHERE owner=? AND kind='daily' AND token=?",
        row.owner,
        day,
      );
      const staleOrBroken = !body || date(row.due) !== day || now - row.due > 3600000;
      const skip = row.last === day || staleOrBroken || alreadyPlayed;
      // Preserve row.last on stale/midnight-rollover or invalid-key skips so
      // today's upcoming scheduled reminder is never poisoned.
      const nextLast = staleOrBroken ? row.last : day;
      // Claim before the network await. Re-read after crypto in case the user
      // disabled, changed the time or began today's puzzle in the meantime.
      const claimed = first(
        sql,
        `UPDATE reminders SET due=?, last=?, retries=0
        WHERE device=? AND due=? AND endpoint=? AND owner=? RETURNING device`,
        next,
        nextLast,
        row.device,
        row.due,
        row.endpoint,
        row.owner,
      );
      if (!claimed || skip) {
        if (claimed && alreadyPlayed && !staleOrBroken && row.last !== day) stats.skippedPlayed++;
        else stats.skippedOther++;
        continue;
      }
      const status = await post(
        send,
        row.endpoint,
        auth,
        body,
        Math.min(3600, Math.ceil((midnight(now) - now) / 1000)),
        "high",
      );
      stats.lastStatus = status;
      const match = [row.device, row.endpoint, next];
      if (status >= 200 && status < 300) {
        stats.delivered++;
      } else if (status === 404 || status === 410) {
        stats.expired++;
        sql.exec("DELETE FROM reminders WHERE device=? AND endpoint=? AND due=?", ...match);
      } else if ((status === 429 || status >= 500) && row.retries < 2) {
        const retry = now + (row.retries + 1) * 300000;
        if (date(retry) === day && retry < next) {
          stats.retried++;
          sql.exec(
            "UPDATE reminders SET due=?, retries=?, last=NULL WHERE device=? AND endpoint=? AND due=?",
            retry,
            row.retries + 1,
            ...match,
          );
        } else {
          stats.failed++;
        }
      } else {
        stats.failed++;
      }
    }
    recordDailyHealth(db, stats, clock());
    if (stats.due > 0) console.info("Daily reminder alarm", JSON.stringify(stats));
    return stats;
  } finally {
    await schedule(db);
  }
}
