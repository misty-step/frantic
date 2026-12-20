import { test } from "node:test";
import assert from "node:assert/strict";
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import { gen, property } from "@anomaly/tear/pbt";
import { DatabaseSync } from "node:sqlite";
import { initialize, records } from "../records.js";
import { initIdentity } from "../identity.js";
import {
  initReminders,
  nextTime,
  pushUrl,
  deliver,
  reminder,
  reminderHealth,
  authorization,
} from "../reminders.js";

const owner = "ff113355ffee",
  second = "fc245e81";
const proof = { handle: "private-id", session: "session" };
function setup() {
  const db = new DatabaseSync(":memory:");
  const sql = {
    exec: (q, ...args) =>
      args.length || q.startsWith("SELECT") || q.startsWith("PRAGMA")
        ? db.prepare(q).all(...args)
        : db.exec(q),
  };
  initialize(sql);
  initIdentity(sql);
  initReminders(sql);
  sql.exec("INSERT INTO members VALUES(?,?),(?,?)", owner, proof.handle, second, "other-id");
  sql.exec("INSERT INTO sessions VALUES(?,?,?)", proof.session, owner, Date.now() + 100000);
  const map = new Map();
  return {
    sql,
    kv: { get: (k) => map.get(k), put: (k, v) => map.set(k, v) },
    transactionSync: (fn) => fn(),
    setAlarm(at) {
      this.alarm = at;
    },
    deleteAlarm() {
      this.alarm = null;
    },
  };
}
const change = { type: "profile", name: "Fur Elise", handle: "@Elise", cat: 7, look: [2, 1, 4, 2] };
const now = Date.parse("2027-01-12T13:15:00Z"),
  day = "2027-01-12";

test("only a member owns a public identity, with atomic unique and case-normalized handles", () => {
  const { sql } = setup();
  const call = (user, cmd) => records(sql, user, cmd, now);
  assert.throws(() => call("guest", change), /Sign in/);
  assert.equal(call(owner, change).handle, "elise");
  assert.throws(() => call(second, { ...change, handle: "ELISE" }), /taken/);
  for (const invalid of [
    { name: "\u202Efoo" },
    { name: "<img>" },
    { name: "   " },
    { handle: "xx" },
    { handle: "x.y" },
    { cat: 24 },
    { look: [0, 1, 0, -1] },
    { look: [1, 2, [], 1] },
  ]) {
    assert.throws(() => call(owner, { ...change, ...invalid }));
  }
  const before = call(owner, { type: "start", day });
  call(owner, { ...change, handle: "another" });
  const run = call(owner, { type: "start", day });
  assert.equal(run.ends, before.ends);
  assert.equal(run.players[0].handle, "another");
  call(second, change);
  const board = records(sql, second, { type: "leaders", day }, run.ends);
  assert.deepEqual(board.leaders[0], {
    name: "Fur Elise",
    handle: "another",
    cat: 7,
    look: change.look,
    points: 0,
    count: 0,
    place: 1,
    me: false,
  });
  call(owner, { type: "resetProfile" });
  assert.equal(call(owner, { type: "history" }).who.handle, undefined);
});

test("previously shared artwork stays intact and new links carry only the chosen portrait and stats", () => {
  const { sql } = setup();
  const { ends } = records(sql, owner, { type: "start", day }, now);
  const share = () => records(sql, owner, { type: "share", day }, ends).id;
  const original = share();
  records(sql, owner, change, ends);
  const id = share();
  assert.notEqual(id, original);
  assert.equal(share(), id);
  const saved = () =>
    JSON.parse(sql.exec("SELECT card FROM portrait_tickets WHERE id=?", id)[0].card);
  assert.deepEqual(saved(), {
    day,
    cat: change.cat,
    look: change.look,
    points: 0,
    count: 0,
    longest: 0,
    streak: 1,
  });
  records(sql, owner, { ...change, cat: 2 }, ends);
  assert.notEqual(share(), id);
  assert.equal(saved().cat, 7);
  records(sql, owner, { type: "resetProfile" }, ends);
  assert.equal(share(), original);
});

test("the local clock handles DST, midnight, fractional offsets and invalid times", () => {
  const expect = (from, time, zone, iso) =>
    assert.equal(new Date(nextTime(Date.parse(from), time, zone)).toISOString(), iso);
  const pacific = "America/Los_Angeles";
  expect("2026-03-07T17:00Z", "09:00", pacific, "2026-03-08T16:00:00.000Z");
  expect("2026-10-31T16:00Z", "09:00", pacific, "2026-11-01T17:00:00.000Z");
  expect("2026-03-08T07:00Z", "02:30", pacific, "2026-03-08T10:30:00.000Z");
  expect("2026-06-10T18:00Z", "00:00", "Asia/Kathmandu", "2026-06-10T18:15:00.000Z");
  assert.throws(() => nextTime(now, "24:99", "UTC"));
  assert.throws(() => nextTime(now, "01:00", "not-a-zone"));
});

const device = "7a15041a-d452-45b1-baeb-77d531aefb25";
const endpoint = "https://web.push.apple.com/synthetic-test";
// Decode as a subscriber, independently of the sender's Web Crypto implementation.
function subscriber() {
  const client = createECDH("prime256v1");
  const point = client.generateKeys();
  const secret = randomBytes(16);
  return {
    keys: { p256dh: point.toString("base64url"), auth: secret.toString("base64url") },
    read(body) {
      const salt = body.slice(0, 16);
      const sender = body.slice(21, 21 + body[20]);
      const shared = client.computeSecret(sender);
      const info = Buffer.concat([Buffer.from("WebPush: info\0"), point, sender]);
      const ikm = hkdfSync("sha256", shared, secret, info, 32);
      const derive = (name, size) =>
        hkdfSync("sha256", ikm, salt, "Content-Encoding: " + name + "\0", size);
      const aes = createDecipheriv("aes-128-gcm", derive("aes128gcm", 16), derive("nonce", 12));
      aes.setAuthTag(body.slice(-16));
      const plain = Buffer.concat([aes.update(body.slice(21 + body[20], -16)), aes.final()]);
      assert.equal(plain.at(-1), 2);
      return JSON.parse(plain.subarray(0, -1));
    },
  };
}
const client = subscriber();
const cmd = {
  type: "setReminder",
  time: "13:15",
  zone: "UTC",
  device,
  endpoint,
  keys: client.keys,
};

test("only approved push services and signed-in accounts may schedule notifications", async () => {
  const db = setup();
  for (const value of [
    "http://web.push.apple.com/x",
    "https://web.push.apple.com.other.net/x",
    "https://someone@web.push.apple.com/x",
    "https://127.0.0.1/",
    "https://fcm.googleapis.com/other",
    "https://web.push.apple.com:8443/x",
  ])
    assert(!pushUrl(value));
  for (const value of [
    endpoint,
    "https://jmt17.google.com/fcm/send/example:test",
    "https://fcm.googleapis.com/fcm/send/example",
    "https://updates.push.services.mozilla.com/wpush/v2/test",
  ])
    assert(pushUrl(value));
  await assert.rejects(reminder(db, { guest: owner }, cmd));
  await assert.rejects(reminder(db, proof, { ...cmd, keys: undefined }), /Reconnect/);
  await assert.rejects(reminder(db, { ...proof, session: "bad" }, cmd));
  await reminder(db, proof, cmd);
  const state = await reminder(db, proof, { type: "reminder", device });
  assert.equal(state.time, "13:15");
  assert(!JSON.stringify(state).includes(endpoint));
  assert(db.alarm > Date.now());
  const auth = await authorization(db.kv, "https://web.push.apple.com", now);
  const [jwt, publicKey] = auth.slice(8).split(", k=");
  const [header, claims, sig] = jwt.split(".");
  assert.equal(publicKey, state.publicKey);
  assert.equal(JSON.parse(Buffer.from(claims, "base64url")).aud, "https://web.push.apple.com");
  const key = await crypto.subtle.importKey(
    "raw",
    Buffer.from(publicKey, "base64url"),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  assert(
    await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      Buffer.from(sig, "base64url"),
      Buffer.from(header + "." + claims),
    ),
  );
  await reminder(db, proof, { type: "disableReminder", device });
  assert.equal(db.alarm, null);
});

test("send once, skip a started puzzle, retry transient errors and prune expired subscriptions", async () => {
  for (const scenario of ["send", "started", "retry", "expired"]) {
    const db = setup();
    await reminder(db, proof, cmd);
    db.sql.exec("UPDATE reminders SET due=? WHERE device=?", now, device);
    if (scenario === "started") records(db.sql, owner, { type: "start", day }, now - 50);
    let sent = 0,
      delivered;
    const fake = async (url, init) => {
      sent++;
      delivered = { url, init };
      return new Response(null, {
        status: scenario === "expired" ? 410 : scenario === "retry" ? 503 : 201,
      });
    };
    await deliver(db, fake, () => now);
    await deliver(db, fake, () => now);
    assert.equal(sent, scenario === "started" ? 0 : 1);
    if (delivered) {
      assert.equal(delivered.url, endpoint);
      assert.deepEqual(client.read(delivered.init.body), { daily: true });
      assert.equal(delivered.init.redirect, "manual");
    }
    assert.equal(
      db.alarm,
      scenario === "expired" ? null : scenario === "retry" ? now + 300000 : now + 86400000,
    );
  }
});

test("an existing keyless reminder keeps its schedule and upgrades only from its browser", async () => {
  const db = setup();
  const { sql } = db;
  sql.exec(
    "INSERT INTO reminders(device,owner,session,endpoint,zone,time,due) VALUES(?,?,?,?,?,?,?)",
    device,
    owner,
    proof.session,
    endpoint,
    "UTC",
    cmd.time,
    now,
  );
  initReminders(sql);
  const lookup = { type: "reminder", device, endpoint, keys: client.keys };
  await reminder(db, proof, { ...lookup, endpoint: endpoint + "-wrong" });
  const calls = [];
  const send = async (_, options) => {
    calls.push(options);
    return new Response(null, { status: 201 });
  };
  await deliver(db, send, () => now);
  assert.equal(calls[0].body.length, 0);
  assert(!("Content-Encoding" in calls[0].headers));
  assert(!("Topic" in calls[0].headers));
  assert.equal(calls[0].headers.Urgency, "high");
  const before = sql.exec("SELECT * FROM reminders");
  const state = await reminder(db, proof, lookup);
  assert(state.daily && !state.scores);
  assert.deepEqual(sql.exec("SELECT * FROM reminders"), before);
  await reminder(db, proof, { ...lookup, keys: subscriber().keys });
  await deliver(db, send, () => now + 86400000);
  assert.deepEqual(client.read(calls[1].body), { daily: true });
  await reminder(db, proof, { type: "disableReminder", device });
  await reminder(db, proof, lookup);
  assert.equal(sql.exec("SELECT * FROM daily_keys").length, 0);
});

test("400 logs a bounded provider reason without exposing the subscription or retrying", async (t) => {
  const db = setup();
  await reminder(db, proof, cmd);
  db.sql.exec("UPDATE reminders SET due=?", now);
  const log = t.mock.method(console, "warn", () => {});
  const send = async () =>
    new Response("BadRequest\n" + endpoint + " " + "x".repeat(900), { status: 400 });
  await deliver(db, send, () => now);
  assert.equal(db.alarm, now + 86400000);
  const message = log.mock.calls[0].arguments.join(" ");
  assert.match(message, /400.*BadRequest/);
  assert(!message.includes("synthetic-test") && !message.includes("\n") && message.length < 550);
});

test("Daily delivery follows the latest consent and keys even with overlapping alarms", async () => {
  const other = subscriber();
  const edits = gen.array(gen.constantFrom("daily", "both", "scores", "rotate", "off"), {
    minLength: 1,
    maxLength: 8,
  });
  await property(edits, async (history) => {
    const db = setup();
    let browser = client;
    let daily = false,
      scores = false;
    for (const edit of history) {
      if (edit === "rotate") browser = browser === client ? other : client;
      daily = !["off", "scores"].includes(edit);
      scores = ["both", "scores"].includes(edit);
      const save = {
        ...cmd,
        zone: "America/Los_Angeles",
        time: "08:00",
        daily,
        scores,
        keys: browser.keys,
      };
      await reminder(db, proof, edit === "off" ? { type: "disableReminder", device } : save);
    }
    const state = await reminder(db, proof, { type: "reminder", device });
    assert.equal(state.scores, scores);
    assert.equal(state.daily, daily);
    const at = Date.parse("2026-12-18T16:00:00Z");
    if (daily) db.sql.exec("UPDATE reminders SET due=?", at);
    const calls = [];
    const send = async (_, options) => {
      calls.push(options);
      return new Response(null, { status: 201 });
    };
    const alarm = () => deliver(db, send, () => at + 740);
    await Promise.all([alarm(), alarm()]);
    assert.equal(calls.length, daily ? 1 : 0);
    if (!daily) return;
    const [{ headers, body }] = calls;
    assert.equal(headers.Urgency, "high");
    assert(!("Topic" in headers));
    assert.equal(headers["Content-Encoding"], "aes128gcm");
    assert.equal(headers["Content-Type"], "application/octet-stream");
    assert.deepEqual(browser.read(body), { daily: true });
    assert.equal(db.alarm, at + 86400000);
  }).check({
    name: "daily-delivery",
    seed: 20261218,
    maxRuns: 100,
    failureDir: "test-results/tear",
  });
});

test("rescheduling a reminder on the same day clears last so the updated time delivers", async () => {
  const db = setup();
  await reminder(db, proof, cmd);
  db.sql.exec("UPDATE reminders SET due=? WHERE device=?", now, device);
  let sent = 0;
  const send = async () => {
    sent++;
    return new Response(null, { status: 201 });
  };
  await deliver(db, send, () => now);
  assert.equal(sent, 1);
  // Reschedule for 15 minutes later on the same calendar day
  await reminder(db, proof, { ...cmd, time: "13:30" });
  const later = now + 15 * 60000;
  db.sql.exec("UPDATE reminders SET due=? WHERE device=?", later, device);
  await deliver(db, send, () => later);
  assert.equal(sent, 2);
});

test("a delayed alarm crossing midnight skips cleanly without poisoning today's scheduled reminder", async () => {
  const db = setup();
  await reminder(db, proof, { ...cmd, time: "08:00" });
  const yesterdayLate = Date.parse("2027-01-11T23:55:00Z");
  const todayMidnight = Date.parse("2027-01-12T00:05:00Z");
  const todayEight = Date.parse("2027-01-12T08:00:00Z");
  db.sql.exec("UPDATE reminders SET due=? WHERE device=?", yesterdayLate, device);
  let sent = 0;
  const send = async () => {
    sent++;
    return new Response(null, { status: 201 });
  };
  // Delayed yesterday alarm fires after midnight -> skips without marking 2027-01-12 as sent
  await deliver(db, send, () => todayMidnight);
  assert.equal(sent, 0);
  assert.equal(db.alarm, todayEight);
  // Today's 08:00 reminder still delivers on schedule
  await deliver(db, send, () => todayEight);
  assert.equal(sent, 1);
});

test("reminder lookup flags endpoint drift, testPush repairs missing daily keys, and health stays privacy-safe", async () => {
  const db = setup();
  // Seed a legacy keyless subscription
  db.sql.exec(
    "INSERT INTO reminders(device,owner,session,endpoint,zone,time,due) VALUES(?,?,?,?,?,?,?)",
    device,
    owner,
    proof.session,
    endpoint,
    "UTC",
    "13:15",
    now,
  );
  const drifted = await reminder(db, proof, {
    type: "reminder",
    device,
    endpoint: endpoint + "-new",
    keys: client.keys,
  });
  assert.equal(drifted.needsReconnect, true);
  assert.equal(reminderHealth(db, now).missingKeysDevices, 1);
  // Running a verified testPush fills in missing daily_keys without altering consent
  await reminder(
    db,
    proof,
    { type: "testPush", device, endpoint, keys: client.keys, testId: crypto.randomUUID() },
    async () => new Response(null, { status: 201 }),
  );
  assert.equal(reminderHealth(db, now).missingKeysDevices, 0);
  const calls = [];
  await deliver(
    db,
    async (u, opts) => {
      calls.push(opts);
      return new Response(null, { status: 201 });
    },
    () => now,
  );
  assert.equal(calls.length, 1);
  assert.deepEqual(client.read(calls[0].body), { daily: true });
  const health = reminderHealth(db, now);
  assert.equal(health.activeDailyDevices, 1);
  assert.equal(health.lastDailyRun.delivered, 1);
  assert.equal(health.lastDailyRun.lastStatus, 201);
  assert.equal(health.recentDays[0].delivered, 1);
  const serialized = JSON.stringify(health);
  for (const secret of [owner, device, endpoint, client.keys.p256dh, client.keys.auth, "synthetic"]) {
    assert(!serialized.includes(secret), `Health leaked ${secret}`);
  }
});
