import { get, save, person } from "./ui.js";
import { post } from "./api.js";

// A recovery key is a bearer credential. Never put one in a URL or a share card.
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

export const request = (type, fields = {}, key = accountKey()) =>
  post(
    { zone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...fields, type, key },
    "/api/account",
  );

// Queue each private round separately. A retry after a lost response can't add
// a second result because the ledger also enforces the round's unique token.
export function remember(room) {
  const me = person(room, room.me);
  if (!me?.playing || room.kind === "daily") return;
  const solo = room.kind === "solo";
  const players = room.players.filter((p) => p.playing);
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
    longest: Math.max(0, ...room.words.filter((w) => w.seat === room.me).map((w) => w.word.length)),
    round: room.round,
    rounds: room.settings.rounds,
    players: players.length,
    place: 1 + players.filter((p) => p.points > me.points).length,
  };
  enqueue(entry);
}

export function enqueue(entry) {
  try {
    save("pending." + entry.token, JSON.stringify({ entry, key: accountKey() }));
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
