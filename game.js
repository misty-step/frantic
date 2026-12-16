import {
  MAX_SEATS,
  allocateSeat,
  isHostStale,
  normalizeDisplayName,
  selectMatchParticipants,
  selectNextHost,
} from "./vendor/parlor/core.ts";
import { advance, check, deal, defaults, settingsFor, settle, submit } from "./public/round.js";

const policy = { heartbeatMs: 30_000, hostStaleMs: 30_000 };
const present = (member, now) => !member.left && !isHostStale(member, now, policy);

const emptyRound = {
  phase: "lobby",
  round: 0,
  starts: 0,
  ends: 0,
  quakeAt: 0,
  quaked: false,
  gold: -1,
  bountyLength: 0,
  bountyWord: "",
  bountyPath: [],
  board: [],
  originalBoard: [],
  words: [],
};

export function newRoom(code, now) {
  return {
    code,
    expires: now + 4 * 60 * 60 * 1000,
    version: 0,
    roundId: 0,
    settings: defaults,
    members: [],
    host: 0,
    ...emptyRound,
  };
}

// Rooms created before cat selection used seat numbers as portraits.
const portrait = (m) => m.cat ?? m.seatIndex;
export function availability(s, playerId) {
  const mine = s.members.find((m) => m.playerId === playerId);
  return { taken: s.members.map(portrait), mine: mine ? portrait(mine) : null };
}

function admit(s, playerId, { name, cat, automatic }, now) {
  const normalized = normalizeDisplayName(name);
  check(
    normalized.ok && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(normalized.value),
    "Enter a name between 1 and 24 characters.",
  );
  check(
    !s.members.some((m) => m.name.toLowerCase() === normalized.value.toLowerCase()),
    "Someone has that name. Pick another.",
  );
  const seat = allocateSeat(s.members.map((m) => m.seatIndex));
  check(seat.ok, "This room is full.");
  const used = new Set(s.members.map(portrait));
  if (cat !== undefined) {
    check(Number.isInteger(cat) && cat >= 0 && cat < MAX_SEATS, "Choose a valid cat.");
    check(!used.has(cat) || automatic === true, "Someone just claimed that cat. Pick another.");
  }
  if (cat === undefined || used.has(cat)) {
    const free = Array.from({ length: MAX_SEATS }, (_, i) => i).filter((i) => !used.has(i));
    cat = free[Math.floor(Math.random() * free.length)];
  }
  const member = {
    cat,
    playerId,
    seatIndex: seat.value,
    name: normalized.value,
    joinedAt: now,
    eligibleFromCycle: s.roundId + 1,
    playing: false,
    total: 0,
  };
  s.members.push(member);
  return member;
}

function ensureHost(s, now) {
  if (s.members.some((m) => m.seatIndex === s.host && present(m, now))) return;
  const members = s.members.filter((m) => present(m, now));
  const activePlayers = members.filter((m) => m.playing);
  const next = selectNextHost({
    members: activePlayers.length ? activePlayers : members,
    now,
    policy,
  });
  s.host = next.ok ? next.value.seatIndex : -1;
}

function begin(s, now) {
  const cycle = s.roundId + 1;
  s.members = s.members.filter((m) => !m.left);
  const roster = selectMatchParticipants({ members: s.members, cycle, now, policy });
  check(roster.ok, "Wait for players to reconnect.");
  for (const member of s.members) member.playing = roster.value.includes(member);
  Object.assign(s, deal(s.settings, s.round + 1, now), { roundId: cycle });
}

// A member's total only banks a finished round. Provisional scores are never
// exposed to opponents when the common-word cancellation is still secret.
function finishIfNeeded(s, now, early) {
  if (s.phase !== "playing") return;
  advance(s, now);
  if (early) settle(s);
  if (s.phase !== "reveal") return;
  const seats = new Map(s.members.map((member) => [member.seatIndex, member]));
  for (const found of s.words) seats.get(found.seat).total += found.points;
}

function view(s, me, now) {
  const reveal = s.phase === "reveal";
  const open = reveal || s.settings.mode === "dibs";
  const dealt = now >= s.starts;
  const stats = new Map(
    s.members.map((m) => [
      m.seatIndex,
      {
        seat: m.seatIndex,
        cat: portrait(m),
        name: m.name,
        active: present(m, now),
        playing: m.playing,
        total: m.total,
        points: 0,
        count: 0,
      },
    ]),
  );
  const words = [];
  for (const found of s.words) {
    const player = stats.get(found.seat);
    player.count++;
    if (open || found.seat === me) {
      player.points += found.points;
      words.push(found);
    }
  }
  // Explicit allowlist. Credentials, hidden bounties and future boards never
  // cross the room boundary, even in a response to the player who created it.
  return {
    code: s.code,
    version: s.version,
    now,
    me,
    host: s.host,
    players: [...stats.values()],
    roundId: s.roundId,
    phase: s.phase,
    round: s.round,
    settings: s.settings,
    board: dealt ? s.board : [],
    originalBoard: dealt ? s.originalBoard : [],
    starts: s.starts,
    ends: s.ends,
    quakeAt: s.quakeAt,
    quaked: s.quaked,
    gold: s.gold,
    bountyLength: s.bountyLength,
    bountyWord: reveal ? s.bountyWord : "",
    bountyPath: reveal ? s.bountyPath : [],
    words,
  };
}

export function move(s, playerId, cmd, now) {
  check(now < s.expires, "This room has closed. Start a new one.");
  let actor = s.members.find((m) => m.playerId === playerId);
  if (cmd.type === "create" || cmd.type === "join") {
    actor ??= admit(s, playerId, cmd, now);
    actor.left = false;
  }
  check(actor && !actor.left, "Join this room again.");
  actor.lastSeenAt = now;
  const me = actor.seatIndex;
  ensureHost(s, now);
  const host = () => check(me === s.host, "Only the host can do that.");
  if (["start", "word", "next", "rematch", "finish"].includes(cmd.type)) {
    check(cmd.roundId === s.roundId);
  }
  if (cmd.type === "finish") {
    host();
    check(
      s.phase === "playing" && actor.playing && s.members.filter((m) => m.playing).length === 1,
      "Only a solo player can finish early.",
    );
  }
  finishIfNeeded(s, now, cmd.type === "finish");

  switch (cmd.type) {
    case "sync":
    case "join":
    case "finish":
      break;
    case "create":
    case "settings":
      host();
      check(s.phase === "lobby");
      s.settings = settingsFor(cmd.settings, s.settings);
      break;
    case "start":
      host();
      check(s.phase === "lobby");
      begin(s, now);
      break;
    case "word":
      check(actor.playing, "You’re in for the next round.");
      check(cmd.quaked === undefined || cmd.quaked === s.quaked, "The board shifted. Try again.");
      submit(s, me, cmd.path, now);
      break;
    case "next":
      host();
      check(s.phase === "reveal" && s.round < s.settings.rounds);
      begin(s, now);
      break;
    case "rematch":
      host();
      check(s.phase === "reveal");
      s.members = s.members.filter((m) => !m.left);
      for (const member of s.members) {
        member.total = 0;
        member.playing = false;
      }
      Object.assign(s, emptyRound, { roundId: s.roundId + 1 });
      break;
    case "remove":
      host();
      check(
        s.phase === "lobby" && cmd.seat !== me && s.members.some((m) => m.seatIndex === cmd.seat),
      );
      s.members = s.members.filter((m) => m.seatIndex !== cmd.seat);
      break;
    case "leave":
      // A departed player's words still count in the current reveal. Reserve
      // that seat until the next deal so it cannot be reused to steal a score.
      if (actor.playing) actor.left = true;
      else s.members = s.members.filter((m) => m !== actor);
      ensureHost(s, now);
      s.version++;
      return null;
    default:
      check(false, "Unknown room command.");
  }
  s.version++;
  return view(s, me, now);
}
