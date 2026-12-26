import { calendar } from "./calendar.js";
import { initFriends, friends, signedIn, friendLink, inviter } from "./friends.js";
import { check, defaults } from "./public/round.js";
import { dailyBoard, dailyVersion, replayDaily } from "./daily-replay.js";
import { solve } from "./public/rules.js";
import { validLook } from "./public/stickers.js";
import { catNames } from "./public/capacity.js";
import { parseCode, tourCode } from "./public/tour-code.js";
import { verifyTourReplay } from "./public/tour-engine.js";
import { aggregateStats, bucketForWords, normalizeRun } from "./public/stats.js";

const puzzlePossibleCache = new Map();
function puzzlePossibleCount(boardJson, min = 3) {
  const key = boardJson + "|" + min;
  if (puzzlePossibleCache.has(key)) return puzzlePossibleCache.get(key);
  const count = solve(JSON.parse(boardJson), min).size;
  if (puzzlePossibleCache.size > 400) puzzlePossibleCache.clear();
  puzzlePossibleCache.set(key, count);
  return count;
}

const cleanWord = (v) => (typeof v === "string" && /^[A-Z]{0,26}$/.test(v) ? v : "");
const cleanInt = (v, max = 999999999999) =>
  Number.isSafeInteger(v) && v >= 0 && v <= max ? v : 0;
const cleanIds = (arr, limit, maxId) =>
  Array.isArray(arr)
    ? arr.filter((n) => Number.isInteger(n) && n >= 0 && n <= maxId).slice(0, limit)
    : [];
const cleanLengths = (arr) =>
  Array.isArray(arr) && arr.length === 5 && arr.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 100000)
    ? arr
    : undefined;
const cleanRateMap = (obj, minKey, maxKey) => {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return undefined;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const id = Number(k);
    if (!Number.isInteger(id) || id < minKey || id > maxKey) continue;
    const faced = cleanInt(v?.faced, 1000);
    const cleared = Math.min(faced, cleanInt(v?.cleared, 1000));
    if (faced > 0) out[String(id)] = { faced, cleared };
  }
  return Object.keys(out).length ? out : undefined;
};

// Use the weekday of the puzzle date, not the current instant or the Worker's zone.
function dailyRules(day) {
  return { ...defaults, rounds: 1, size: new Date(day).getUTCDay() === 6 ? 5 : 4 };
}
const DAY = 86400000;
const date = (now) => new Date(now).toISOString().slice(0, 10);

// The fallback is a generated alias. Neither a private room name nor an account ID
// is a public identifier. Account keys themselves never reach this database.
export function alias(owner) {
  const cat = parseInt(owner.slice(0, 4), 16) % catNames.length;
  return { cat, name: catNames[cat] + " #" + owner.slice(4, 9).toUpperCase() };
}

function publicPlayer(id, row) {
  if (!row?.username) return alias(id);
  return { name: row.display, handle: row.username, cat: row.cat, look: JSON.parse(row.look) };
}

export function profile(sql, owner) {
  return publicPlayer(owner, [...sql.exec("SELECT * FROM profiles WHERE owner=?", owner)][0]);
}

function saveProfile(sql, owner, cmd) {
  check(
    [...sql.exec("SELECT 1 FROM members WHERE owner=?", owner)].length,
    "Sign in to edit your profile.",
  );
  if (cmd.type === "resetProfile") {
    sql.exec("DELETE FROM friend_links WHERE owner=?", owner);
    sql.exec("DELETE FROM profiles WHERE owner=?", owner);
    return alias(owner);
  }
  check(
    typeof cmd.name === "string" && typeof cmd.handle === "string",
    "Add a display name and handle.",
  );
  const name = cmd.name.normalize("NFC").trim().replace(/ +/g, " ");
  const handle = cmd.handle.trim().replace(/^@/, "").toLowerCase();
  check(
    Array.from(name).length <= 20 &&
      /^[\p{L}\p{M}\p{N} ._’'!#-]+$/u.test(name) &&
      /[\p{L}\p{N}]/u.test(name),
    "Use a display name of 1–20 letters, numbers or simple punctuation.",
  );
  check(
    /^[a-z0-9_]{3,16}$/.test(handle) && /[a-z]/.test(handle),
    "Use 3–16 letters, numbers or underscores, with at least one letter.",
  );
  check(
    !["frantic", "support", "admin", "mistystep", "moderator", "official"].includes(handle),
    "That handle is reserved.",
  );
  check(
    Number.isInteger(cmd.cat) && cmd.cat >= 0 && cmd.cat < catNames.length && validLook(cmd.look),
    "Choose a cat and try again.",
  );
  check(
    ![...sql.exec("SELECT 1 FROM profiles WHERE username=? AND owner<>?", handle, owner)].length,
    "That handle is taken. Try another.",
  );
  sql.exec(
    `INSERT INTO profiles(owner,username,display,cat,look) VALUES(?,?,?,?,?)
    ON CONFLICT(owner) DO UPDATE SET username=excluded.username,display=excluded.display,
    cat=excluded.cat,look=excluded.look`,
    owner,
    handle,
    name,
    cmd.cat,
    JSON.stringify(cmd.look),
  );
  return { name, handle, cat: cmd.cat, look: cmd.look };
}

export function initialize(sql) {
  initFriends(sql);
  sql.exec(`
    CREATE TABLE IF NOT EXISTS accounts (owner TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS profiles (
      owner TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display TEXT NOT NULL,
      cat INTEGER NOT NULL, look TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS portrait_tickets (
      run INTEGER NOT NULL, portrait TEXT NOT NULL, id TEXT UNIQUE NOT NULL, card TEXT NOT NULL,
      PRIMARY KEY(run,portrait)
    );
    CREATE TABLE IF NOT EXISTS puzzles (day TEXT PRIMARY KEY, board TEXT, rules TEXT);
    CREATE TABLE IF NOT EXISTS runs (
      id INTEGER PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL, token TEXT NOT NULL,
      starts INTEGER NOT NULL, ends INTEGER NOT NULL, points INTEGER DEFAULT 0,
      count INTEGER DEFAULT 0, longest INTEGER DEFAULT 0, detail TEXT NOT NULL,
      UNIQUE(owner,kind,token)
    );
    CREATE INDEX IF NOT EXISTS history ON runs(owner,ends DESC,id DESC);
    CREATE TABLE IF NOT EXISTS tickets (run INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, card TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS podium ON runs(kind,token,points DESC,ends);
    CREATE TABLE IF NOT EXISTS tour_tickets (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, token TEXT NOT NULL,
      snapshot TEXT NOT NULL, card TEXT NOT NULL, created INTEGER NOT NULL,
      UNIQUE(owner,token,snapshot)
    );
    CREATE TABLE IF NOT EXISTS solo_sessions (
      token TEXT PRIMARY KEY, owner TEXT NOT NULL, state TEXT NOT NULL,
      recorded INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS solo_sessions_owner ON solo_sessions(owner, updated DESC);
    CREATE TABLE IF NOT EXISTS tour_sessions (
      token TEXT PRIMARY KEY, owner TEXT NOT NULL, state TEXT NOT NULL,
      recorded INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS tour_sessions_owner ON tour_sessions(owner, updated DESC);
  `);
  if (![...sql.exec("PRAGMA table_info(runs)")].some((c) => c.name === "rulesetVersion"))
    sql.exec("ALTER TABLE runs ADD COLUMN rulesetVersion INTEGER NOT NULL DEFAULT 1");
}

// All reads and writes for one command are synchronous in a storage transaction.
// In particular there is no race between checking a run and starting its clock.
export function records(sql, owner, cmd, now) {
  const rows = (q, ...args) => [...sql.exec(q, ...args)];
  const one = (...args) => rows(...args)[0];
  const local = calendar(cmd.zone);
  const today = local.date(now);
  const type = cmd.type;
  if (type === "profile" || type === "resetProfile") return saveProfile(sql, owner, cmd);
  const who = profile(sql, owner);
  if (type === "rotateLink") {
    check(who.handle && typeof cmd.link === "string", "Open Friends to reset your link.");
    return { who, link: friendLink(sql, owner, cmd.link) };
  }
  if (["friends", "invite", "accept", "decline", "cancelInvite", "removeFriend"].includes(type)) {
    return {
      who,
      day: today,
      contacts: friends(sql, owner, cmd, now, publicPlayer),
      link: who.handle ? friendLink(sql, owner) : undefined,
    };
  }
  if (type === "restore") {
    check(one("SELECT 1 FROM accounts WHERE owner=?", owner), "That key doesn’t match an account.");
    return who;
  }
  if (["today", "history", "record", "start"].includes(type))
    sql.exec("INSERT OR IGNORE INTO accounts VALUES (?)", owner);
  const streak = (through = today) => {
    const days = rows(
      "SELECT token FROM runs WHERE owner=? AND kind='daily' AND ends<=? AND token<=? ORDER BY token DESC",
      owner,
      now,
      through,
    );
    let n = 0;
    const first = Date.parse(through) - (days[0]?.token === through ? 0 : DAY);
    while (days[n]?.token === date(first - n * DAY)) n++;
    return n;
  };

  // Personal notes from practice and private rooms never enter ranked queries.
  if (type === "record" && cmd.kind === "tour") {
    const { token, seed, city, gig, word, best, points, count, won } = cmd;
    check(typeof token === "string" && /^[a-f0-9-]{36}$/.test(token));
    const setup = parseCode(seed);
    check(setup);
    check([city, gig, best, points, count].every(Number.isSafeInteger));
    check(city >= 1 && city <= 1000000 && gig >= 1 && gig <= 3 && count >= 0 && count <= 15 * city);
    check(
      typeof word === "string" &&
        /^[A-Z]{0,26}$/.test(word) &&
        best >= 0 &&
        best <= points &&
        points <= 999999999999 &&
        (count > 0 || (points === 0 && best === 0)),
    );
    check(typeof won === "boolean" && (!won || city >= 8));
    const ended = Number.isSafeInteger(cmd.ended) && cmd.ended > 0 ? Math.min(now, cmd.ended) : now;
    const band = [...new Set(cleanIds(cmd.band, 5, 11))];
    const bestBand = [...new Set(cleanIds(cmd.bestBand, 5, 11))];
    const hired = cleanIds(cmd.hired, 60, 11);
    const longestWord = cleanWord(cmd.longestWord) || word;
    const lengths = cleanLengths(cmd.lengths);
    const citiesMap = cleanRateMap(cmd.cities, 1, 8);
    const bossesMap = cleanRateMap(cmd.bosses, 0, 7);
    const extra = {
      ...(band.length ? { band } : {}),
      ...(bestBand.length ? { bestBand } : {}),
      ...(cleanInt(cmd.bestGig, points) ? { bestGig: cleanInt(cmd.bestGig, points) } : {}),
      ...(Number.isSafeInteger(cmd.bestGigCity) && cmd.bestGigCity >= 1 && cmd.bestGigCity <= 1000000
        ? { bestGigCity: cmd.bestGigCity }
        : {}),
      ...(Number.isSafeInteger(cmd.bestGigNum) && cmd.bestGigNum >= 1 && cmd.bestGigNum <= 3
        ? { bestGigNum: cmd.bestGigNum }
        : {}),
      ...(longestWord ? { longestWord } : {}),
      ...(lengths ? { lengths } : {}),
      ...(cleanInt(cmd.gigsPlayed, 100000) ? { gigsPlayed: cleanInt(cmd.gigsPlayed, 100000) } : {}),
      ...(cleanInt(cmd.gigsCleared, 100000) ? { gigsCleared: cleanInt(cmd.gigsCleared, 100000) } : {}),
      ...(citiesMap ? { cities: citiesMap } : {}),
      ...(bossesMap ? { bosses: bossesMap } : {}),
      ...(hired.length ? { hired } : {}),
      ...(cleanInt(cmd.cashEarned, 1000000) ? { cashEarned: cleanInt(cmd.cashEarned, 1000000) } : {}),
      ...(cleanInt(cmd.cashSpent, 1000000) ? { cashSpent: cleanInt(cmd.cashSpent, 1000000) } : {}),
      ...(cleanInt(cmd.interest, 1000000) ? { interest: cleanInt(cmd.interest, 1000000) } : {}),
      ...(cleanInt(cmd.shakes, 100000) ? { shakes: cleanInt(cmd.shakes, 100000) } : {}),
    };
    const detailJson = JSON.stringify({
      seed,
      city,
      gig,
      word,
      best,
      won,
      size: setup.size,
      remix: setup.remix,
      ...extra,
    });
    sql.exec(
      `INSERT OR IGNORE INTO runs
      (owner,kind,token,starts,ends,points,count,longest,detail) VALUES(?,'tour',?,?,?,?,?,?,?)`,
      owner,
      token,
      ended,
      ended,
      points,
      count,
      Math.max(word.length, longestWord.length),
      detailJson,
    );
    return { saved: true };
  }
  if (type === "share" && cmd.kind === "tour") {
    const token = cmd.token;
    check(typeof token === "string" && /^[a-f0-9-]{36}$/.test(token), "Could not verify this tour.");
    // Never mint a Tour share card from client-claimed scores or unverified record rows.
    // Always replay the deterministic action log from the canonical seed on the server.
    const verified = verifyTourReplay(cmd.seed, cmd.log);
    check(verified, "Could not verify this tour.");
    sql.exec("INSERT OR IGNORE INTO accounts VALUES (?)", owner);
    const won =
      verified.city > 8 ||
      (verified.city === 8 && verified.gig === 3 && verified.score >= verified.goal);
    const card = {
      kind: "tour",
      seed: tourCode(verified),
      size: verified.size,
      remix: verified.remix,
      city: verified.city,
      gig: verified.gig,
      points: verified.total,
      best: verified.best,
      count: verified.count,
      band: verified.band.map((c) => c.id),
      won,
      day: date(now),
    };
    const snapshot = [
      card.seed,
      card.city,
      card.gig,
      card.points,
      card.best,
      card.count,
      card.band.join(","),
      Number(card.won),
    ].join("|");
    const existing = one(
      "SELECT id,card FROM tour_tickets WHERE owner=? AND token=? AND snapshot=?",
      owner,
      token,
      snapshot,
    );
    if (existing) return { id: existing.id, card: JSON.parse(existing.card) };
    const id = crypto.randomUUID().replaceAll("-", "");
    sql.exec(
      "INSERT INTO tour_tickets(id,owner,token,snapshot,card,created) VALUES(?,?,?,?,?,?)",
      id,
      owner,
      token,
      snapshot,
      JSON.stringify(card),
      now,
    );
    return { id, card };
  }
  if (type === "record") {
    const {
      kind,
      token,
      points,
      count,
      longest,
      size,
      place,
      players,
      round,
      rounds,
      min,
      seconds,
      mode,
      total,
    } = cmd;
    check(kind === "solo" || kind === "party");
    check(typeof token === "string" && /^[A-Za-z0-9-]{8,52}$/.test(token));
    check([points, count, longest, place, players, round].every(Number.isSafeInteger));
    check(
      points >= 0 &&
        points <= 100000 &&
        count >= 0 &&
        count <= 10000 &&
        longest >= 0 &&
        longest <= 26,
    );
    check([4, 5, 6].includes(size) && place >= 1 && place <= players && players <= 24);
    check([1, 3, 5].includes(rounds) && round >= 1 && round <= rounds);
    check(
      ["classic", "dibs"].includes(mode) &&
        [3, 4, 5, 6].includes(min) &&
        [30, 45, 60, 90, 120, 180].includes(seconds),
    );
    check(Number.isSafeInteger(total) && total >= points && total <= 500000);
    const ended = Number.isSafeInteger(cmd.ended) && cmd.ended > 0 ? Math.min(now, cmd.ended) : now;
    const bestWord = cleanWord(cmd.bestWord);
    const longestWord = cleanWord(cmd.longestWord);
    const topWords = Array.isArray(cmd.topWords)
      ? cmd.topWords.map(cleanWord).filter(Boolean).slice(0, 5)
      : [];
    const lengths = cleanLengths(cmd.lengths);
    const extra = {
      ...(bestWord ? { bestWord } : {}),
      ...(cleanInt(cmd.bestPoints, 100000) ? { bestPoints: cleanInt(cmd.bestPoints, 100000) } : {}),
      ...(longestWord ? { longestWord } : {}),
      ...(topWords.length ? { topWords } : {}),
      ...(lengths ? { lengths } : {}),
      ...(cleanInt(cmd.possible, 50000) ? { possible: cleanInt(cmd.possible, 50000) } : {}),
      ...(Number.isSafeInteger(cmd.uniqueCount) && cmd.uniqueCount >= 0 && cmd.uniqueCount <= 10000
        ? { uniqueCount: cmd.uniqueCount }
        : {}),
      ...(Number.isSafeInteger(cmd.clashCount) && cmd.clashCount >= 0 && cmd.clashCount <= 10000
        ? { clashCount: cmd.clashCount }
        : {}),
      ...(["win", "loss", "draw"].includes(cmd.outcome) ? { outcome: cmd.outcome } : {}),
      ...(["win", "loss", "draw"].includes(cmd.matchOutcome) ? { matchOutcome: cmd.matchOutcome } : {}),
      ...(Number.isSafeInteger(cmd.matchPlace) && cmd.matchPlace >= 1 && cmd.matchPlace <= 24
        ? { matchPlace: cmd.matchPlace }
        : {}),
    };
    sql.exec(
      `INSERT OR IGNORE INTO runs
      (owner,kind,token,starts,ends,points,count,longest,detail) VALUES(?,?,?,?,?,?,?,?,?)`,
      owner,
      kind,
      token,
      ended,
      ended,
      points,
      count,
      Math.max(longest, longestWord.length),
      JSON.stringify({ size, place, players, round, rounds, min, seconds, mode, total, ...extra }),
    );
    return { saved: true };
  }
  if (type === "history") {
    const stats = one(
      `SELECT count(*) AS games, coalesce(sum(count),0) AS words,
      coalesce(max(CASE WHEN kind='daily' THEN points END),0) AS best,
      max(CASE WHEN kind='tour' THEN json_extract(detail,'$.city') END) AS farthest FROM runs WHERE owner=? AND ends<=?`,
      owner,
      now,
    );
    const page =
      Number.isSafeInteger(cmd.page) && cmd.page > 0 && cmd.page < 1000000 ? cmd.page : 0;
    const games = rows(
      `SELECT kind,ends,points,count,longest,
      CASE WHEN kind='daily' THEN token END AS day,
      CASE WHEN kind!='daily' THEN detail END AS info
      FROM runs WHERE owner=? AND ends<=? ORDER BY ends DESC,id DESC LIMIT 15 OFFSET ?`,
      owner,
      now,
      page * 15,
    );
    const currentStreak = streak();
    const allRows = rows(
      `SELECT kind,token,ends,points,count,longest,detail
      FROM runs WHERE owner=? AND ends<=? ORDER BY ends DESC,id DESC`,
      owner,
      now,
    );
    const normalized = allRows.map((row) => {
      if (row.kind === "daily") {
        let words = [];
        try {
          words = JSON.parse(row.detail || "[]");
        } catch {}
        const longestEntry = words
          .slice()
          .sort((a, b) => b.word.length - a.word.length || (b.points || 0) - (a.points || 0))[0];
        const bestEntry = words
          .slice()
          .sort((a, b) => (b.points || 0) - (a.points || 0) || b.word.length - a.word.length)[0];
        const topWords = words
          .slice()
          .sort((a, b) => (b.points || 0) - (a.points || 0) || b.word.length - a.word.length)
          .map((w) => w.word)
          .slice(0, 5);
        const p = one("SELECT board,rules FROM puzzles WHERE day=?", row.token);
        const rules = p ? JSON.parse(p.rules) : dailyRules(row.token);
        const possible = p ? puzzlePossibleCount(p.board, rules.min) : 0;
        return normalizeRun({
          kind: "daily",
          day: row.token,
          ended: row.ends,
          points: row.points,
          count: row.count,
          longest: row.longest,
          longestWord: longestEntry?.word || "",
          bestWord: bestEntry?.word || "",
          bestPoints: bestEntry?.points || 0,
          topWords,
          lengths: bucketForWords(words),
          size: rules.size,
          min: rules.min,
          seconds: rules.seconds,
          possible,
        });
      }
      let info = {};
      try {
        info = JSON.parse(row.detail || "{}");
      } catch {}
      return normalizeRun({
        kind: row.kind,
        token: row.token,
        ended: row.ends,
        points: row.points,
        count: row.count,
        longest: row.longest,
        ...info,
      });
    });
    const fullDashboard = aggregateStats(normalized, { dailyStreak: currentStreak });
    return {
      who,
      ...stats,
      requests: one(
        "SELECT count(*) n FROM friendships WHERE recipient=? AND accepted IS NULL",
        owner,
      ).n,
      active: rows(
        "SELECT token AS day FROM runs WHERE owner=? AND kind='daily' AND ends>? ORDER BY token DESC",
        owner,
        now,
      ),
      streak: currentStreak,
      page,
      items: games.map(({ info, ...g }) => ({ ...g, ...JSON.parse(info) })),
      dashboard: {
        ...fullDashboard,
        history: fullDashboard.history.slice(0, 150),
      },
    };
  }

  const day = cmd.day ?? today;
  check(typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day), "Check the puzzle date.");
  const attempt = () =>
    one("SELECT * FROM runs WHERE owner=? AND kind='daily' AND token=?", owner, day);
  let run = attempt();
  // Westbound travel and the UTC cutover must never strand an existing run.
  check(day <= today || run, "Check the puzzle date.");
  const complete = () => run && run.ends <= now;
  const rank = (points) =>
    1 +
    one(
      "SELECT count(*) AS n FROM runs WHERE kind='daily' AND token=? AND ends<=? AND points>?",
      day,
      now,
      points,
    ).n;
  const total = () =>
    one("SELECT count(*) AS n FROM runs WHERE kind='daily' AND token=? AND ends<=?", day, now).n;
  if (type === "leaders") {
    const circle = cmd.scope === "friends";
    if (circle) signedIn(sql, owner);
    const leaders = rows(
      `SELECT owner,points,count,display,username,cat,look FROM runs LEFT JOIN profiles USING(owner) WHERE kind='daily' AND token=? AND ends<=?
      ${circle ? "AND (runs.owner=? OR runs.owner IN (SELECT peer FROM peers WHERE player=?))" : ""}
      ORDER BY points DESC, ends, id ${circle ? "" : "LIMIT 25"}`,
      day,
      now,
      ...(circle ? [owner, owner] : []),
    );
    if (complete() && !leaders.some((p) => p.owner === owner)) leaders.push(run);
    let place = 0;
    return {
      day,
      total: circle ? leaders.length : total(),
      leaders: leaders.map((p, i) => {
        if (!circle && i === 25) place = rank(p.points);
        else if (!i || p.points !== leaders[i - 1].points) place = i + 1;
        return {
          ...(p.owner === owner ? who : publicPlayer(p.owner, p)),
          place,
          points: p.points,
          count: p.count,
          me: p.owner === owner,
        };
      }),
    };
  }
  let puzzle = one("SELECT * FROM puzzles WHERE day=?", day);
  // Do not expose the seed in preview or countdown settings.
  let {
    seed,
    rulesetVersion = 1,
    ...settings
  } = puzzle ? JSON.parse(puzzle.rules) : dailyRules(day);
  if (type === "today") {
    check(day === today);
    return {
      day,
      now,
      resetsAt: local.midnight(now),
      ...(cmd.link || cmd.score ? { inviter: inviter(sql, owner, cmd, publicPlayer) } : {}),
      who,
      streak: streak(),
      settings,
      state: !run ? "fresh" : complete() ? "done" : "active",
      ends: run?.ends,
    };
  }
  if (type === "start" && !run) {
    check(cmd.day === today, "The day changed. Open today’s puzzle to start.");
    if (!puzzle) {
      // Freeze the board and rules together, including across deployments.
      seed = settings.size + ":" + crypto.getRandomValues(new Uint32Array(1))[0];
      rulesetVersion = dailyVersion;
      puzzle = {
        board: JSON.stringify(dailyBoard(seed, rulesetVersion)),
        rules: JSON.stringify({ ...settings, seed, rulesetVersion }),
      };
      sql.exec("INSERT INTO puzzles VALUES(?,?,?)", day, puzzle.board, puzzle.rules);
    }
    const starts = now + 3000;
    sql.exec(
      "INSERT INTO runs(owner,kind,token,starts,ends,detail,rulesetVersion) VALUES(?,'daily',?,?,?,'[]',?)",
      owner,
      day,
      starts,
      starts + settings.seconds * 1000,
      rulesetVersion,
    );
    run = attempt();
    if (one("SELECT 1 FROM peers WHERE player=? LIMIT 1", owner))
      sql.exec("INSERT INTO finishes VALUES(?,?)", run.id, run.ends);
  }
  check(run && puzzle, "No attempt on this account. Open today’s puzzle.");
  if (type === "share") {
    check(complete(), "Finish the puzzle before sharing.");
    // A new key leaves pre-invite tickets anonymous, even with an identical portrait.
    const token = who.handle && friendLink(sql, owner);
    const portrait = who.look && [who.cat, ...who.look, token].join("-");
    const saved = portrait
      ? one("SELECT id FROM portrait_tickets WHERE run=? AND portrait=?", run.id, portrait)
      : one("SELECT id FROM tickets WHERE run=?", run.id);
    if (saved) return { ...saved, ...(token ? { social: true } : {}) };
    // Only this public, spoiler-free snapshot is visible to link preview bots.
    const card = {
      day,
      cat: who.cat,
      ...(who.look ? { look: who.look } : {}),
      points: run.points,
      count: run.count,
      longest: run.longest,
      streak: streak(day),
    };
    const id = crypto.randomUUID().replaceAll("-", "");
    if (portrait)
      sql.exec(
        "INSERT INTO portrait_tickets VALUES(?,?,?,?)",
        run.id,
        portrait,
        id,
        JSON.stringify(card),
      );
    else sql.exec("INSERT INTO tickets VALUES(?,?,?)", run.id, id, JSON.stringify(card));
    if (token) sql.exec("INSERT INTO score_links VALUES(?,?)", id, token);
    return { id, ...(token ? { social: true } : {}) };
  }
  const board = JSON.parse(puzzle.board);
  let words = JSON.parse(run.detail);
  if (type === "word" || type === "finish") {
    // Replay every prefix before writing it: expiry publishes the last prefix
    // without requiring a final client message, alarm or leaderboard scan.
    check(run.rulesetVersion === rulesetVersion, "Daily rules changed.");
    check(
      cmd.rulesetVersion === undefined || cmd.rulesetVersion === rulesetVersion,
      "Wrong Daily rules.",
    );
    const inputs = words.map(({ path, at }) => ({ path, elapsed: at - run.starts }));
    if (type === "word") {
      check(!complete(), "Time’s up!");
      check(now >= run.starts, "Wait for the start.");
      inputs.push({ path: cmd.path, elapsed: now - run.starts });
    }
    const result = replayDaily(seed ?? puzzle.board, inputs, run.rulesetVersion);
    check(JSON.stringify(result.board) === puzzle.board, "Daily board does not match.");
    for (const key of ["score", "points", "total"])
      check(
        !Object.hasOwn(cmd, key) || cmd[key] === result.points,
        "Score does not match your words.",
      );
    if (!complete()) {
      check(now >= run.starts, "Wait for the start.");
      words = result.words.map(({ elapsed, ...entry }) => ({
        ...entry,
        at: run.starts + elapsed,
        seat: 0,
        clash: false,
        golden: false,
        bounty: false,
        quaked: false,
      }));
      run.points = result.points;
      run.count = words.length;
      if (type === "finish") {
        run.ends = now;
        sql.exec("UPDATE finishes SET due=? WHERE run=?", now, run.id);
      }
      sql.exec(
        "UPDATE runs SET points=?,count=?,longest=?,detail=?,ends=? WHERE id=?",
        run.points,
        run.count,
        result.longest,
        JSON.stringify(words),
        run.ends,
        run.id,
      );
    }
  } else check(["sync", "start"].includes(type), "Unknown puzzle command.");

  const visible = now >= run.starts ? board : [];
  return {
    kind: "daily",
    rulesetVersion: run.rulesetVersion,
    day,
    now,
    starts: run.starts,
    ends: run.ends,
    settings,
    round: 1,
    roundId: run.starts,
    phase: complete() ? "reveal" : "playing",
    version: run.count + (complete() ? 2 : visible.length ? 1 : 0),
    words,
    board: visible,
    originalBoard: visible,
    gold: -1,
    quaked: false,
    me: 0,
    host: 0,
    players: [
      { ...who, seat: 0, playing: true, count: run.count, points: run.points, total: run.points },
    ],
    ...(complete()
      ? {
          place: rank(run.points),
          participants: total(),
          streak: streak(day),
          ...(seed ? { seed } : {}),
          possible: puzzlePossibleCount(puzzle.board, settings.min),
        }
      : {}),
  };
}
