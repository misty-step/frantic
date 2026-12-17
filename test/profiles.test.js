import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { initialize, records } from "../records.js";
import { initIdentity } from "../identity.js";
import {
  initReminders,
  nextTime,
  pushUrl,
  deliver,
  reminder,
  authorization,
} from "../reminders.js";

const owner = "ff113355ffee",
  second = "fc245e81";
const proof = { handle: "private-id", session: "session" };
function setup() {
  const db = new DatabaseSync(":memory:");
  const sql = {
    exec: (q, ...args) =>
      args.length || q.startsWith("SELECT") ? db.prepare(q).all(...args) : db.exec(q),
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
const cmd = { type: "setReminder", time: "13:15", zone: "UTC", device, endpoint };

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
      assert.equal(delivered.init.body.length, 0);
      assert.equal(delivered.init.redirect, "manual");
    }
    assert.equal(
      db.alarm,
      scenario === "expired" ? null : scenario === "retry" ? now + 300000 : now + 86400000,
    );
  }
});
