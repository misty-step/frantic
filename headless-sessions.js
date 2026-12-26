// Owner-scoped SQLite persistence for headless Classic Solo and Tour sessions
// inside the existing Ledger Durable Object. Preserves zero-migration compat
// with wrangler.jsonc and auto-records finalized runs into Moneyball stats.
import { check } from "./public/round.js";
import {
  dealSolo,
  finishSolo,
  soloRecordPayload,
  soloView,
  submitSoloWord,
  syncSolo,
} from "./solo-engine.js";
import {
  applyTourAction,
  createTourSession,
  finalizeTourSession,
  previewTourPath,
  tourRecordPayload,
  tourView,
} from "./tour-session.js";
import { tourCode } from "./public/tour-code.js";
import { records } from "./records.js";

const tokenPattern = /^[a-f0-9-]{36}$/;

const rows = (sql, q, ...args) => [...sql.exec(q, ...args)];
const one = (sql, q, ...args) => rows(sql, q, ...args)[0];

export function initHeadlessSessions(sql) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS solo_sessions (
      token TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      state TEXT NOT NULL,
      recorded INTEGER NOT NULL DEFAULT 0,
      updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS solo_sessions_owner ON solo_sessions(owner, updated DESC);
    CREATE TABLE IF NOT EXISTS tour_sessions (
      token TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      state TEXT NOT NULL,
      recorded INTEGER NOT NULL DEFAULT 0,
      updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS tour_sessions_owner ON tour_sessions(owner, updated DESC);
  `);
}

function assertToken(token) {
  check(typeof token === "string" && tokenPattern.test(token), "Check the run token.");
}

function recordSoloIfNeeded(sql, owner, row, state, now) {
  if (row.recorded || state.phase !== "reveal") return Boolean(row.recorded);
  records(sql, owner, soloRecordPayload(state, now), now);
  return true;
}

function recordTourIfNeeded(sql, owner, row, state, now, force = false) {
  if (row.recorded || (!force && state.phase !== "over")) return Boolean(row.recorded);
  records(sql, owner, tourRecordPayload(state, { finalize: true, now }), now);
  return true;
}

export function soloSession(sql, owner, cmd, now) {
  const type = cmd.type;
  if (type === "create") {
    sql.exec("INSERT OR IGNORE INTO accounts VALUES (?)", owner);
    const countdownMs = cmd.countdownMs ?? 0;
    const state = dealSolo(cmd.settings ?? {}, {
      seed: cmd.seed,
      now,
      countdownMs,
    });
    sql.exec(
      "INSERT INTO solo_sessions(token, owner, state, recorded, updated) VALUES(?,?,?,0,?)",
      state.token,
      owner,
      JSON.stringify(state),
      now,
    );
    return { run: soloView(state, now, { recorded: false }) };
  }

  if (type === "list") {
    const limit = Number.isInteger(cmd.limit) && cmd.limit > 0 && cmd.limit <= 50 ? cmd.limit : 20;
    const list = rows(
      sql,
      "SELECT token, state, recorded, updated FROM solo_sessions WHERE owner=? ORDER BY updated DESC LIMIT ?",
      owner,
      limit,
    );
    return {
      runs: list.map((row) => {
        const state = JSON.parse(row.state);
        const view = soloView(state, now, { recorded: Boolean(row.recorded) });
        return {
          token: view.token,
          phase: view.phase,
          points: view.points,
          count: view.count,
          longest: view.longest,
          settings: view.settings,
          starts: view.starts,
          ends: view.ends,
          remainingMs: view.remainingMs,
          recorded: view.recorded,
          updated: row.updated,
          ...(view.seed ? { seed: view.seed } : {}),
        };
      }),
    };
  }

  assertToken(cmd.token);
  const row = one(
    sql,
    "SELECT token, state, recorded, updated FROM solo_sessions WHERE token=? AND owner=?",
    cmd.token,
    owner,
  );
  check(row, "Solo run not found.");
  const state = JSON.parse(row.state);

  if (type === "get") {
    syncSolo(state, now);
    const recorded = recordSoloIfNeeded(sql, owner, row, state, now);
    sql.exec(
      "UPDATE solo_sessions SET state=?, recorded=?, updated=? WHERE token=? AND owner=?",
      JSON.stringify(state),
      recorded ? 1 : 0,
      now,
      row.token,
      owner,
    );
    return { run: soloView(state, now, { recorded }) };
  }

  if (type === "word") {
    const entry = submitSoloWord(state, cmd.path, { now, quaked: cmd.quaked });
    const recorded = recordSoloIfNeeded(sql, owner, row, state, now);
    sql.exec(
      "UPDATE solo_sessions SET state=?, recorded=?, updated=? WHERE token=? AND owner=?",
      JSON.stringify(state),
      recorded ? 1 : 0,
      now,
      row.token,
      owner,
    );
    return { entry, run: soloView(state, now, { recorded }) };
  }

  if (type === "finish") {
    finishSolo(state, now);
    const recorded = recordSoloIfNeeded(sql, owner, row, state, now);
    sql.exec(
      "UPDATE solo_sessions SET state=?, recorded=?, updated=? WHERE token=? AND owner=?",
      JSON.stringify(state),
      recorded ? 1 : 0,
      now,
      row.token,
      owner,
    );
    return { run: soloView(state, now, { recorded }) };
  }

  check(false, "Unknown solo command.");
}

export function tourSession(sql, owner, cmd, now) {
  const type = cmd.type;
  if (type === "create") {
    sql.exec("INSERT OR IGNORE INTO accounts VALUES (?)", owner);
    const state = createTourSession({
      seed: cmd.seed,
      size: cmd.size,
      remix: cmd.remix,
    });
    sql.exec(
      "INSERT INTO tour_sessions(token, owner, state, recorded, updated) VALUES(?,?,?,0,?)",
      state.token,
      owner,
      JSON.stringify(state),
      now,
    );
    return { run: tourView(state, { includeLog: cmd.includeLog !== false, recorded: false }) };
  }

  if (type === "list") {
    const limit = Number.isInteger(cmd.limit) && cmd.limit > 0 && cmd.limit <= 50 ? cmd.limit : 20;
    const list = rows(
      sql,
      "SELECT token, state, recorded, updated FROM tour_sessions WHERE owner=? ORDER BY updated DESC LIMIT ?",
      owner,
      limit,
    );
    return {
      runs: list.map((row) => {
        const state = JSON.parse(row.state);
        const view = tourView(state, { includeLog: false, billDepth: 1, recorded: Boolean(row.recorded) });
        return {
          token: view.token,
          seed: view.seed,
          size: view.size,
          remix: view.remix,
          phase: view.phase,
          city: view.city,
          cityName: view.cityName,
          gig: view.gig,
          gigName: view.gigName,
          won: view.won,
          score: view.score,
          goal: view.goal,
          total: view.total,
          best: view.best,
          count: view.count,
          cash: view.cash,
          logLength: view.logLength,
          recorded: view.recorded,
          updated: row.updated,
        };
      }),
    };
  }

  assertToken(cmd.token);
  const row = one(
    sql,
    "SELECT token, state, recorded, updated FROM tour_sessions WHERE token=? AND owner=?",
    cmd.token,
    owner,
  );
  check(row, "Tour run not found.");
  const state = JSON.parse(row.state);

  if (type === "get") {
    const billDepth =
      Number.isInteger(cmd.billDepth) && cmd.billDepth >= 1 && cmd.billDepth <= 8
        ? cmd.billDepth
        : 3;
    return {
      run: tourView(state, {
        includeLog: cmd.includeLog !== false,
        billDepth,
        recorded: Boolean(row.recorded),
      }),
    };
  }

  if (type === "preview") {
    const evaluation = previewTourPath(state, cmd.path);
    return {
      valid: Boolean(evaluation),
      preview: evaluation ?? null,
    };
  }

  if (type === "action") {
    check(!row.recorded && state.phase !== "over", "This Tour run is already finished.");
    const { result } = applyTourAction(state, cmd);
    const recorded = recordTourIfNeeded(sql, owner, row, state, now, false);
    sql.exec(
      "UPDATE tour_sessions SET state=?, recorded=?, updated=? WHERE token=? AND owner=?",
      JSON.stringify(state),
      recorded ? 1 : 0,
      now,
      row.token,
      owner,
    );
    return {
      result,
      run: tourView(state, { includeLog: cmd.includeLog !== false, recorded }),
    };
  }

  if (type === "finish") {
    const recorded = recordTourIfNeeded(sql, owner, row, state, now, true);
    finalizeTourSession(state);
    let ticket = null;
    if (cmd.share) {
      ticket = records(
        sql,
        owner,
        {
          type: "share",
          kind: "tour",
          token: state.token,
          seed: tourCode(state),
          log: Array.isArray(state.log) ? state.log : [],
        },
        now,
      );
    }
    sql.exec(
      "UPDATE tour_sessions SET state=?, recorded=?, updated=? WHERE token=? AND owner=?",
      JSON.stringify(state),
      recorded ? 1 : 0,
      now,
      row.token,
      owner,
    );
    return {
      run: tourView(state, { includeLog: cmd.includeLog !== false, recorded }),
      ...(ticket ? { ticket } : {}),
    };
  }

  check(false, "Unknown Tour command.");
}
