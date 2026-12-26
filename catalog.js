// Static game catalog for headless agents and native clients (e.g. SwiftUI iOS).
import { dailyVersion } from "./daily-replay.js";
import { soloVersion } from "./solo-engine.js";
import { defaults } from "./public/round.js";
import { catNames, MAX_SEATS } from "./public/capacity.js";
import {
  bands,
  bosses,
  cities,
  cutouts,
  finishes,
  gigs,
  maxTourReplayActions,
  pyroCap,
  quakeFactors,
  tiers,
} from "./public/tour-engine.js";

export function catalog() {
  return {
    service: "frantic",
    modes: ["solo", "daily", "tour", "party"],
    rulesetVersions: {
      daily: dailyVersion,
      solo: soloVersion,
      tour: 1,
    },
    classic: {
      defaults,
      options: {
        size: [4, 5, 6],
        min: [3, 4, 5, 6],
        seconds: [30, 45, 60, 90, 120, 180],
        rounds: [1, 3, 5],
        mode: ["classic", "dibs"],
        modifiers: ["bounty", "golden", "quake", "fog"],
      },
      scoringByLength: { 3: 1, 4: 1, 5: 2, 6: 3, 7: 5, "8+": 11 },
      bountyBonus: 10,
      goldenMultiplier: 2,
      maxSeats: MAX_SEATS,
    },
    daily: {
      weekdaySize: 4,
      saturdaySize: 5,
      minLength: 3,
      seconds: 120,
      countdownMs: 3000,
      scoringByLength: { 3: 1, 4: 1, 5: 2, 6: 3, 7: 5, "8+": 11 },
    },
    cats: catNames.map((name, id) => ({
      id,
      name,
      portrait: `/cats/${id}.webp`,
    })),
    tour: {
      sizes: [4, 5, 6],
      maxBand: 5,
      maxPocket: 2,
      wordsPerGig: 5,
      shakesPerGig: 3,
      maxPinsPerShake: 4,
      maxReplayActions: maxTourReplayActions,
      pyroCap,
      quakeFactors,
      cities: cities.map((name, index) => ({ city: index + 1, name })),
      gigs: gigs.map((name, index) => ({ gig: index + 1, name })),
      tiers: tiers.map(([name, points, mult, dp, dm], idx) => ({
        length: idx + 3,
        label: idx === 4 ? "7+" : String(idx + 3),
        name,
        basePoints: points,
        baseMult: mult,
        upgradePoints: dp,
        upgradeMult: dm,
      })),
      bands: bands.map((b) => ({
        ...b,
        sellValue: Math.floor(b.cost / 2),
        portrait: `/tour-cats/${b.id}.webp`,
      })),
      bosses: bosses.map((b) => ({ ...b })),
      cutouts: cutouts.map((c) => ({ ...c })),
      finishes: Object.entries(finishes).map(([id, [name, desc, symbol]]) => ({
        id,
        name,
        desc,
        symbol,
      })),
    },
    glossary: {
      pattern: "/glossary/{LETTER}.json",
      letters: [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"],
    },
  };
}
