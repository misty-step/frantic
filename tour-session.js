// Pure headless Tour session facade, structured JSON view, action runner,
// Moneyball record payload builder, and SHA-256 deterministic verifier.
// Zero DOM, zero storage, zero timers.
import { check } from "./public/round.js";
import { parseCode, tourCode } from "./public/tour-code.js";
import {
  bands,
  bosses,
  buy,
  cities,
  cutouts,
  discard,
  finalizeTourStats,
  finishes,
  gigs,
  headliner,
  move,
  newSeed,
  next,
  play,
  preview,
  reroll,
  run,
  sell,
  shake,
  tier,
  use,
  verifyTourReplay,
} from "./public/tour-engine.js";

const cityLabel = (city) =>
  cities[(city - 1) % cities.length] + (city > cities.length ? ` Encore ${city - cities.length}` : "");

const tileDisplay = (t) =>
  t.burn
    ? "xx"
    : t.cover
      ? "??"
      : (t.mod === "wild" ? "*" : t.letter) + (finishes[t.mod]?.[2] ?? "");

export function isTourWon(s) {
  return s.city > 8 || (s.city === 8 && s.gig === 3 && s.score >= s.goal);
}

export function createTourSession({ seed, size, remix, token } = {}) {
  let setup;
  if (seed !== undefined && seed !== null && seed !== "") {
    check(typeof seed === "string", "Use a valid Tour code.");
    setup = parseCode(seed.trim().toUpperCase());
    check(setup, "Use a valid Tour code (6 chars, optional -4R/-5C/-5R/-6C/-6R).");
    if (size !== undefined) check(size === setup.size, "Board size conflicts with the Tour code.");
    if (remix !== undefined) check(remix === setup.remix, "Remix flag conflicts with the Tour code.");
  } else {
    const resolvedSize = size ?? 4;
    const resolvedRemix = remix ?? false;
    check([4, 5, 6].includes(resolvedSize), "Choose a board size of 4, 5 or 6.");
    check(typeof resolvedRemix === "boolean", "Remix must be a boolean.");
    setup = { seed: newSeed(), size: resolvedSize, remix: resolvedRemix };
  }
  const state = run(setup.seed, { size: setup.size, remix: setup.remix });
  state.token = token || crypto.randomUUID();
  state.version = 1;
  return state;
}

export function upcomingBill(s, count = 3) {
  const from = s.city + Number(s.gig === 3 && s.phase !== "play");
  return Array.from({ length: count }, (_, k) => {
    const city = from + k;
    const boss = bosses[headliner(s.seed, city)];
    return {
      city,
      cityName: cityLabel(city),
      boss: { id: boss.id, name: boss.name, desc: boss.desc, hint: boss.hint },
    };
  });
}

function shopView(s) {
  if (!s.shop) return null;
  return {
    rerolls: s.shop.rerolls,
    rerollCost: 4 + s.shop.rerolls,
    items: s.shop.items.map((item, index) => {
      const base = { index, type: item.type, cost: item.cost, sold: !!item.sold };
      if (item.type === "cat") {
        const b = bands[item.id];
        return { ...base, id: item.id, name: b.name, desc: b.desc };
      }
      if (item.type === "zine") {
        const t = tier(s, item.id);
        return {
          ...base,
          length: item.id,
          name: t.name,
          currentLevel: t.level,
          nextLevel: t.level + 1,
          dp: t.dp,
          dm: t.dm,
        };
      }
      if (item.type === "cut") {
        const c = cutouts[item.id];
        return { ...base, id: item.id, name: c.name, desc: c.desc, targets: c.targets };
      }
      return {
        ...base,
        choices: item.choices.map((c, pick) => ({
          pick,
          letter: c.letter,
          mod: c.mod ?? null,
          finish: c.mod ? { id: c.mod, name: finishes[c.mod][0], desc: finishes[c.mod][1] } : null,
        })),
      };
    }),
  };
}

export function tourView(s, { includeLog = true, billDepth = 3, recorded = false } = {}) {
  const activeBoss = s.boss >= 0 ? bosses[s.boss] : null;
  return {
    token: s.token || null,
    kind: "tour",
    seed: tourCode(s),
    rawSeed: s.seed,
    size: s.size,
    remix: !!s.remix,
    phase: s.phase,
    city: s.city,
    cityName: cityLabel(s.city),
    gig: s.gig,
    gigName: gigs[s.gig - 1] || `Gig ${s.gig}`,
    won: isTourWon(s),
    score: s.score,
    goal: s.goal,
    total: s.total,
    best: s.best,
    word: s.word,
    count: s.count,
    words: s.words,
    wordsLeft: Math.max(0, 5 - (s.words?.length || 0)),
    shakes: s.shakes,
    cash: s.cash,
    chain: s.chain ?? 0,
    last: s.last ?? null,
    lastScore: s.lastScore ?? 0,
    constraints: {
      boss: activeBoss
        ? { id: activeBoss.id, name: activeBoss.name, desc: activeBoss.desc, hint: activeBoss.hint }
        : null,
      marks: s.marks || [],
      hunt: s.hunt || null,
      blackout: s.blackout ?? -1,
      swept: s.swept === s.words?.length,
      quaked: !!s.quaked,
      upcomingBill: upcomingBill(s, billDepth),
    },
    board: (s.board || []).map((t, index) => ({
      index,
      id: t.id,
      letter: t.cover ? "?" : t.letter,
      mod: t.cover ? null : (t.mod ?? null),
      burn: !!t.burn,
      cover: !!t.cover,
      display: tileDisplay(t),
    })),
    band: (s.band || []).map((c, slot) => {
      const meta = bands[c.id];
      return {
        slot,
        id: c.id,
        name: meta.name,
        desc: meta.desc,
        cost: meta.cost,
        sellValue: Math.floor(meta.cost / 2),
        power: c.power ?? 0,
      };
    }),
    pocket: (s.pocket || []).map((id, slot) => {
      const meta = cutouts[id];
      return { slot, id, name: meta.name, desc: meta.desc, targets: meta.targets, cost: meta.cost };
    }),
    zines: [3, 4, 5, 6, 7].map((length) => {
      const t = tier(s, length);
      return { length, name: t.name, level: t.level, points: t.p, mult: t.m, dp: t.dp, dm: t.dm };
    }),
    shop: s.phase === "shop" || s.phase === "milestone" ? shopView(s) : null,
    loot: s.loot || null,
    bagCount: s.bag?.length ?? 0,
    reserveCount: s.reserve?.length ?? 0,
    waiting: (() => {
      const onStage = new Set((s.board || []).map((t) => t.id));
      return (s.bag || [])
        .filter((t) => !onStage.has(t.id))
        .map((t) => {
          const merged = s.overlays?.[t.id] ? { ...t, ...s.overlays[t.id] } : t;
          return {
            id: merged.id,
            letter: merged.letter,
            mod: merged.mod ?? null,
            display: tileDisplay(merged),
          };
        });
    })(),
    stats: s.stats || null,
    logLength: s.log?.length ?? 0,
    recorded,
    ...(includeLog ? { log: s.log || [] } : {}),
  };
}

export function previewTourPath(s, path) {
  check(
    Array.isArray(path) &&
      path.length > 0 &&
      path.length <= (s.board?.length || 0) &&
      path.every((n) => Number.isInteger(n) && n >= 0 && n < s.board.length),
    "Check your tile path.",
  );
  return preview(s, path);
}

export function finalizeTourSession(s) {
  finalizeTourStats(s);
  s.phase = "over";
  s.shop = null;
  return s;
}

export function applyTourAction(s, cmd) {
  check(s.phase !== "over", "This Tour run is already finished.");
  check(cmd && typeof cmd === "object", "Provide an action object.");
  const action = cmd.action ?? cmd.type;
  check(typeof action === "string", "Specify an action.");
  switch (action) {
    case "play": {
      const { path } = cmd;
      check(
        Array.isArray(path) &&
          path.length >= 2 &&
          path.length <= s.board.length &&
          path.every((n) => Number.isInteger(n) && n >= 0 && n < s.board.length),
        "Provide a valid tile path.",
      );
      const result = play(s, path);
      check(result, "That word cannot be played right now.");
      return { state: s, result };
    }
    case "shake": {
      const pins = cmd.pins ?? [];
      check(
        Array.isArray(pins) &&
          pins.length <= 4 &&
          new Set(pins).size === pins.length &&
          pins.every((n) => Number.isInteger(n) && n >= 0 && n < s.board.length),
        "Pin up to 4 distinct tiles.",
      );
      s.pins = pins.slice();
      check(shake(s), "Cannot shake right now.");
      return { state: s, result: { shaken: true, pins: pins.slice(), shakesLeft: s.shakes } };
    }
    case "use": {
      const { slot, targets } = cmd;
      check(Number.isInteger(slot) && slot >= 0, "Choose a pocket slot.");
      check(
        Array.isArray(targets) &&
          targets.length >= 1 &&
          targets.length <= 2 &&
          targets.every((n) => Number.isInteger(n) && n >= 0 && n < s.board.length),
        "Choose valid board tiles for this cutout.",
      );
      check(use(s, slot, targets), "Could not use that cutout.");
      return { state: s, result: { used: true, slot, targets } };
    }
    case "discard": {
      const { slot } = cmd;
      check(Number.isInteger(slot) && slot >= 0, "Choose a pocket slot.");
      check(discard(s, slot), "Could not discard that cutout.");
      return { state: s, result: { discarded: true, slot } };
    }
    case "buy": {
      const { index, pick } = cmd;
      check(Number.isInteger(index) && index >= 0, "Choose a shop item index.");
      if (pick !== undefined) check(Number.isInteger(pick) && pick >= 0, "Choose a valid pack option.");
      check(buy(s, index, pick), "Could not buy that item.");
      return { state: s, result: { bought: true, index, ...(pick !== undefined ? { pick } : {}) } };
    }
    case "reroll": {
      check(reroll(s), "Could not reroll the Merch Table.");
      return { state: s, result: { rerolled: true, cash: s.cash } };
    }
    case "move": {
      const { slot, dir } = cmd;
      check(Number.isInteger(slot) && Number.isInteger(dir) && dir !== 0, "Specify slot and direction.");
      check(move(s, slot, dir), "Could not move that cat.");
      return { state: s, result: { moved: true, slot, dir } };
    }
    case "sell": {
      const { slot } = cmd;
      check(Number.isInteger(slot) && slot >= 0, "Choose a band slot.");
      check(sell(s, slot), "Could not sell that cat.");
      return { state: s, result: { sold: true, slot, cash: s.cash } };
    }
    case "next": {
      const before = s.phase;
      const ok = next(s);
      check(ok && (s.phase !== before || before === "shop"), "Cannot advance to the next gig yet.");
      return { state: s, result: { advanced: true, city: s.city, gig: s.gig, phase: s.phase } };
    }
    default:
      check(false, "Unknown Tour action.");
  }
}

export function tourRecordPayload(state, { finalize = true, now = Date.now() } = {}) {
  const st = finalize ? finalizeTourStats(state) : state.stats || {};
  const { token, city, gig, word, best, count, total } = state;
  const band = (state.band || []).map((c) => c.id);
  return {
    type: "record",
    kind: "tour",
    token,
    ended: now,
    seed: tourCode(state),
    city,
    gig,
    word: word || "",
    best: best || 0,
    count: count || 0,
    points: total || 0,
    won: isTourWon(state),
    band,
    bestBand: st.bestBand?.length ? st.bestBand : band,
    bestGig: st.bestGig || 0,
    bestGigCity: st.bestGigCity || city,
    bestGigNum: st.bestGigNum || gig,
    longestWord: st.longestWord || word || "",
    lengths: st.lengths,
    gigsPlayed: st.gigsPlayed || 0,
    gigsCleared: st.gigsCleared || 0,
    cities: st.cities || {},
    bosses: st.bosses || {},
    hired: st.hired || [],
    cashEarned: st.cashEarned || 0,
    cashSpent: st.cashSpent || 0,
    interest: st.interest || 0,
    shakes: st.shakes || 0,
  };
}

export async function sha256Hex(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
}

export async function verifyTourWithHash(seedCode, log) {
  const state = verifyTourReplay(seedCode, log);
  if (!state) return null;
  const canonical = {
    seed: tourCode(state),
    size: state.size,
    remix: state.remix,
    phase: state.phase,
    city: state.city,
    gig: state.gig,
    score: state.score,
    goal: state.goal,
    total: state.total,
    best: state.best,
    word: state.word,
    count: state.count,
    cash: state.cash,
    shakes: state.shakes,
    band: state.band,
    pocket: state.pocket,
    levels: state.levels,
    words: state.words,
    board: state.board,
  };
  const sha256 = await sha256Hex(JSON.stringify(canonical));
  return {
    valid: true,
    seed: tourCode(state),
    sha256,
    won: isTourWon(state),
    summary: {
      city: state.city,
      cityName: cityLabel(state.city),
      gig: state.gig,
      gigName: gigs[state.gig - 1] || `Gig ${state.gig}`,
      phase: state.phase,
      score: state.score,
      goal: state.goal,
      total: state.total,
      best: state.best,
      word: state.word,
      count: state.count,
      band: state.band.map((c) => c.id),
      won: isTourWon(state),
      logLength: state.log.length,
    },
    state: tourView(state, { includeLog: false }),
  };
}
