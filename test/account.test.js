import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { initialize, records } from "../records.js";
import { begin, finish, initIdentity, resolveOwner } from "../identity.js";

function setup() {
  const db = new DatabaseSync(":memory:");
  const sql = {
    exec: (query, ...values) =>
      values.length || query.startsWith("PRAGMA")
        ? db.prepare(query).all(...values)
        : db.exec(query),
  };
  initialize(sql);
  initIdentity(sql);
  return { sql, transactionSync: (fn) => fn() };
}
const owner = "eeabcc339";
const proof = { guest: owner, session: "" };
const origin = "https://frantic.mistystep.io";
const now = Date.now();
const day = new Date(now).toISOString().slice(0, 10);

test("sharing is opt-in, stable and limited to a finished, server-scored daily", () => {
  const { sql } = setup();
  const share = { type: "share", day, points: 999, name: "Private", words: ["RACE"], streak: 700 };
  const { ends } = records(sql, owner, { type: "start", day }, now);
  assert.throws(() => records(sql, owner, share, ends - 1));
  assert.throws(() => records(sql, "00000", share, ends));
  const { id } = records(sql, owner, share, ends);
  assert.match(id, /^[a-f0-9]{32}$/);
  assert.deepEqual({ ...records(sql, owner, share, ends + 1) }, { id });
  const [entry] = sql.exec("SELECT card FROM tickets WHERE id=?", id);
  assert.deepEqual(JSON.parse(entry.card), {
    day,
    cat: parseInt(owner.slice(0, 4), 16) % 24,
    points: 0,
    count: 0,
    longest: 0,
    streak: 1,
  });
});

test("old guest keys cannot open upgraded accounts, session selectors cannot cross profiles", () => {
  const { sql } = setup();
  assert.equal(resolveOwner(sql, proof, now), owner);
  const { ends } = records(sql, owner, { type: "start", day }, now);
  initialize(sql);
  initIdentity(sql);
  sql.exec("INSERT INTO members VALUES(?,?)", owner, "a");
  sql.exec("INSERT INTO sessions VALUES(?,?,?)", "s", owner, ends);
  assert.throws(() => resolveOwner(sql, proof, now));
  assert.throws(() => resolveOwner(sql, { handle: "a", session: "wrong" }, now));
  assert.throws(() => resolveOwner(sql, { handle: "other", session: "s" }, now));
  const auth = { handle: "a", session: "s" };
  assert.equal(
    records(sql, resolveOwner(sql, auth, now), { type: "start", day }, now + 50).ends,
    ends,
  );
  assert.throws(() => resolveOwner(sql, auth, ends));
});

test("registration requires a discoverable, verified passkey and a fresh single-use challenge", async () => {
  const db = setup();
  const reg = await begin(db, origin, "register", proof, "one");
  assert.equal(reg.rp.id, "frantic.mistystep.io");
  assert.equal(reg.authenticatorSelection.userVerification, "required");
  assert.equal(reg.authenticatorSelection.residentKey, "required");
  await assert.rejects(finish(db, "https://other.invalid", proof, "one", { id: "x" }, "session"));
  await assert.rejects(finish(db, origin, proof, "one", { id: "x" }, "session"), /expired/);
  const login = await begin(db, origin, "login", proof, "two");
  assert.equal(login.userVerification, "required");
  db.sql.exec("UPDATE challenges SET expires=0 WHERE hash=?", "two");
  await assert.rejects(finish(db, origin, proof, "two", { id: "x" }, "session"), /expired/);
  assert.equal(resolveOwner(db.sql, proof, now), owner);
  assert.throws(() => resolveOwner(db.sql, { session: "session", handle: "a" }, now));
});
