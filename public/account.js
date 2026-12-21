import { get, save, person } from "./ui.js";
import { post } from "./api.js";
import { bucketForWords } from "./stats.js";

// A recovery key is a bearer credential. Never put one in a URL, storage key name or share card.
export const isMember = () => !!get("member");
export function accountKey() {
  if (isMember()) return "member." + get("member");
  return guestKey();
}

function guestKey() {
  const existing = get("account");
  if (existing) return existing;
  const fresh = crypto.randomUUID();
  save("account", fresh);
  if (!get("account")) throw new Error("Allow site storage to keep your daily attempt.");
  return get("account");
}

function scopeTag(key) {
  let h = 2166136261;
  for (const c of String(key || "")) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (key.startsWith("member.") ? "m_" : "g_") + (h >>> 0).toString(36);
}

function currentScope() {
  if (isMember()) return scopeTag("member." + get("member"));
  const existing = get("account");
  return existing ? scopeTag(existing) : null;
}

export function readLocalRuns() {
  try {
    const tag = currentScope();
    if (!tag) return [];
    const raw = get("archive." + tag);
    const list = raw ? JSON.parse(raw) : [];
    const key = isMember() ? "member." + get("member") : get("account");
    const unsynced = [];
    for (const id of Object.keys(localStorage).filter((k) => k.startsWith("frantic.pending."))) {
      const item = localStorage.getItem(id);
      if (!item) continue;
      const parsed = JSON.parse(item);
      if (parsed?.key === key && parsed?.entry) unsynced.push(parsed.entry);
    }
    return [...(Array.isArray(list) ? list : []), ...unsynced];
  } catch {
    return [];
  }
}

export function saveLocalRun(entry, key = accountKey()) {
  try {
    const tag = scopeTag(key);
    const storageKey = "archive." + tag;
    const raw = get(storageKey);
    const list = raw ? JSON.parse(raw) : [];
    const arr = Array.isArray(list) ? list : [];
    const idx = entry.token ? arr.findIndex((x) => x?.token === entry.token && x?.kind === entry.kind) : -1;
    if (idx >= 0) arr[idx] = entry;
    else arr.unshift(entry);
    save(storageKey, JSON.stringify(arr.slice(0, 200)));
  } catch {
    /* Storage disabled or quota full; server ledger still records the run. */
  }
}

export function readActiveTour() {
  try {
    const raw = get("tour.active");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const request = (type, fields = {}, key = accountKey()) =>
  post(
    { zone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...fields, type, key },
    "/api/account",
  );

/**
 * After Better Auth confirms a session, move this device's guest play into the
 * account: the server merges saved games, and queued ones follow the new key.
 */
export async function adopt() {
  await flush(); // Unsent games follow below if this fails.
  const guest = get("account");
  const { handle, email, who } = await request("link", {}, guest || crypto.randomUUID());
  const key = "member." + handle;
  if (guest) {
    for (const id of Object.keys(localStorage).filter((k) => k.startsWith("frantic.pending."))) {
      const item = JSON.parse(localStorage.getItem(id) || "null");
      if (item?.key === guest) localStorage.setItem(id, JSON.stringify({ ...item, key }));
    }
    const archived = JSON.parse(get("archive." + scopeTag(guest), "[]"));
    for (const entry of [...archived].reverse()) saveLocalRun(entry, key);
    save("archive." + scopeTag(guest), "");
  }
  save("member", handle);
  save("email", email || "");
  if (get("member") !== handle) throw new Error("Allow site storage, then sign in again.");
  save("account", ""); // Sign-out starts a clean guest.
  flush();
  return { who };
}

/** End the session everywhere it matters before forgetting it locally. */
export async function leave(device) {
  await request("signout", { device });
  const response = await fetch("/api/auth/sign-out", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(8500),
  });
  if (!response.ok && response.status !== 503) throw new Error("Couldn’t sign out. Try again.");
  save("member", "");
  save("email", "");
  save("account", "");
}

// Track peak room size across rounds of a Multiplayer match so a mid-match
// departure still records the final match win when the remaining player finishes.
const roomMatches = new Map();

// Queue each private round separately. A retry after a lost response can't add
// a second result because the ledger also enforces the round's unique token.
export function remember(room, extra = {}) {
  const me = person(room, room.me);
  if (!me?.playing || room.kind === "daily") return;
  const solo = room.kind === "solo";
  const players = room.players.filter((p) => p.playing);
  const myWords = room.words.filter((w) => w.seat === room.me);
  const scoredWords = myWords.filter((w) => !w.clash);
  const clashedWords = myWords.filter((w) => w.clash);
  const longestEntry = myWords
    .slice()
    .sort((a, b) => b.word.length - a.word.length || (b.points || 0) - (a.points || 0))[0];
  const bestPool = scoredWords.length ? scoredWords : myWords;
  const bestEntry = bestPool
    .slice()
    .sort((a, b) => (b.points || 0) - (a.points || 0) || b.word.length - a.word.length)[0];
  const topWords = [...new Set(
    bestPool
      .slice()
      .sort((a, b) => (b.points || 0) - (a.points || 0) || b.word.length - a.word.length)
      .map((w) => w.word),
  )].slice(0, 5);
  const topPoints = Math.max(0, ...players.map((p) => p.points));
  const topCount = players.filter((p) => p.points === topPoints).length;
  const outcome =
    !solo && players.length > 1
      ? me.points === topPoints
        ? topCount === 1
          ? "win"
          : "draw"
        : "loss"
      : undefined;
  let matchOutcome, matchPlace;
  if (!solo && room.code) {
    let session = roomMatches.get(room.code);
    if (!session || room.round === 1 || room.round <= session.lastRound) {
      session = {
        peakPlayers: players.length,
        lastRound: room.round,
      };
      roomMatches.set(room.code, session);
    } else {
      session.peakPlayers = Math.max(session.peakPlayers, players.length);
      session.lastRound = room.round;
    }
    if (room.round === room.settings.rounds) {
      if (players.length > 1) {
        const topTotal = Math.max(0, ...players.map((p) => p.total));
        const topTotalCount = players.filter((p) => p.total === topTotal).length;
        matchOutcome = me.total === topTotal ? (topTotalCount === 1 ? "win" : "draw") : "loss";
        matchPlace = 1 + players.filter((p) => p.total > me.total).length;
      } else if (session.peakPlayers > 1) {
        matchOutcome = "win";
        matchPlace = 1;
      }
    }
  }
  const token = solo ? room.practiceId : room.code + "-" + room.starts;
  const entry = {
    token,
    kind: solo ? "solo" : "party",
    ended: Math.min(Date.now(), room.ends),
    points: me.points,
    count: me.count,
    size: room.settings.size,
    seconds: room.settings.seconds,
    min: room.settings.min,
    mode: room.settings.mode,
    total: me.total,
    longest: longestEntry ? longestEntry.word.length : 0,
    longestWord: longestEntry?.word || "",
    bestWord: bestEntry?.word || "",
    bestPoints: bestEntry?.points || 0,
    topWords,
    lengths: bucketForWords(myWords),
    possible: Number.isSafeInteger(extra?.possible) && extra.possible > 0 ? extra.possible : 0,
    uniqueCount: scoredWords.length,
    clashCount: clashedWords.length,
    ...(outcome ? { outcome } : {}),
    ...(matchOutcome ? { matchOutcome } : {}),
    ...(matchPlace ? { matchPlace } : {}),
    round: room.round,
    rounds: room.settings.rounds,
    players: players.length,
    place: 1 + players.filter((p) => p.points > me.points).length,
  };
  enqueue(entry);
}

export function enqueue(entry) {
  try {
    const key = accountKey();
    saveLocalRun(entry, key);
    save("pending." + entry.token, JSON.stringify({ entry, key }));
    flush();
  } catch {
    /* Local practice remains playable with storage disabled. */
  }
}

let pending;
export async function flush() {
  if (pending) return pending;
  pending = (async () => {
    try {
      for (const id of Object.keys(localStorage).filter((k) => k.startsWith("frantic.pending."))) {
        const raw = localStorage.getItem(id);
        if (!raw) continue;
        const { entry, key } = JSON.parse(raw);
        if (key.startsWith("member.") && key !== accountKey()) continue;
        try {
          await request("record", entry, key);
        } catch (e) {
          // A key retired on another device must not block this profile’s queue.
          if (e.signIn && key !== accountKey()) continue;
          throw e;
        }
        localStorage.removeItem(id);
      }
      return true;
    } catch {
      return false;
    }
  })();
  try {
    return await pending;
  } finally {
    pending = null;
  }
}
window.addEventListener("online", flush);
flush();
