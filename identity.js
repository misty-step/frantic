import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { check } from "./public/round.js";
import { profile } from "./records.js";

export const sessionAge = 30 * 86400;
export const challengeAge = 180;
export const expired = "Sign in again to open your games.";

export function initIdentity(sql) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS members (owner TEXT PRIMARY KEY, handle TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS credentials (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, publicKey BLOB NOT NULL, counter INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS keys_by_owner ON credentials(owner);
    CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
    CREATE TABLE IF NOT EXISTS challenges (hash TEXT PRIMARY KEY, flow TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS challenge_expiry ON challenges(expires);
  `);
}

const first = (sql, query, ...args) => [...sql.exec(query, ...args)][0];
const member = (sql, owner) => first(sql, "SELECT handle FROM members WHERE owner=?", owner);

// A selector tells us which history the browser intended to update, including
// delayed offline writes. Only the HttpOnly session authorizes a member.
export function resolveOwner(sql, proof, now) {
  if (proof.guest) {
    check(!member(sql, proof.guest), expired);
    return proof.guest;
  }
  const row = first(
    sql,
    `SELECT sessions.owner FROM sessions JOIN members USING(owner)
     WHERE hash=? AND handle=? AND expires>?`,
    proof.session,
    proof.handle,
    now,
  );
  check(row, expired);
  return row.owner;
}

export async function begin(db, origin, action, proof, hash) {
  const sql = db.sql;
  const rpID = new URL(origin).hostname;
  const flow = { action, origin };
  let options;
  if (action === "login") {
    options = await generateAuthenticationOptions({ rpID, userVerification: "required" });
  } else {
    const owner = resolveOwner(sql, proof, Date.now());
    if (!proof.guest) {
      const active = first(sql, "SELECT expires FROM sessions WHERE hash=?", proof.session);
      check(
        active.expires > Date.now() + (sessionAge - 300) * 1000,
        "For your protection, sign out and sign back in before adding a passkey.",
      );
      flow.session = proof.session;
    }
    const keys = [...sql.exec("SELECT id FROM credentials WHERE owner=?", owner)];
    check(keys.length < 8, "This account already has eight passkeys.");
    const handle = member(sql, owner)?.handle;
    const name = profile(sql, owner).name;
    options = await generateRegistrationOptions({
      rpName: "Frantic",
      rpID,
      userName: name,
      userDisplayName: name,
      userID: handle ? decode(handle) : undefined,
      excludeCredentials: keys,
      attestationType: "none",
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
    });
    flow.owner = owner;
    flow.handle = options.user.id;
  }
  flow.challenge = options.challenge;
  const now = Date.now();
  db.transactionSync(() => {
    sql.exec("DELETE FROM challenges WHERE expires<=?", now);
    sql.exec("DELETE FROM sessions WHERE expires<=?", now);
    sql.exec(
      "INSERT INTO challenges VALUES(?,?,?)",
      hash,
      JSON.stringify(flow),
      now + challengeAge * 1000,
    );
  });
  return options;
}

function decode(s) {
  return Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
}

export async function finish(db, origin, proof, hash, response, session) {
  const sql = db.sql;
  // Consume the browser-bound challenge before any verification await. Even a
  // failed ceremony needs a fresh challenge.
  const saved = first(
    sql,
    "DELETE FROM challenges WHERE hash=? AND expires>? RETURNING flow",
    hash,
    Date.now(),
  );
  check(saved, "That request expired. Please try again.");
  const flow = JSON.parse(saved.flow);
  check(flow.origin === origin && typeof response?.id === "string");
  const expected = {
    response,
    expectedChallenge: flow.challenge,
    expectedOrigin: origin,
    expectedRPID: new URL(origin).hostname,
    requireUserVerification: true,
  };
  const failed = "Couldn’t verify this passkey. Try again.";
  let owner, handle, credential, counter;
  if (flow.action === "login") {
    const key = first(
      sql,
      `SELECT credentials.*, handle FROM credentials JOIN members USING(owner)
      WHERE id=?`,
      response.id,
    );
    check(key && key.handle === response.response?.userHandle, failed);
    const result = await verifyAuthenticationResponse({
      ...expected,
      credential: { id: key.id, publicKey: new Uint8Array(key.publicKey), counter: key.counter },
    });
    check(result.verified, failed);
    owner = key.owner;
    handle = key.handle;
    counter = result.authenticationInfo.newCounter;
  } else {
    const result = await verifyRegistrationResponse(expected);
    check(result.verified && result.registrationInfo, failed);
    credential = result.registrationInfo.credential;
    owner = flow.owner;
    handle = flow.handle;
  }

  return db.transactionSync(() => {
    if (credential) {
      // Recheck ownership after verification. A sign-out or concurrent upgrade
      // invalidates in-flight enrollment. Never move an existing passkey.
      check(!flow.session || flow.session === proof.session, failed);
      check(resolveOwner(sql, proof, Date.now()) === owner, failed);
      check(!first(sql, "SELECT 1 FROM credentials WHERE id=?", credential.id), failed);
      if (proof.guest) {
        sql.exec("INSERT OR IGNORE INTO accounts VALUES(?)", owner);
        sql.exec("INSERT INTO members VALUES(?,?)", owner, handle);
      }
      check(member(sql, owner)?.handle === handle, failed);
      check(first(sql, "SELECT count(*) AS n FROM credentials WHERE owner=?", owner).n < 8);
      sql.exec(
        "INSERT INTO credentials VALUES(?,?,?,?)",
        credential.id,
        owner,
        credential.publicKey,
        credential.counter,
      );
    } else {
      check(
        first(
          sql,
          `UPDATE credentials SET counter=? WHERE id=? AND
        ((counter=0 AND ?=0) OR counter<?) RETURNING id`,
          counter,
          response.id,
          counter,
          counter,
        ),
        failed,
      );
    }
    sql.exec(
      "UPDATE reminders SET session=? WHERE session=? AND owner=?",
      session,
      proof.session,
      owner,
    );
    sql.exec("DELETE FROM sessions WHERE hash=?", proof.session);
    sql.exec("INSERT INTO sessions VALUES(?,?,?)", session, owner, Date.now() + sessionAge * 1000);
    return { handle, who: profile(sql, owner) };
  });
}
