import { bands, bosses, cities, cityColors, cityName, gigName } from "./tour-meta.js";

const DAY_MS = 86400000;
const BUCKET_LABELS = ["3", "4", "5", "6", "7+"];

export function lengthBuckets(counts = [0, 0, 0, 0, 0]) {
  const safe = BUCKET_LABELS.map((_, i) => Math.max(0, Number(counts[i]) || 0));
  const total = safe.reduce((sum, n) => sum + n, 0);
  const peak = Math.max(1, ...safe);
  return BUCKET_LABELS.map((label, i) => ({
    label,
    count: safe[i],
    pct: total ? Math.round((safe[i] * 100) / total) : 0,
    bar: total ? Math.round((safe[i] * 100) / peak) : 0,
  }));
}

export function bucketForWords(words = []) {
  const counts = [0, 0, 0, 0, 0];
  for (const item of words) {
    const w = typeof item === "string" ? item : item?.word;
    if (!w || w.length < 3) continue;
    counts[Math.min(4, w.length - 3)]++;
  }
  return counts;
}

const pct = (num, den) => (den > 0 ? Math.round((num * 100) / den) : null);
const avg = (num, den, digits = 1) =>
  den > 0 ? Number((num / den).toFixed(digits)) : 0;

function pickLongest(current, word, length = word?.length || 0, kind = "") {
  const len = Math.max(length || 0, word?.length || 0);
  if (len <= 0) return current;
  if (
    len > current.length ||
    (len === current.length && word && !current.word)
  ) {
    return { word: word || current.word || "", length: len, kind: kind || current.kind || "" };
  }
  return current;
}

function cleanCatIds(list, limit = 60) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((id) => Number.isInteger(id) && id >= 0 && id < bands.length)
    .slice(0, limit);
}

function cleanCountMap(obj, minKey, maxKey) {
  const out = {};
  if (!obj || typeof obj !== "object") return out;
  for (const [k, v] of Object.entries(obj)) {
    const n = Number(k);
    if (!Number.isInteger(n) || n < minKey || n > maxKey) continue;
    const faced = Math.max(0, Math.floor(Number(v?.faced) || 0));
    const cleared = Math.max(0, Math.min(faced, Math.floor(Number(v?.cleared) || 0)));
    if (faced > 0) out[String(n)] = { faced, cleared };
  }
  return out;
}

export function normalizeRun(raw = {}) {
  const kind = ["tour", "daily", "party", "solo"].includes(raw.kind) ? raw.kind : "solo";
  const day = typeof raw.day === "string" && /^\d{4}-\d\d-\d\d$/.test(raw.day) ? raw.day : null;
  const ended =
    Number.isFinite(Number(raw.ended)) && Number(raw.ended) > 0
      ? Number(raw.ended)
      : Number.isFinite(Number(raw.ends)) && Number(raw.ends) > 0
        ? Number(raw.ends)
        : day
          ? Date.parse(day + "T12:00:00Z")
          : Date.now();
  const token = typeof raw.token === "string" && raw.token ? raw.token : null;
  const id =
    kind === "daily" && day
      ? `daily:${day}`
      : token
        ? `${kind}:${token}`
        : `${kind}:${ended}:${raw.points || 0}:${raw.count || 0}:${raw.seed || ""}`;
  const points = Math.max(0, Number(raw.points) || 0);
  const count = Math.max(0, Number(raw.count) || 0);
  const lengths =
    Array.isArray(raw.lengths) && raw.lengths.length === 5
      ? raw.lengths.map((n) => Math.max(0, Number(n) || 0))
      : null;
  const longestWord =
    typeof raw.longestWord === "string" && /^[A-Z]{1,26}$/.test(raw.longestWord)
      ? raw.longestWord
      : kind === "tour" && typeof raw.word === "string" && /^[A-Z]{1,26}$/.test(raw.word)
        ? raw.word
        : "";
  const longest = Math.max(0, Number(raw.longest) || 0, longestWord.length);
  const bestWord =
    typeof raw.bestWord === "string" && /^[A-Z]{1,26}$/.test(raw.bestWord)
      ? raw.bestWord
      : kind === "tour" && typeof raw.word === "string" && /^[A-Z]{1,26}$/.test(raw.word)
        ? raw.word
        : "";
  const bestPoints = Math.max(
    0,
    Number(kind === "tour" ? raw.best ?? raw.bestPoints : raw.bestPoints) || 0,
  );
  const topWords = Array.isArray(raw.topWords)
    ? raw.topWords.filter((w) => typeof w === "string" && /^[A-Z]{1,26}$/.test(w)).slice(0, 6)
    : [];
  const possible = Math.max(0, Number(raw.possible) || 0);
  const discoveryPct = possible > 0 ? Math.min(100, Math.round((count * 1000) / possible) / 10) : null;
  const size = [4, 5, 6].includes(Number(raw.size)) ? Number(raw.size) : 4;
  const players = Math.max(1, Number(raw.players) || 1);
  const place = Math.max(1, Math.min(players, Number(raw.place) || 1));

  const base = {
    id,
    token,
    kind,
    day,
    ended,
    points,
    count,
    longest,
    longestWord,
    bestWord,
    bestPoints,
    topWords,
    lengths,
    possible,
    discoveryPct,
    size,
    min: Number(raw.min) || 3,
    seconds: Number(raw.seconds) || 120,
    mode: raw.mode === "dibs" ? "dibs" : "classic",
    round: Math.max(1, Number(raw.round) || 1),
    rounds: Math.max(1, Number(raw.rounds) || 1),
    place,
    players,
    total: Math.max(points, Number(raw.total) || points),
    uniqueCount: Number.isFinite(Number(raw.uniqueCount)) ? Math.max(0, Number(raw.uniqueCount)) : null,
    clashCount: Number.isFinite(Number(raw.clashCount)) ? Math.max(0, Number(raw.clashCount)) : null,
    outcome: null,
    matchOutcome: ["win", "loss", "draw"].includes(raw.matchOutcome) ? raw.matchOutcome : null,
    matchPlace: Number.isSafeInteger(Number(raw.matchPlace)) && Number(raw.matchPlace) > 0 ? Number(raw.matchPlace) : null,
    ...(raw.isGroupedMatch
      ? {
          isGroupedMatch: true,
          roundIds: Array.isArray(raw.roundIds) ? raw.roundIds.filter((x) => typeof x === "string") : [id],
          roundPoints: Array.isArray(raw.roundPoints) ? raw.roundPoints : [],
          bestRound: Math.max(0, Number(raw.bestRound) || points),
          completed: raw.completed !== false,
          roundsPlayed: Math.max(1, Number(raw.roundsPlayed) || 1),
        }
      : {}),
  };

  if (kind === "tour") {
    const city = Math.max(1, Number(raw.city) || 1);
    const gig = Math.max(1, Math.min(3, Number(raw.gig) || 1));
    const won = Boolean(raw.won || city > 8);
    const band = cleanCatIds(raw.band, 5);
    const bestBand = cleanCatIds(raw.bestBand, 5);
    const hired = cleanCatIds(raw.hired, 60);
    const citiesMap = cleanCountMap(raw.cities, 1, cities.length);
    const bossesMap = cleanCountMap(raw.bosses, 0, bosses.length - 1);
    const gigsPlayed = Math.max(0, Number(raw.gigsPlayed) || 0);
    const gigsCleared = Math.max(0, Number(raw.gigsCleared) || 0);
    return {
      ...base,
      seed: typeof raw.seed === "string" ? raw.seed : "",
      city,
      cityName: cityName(city),
      gig,
      gigName: gigName(gig),
      won,
      remix: Boolean(raw.remix),
      outcome: won ? "win" : "loss",
      word: bestWord,
      best: bestPoints,
      band,
      bestBand: bestBand.length ? bestBand : band,
      bestGig: Math.max(0, Number(raw.bestGig) || 0),
      bestGigCity: Math.max(1, Number(raw.bestGigCity) || city),
      bestGigNum: Math.max(1, Math.min(3, Number(raw.bestGigNum) || gig)),
      gigsPlayed: gigsPlayed || Math.max(1, (city - 1) * 3 + gig),
      gigsCleared: gigsCleared || Math.max(0, (city - 1) * 3 + gig - (won ? 0 : 1)),
      hasDetailedCities: Object.keys(citiesMap).length > 0,
      cities: citiesMap,
      bosses: bossesMap,
      hired,
      cashEarned: Math.max(0, Number(raw.cashEarned) || 0),
      cashSpent: Math.max(0, Number(raw.cashSpent) || 0),
      interest: Math.max(0, Number(raw.interest) || 0),
      shakes: Math.max(0, Number(raw.shakes) || 0),
    };
  }

  if (kind === "party") {
    const inferred =
      ["win", "loss", "draw"].includes(raw.outcome)
        ? raw.outcome
        : players > 1
          ? place === 1
            ? "win"
            : "loss"
          : null;
    base.outcome = inferred;
  }

  return base;
}

function richness(r) {
  let score = 0;
  if (r.isGroupedMatch) score += 100;
  if (r.lengths) score += 2;
  if (r.longestWord) score += 2;
  if (r.bestWord) score += 2;
  if (r.topWords?.length) score += 2;
  if (r.possible > 0) score += 2;
  if (r.kind === "tour") {
    if (r.bestGig > 0) score += 3;
    if (r.hired?.length) score += 3;
    if (r.hasDetailedCities) score += 3;
    if (Object.keys(r.bosses || {}).length) score += 3;
    if (r.cashEarned > 0 || r.shakes > 0) score += 2;
  }
  return score;
}

export function mergeRuns(serverRuns = [], localRuns = []) {
  // Never re-add individual raw party round rows that are already folded into
  // a server-grouped Multiplayer match (prevents double-counting rounds on client merge).
  const coveredRoundIds = new Set();
  for (const raw of [...serverRuns, ...localRuns]) {
    if (!raw?.isGroupedMatch || !Array.isArray(raw.roundIds)) continue;
    for (const rid of raw.roundIds) {
      if (rid && rid !== raw.id) coveredRoundIds.add(rid);
    }
  }
  const byId = new Map();
  for (const raw of [...serverRuns, ...localRuns]) {
    if (!raw) continue;
    const run = raw.id && raw.kind && "discoveryPct" in raw ? raw : normalizeRun(raw);
    if (!run.isGroupedMatch && coveredRoundIds.has(run.id)) continue;
    const existing = byId.get(run.id);
    if (!existing || richness(run) > richness(existing)) byId.set(run.id, run);
  }
  return [...byId.values()].sort((a, b) => b.ended - a.ended || a.id.localeCompare(b.id));
}

function computeBestDailyStreak(days) {
  const unique = [...new Set(days.filter(Boolean))].sort();
  let best = 0;
  let cur = 0;
  let prev = null;
  for (const day of unique) {
    const ts = Date.parse(day + "T00:00:00Z");
    if (prev !== null && ts - prev === DAY_MS) cur++;
    else cur = 1;
    if (cur > best) best = cur;
    prev = ts;
  }
  return best;
}

export function normalizeActiveTour(raw) {
  if (!raw || typeof raw !== "object" || !raw.seed || raw.phase === "over") return null;
  const city = Math.max(1, Number(raw.city) || 1);
  const gig = Math.max(1, Math.min(3, Number(raw.gig) || 1));
  return {
    seed: raw.seed,
    city,
    cityName: cityName(city),
    gig,
    gigName: gigName(gig),
    total: Math.max(0, Number(raw.total) || 0),
    count: Math.max(0, Number(raw.count) || 0),
    best: Math.max(0, Number(raw.best) || 0),
    word: typeof raw.word === "string" ? raw.word : "",
    band: Array.isArray(raw.band) ? cleanCatIds(raw.band.map((c) => (typeof c === "number" ? c : c?.id)), 5) : [],
    cash: Math.max(0, Number(raw.cash) || 0),
    size: [4, 5, 6].includes(Number(raw.size)) ? Number(raw.size) : 4,
    remix: Boolean(raw.remix),
  };
}

const ROOM_TTL_MS = 4 * 60 * 60 * 1000;

export function groupPartyMatches(partyRuns = []) {
  const alreadyGrouped = [];
  const rawRounds = [];
  for (const r of partyRuns) {
    if (r.isGroupedMatch) alreadyGrouped.push(r);
    else rawRounds.push(r);
  }

  const coveredIds = new Set();
  for (const m of alreadyGrouped) {
    for (const rid of m.roundIds || [m.id]) coveredIds.add(rid);
  }

  const chrono = rawRounds
    .filter((r) => !coveredIds.has(r.id))
    .sort((a, b) => a.ended - b.ended || a.round - b.round || a.id.localeCompare(b.id));
  const groups = [];
  const openByRoom = new Map();

  for (const r of chrono) {
    const match = /^([A-Z0-9]{4})-\d+$/.exec(r.token || "");
    const roomCode = match ? match[1] : "";
    const roomKey = roomCode && r.rounds > 1 ? `${roomCode}:${r.rounds}` : "";
    const existing = roomKey ? openByRoom.get(roomKey) : null;
    if (
      existing &&
      r.round > existing.lastRound &&
      r.rounds === existing.rounds &&
      r.ended - existing.lastEnded <= ROOM_TTL_MS
    ) {
      existing.roundsList.push(r);
      existing.lastRound = r.round;
      existing.lastEnded = r.ended;
    } else {
      const group = {
        roomCode,
        rounds: r.rounds,
        lastRound: r.round,
        lastEnded: r.ended,
        roundsList: [r],
      };
      groups.push(group);
      if (roomKey) openByRoom.set(roomKey, group);
    }
  }

  const built = groups.map(({ roundsList }) => {
    const last = roundsList[roundsList.length - 1];
    const sumPoints = roundsList.reduce((s, r) => s + r.points, 0);
    const total = Math.max(last.total, sumPoints);
    const bestRound = Math.max(...roundsList.map((r) => r.points));
    const count = roundsList.reduce((s, r) => s + r.count, 0);
    const peakPlayers = Math.max(...roundsList.map((r) => r.players));
    const completed = last.round >= last.rounds;

    let outcome = null;
    if (completed) {
      if (last.matchOutcome) outcome = last.matchOutcome;
      else if (peakPlayers > 1 && last.players <= 1) outcome = "win";
      else if (peakPlayers > 1) outcome = last.outcome;
    }

    let place = Math.min(last.place, peakPlayers);
    if (completed && last.matchPlace) place = Math.min(last.matchPlace, peakPlayers);
    else if (completed && outcome === "win") place = 1;

    let longest = { word: "", length: 0, kind: "party" };
    let bestWord = "";
    let bestPoints = 0;
    const topWords = [];
    const seenWords = new Set();
    let lengths = null;
    let uniqueSum = 0;
    let clashSum = 0;
    let hasAccuracy = false;
    let possibleSum = 0;
    let discoveryFoundSum = 0;

    for (const r of roundsList) {
      longest = pickLongest(longest, r.longestWord, r.longest, "party");
      if (r.bestPoints > bestPoints || (r.bestPoints === bestPoints && r.bestWord && !bestWord)) {
        bestWord = r.bestWord;
        bestPoints = r.bestPoints;
      }
      for (const w of r.topWords || []) {
        if (w && !seenWords.has(w)) {
          seenWords.add(w);
          topWords.push(w);
        }
      }
      if (r.lengths) {
        if (!lengths) lengths = [0, 0, 0, 0, 0];
        for (let i = 0; i < 5; i++) lengths[i] += r.lengths[i];
      }
      if (r.uniqueCount !== null && r.clashCount !== null) {
        uniqueSum += r.uniqueCount;
        clashSum += r.clashCount;
        hasAccuracy = true;
      }
      if (r.possible > 0) {
        possibleSum += r.possible;
        discoveryFoundSum += r.count;
      }
    }

    return {
      ...last,
      isGroupedMatch: true,
      roundIds: roundsList.map((r) => r.id),
      points: total,
      total,
      bestRound,
      count,
      players: peakPlayers,
      place,
      outcome,
      completed,
      roundsPlayed: roundsList.length,
      roundPoints: roundsList.map((r) => ({
        round: r.round,
        points: r.points,
        count: r.count,
        place: r.place,
        players: r.players,
      })),
      longest: longest.length,
      longestWord: longest.word,
      bestWord,
      bestPoints,
      topWords: topWords.slice(0, 5),
      lengths,
      uniqueCount: hasAccuracy ? uniqueSum : null,
      clashCount: hasAccuracy ? clashSum : null,
      possible: possibleSum,
      discoveryPct: possibleSum > 0 ? Math.min(100, Math.round((discoveryFoundSum * 100) / possibleSum)) : null,
    };
  });

  return [...alreadyGrouped, ...built].sort((a, b) => a.ended - b.ended || a.id.localeCompare(b.id));
}

export function aggregateStats(rawRuns = [], { dailyStreak = 0, activeTour = null } = {}) {
  const runs = rawRuns.map((r) => (r.id && "discoveryPct" in r ? r : normalizeRun(r)));
  const history = runs.slice().sort((a, b) => b.ended - a.ended || a.id.localeCompare(b.id));

  const tourRuns = history.filter((r) => r.kind === "tour");
  const dailyRuns = history.filter((r) => r.kind === "daily");
  const partyRuns = history.filter((r) => r.kind === "party");
  const soloRuns = history.filter((r) => r.kind === "solo");

  // --- TOUR MODE ---
  const tourChrono = tourRuns.slice().reverse();
  let tourCurrentStreak = 0;
  let tourBestStreak = 0;
  let tourCompleted = 0;
  let farthestCity = 0;
  let bestTourTotal = 0;
  let bestGig = { score: 0, city: 0, cityName: "—", gig: 0, gigName: "" };
  let bestTourWord = { word: "", points: 0, band: [] };
  let longestTourWord = { word: "", length: 0, kind: "tour" };
  const tourLengths = [0, 0, 0, 0, 0];
  let tourWords = 0;
  let tourGigsPlayed = 0;
  let tourGigsCleared = 0;
  let cashEarned = 0;
  let cashSpent = 0;
  let interestEarned = 0;
  let shakesUsed = 0;

  const cityStats = cities.map((name, idx) => ({
    city: idx + 1,
    name,
    ink: cityColors[idx],
    faced: 0,
    cleared: 0,
    rate: null,
  }));
  const bossStats = bosses.map((b) => ({
    id: b.id,
    name: b.name,
    hint: b.hint,
    faced: 0,
    cleared: 0,
    rate: null,
  }));
  const catStats = bands.map((b) => ({
    id: b.id,
    name: b.name,
    hires: 0,
    runs: 0,
    wins: 0,
    winRate: null,
  }));
  const pairStats = new Map();

  for (const r of tourChrono) {
    if (r.won) {
      tourCompleted++;
      tourCurrentStreak++;
      if (tourCurrentStreak > tourBestStreak) tourBestStreak = tourCurrentStreak;
    } else {
      tourCurrentStreak = 0;
    }
    if (r.city > farthestCity) farthestCity = r.city;
    if (r.points > bestTourTotal) bestTourTotal = r.points;
    if (r.bestGig > bestGig.score) {
      bestGig = {
        score: r.bestGig,
        city: r.bestGigCity,
        cityName: cityName(r.bestGigCity),
        gig: r.bestGigNum,
        gigName: gigName(r.bestGigNum),
      };
    }
    if (r.bestPoints > bestTourWord.points || (r.bestPoints === bestTourWord.points && r.bestWord && !bestTourWord.word)) {
      bestTourWord = { word: r.bestWord, points: r.bestPoints, band: r.bestBand || [] };
    }
    longestTourWord = pickLongest(longestTourWord, r.longestWord, r.longest, "tour");
    tourWords += r.count;
    tourGigsPlayed += r.gigsPlayed;
    tourGigsCleared += r.gigsCleared;
    cashEarned += r.cashEarned;
    cashSpent += r.cashSpent;
    interestEarned += r.interest;
    shakesUsed += r.shakes;

    if (r.lengths) {
      for (let i = 0; i < 5; i++) tourLengths[i] += r.lengths[i];
    }

    if (r.hasDetailedCities) {
      for (const [k, v] of Object.entries(r.cities)) {
        const idx = Number(k) - 1;
        if (cityStats[idx]) {
          cityStats[idx].faced += v.faced;
          cityStats[idx].cleared += v.cleared;
        }
      }
    } else {
      const capCity = Math.min(r.city, cities.length);
      for (let c = 1; c < capCity; c++) {
        cityStats[c - 1].faced++;
        cityStats[c - 1].cleared++;
      }
      if (r.city <= cities.length) {
        cityStats[r.city - 1].faced++;
        if (r.won && r.city === cities.length) cityStats[r.city - 1].cleared++;
      } else {
        cityStats[cities.length - 1].faced++;
        cityStats[cities.length - 1].cleared++;
      }
    }

    for (const [k, v] of Object.entries(r.bosses || {})) {
      const id = Number(k);
      if (bossStats[id]) {
        bossStats[id].faced += v.faced;
        bossStats[id].cleared += v.cleared;
      }
    }

    const hiredList = r.hired?.length ? r.hired : r.band || [];
    for (const id of hiredList) {
      if (catStats[id]) catStats[id].hires++;
    }
    const runCats = [...new Set([...hiredList, ...(r.band || [])])].sort((a, b) => a - b);
    for (const id of runCats) {
      if (catStats[id]) {
        catStats[id].runs++;
        if (r.won) catStats[id].wins++;
      }
    }
    for (let i = 0; i < runCats.length; i++) {
      for (let j = i + 1; j < runCats.length; j++) {
        const a = runCats[i];
        const b = runCats[j];
        const key = `${a}-${b}`;
        const cur = pairStats.get(key) || {
          a,
          b,
          names: [bands[a].name, bands[b].name],
          runs: 0,
          wins: 0,
          winRate: 0,
        };
        cur.runs++;
        if (r.won) cur.wins++;
        pairStats.set(key, cur);
      }
    }
  }

  for (const c of cityStats) c.rate = pct(c.cleared, c.faced);
  for (const b of bossStats) b.rate = pct(b.cleared, b.faced);
  for (const c of catStats) c.winRate = pct(c.wins, c.runs);

  const mostHired = catStats
    .filter((c) => c.hires > 0)
    .slice()
    .sort((a, b) => b.hires - a.hires || b.wins - a.wins || a.id - b.id);
  const bestWinRateCats = catStats
    .filter((c) => c.runs > 0 && c.wins > 0)
    .slice()
    .sort((a, b) => (b.winRate ?? -1) - (a.winRate ?? -1) || b.wins - a.wins || b.runs - a.runs || a.id - b.id);
  const bestPairings = [...pairStats.values()]
    .filter((p) => p.wins > 0)
    .map((p) => ({ ...p, winRate: pct(p.wins, p.runs) ?? 0 }))
    .sort((a, b) => b.winRate - a.winRate || b.wins - a.wins || b.runs - a.runs)
    .slice(0, 8);

  const tour = {
    played: tourRuns.length,
    completed: tourCompleted,
    winRate: pct(tourCompleted, tourRuns.length),
    currentStreak: tourCurrentStreak,
    bestStreak: tourBestStreak,
    farthestCity,
    farthestCityName: farthestCity ? cityName(farthestCity) : "—",
    bestTotal: bestTourTotal,
    bestGig,
    bestWord: bestTourWord,
    avgWordsPerGig: avg(tourWords, tourGigsPlayed, 1),
    totalWords: tourWords,
    totalGigs: tourGigsPlayed,
    gigsCleared: tourGigsCleared,
    gigClearRate: pct(tourGigsCleared, tourGigsPlayed),
    longestWord: longestTourWord,
    wordLengths: lengthBuckets(tourLengths),
    cities: cityStats,
    headliners: bossStats,
    cats: {
      mostHired,
      bestWinRate: bestWinRateCats,
      bestPairings,
      all: catStats,
    },
    economy: {
      cashEarned,
      cashSpent,
      netCash: cashEarned - cashSpent,
      interestEarned,
      shakesUsed,
      avgCashPerTour: avg(cashEarned, tourRuns.length, 1),
      avgShakesPerTour: avg(shakesUsed, tourRuns.length, 1),
    },
    activeTour: normalizeActiveTour(activeTour),
  };

  // --- DAILY PUZZLES ---
  let dailyPoints = 0;
  let dailyBest = 0;
  let dailyWords = 0;
  let dailyCompleted = 0;
  let dailyDiscoverySum = 0;
  let dailyDiscoveryCount = 0;
  let dailyLongest = { word: "", length: 0, kind: "daily" };
  let dailyBestWord = { word: "", points: 0 };
  const dailyLengths = [0, 0, 0, 0, 0];
  const dailyStd = { played: 0, best: 0, sum: 0 };
  const dailyBig = { played: 0, best: 0, sum: 0 };

  for (const r of dailyRuns) {
    dailyPoints += r.points;
    dailyWords += r.count;
    if (r.points > dailyBest) dailyBest = r.points;
    if (r.count > 0) dailyCompleted++;
    if (r.discoveryPct !== null) {
      dailyDiscoverySum += r.discoveryPct;
      dailyDiscoveryCount++;
    }
    dailyLongest = pickLongest(dailyLongest, r.longestWord, r.longest, "daily");
    if (r.bestPoints > dailyBestWord.points || (r.bestPoints === dailyBestWord.points && r.bestWord && !dailyBestWord.word)) {
      dailyBestWord = { word: r.bestWord, points: r.bestPoints };
    }
    if (r.lengths) for (let i = 0; i < 5; i++) dailyLengths[i] += r.lengths[i];
    const bucket = r.size === 5 ? dailyBig : dailyStd;
    bucket.played++;
    bucket.sum += r.points;
    if (r.points > bucket.best) bucket.best = r.points;
  }

  const bestDailyStreak = Math.max(dailyStreak, computeBestDailyStreak(dailyRuns.map((r) => r.day)));
  const daily = {
    played: dailyRuns.length,
    completed: dailyCompleted,
    completionRate: pct(dailyCompleted, dailyRuns.length),
    avgDiscovery: avg(dailyDiscoverySum, dailyDiscoveryCount, 1),
    hasDiscovery: dailyDiscoveryCount > 0,
    currentStreak: dailyStreak,
    bestStreak: bestDailyStreak,
    bestScore: dailyBest,
    avgScore: avg(dailyPoints, dailyRuns.length, 1),
    totalPoints: dailyPoints,
    totalWords: dailyWords,
    avgWords: avg(dailyWords, dailyRuns.length, 1),
    longestWord: dailyLongest,
    bestWord: dailyBestWord,
    wordLengths: lengthBuckets(dailyLengths),
    byBoard: {
      standard: { played: dailyStd.played, best: dailyStd.best, avg: avg(dailyStd.sum, dailyStd.played, 1) },
      big: { played: dailyBig.played, best: dailyBig.best, avg: avg(dailyBig.sum, dailyBig.played, 1) },
    },
  };

  // --- MULTIPLAYER (PARTY) ---
  // Group per-round ledger entries from the same Multiplayer room into logical matches
  // so a 3-round match counts as 1 match (with its final match W/L/D and cumulative total).
  // Unfinished rooms (e.g., left after round 1 of 3) are tracked separately so Matches
  // always agrees with the win/draw/loss record beside it.
  const allPartyGrouped = groupPartyMatches(partyRuns);
  const partyMatches = allPartyGrouped.filter((m) => m.completed);
  const partyUnfinished = allPartyGrouped.length - partyMatches.length;
  const partyCompletedRounds = partyMatches.reduce((s, m) => s + (m.roundsPlayed || 1), 0);
  let partyWins = 0;
  let partyLosses = 0;
  let partyDraws = 0;
  let partyPoints = 0;
  let partyBest = 0;
  let partyBestRound = 0;
  let partyBestTotal = 0;
  let partyWords = 0;
  let partyUnique = 0;
  let partyClashes = 0;
  let partyAccuracyCount = 0;
  let partyDiscoverySum = 0;
  let partyDiscoveryCount = 0;
  let partyPlayersSum = 0;
  let partyLongest = { word: "", length: 0, kind: "party" };
  let partyBestWord = { word: "", points: 0 };
  const partyLengths = [0, 0, 0, 0, 0];

  for (const m of partyMatches) {
    if (m.outcome === "win") partyWins++;
    else if (m.outcome === "draw") partyDraws++;
    else if (m.outcome === "loss") partyLosses++;
    partyPoints += m.points;
    partyWords += m.count;
    partyPlayersSum += m.players;
    if (m.points > partyBest) partyBest = m.points;
    if (m.bestRound > partyBestRound) partyBestRound = m.bestRound;
    if (m.total > partyBestTotal) partyBestTotal = m.total;
    if (m.uniqueCount !== null && m.clashCount !== null) {
      partyUnique += m.uniqueCount;
      partyClashes += m.clashCount;
      partyAccuracyCount++;
    }
    if (m.discoveryPct !== null) {
      partyDiscoverySum += m.discoveryPct;
      partyDiscoveryCount++;
    }
    partyLongest = pickLongest(partyLongest, m.longestWord, m.longest, "party");
    if (m.bestPoints > partyBestWord.points || (m.bestPoints === partyBestWord.points && m.bestWord && !partyBestWord.word)) {
      partyBestWord = { word: m.bestWord, points: m.bestPoints };
    }
    if (m.lengths) for (let i = 0; i < 5; i++) partyLengths[i] += m.lengths[i];
  }
  const partyDecided = partyWins + partyLosses + partyDraws;
  const party = {
    played: partyMatches.length,
    unfinished: partyUnfinished,
    roundsPlayed: partyCompletedRounds,
    wins: partyWins,
    losses: partyLosses,
    draws: partyDraws,
    winRate: pct(partyWins, partyDecided),
    bestScore: partyBest,
    bestRound: partyBestRound,
    avgScore: avg(partyPoints, partyMatches.length, 1),
    bestMatchTotal: partyBestTotal,
    totalWords: partyWords,
    avgWords: avg(partyWords, partyMatches.length, 1),
    avgWordsPerRound: avg(partyWords, partyCompletedRounds, 1),
    longestWord: partyLongest,
    bestWord: partyBestWord,
    uncontestedRate: partyAccuracyCount > 0 ? pct(partyUnique, partyUnique + partyClashes) : null,
    avgDiscovery: avg(partyDiscoverySum, partyDiscoveryCount, 1),
    hasDiscovery: partyDiscoveryCount > 0,
    avgPlayers: avg(partyPlayersSum, partyMatches.length, 1),
    wordLengths: lengthBuckets(partyLengths),
  };

  // --- SOLO (PRACTICE) ---
  let soloPoints = 0;
  let soloBest = 0;
  let soloWords = 0;
  let soloDiscoverySum = 0;
  let soloDiscoveryCount = 0;
  let soloLongest = { word: "", length: 0, kind: "solo" };
  let soloBestWord = { word: "", points: 0 };
  const soloLengths = [0, 0, 0, 0, 0];
  const soloSizes = new Map();

  for (const r of soloRuns) {
    soloPoints += r.points;
    soloWords += r.count;
    if (r.points > soloBest) soloBest = r.points;
    if (r.discoveryPct !== null) {
      soloDiscoverySum += r.discoveryPct;
      soloDiscoveryCount++;
    }
    soloLongest = pickLongest(soloLongest, r.longestWord, r.longest, "solo");
    if (r.bestPoints > soloBestWord.points || (r.bestPoints === soloBestWord.points && r.bestWord && !soloBestWord.word)) {
      soloBestWord = { word: r.bestWord, points: r.bestPoints };
    }
    if (r.lengths) for (let i = 0; i < 5; i++) soloLengths[i] += r.lengths[i];
    soloSizes.set(r.size, (soloSizes.get(r.size) || 0) + 1);
  }
  const favSize = [...soloSizes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const solo = {
    played: soloRuns.length,
    bestScore: soloBest,
    avgScore: avg(soloPoints, soloRuns.length, 1),
    totalWords: soloWords,
    avgWords: avg(soloWords, soloRuns.length, 1),
    longestWord: soloLongest,
    bestWord: soloBestWord,
    avgDiscovery: avg(soloDiscoverySum, soloDiscoveryCount, 1),
    hasDiscovery: soloDiscoveryCount > 0,
    favoriteSize: favSize ? `${favSize}×${favSize}` : "—",
    wordLengths: lengthBuckets(soloLengths),
  };

  // --- OVERVIEW ---
  const groupedHistory = [...tourRuns, ...dailyRuns, ...partyMatches, ...soloRuns].sort(
    (a, b) => b.ended - a.ended || a.id.localeCompare(b.id),
  );
  const totalWords = tourWords + dailyWords + partyWords + soloWords;
  let allLongest = { word: "", length: 0, kind: "" };
  for (const cand of [longestTourWord, dailyLongest, partyLongest, soloLongest]) {
    allLongest = pickLongest(allLongest, cand.word, cand.length, cand.kind);
  }
  const overallWins = tourCompleted + partyWins;
  const overallDecided = tourRuns.length + partyDecided;
  const overview = {
    totalGames: groupedHistory.length,
    totalWords,
    wins: overallWins,
    decided: overallDecided,
    winRate: pct(overallWins, overallDecided),
    dailyStreak,
    bestDailyStreak,
    tourStreak: tourCurrentStreak,
    bestTourStreak: tourBestStreak,
    longestWord: allLongest,
    bestTourWord,
    modes: [
      {
        key: "tour",
        label: "Tour",
        games: tour.played,
        words: tour.totalWords,
        bestScore: tour.bestTotal,
        avgScore: avg(tourRuns.reduce((s, r) => s + r.points, 0), tourRuns.length, 0),
        winRate: tour.winRate,
        longest: tour.longestWord,
        primary: tour.completed ? `${tour.completed} clear${tour.completed === 1 ? "" : "s"}` : tour.farthestCity ? tour.farthestCityName : "No tours",
      },
      {
        key: "daily",
        label: "Puzzles",
        games: daily.played,
        words: daily.totalWords,
        bestScore: daily.bestScore,
        avgScore: daily.avgScore,
        winRate: daily.completionRate,
        longest: daily.longestWord,
        primary: daily.currentStreak ? `${daily.currentStreak}d streak` : daily.bestScore ? `${daily.bestScore} best` : "No puzzles",
      },
      {
        key: "party",
        label: "Multiplayer",
        games: party.played,
        words: party.totalWords,
        bestScore: party.bestScore,
        avgScore: party.avgScore,
        winRate: party.winRate,
        longest: party.longestWord,
        primary: partyDecided
          ? `${party.wins}-${party.losses}${party.draws ? "-" + party.draws : ""}`
          : party.played
            ? `${party.played} ${party.played === 1 ? "match" : "matches"}`
            : "No matches",
      },
      {
        key: "solo",
        label: "Solo",
        games: solo.played,
        words: solo.totalWords,
        bestScore: solo.bestScore,
        avgScore: solo.avgScore,
        winRate: solo.hasDiscovery ? Math.round(solo.avgDiscovery) : null,
        longest: solo.longestWord,
        primary: solo.bestScore ? `${solo.bestScore} best` : "No rounds",
      },
    ],
  };

  return { overview, tour, daily, party, solo, history: groupedHistory };
}

export function filterHistory(history = [], { mode = "all", outcome = "all", size = "all", query = "" } = {}) {
  const q = String(query || "").trim().toLowerCase();
  return history.filter((r) => {
    if (mode !== "all" && r.kind !== mode) return false;
    if (outcome === "win" && r.outcome !== "win") return false;
    if (outcome === "loss" && r.outcome !== "loss") return false;
    if (outcome === "draw" && r.outcome !== "draw") return false;
    if (size !== "all" && String(r.size) !== String(size)) return false;
    if (q) {
      const hay = [
        r.bestWord,
        r.longestWord,
        ...(r.topWords || []),
        r.cityName,
        r.seed,
        r.day,
        r.kind === "party" ? "multiplayer party" : r.kind === "daily" ? "daily puzzle" : r.kind,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

const fmtShareNum = (n) => Number(n || 0).toLocaleString("en-US");
const shareQty = (n, word) => `${fmtShareNum(n)} ${word}${n === 1 ? "" : "s"}`;

export function formatMoneyballShare(tab, dashboard, who = null, opts = {}) {
  const origin = opts.origin || "https://frantic.mistystep.io";
  const byline = who?.handle ? `@${who.handle}` : who?.name ? who.name : "";
  const headerTag = byline ? ` · ${byline}` : "";
  const { overview, tour, daily, party, solo } = dashboard;

  if (opts.recordOnly && tab === "tour" && tour.played) {
    const lines = [`Frantic Tour Record${headerTag}`];
    if (tour.bestWord?.word) {
      lines.push(`Record word: ${tour.bestWord.word} (${fmtShareNum(tour.bestWord.points)} pts)`);
    }
    if (tour.bestGig?.score) {
      lines.push(
        `Best gig: ${fmtShareNum(tour.bestGig.score)} pts (${tour.bestGig.cityName} · ${tour.bestGig.gigName})`,
      );
    }
    if (tour.bestTotal) {
      lines.push(
        `Top tour: ${fmtShareNum(tour.bestTotal)} pts · ${fmtShareNum(tour.completed)}/${fmtShareNum(tour.played)} Brooklyn clears`,
      );
    }
    lines.push(origin);
    return { title: "Frantic Tour Record", text: lines.join("\n"), url: origin };
  }

  if (tab === "tour" && tour.played) {
    const headline = [
      shareQty(tour.played, "tour"),
      tour.completed
        ? `${fmtShareNum(tour.completed)} Brooklyn ${tour.completed === 1 ? "clear" : "clears"}`
        : `Farthest: ${tour.farthestCityName}`,
      tour.winRate !== null ? `${tour.winRate}% win` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const records = [
      tour.bestWord?.word
        ? `Best word: ${tour.bestWord.word} (${fmtShareNum(tour.bestWord.points)} pts)`
        : "",
      tour.bestGig?.score ? `Best gig: ${fmtShareNum(tour.bestGig.score)} pts` : "",
      !tour.bestWord?.word && tour.longestWord?.word ? `Longest: ${tour.longestWord.word}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const lines = [`Frantic Tour${headerTag}`, headline, ...(records ? [records] : []), origin];
    return { title: "Frantic Tour Stats", text: lines.join("\n"), url: origin };
  }

  if (tab === "daily" && daily.played) {
    const statsLine = [
      shareQty(daily.played, "puzzle"),
      daily.currentStreak > 0
        ? `${daily.currentStreak}d streak`
        : daily.bestStreak > 0
          ? `${daily.bestStreak}d best streak`
          : "",
      `Best ${fmtShareNum(daily.bestScore)} pts`,
      `Avg ${daily.avgScore} pts`,
      daily.longestWord?.word ? `Longest: ${daily.longestWord.word}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const dailyUrl = `${origin}/?daily=1`;
    return {
      title: "Frantic Daily Stats",
      text: [`Frantic Daily${headerTag}`, statsLine, dailyUrl].join("\n"),
      url: dailyUrl,
    };
  }

  if (tab === "party" && party.played) {
    const statsLine = [
      shareQty(party.played, "match"),
      `${party.wins}W–${party.losses}L${party.draws ? `–${party.draws}D` : ""}`,
      party.winRate !== null ? `${party.winRate}% win` : "",
      `Best ${fmtShareNum(party.bestMatchTotal)} pts`,
      party.longestWord?.word ? `Longest: ${party.longestWord.word}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      title: "Frantic Multiplayer Stats",
      text: [`Frantic Multiplayer${headerTag}`, statsLine, origin].join("\n"),
      url: origin,
    };
  }

  if (tab === "solo" && solo.played) {
    const statsLine = [
      shareQty(solo.played, "round"),
      `Best ${fmtShareNum(solo.bestScore)} pts`,
      `Avg ${solo.avgScore} pts`,
      solo.hasDiscovery ? `${solo.avgDiscovery}% discovery` : "",
      solo.longestWord?.word ? `Longest: ${solo.longestWord.word}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      title: "Frantic Solo Stats",
      text: [`Frantic Solo${headerTag}`, statsLine, origin].join("\n"),
      url: origin,
    };
  }

  const core = [
    shareQty(overview.totalGames, "game"),
    `${fmtShareNum(overview.totalWords)} words`,
    overview.winRate !== null ? `${overview.winRate}% win rate` : "",
    overview.longestWord?.word ? `Longest: ${overview.longestWord.word}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const modes = [
    tour.played
      ? `Tour: ${tour.completed ? `${fmtShareNum(tour.completed)} ${tour.completed === 1 ? "clear" : "clears"}` : tour.farthestCityName}`
      : "",
    daily.played
      ? `Daily: ${daily.currentStreak > 0 ? `${daily.currentStreak}d streak` : `Best ${fmtShareNum(daily.bestScore)}`}`
      : "",
    party.played ? `Multi: ${party.wins}W–${party.losses}L` : "",
    solo.played && !party.played ? `Solo: Best ${fmtShareNum(solo.bestScore)}` : "",
  ]
    .filter(Boolean)
    .join(" | ");
  const lines = [`Frantic Stats${headerTag}`, core, ...(modes ? [modes] : []), origin];
  return { title: "Frantic Stats", text: lines.join("\n"), url: origin };
}
