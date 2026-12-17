import { check } from "./public/round.js";

const one = (sql, q, ...values) => [...sql.exec(q, ...values)][0];

export function initFriends(sql) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS friend_links(owner TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS score_links(id TEXT PRIMARY KEY, token TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS friendships(
      id TEXT PRIMARY KEY, sender TEXT NOT NULL, recipient TEXT NOT NULL,
      created INTEGER NOT NULL, accepted INTEGER, CHECK(sender<>recipient)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS pair ON friendships(min(sender,recipient),max(sender,recipient));
    CREATE INDEX IF NOT EXISTS outgoing ON friendships(sender,accepted);
    CREATE INDEX IF NOT EXISTS incoming ON friendships(recipient,accepted);
    CREATE VIEW IF NOT EXISTS peers AS
      SELECT id,sender AS player,recipient AS peer,accepted FROM friendships WHERE accepted IS NOT NULL
      UNION ALL
      SELECT id,recipient,sender,accepted FROM friendships WHERE accepted IS NOT NULL;
    CREATE TABLE IF NOT EXISTS finishes(run INTEGER PRIMARY KEY,due INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS finish_clock ON finishes(due);
  `);
}

export function signedIn(sql, owner) {
  check(one(sql, "SELECT 1 FROM members WHERE owner=?", owner), "Sign in to see your friends.");
}

// A reusable invite identifies a public profile. It never authorizes an action.
// Rotate the token to retire both direct invites and the social part of old scores.
export function friendLink(sql, owner, previous) {
  if (previous !== undefined) {
    signedIn(sql, owner);
    check(
      typeof previous === "string" &&
        one(sql, "SELECT 1 FROM friend_links WHERE owner=? AND token=?", owner, previous),
      "Reopen Friends for your latest link.",
    );
    sql.exec("DELETE FROM friend_links WHERE owner=?", owner);
  }
  const current = one(sql, "SELECT token FROM friend_links WHERE owner=?", owner);
  if (current) return current.token;
  const token = crypto.randomUUID().replaceAll("-", "");
  sql.exec("INSERT INTO friend_links VALUES(?,?)", owner, token);
  return token;
}

function resolve(sql, { link, score }) {
  const key = link ?? score;
  if (typeof key !== "string" || !/^[a-f0-9]{32}$/.test(key)) return;
  return one(
    sql,
    link != null
      ? "SELECT p.* FROM friend_links l JOIN profiles p USING(owner) WHERE l.token=?"
      : "SELECT p.* FROM score_links s JOIN friend_links l USING(token) JOIN profiles p USING(owner) WHERE s.id=?",
    key,
  );
}

function relationship(sql, owner, target) {
  return one(
    sql,
    `SELECT id,sender,accepted FROM friendships WHERE
       (sender=? AND recipient=?) OR (sender=? AND recipient=?)`,
    owner,
    target,
    target,
    owner,
  );
}

export function inviter(sql, owner, cmd, publicPlayer) {
  const row = resolve(sql, cmd);
  if (!row) return;
  const pair = relationship(sql, owner, row.owner);
  const state =
    row.owner === owner
      ? "self"
      : !pair
        ? "open"
        : pair.accepted !== null
          ? "friend"
          : pair.sender === owner
            ? "outgoing"
            : "incoming";
  return {
    ...publicPlayer(row.owner, row),
    state,
    ...(state === "incoming" ? { id: pair.id } : {}),
  };
}

// IDs belong to invitations. Only the two participants can read or change them.
// Editing, retiring or reclaiming an @handle never moves a connection.
export function friends(sql, owner, cmd, now, publicPlayer) {
  signedIn(sql, owner);
  if (cmd.type === "invite") {
    check(one(sql, "SELECT 1 FROM profiles WHERE owner=?", owner), "Choose your own handle first.");
    let target;
    if ("link" in cmd || "score" in cmd) {
      target = resolve(sql, cmd)?.owner;
      check(target, "This invite is no longer available.");
    } else {
      const handle =
        typeof cmd.handle === "string" ? cmd.handle.trim().replace(/^@/, "").toLowerCase() : "";
      check(/^[a-z0-9_]{3,16}$/.test(handle), "Enter a friend’s @handle.");
      target = one(sql, "SELECT owner FROM profiles WHERE username=?", handle)?.owner;
      check(target, "No player with that handle. Check the spelling.");
    }
    check(target !== owner, "That’s your own handle.");
    const existing = relationship(sql, owner, target);
    check(
      !existing,
      existing?.accepted != null
        ? "Already friends."
        : existing?.sender === owner
          ? "Request already sent."
          : "You have a request from this player. Accept it below.",
    );
    check(
      one(sql, "SELECT count(*) n FROM friendships WHERE sender=? AND accepted IS NULL", owner).n <
        50,
      "Cancel a pending request before sending another.",
    );
    sql.exec(
      "INSERT INTO friendships VALUES(?,?,?,?,NULL)",
      crypto.randomUUID(),
      owner,
      target,
      now,
    );
  } else if (cmd.type !== "friends") {
    check(typeof cmd.id === "string", "Choose a request.");
    const row = one(
      sql,
      "SELECT * FROM friendships WHERE id=? AND (sender=? OR recipient=?)",
      cmd.id,
      owner,
      owner,
    );
    check(row, "This request or friendship is no longer available.");
    if (cmd.type === "accept") {
      check(
        row.recipient === owner && row.accepted === null,
        "Only the recipient can accept a request.",
      );
      sql.exec("UPDATE friendships SET accepted=? WHERE id=?", now, cmd.id);
      // Someone may have started before the request was accepted.
      sql.exec(
        `INSERT OR IGNORE INTO finishes(run,due) SELECT id,ends FROM runs
        WHERE kind='daily' AND owner IN (?,?) AND ends>?`,
        row.sender,
        owner,
        now,
      );
    } else {
      const action =
        row.accepted !== null ? "removeFriend" : row.sender === owner ? "cancelInvite" : "decline";
      check(action === cmd.type, "Refresh your friends list to continue.");
      sql.exec("DELETE FROM friendships WHERE id=?", cmd.id);
    }
  }
  const contacts = [
    ...sql.exec(
      `SELECT id,sender,recipient,accepted,p.* FROM friendships f
    LEFT JOIN profiles p ON p.owner=CASE WHEN f.sender=? THEN f.recipient ELSE f.sender END
    WHERE sender=? OR recipient=? ORDER BY created DESC`,
      owner,
      owner,
      owner,
    ),
  ];
  return contacts.map((row) => ({
    id: row.id,
    state: row.accepted !== null ? "friend" : row.sender === owner ? "outgoing" : "incoming",
    ...publicPlayer(row.sender === owner ? row.recipient : row.sender, row),
  }));
}
