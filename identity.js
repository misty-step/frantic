// Which Ledger history a request may touch. Better Auth (auth.js) proves who is
// signed in; this file maps that user to an owner and merges guest play into it.
import { check } from "./public/round.js";

export const expired = "Sign in again to open your games.";

export function initIdentity(sql) {
  // `handle` is the Better Auth user ID. `credentials` holds passkeys saved
  // before Better Auth and is read only to import them.
  sql.exec(`
    CREATE TABLE IF NOT EXISTS members (owner TEXT PRIMARY KEY, handle TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS credentials (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, publicKey BLOB NOT NULL, counter INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS merged (guest TEXT PRIMARY KEY, owner TEXT NOT NULL);
  `);
}

const first = (sql, query, ...args) => [...sql.exec(query, ...args)][0];
const taken = (sql, owner) =>
  !!first(sql, "SELECT 1 FROM members WHERE owner=?", owner) ||
  !!first(sql, "SELECT 1 FROM merged WHERE guest=?", owner);
export const ownerOf = (sql, userId) =>
  first(sql, "SELECT owner FROM members WHERE handle=?", userId)?.owner;

// The `member.<id>` selector says which history the browser meant to update,
// including delayed offline writes. Only the session cookie authorizes it. A
// guest key that joined an account stops working on its own.
export function resolveOwner(sql, proof) {
  if (proof.guest) {
    check(!taken(sql, proof.guest), expired);
    return proof.guest;
  }
  check(proof.userId && proof.userId === proof.handle, expired);
  const owner = ownerOf(sql, proof.userId);
  check(owner, expired);
  return owner;
}

/**
 * Attach this device's guest history to a signed-in user. A first sign-in adopts
 * the guest history in place; later devices merge theirs into it. Safe to repeat.
 * Call inside a storage transaction.
 */
export function link(sql, userId, guest) {
  const free = guest && !taken(sql, guest);
  let owner = ownerOf(sql, userId);
  if (!owner) {
    owner = free ? guest : crypto.randomUUID().replaceAll("-", "");
    sql.exec("INSERT OR IGNORE INTO accounts VALUES(?)", owner);
    sql.exec("INSERT INTO members VALUES(?,?)", owner, userId);
  } else if (free) merge(sql, guest, owner);
  return owner;
}

// Nothing is deleted. A run the account already has (the same Daily, played on
// both devices) keeps the account's attempt; the guest copy stays where it was.
function merge(sql, guest, owner) {
  sql.exec("UPDATE OR IGNORE runs SET owner=? WHERE owner=?", owner, guest);
  sql.exec("UPDATE OR IGNORE tour_tickets SET owner=? WHERE owner=?", owner, guest);
  sql.exec("UPDATE OR IGNORE solo_sessions SET owner=? WHERE owner=?", owner, guest);
  sql.exec("UPDATE OR IGNORE tour_sessions SET owner=? WHERE owner=?", owner, guest);
  sql.exec("INSERT INTO merged VALUES(?,?)", guest, owner);
}

export function legacyPasskey(sql, id) {
  return (
    first(
      sql,
      `SELECT handle, publicKey, counter FROM credentials JOIN members USING(owner) WHERE id=?`,
      id,
    ) ?? null
  );
}
