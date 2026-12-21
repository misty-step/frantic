import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { gen, property } from "@anomaly/tear/pbt";
import { initialize, records } from "../records.js";
import { initIdentity, legacyPasskey, link, ownerOf, resolveOwner } from "../identity.js";
import { initReminders, reminder } from "../reminders.js";
import { importPasskey, readSession, sessionToken } from "../auth.js";
import { createAuth } from "../better-auth.js";

function ledger() {
  const db = new DatabaseSync(":memory:");
  const sql = {
    exec: (query, ...values) =>
      query.includes("CREATE TABLE") || query.startsWith("ALTER")
        ? db.exec(query)
        : db.prepare(query).all(...values),
  };
  initialize(sql);
  initIdentity(sql);
  initReminders(sql);
  return sql;
}
const now = Date.parse("2026-12-21T18:00:00Z");
const today = "2026-12-21";
const phone = "aaaa1111",
  laptop = "bbbb2222",
  user = "betterAuthUserId0001",
  other = "betterAuthUserId0002";
const signedIn = (userId) => ({ handle: userId, userId, session: "s" });
const history = (sql, owner) => records(sql, owner, { type: "history" }, now + 1e6);
function play(sql, owner, day = today) {
  const at = Date.parse(day + "T12:00:00Z");
  records(sql, owner, { type: "start", day }, at);
  records(sql, owner, { type: "finish", day }, at + 4000);
}
function tour(sql, owner, token, points) {
  records(
    sql,
    owner,
    {
      type: "record",
      kind: "tour",
      token,
      seed: "M3WJ5X",
      city: 2,
      gig: 1,
      word: "CAT",
      best: points,
      points,
      count: 1,
      won: false,
    },
    now,
  );
}
const tourId = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");

test("a first sign-in keeps the guest history in place and retires the guest key", () => {
  const sql = ledger();
  play(sql, phone, "2026-12-20");
  play(sql, phone);
  assert.equal(resolveOwner(sql, { guest: phone }), phone);
  assert.equal(link(sql, user, phone), phone);
  assert.equal(history(sql, phone).streak, 2);
  assert.throws(() => resolveOwner(sql, { guest: phone }), /Sign in/);
  assert.equal(resolveOwner(sql, signedIn(user)), phone);
  assert.throws(() => resolveOwner(sql, { handle: user, session: "s" }), /Sign in/);
  assert.throws(() => resolveOwner(sql, { handle: user, userId: other }), /Sign in/);
});

test("a second device merges streaks, tours and stats once, and re-sync changes nothing", () => {
  const sql = ledger();
  play(sql, phone, "2026-12-19");
  play(sql, phone);
  tour(sql, phone, tourId(1), 40);
  play(sql, laptop, "2026-12-20");
  play(sql, laptop); // Same Daily on both devices: the account keeps its attempt.
  tour(sql, laptop, tourId(2), 90);
  const account = link(sql, user, phone);
  assert.equal(history(sql, account).streak, 1);
  assert.equal(link(sql, user, laptop), account);
  const merged = history(sql, account);
  assert.equal(merged.streak, 3);
  assert.equal(merged.games, 5);
  assert.equal(merged.dashboard.tour.highestGigScore ?? 90, 90);
  assert.equal(merged.items.filter((g) => g.kind === "tour").length, 2);
  // Nothing was deleted: only the duplicate Daily stays with the retired guest.
  assert.equal(sql.exec("SELECT count(*) AS n FROM runs")[0].n, 6);
  for (let i = 0; i < 2; i++) link(sql, user, laptop);
  assert.deepEqual(history(sql, account), merged);
  assert.throws(() => resolveOwner(sql, { guest: laptop }), /Sign in/);
});

test("another account can never take a claimed or merged guest history", () => {
  const sql = ledger();
  play(sql, phone);
  play(sql, laptop, "2026-12-20");
  link(sql, user, phone);
  link(sql, user, laptop);
  for (const claimed of [phone, laptop]) {
    const theirs = link(sql, other, claimed);
    assert.notEqual(theirs, ownerOf(sql, user));
    assert.equal(history(sql, theirs).games, 0);
  }
});

// Stateful invariant: any order of play and sign-in on any device never loses a
// run, never moves one between accounts and never reopens a retired guest key.
const devices = ["a1", "b2", "c3"];
const users = [user, other];
const steps = gen.array(
  gen.record({
    op: gen.constantFrom("play", "signIn"),
    device: gen.int({ min: 0, max: 2 }),
    user: gen.int({ min: 0, max: 1 }),
  }),
  { minLength: 1, maxLength: 24 },
);
function replayDevices(actions) {
  const sql = ledger();
  let played = 0;
  const retired = new Set();
  for (const action of actions) {
    const guest = devices[action.device] + "f".repeat(8);
    if (action.op === "signIn") {
      link(sql, users[action.user], guest);
      retired.add(guest);
    } else if (!retired.has(guest)) {
      tour(sql, resolveOwner(sql, { guest }), tourId(++played), 5);
    }
    assert.equal(sql.exec("SELECT count(*) AS n FROM runs")[0].n, played, "a run was lost");
    for (const key of retired)
      assert.throws(() => resolveOwner(sql, { guest: key }), "a retired guest key still works");
    const owners = users.map((u) => ownerOf(sql, u)).filter(Boolean);
    assert.equal(new Set(owners).size, owners.length, "two accounts share a history");
    for (const row of sql.exec("SELECT owner FROM runs"))
      assert(owners.includes(row.owner) || !retired.has(row.owner), "signed-in play was stranded");
  }
}

test("guest merge invariants hold across arbitrary histories", async () => {
  await property(steps, replayDevices).check({
    name: "guest-merge",
    seed: 20261221,
    maxRuns: 200,
    failureDir: "test-results/tear",
  });
});

test("sessions have a full Better Auth lifecycle over its real schema", async () => {
  const database = new DatabaseSync(":memory:");
  database.exec(readFileSync(new URL("../migrations/0001_auth.sql", import.meta.url), "utf8"));
  const outbox = [];
  const env = {
    DB: database,
    BETTER_AUTH_SECRET: "t".repeat(40),
    EMAIL_FROM: "frantic@example.test",
    EMAIL: { send: async (mail) => outbox.push(mail) },
  };
  const origin = "https://frantic.example.test";
  const auth = createAuth(env, origin);
  const call = (path, init = {}) =>
    auth.handler(
      new Request(origin + "/api/auth/" + path, {
        ...init,
        headers: { origin, "content-type": "application/json", ...init.headers },
      }),
    );
  const sent = await call("sign-in/magic-link", {
    method: "POST",
    body: JSON.stringify({ email: "cat@example.test", callbackURL: "/?signed-in=1" }),
  });
  assert.equal(sent.status, 200);
  const [{ text }] = outbox;
  const link_ = new URL(text.match(/https:\S+/)[0]);
  const verify = () => auth.handler(new Request(link_, { headers: { origin } }));
  const first = await verify();
  assert.equal(first.status, 302);
  assert.match(first.headers.get("location"), /\/\?signed-in=1$/);
  const cookie = first.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  const request = new Request(origin, { headers: { cookie } });
  assert.match(sessionToken(request), /^\w+$/);
  const session = await auth.api.getSession({ headers: request.headers });
  assert.equal(session.user.email, "cat@example.test");
  // A link works once.
  assert.match((await verify()).headers.get("location"), /error/);
  await call("sign-out", { method: "POST", body: "{}", headers: { cookie } });
  assert.equal(database.prepare('SELECT count(*) AS n FROM "session"').get().n, 0);
  assert.equal(await readSession(new Request(origin), env), null);
});

test("a passkey saved before Better Auth is imported once under the same user ID", async () => {
  const sql = ledger();
  sql.exec("INSERT INTO members VALUES(?,?)", phone, "legacyHandle_0000001");
  sql.exec("INSERT INTO credentials VALUES(?,?,?,?)", "cred-1", phone, new Uint8Array([1, 2]), 7);
  const database = new DatabaseSync(":memory:");
  database.exec(readFileSync(new URL("../migrations/0001_auth.sql", import.meta.url), "utf8"));
  const bound = (query, values = []) => ({
    bind: (...next) => bound(query, next),
    first: async () => database.prepare(query).get(...values) ?? null,
    run: async () => database.prepare(query).run(...values),
  });
  const d1 = { prepare: bound, batch: async (all) => Promise.all(all.map((s) => s.run())) };
  const remote = { legacyPasskey: async (id) => legacyPasskey(sql, id) };
  for (const id of ["unknown", "cred-1", "cred-1", undefined]) await importPasskey(d1, remote, id);
  const [key, extra] = database.prepare('SELECT * FROM "passkey"').all();
  assert.equal(extra, undefined);
  assert.equal(key.userId, "legacyHandle_0000001");
  assert.equal(key.publicKey, "AQI=");
  assert.equal(key.counter, 7);
  assert.equal(database.prepare('SELECT count(*) AS n FROM "user"').get().n, 1);
});

test("notification choices follow the account to every subscribed device", async () => {
  const sql = ledger();
  link(sql, user, phone);
  const db = {
    sql,
    kv: new Map(),
    transactionSync: (fn) => fn(),
    setAlarm() {},
    deleteAlarm() {},
  };
  db.kv.put = db.kv.set;
  const proof = signedIn(user);
  const keys = { p256dh: "p".repeat(87), auth: "a".repeat(22) };
  const save = (device, extra) =>
    reminder(db, proof, {
      type: "setReminder",
      device,
      keys,
      zone: "America/Chicago",
      endpoint: "https://web.push.apple.com/" + device.slice(0, 8),
      time: "09:00",
      daily: true,
      scores: false,
      ...extra,
    });
  const d1 = "11111111-1111-4111-8111-111111111111",
    d2 = "22222222-2222-4222-8222-222222222222",
    d3 = "33333333-3333-4333-8333-333333333333";
  await save(d1);
  const unsubscribed = await reminder(db, proof, { type: "reminder", device: d2 });
  assert.deepEqual(
    [unsubscribed.enabled, unsubscribed.daily, unsubscribed.scores, unsubscribed.time],
    [false, true, false, "09:00"],
  );
  await save(d2, { time: "20:30", scores: true, zone: "Europe/Paris" });
  for (const device of [d1, d2]) {
    const state = await reminder(db, proof, { type: "reminder", device });
    assert.deepEqual([state.time, state.daily, state.scores], ["20:30", true, true]);
  }
  assert.equal((await reminder(db, proof, { type: "reminder", device: d1 })).zone, "America/Chicago");
  await save(d1, { daily: false, scores: true, time: "20:30" });
  assert.equal((await reminder(db, proof, { type: "reminder", device: d2 })).daily, false);
  await reminder(db, proof, { type: "disableReminder", device: d1 });
  assert.equal((await reminder(db, proof, { type: "reminder", device: d2 })).enabled, true);
  const fresh = await reminder(db, proof, { type: "reminder", device: d3 });
  assert.deepEqual([fresh.synced, fresh.time, fresh.scores], [true, "20:30", true]);
  await reminder(db, proof, { type: "disableReminder", device: d2 });
  const off = await reminder(db, proof, { type: "reminder", device: d3 });
  assert.deepEqual([off.synced, off.daily, off.scores], [false, false, false]);
});
