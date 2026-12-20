import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { initialize, records } from "../records.js";
import { initIdentity } from "../identity.js";
import { initReminders, reminder, deliver, schedule } from "../reminders.js";
import { compareScores } from "../score-push.js";
import { dailyBoard } from "../daily-replay.js";
import { solve, score } from "../public/rules.js";
import { calendar } from "../calendar.js";

const a = "a123456789",
  b = "b123456789",
  c = "c123456789";
const now = Date.parse("2026-12-18T03:00:00Z");
const day = "2026-12-17",
  zone = "America/Los_Angeles";
const device = crypto.randomUUID();
function setup() {
  const conn = new DatabaseSync(":memory:");
  conn.exec("PRAGMA foreign_keys=ON");
  const sql = {
    exec(q, ...values) {
      return q.includes("CREATE TABLE") ? conn.exec(q) : conn.prepare(q).all(...values);
    },
  };
  initialize(sql);
  initIdentity(sql);
  initReminders(sql);
  const map = new Map();
  const db = {
    sql,
    kv: { get: (k) => map.get(k), put: (k, v) => map.set(k, v) },
    transactionSync: (fn) => fn(),
    setAlarm(t) {
      this.at = t;
    },
    deleteAlarm() {
      this.at = null;
    },
  };
  const send = (owner, type, data = {}, at = now) =>
    records(sql, owner, { type, zone, ...data }, at);
  const rename = (owner, handle) =>
    send(owner, "profile", { name: handle, handle, cat: 2, look: [1, 2, 3, 4] });
  for (const [member, handle] of [
    [a, "nifty"],
    [b, "sprout"],
    [c, "echo"],
  ]) {
    sql.exec("INSERT INTO members VALUES(?,?)", member, "private-" + member);
    rename(member, handle);
  }
  function link() {
    const [{ id }] = send(a, "invite", { handle: "@SPROUT" }).contacts;
    send(b, "accept", { id });
    return id;
  }
  const play = (player, points, end) => {
    // Build actual one-point moves. Finishing now replays the ledger, so
    // directly setting points would test an invalid submission.
    const board = dailyBoard("4:1268", 2);
    sql.exec(
      "INSERT OR IGNORE INTO puzzles VALUES(?,?,?)",
      day,
      JSON.stringify(board),
      JSON.stringify(send(player, "today").settings),
    );
    const { starts } = send(player, "start", { day });
    const moves = [...solve(board)].filter(([word]) => score(word) === 1);
    assert.ok(moves.length >= points);
    for (const [, path] of moves.slice(0, points)) send(player, "word", { day, path }, starts);
    if (end) send(player, "finish", { day }, now + end);
  };
  return { db, sql, send, link, rename, play };
}

test("invites require exact handles and mutual consent, stay private and survive renames", () => {
  const { send, rename } = setup();
  assert.throws(() => send("guest", "friends"));
  assert.throws(() => send("guest", "leaders", { scope: "friends" }));
  assert.throws(() => send(a, "invite", { handle: "@nifty" }), /own/);
  assert.throws(() => send(a, "invite", { handle: "spr" }), /No player/);
  const [{ id }] = send(a, "invite", { handle: "@SpRoUt" }).contacts;
  assert.equal(send(b, "history").requests, 1);
  assert.throws(() => send(b, "invite", { handle: "nifty" }), /request/);
  assert.throws(() => send(a, "accept", { id }));
  assert.throws(() => send(c, "accept", { id }));
  assert.throws(() => send(c, "cancelInvite", { id }));
  assert.deepEqual(send(c, "friends").contacts, []);
  send(b, "accept", { id });
  assert.throws(() => send(a, "cancelInvite", { id }));
  assert.throws(() => send(c, "removeFriend", { id }));
  rename(b, "rocket");
  rename(c, "sprout");
  const data = send(a, "friends");
  assert.equal(data.contacts[0].handle, "rocket");
  assert(!JSON.stringify(data).includes(b));
  assert.equal(send(c, "friends").contacts.length, 0);
  send(a, "removeFriend", { id });
  assert.deepEqual(send(b, "friends").contacts, []);
  for (const [player, action] of [
    [a, "cancelInvite"],
    [b, "decline"],
  ]) {
    const [{ id }] = send(a, "invite", { handle: "rocket" }).contacts;
    send(player, action, { id });
    assert.throws(() => send(b, "accept", { id }));
  }
});

test("rank inside the accepted circle, excluding a global winner, pending requests and unfinished runs", () => {
  const { send, link, play } = setup();
  link();
  send(a, "invite", { handle: "echo" });
  play(a, 2, 4000);
  play(b, 2, 6000);
  play(c, 54, 4000);
  const sorted = (ms) => send(a, "leaders", { day, scope: "friends" }, now + ms);
  assert.equal(sorted(5000).total, 1);
  assert.deepEqual(
    sorted(7000).leaders.map((p) => p.place),
    [1, 1],
  );
  assert.deepEqual(
    send(b, "leaders", { day }, now + 7000).leaders.map((p) => p.place),
    [1, 2, 2],
  );
});

test("calendar date changes at local midnight, including DST and fractional offsets", () => {
  for (const [tz, from, until] of [
    ["America/Los_Angeles", "2026-03-08T08:00Z", "2026-03-09T07:00Z"],
    ["America/Los_Angeles", "2026-11-01T07:00Z", "2026-11-02T08:00Z"],
    ["Asia/Kathmandu", "2026-12-17T13:00Z", "2026-12-17T18:15Z"],
    ["Pacific/Kiritimati", "2026-12-17T11:00Z", "2026-12-18T10:00Z"],
  ]) {
    const c = calendar(tz),
      t = Date.parse(until);
    assert.equal(c.midnight(Date.parse(from)), t);
    assert.notEqual(c.date(t - 1), c.date(t));
  }
  assert.throws(() => calendar("fake/Zone"));
  const { send } = setup();
  const edge = Date.parse("2026-12-18T08:00Z");
  const local = send(a, "today", {}, edge - 1);
  assert.equal(local.day, day);
  assert.equal(local.resetsAt, edge);
  assert.equal(send(a, "today", {}, edge).day, "2026-12-18");
  assert.equal(send(a, "today", { zone: "Asia/Tokyo" }).day, "2026-12-18");
  assert.throws(() => send(a, "start", { day: "2026-12-18" }));
  const previous = send(a, "start", { day }, edge - 4000);
  const old = send(a, "sync", { day }, edge);
  assert.equal(old.ends, previous.ends);
  send(b, "start", { day, zone: "Asia/Tokyo" }, now - 86400000);
  assert.deepEqual(send(b, "sync", { day }).board, old.board);
  send(a, "finish", { day }, edge + 1);
  assert.equal(send(a, "history", {}, edge + 2).streak, 1);
  const tokyo = send(c, "start", { day: "2026-12-18", zone: "Asia/Tokyo" });
  assert.equal(send(c, "sync", { day: "2026-12-18" }).ends, tokyo.ends);
  assert.equal(send(c, "start", { day: "2026-12-18" }, edge).ends, tokyo.ends);
});
const endpoint = "https://web.push.apple.com/test";
async function subscribe(db, daily = false) {
  const proof = { session: "session-a", handle: "private-" + a };
  db.sql.exec("INSERT INTO sessions VALUES(?,?,?)", proof.session, a, Date.now() + 600000);
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ]);
  const p256dh = Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)).toString(
    "base64url",
  );
  const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");
  const cmd = {
    type: "setReminder",
    zone,
    device,
    time: "19:00",
    endpoint,
    daily,
    scores: true,
    keys: { p256dh, auth },
  };
  await reminder(db, proof, cmd);
  db.sql.exec("UPDATE score_devices SET since=?", now - 1);
  return { proof, cmd };
}

function testCommand({ keys }) {
  return { type: "testPush", device, endpoint, keys, testId: crypto.randomUUID() };
}

test("a test push works after playing, without touching alerts, preferences or alarms", async () => {
  const { db, sql, play } = setup();
  const { proof, cmd } = await subscribe(db);
  await reminder(db, proof, { ...cmd, daily: true, scores: false });
  play(a, 9, 120000);
  const snapshot = () => [
    db.at,
    ...["reminders", "score_devices", "finishes", "score_alerts"].map((table) =>
      sql.exec(`SELECT * FROM ${table}`),
    ),
  ];
  const before = snapshot();
  const request = testCommand(cmd);
  const calls = [];
  const send = async (url, options) => {
    calls.push({ url, ...options });
    return new Response(null, { status: 201 });
  };
  assert.deepEqual(await reminder(db, proof, request, send), { accepted: true });
  await assert.rejects(reminder(db, proof, testCommand(cmd), send), /15 seconds/);
  assert.equal(calls.length, 1);
  const [push] = calls;
  assert.equal(push.url, endpoint);
  assert.equal(push.headers.TTL, "60");
  assert.equal(push.headers.Urgency, "high");
  assert.equal(push.headers["Content-Encoding"], "aes128gcm");
  assert.ok(push.body.length && !Buffer.from(push.body).includes(request.testId));
  assert.deepEqual(snapshot(), before);
});

test("only the signed-in owner can test a matching active device and endpoint", async () => {
  const { db, sql } = setup();
  const { proof, cmd } = await subscribe(db);
  const other = { session: "session-b", handle: "private-" + b };
  sql.exec("INSERT INTO sessions VALUES(?,?,?)", other.session, b, Date.now() + 600000);
  const request = testCommand(cmd);
  let calls = 0;
  const send = async () => {
    calls++;
    return new Response(null, { status: 201 });
  };
  for (const who of [{ guest: true }, other, { ...proof, session: "expired" }])
    await assert.rejects(reminder(db, who, request, send));
  for (const patch of [
    { device: crypto.randomUUID() },
    { endpoint: endpoint + "-other" },
    { keys: null },
    { testId: "invalid" },
  ])
    await assert.rejects(reminder(db, proof, { ...request, ...patch }, send));
  await reminder(db, proof, { type: "disableReminder", device });
  await assert.rejects(reminder(db, proof, request, send), /off and back on/);
  assert.equal(calls, 0);
});

test("refused test pushes surface failure without retries or removing subscriptions", async () => {
  for (const status of [404, 410, 429, 503]) {
    const { db } = setup();
    const { proof, cmd } = await subscribe(db);
    let calls = 0;
    const send = async () => {
      calls++;
      return new Response(null, { status });
    };
    await assert.rejects(
      reminder(db, proof, testCommand(cmd), send),
      status === 404 || status === 410 ? /off and back on/ : /try again/i,
    );
    assert.equal(calls, 1);
    assert.equal((await reminder(db, proof, { type: "reminder", device })).scores, true);
  }
});

test("only one encrypted alert on a strict overtake for a prior score, including automatic finishes", async () => {
  for (const scenario of [
    "early",
    "timeout",
    "tie",
    "lower",
    "later",
    "stranger",
    "removed",
    "off",
    "retry",
    "different board",
    "during round",
  ]) {
    const { db, sql, link, send, play } = setup();
    const { proof, cmd } = await subscribe(db);
    if (scenario === "during round") play(b, 10);
    const id = link();
    play(a, 5, scenario === "later" ? 9000 : 5000);
    if (scenario !== "during round")
      play(
        scenario === "stranger" ? c : b,
        scenario === "tie" ? 5 : scenario === "lower" ? 3 : 10,
        scenario === "timeout" ? null : 7000,
      );
    if (scenario === "different board")
      sql.exec("UPDATE runs SET token='2026-12-16' WHERE owner=?", a);
    const due = now + (["timeout", "during round"].includes(scenario) ? 123000 : 10000);
    await schedule(db);
    assert.equal(db.at, now + 5000 + (scenario === "later" ? 2000 : 0));
    compareScores(db, due - 1);
    if (scenario === "removed") send(a, "removeFriend", { id }, due);
    if (scenario === "off") await reminder(db, proof, { ...cmd, scores: false, daily: true });
    let hits = 0;
    const post = async (url, init) => {
      assert.equal(url, endpoint);
      assert.equal(init.headers["Content-Encoding"], "aes128gcm");
      assert(!Buffer.from(init.body).includes("sprout"));
      hits++;
      return new Response(null, { status: scenario === "retry" && hits === 1 ? 503 : 201 });
    };
    await deliver(db, post, () => due);
    await deliver(db, post, () => due + 1);
    await deliver(db, post, () => due + 61000);
    assert.equal(
      hits,
      scenario === "retry" ? 2 : ["early", "timeout", "during round"].includes(scenario) ? 1 : 0,
      scenario,
    );
  }
});

test("keep local reminders separate from optional score notifications across UTC midnight", async () => {
  const { db, sql, send } = setup();
  const { proof, cmd } = await subscribe(db, true);
  const state = () => reminder(db, proof, { type: "reminder", device });
  assert.equal((await state()).scores, true);
  assert.equal((await state()).daily, true);
  await reminder(db, proof, { ...cmd, scores: false, daily: true });
  assert.equal((await state()).scores, false);
  assert.equal((await state()).daily, true);
  sql.exec("UPDATE reminders SET due=?", now);
  send(a, "start", { day }, now - 1);
  let hits = 0;
  await deliver(
    db,
    async () => {
      hits++;
      return new Response(null, { status: 201 });
    },
    () => now,
  );
  assert.equal(hits, 0);
  assert.equal(db.at, now + 86400000);
  await reminder(db, proof, { ...cmd, daily: false });
  assert.equal((await state()).daily, false);
  assert.equal(db.at, null);
  await reminder(db, proof, { type: "disableReminder", device });
  assert.equal((await state()).enabled, false);
  assert.equal(sql.exec("SELECT * FROM score_devices").length, 0);
});

test("invite and score links show only the current profile and need deliberate mutual consent", () => {
  const { send, play, rename, sql } = setup();
  const { link } = send(a, "friends");
  assert.match(link, /^[a-f0-9]{32}$/);
  assert.equal(send(a, "friends").link, link);
  play(a, 22, 4800);
  const share = () => send(a, "share", { day }, now + 5000);
  const { id: score } = share();
  assert.deepEqual(share(), { id: score, social: true });
  const view = (player, fields = { link }) => send(player, "today", fields).inviter;
  assert.equal(view(a).state, "self");
  assert.deepEqual(view("guest"), { ...send(a, "today").who, state: "open" });
  assert.equal(view(b, { score: link }), undefined);
  assert.equal(view(b, { link: score }), undefined);
  assert.equal(view(b, { score: "bad" }), undefined);
  assert.throws(() => send("guest", "invite", { score }), /Sign in/);
  assert.throws(() => send(a, "invite", { link }), /own/);
  assert.equal(send(a, "history").requests, 0);
  rename(a, "rocket");
  rename(c, "nifty");
  assert.equal(view(b, { score }).handle, "rocket");
  send(b, "invite", { score });
  assert.equal(view(b).state, "outgoing");
  assert.equal(send(c, "history").requests, 0);
  assert.throws(() => send(b, "invite", { link }), /already/);
  const incoming = view(a, { link: send(b, "friends").link });
  assert.equal(incoming.state, "incoming");
  send(a, "accept", { id: incoming.id });
  assert.equal(view(b, { score }).state, "friend");
  assert.throws(() => send(b, "rotateLink", { link }));
  const next = send(a, "rotateLink", { link });
  assert.notEqual(next.link, link);
  assert.throws(() => send(a, "rotateLink", { link }));
  assert.equal(view(c), undefined);
  assert.equal(view(c, { score }), undefined);
  assert.throws(() => send(c, "invite", { score, handle: "rocket" }), /available/);
  assert.equal(view(b, { link: next.link }).state, "friend");
  assert.equal(
    JSON.parse(sql.exec("SELECT card FROM portrait_tickets WHERE id=?", score)[0].card).points,
    22,
  );
  const second = share().id;
  assert.notEqual(second, score);
  send(a, "resetProfile");
  rename(a, "rocket");
  assert.equal(view(c, { link: next.link }), undefined);
  assert.equal(view(c, { score: second }), undefined);
  assert.notEqual(share().id, second);
});

test("guest and pre-invite portrait scores never acquire an inviter", () => {
  const { send, play, sql } = setup();
  play("guest", 8, 4100);
  const anon = send("guest", "share", { day }, now + 5101);
  assert.equal(send(a, "today", { score: anon.id }).inviter, undefined);
  play(b, 9, 4100);
  const legacy = "e".repeat(32);
  sql.exec(
    "INSERT INTO portrait_tickets SELECT id,?,?,? FROM runs WHERE owner=?",
    "2-1-2-3-4",
    legacy,
    "{}",
    b,
  );
  assert.notEqual(send(b, "share", { day }, now + 5101).id, legacy);
  assert.equal(send(a, "today", { score: legacy }).inviter, undefined);
});
