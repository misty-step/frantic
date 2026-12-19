import { $, btn, esc, icon, modal, playerPanel } from "./ui.js";
import { filterHistory } from "./stats.js";
import { badge } from "./tour-badges.js";
import { skyline } from "./tour-cities.js";
import {
  bandLineupHtml,
  catPortrait,
  emptyModeCard,
  fmtCompact,
  fmtNum,
  fmtPct,
  matchRow,
  profileBar,
  qty,
  resumeStrip,
} from "./moneyball-shared.js";

const PAGE_STEP = 25;

const TABS = [
  { key: "overview", label: "Overview", icon: "book" },
  { key: "tour", label: "Tour", icon: "bolt" },
  { key: "daily", label: "Puzzles", icon: "calendar" },
  { key: "party", label: "Multiplayer", icon: "group" },
  { key: "solo", label: "Solo", icon: "solo" },
];

const TOUR_CHAPTERS = [
  { key: "all", label: "All Tour" },
  { key: "road", label: "Cities & Headliners" },
  { key: "band", label: "Band & Cash" },
  { key: "words", label: "Words & Runs" },
];

const MODE_FILTERS = [
  { key: "all", label: "All" },
  { key: "tour", label: "Tour" },
  { key: "daily", label: "Puzzles" },
  { key: "party", label: "Multiplayer" },
  { key: "solo", label: "Solo" },
];

const OUTCOME_FILTERS = [
  { key: "all", label: "Any result" },
  { key: "win", label: "Win" },
  { key: "loss", label: "Loss" },
  { key: "draw", label: "Draw" },
];

const SIZE_FILTERS = [
  { key: "all", label: "Any grid" },
  { key: "4", label: "4×4" },
  { key: "5", label: "5×5" },
  { key: "6", label: "6×6" },
];

const state = {
  ctx: null,
  tab: "overview",
  tourChapter: "all",
  filters: { mode: "all", outcome: "all", size: "all", query: "" },
  limits: { overview: PAGE_STEP, tour: PAGE_STEP, daily: PAGE_STEP, party: PAGE_STEP, solo: PAGE_STEP },
};

const modeLabel = (kind) =>
  kind === "tour"
    ? "Tour"
    : kind === "daily"
      ? "Daily"
      : kind === "party"
        ? "Multiplayer"
        : kind === "solo"
          ? "Solo"
          : "";

function tileWordHtml(word, { size = "md", emptyLabel = "No record word yet" } = {}) {
  const clean = String(word || "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
  if (!clean) {
    return `<div class="mb-tile-empty">${esc(emptyLabel)}</div>`;
  }
  const letters = [...clean];
  const last = letters.length - 1;
  return `<div class="mb-tile-rack mb-tile-${size}" style="--tile-len:${letters.length}" aria-label="${esc(clean)}">${letters
    .map((ch, i) => {
      const tilt = ((i % 3) - 1) * 1.1;
      const cls = i === last ? "mb-tile mb-tile-end" : i === 0 ? "mb-tile mb-tile-lead" : "mb-tile";
      return `<span class="${cls}" style="--tilt:${tilt}deg" aria-hidden="true"><span>${esc(ch)}</span></span>`;
    })
    .join("")}</div>`;
}

function histogramHtml(buckets = [], heading = "Word-Length Breakdown") {
  const total = buckets.reduce((sum, b) => sum + (b.count || 0), 0);
  const rows = buckets
    .map(
      (b) => `<div class="mb-hist-row">
        <span class="mb-hist-len">${esc(b.label)} letters</span>
        <span class="mb-hist-track" aria-hidden="true"><i class="mb-hist-fill" style="width:${b.count ? Math.max(4, b.bar) : 0}%"></i></span>
        <span class="mb-hist-vals"><b>${fmtNum(b.count)}</b><small>${b.pct}%</small></span>
      </div>`,
    )
    .join("");
  return `<section class="mb-section mb-histogram">
    <div class="mb-sec-head">
      <h3>${esc(heading)}</h3>
      <span class="mb-sec-meta">${total ? qty(total, "word") : "Tracks new runs"}</span>
    </div>
    <div class="mb-hist-bars">${rows}</div>
    ${total === 0 ? `<p class="mb-note">Word-length distributions populate automatically as you play new rounds.</p>` : ""}
  </section>`;
}

function wldBarHtml(wins = 0, draws = 0, losses = 0, compact = false) {
  const total = wins + draws + losses;
  const wPct = total ? Math.round((wins * 100) / total) : 0;
  const dPct = total ? Math.round((draws * 100) / total) : 0;
  const lPct = total ? Math.max(0, 100 - wPct - dPct) : 0;
  const bar = total
    ? `<div class="mb-wld-track${compact ? " is-compact" : ""}" role="img" aria-label="${wins} wins, ${draws} draws, ${losses} losses">
        ${wPct ? `<i class="mb-wld-win" style="width:${wPct}%"></i>` : ""}
        ${dPct ? `<i class="mb-wld-draw" style="width:${dPct}%"></i>` : ""}
        ${lPct ? `<i class="mb-wld-loss" style="width:${lPct}%"></i>` : ""}
      </div>`
    : `<div class="mb-wld-track is-empty${compact ? " is-compact" : ""}" aria-hidden="true"></div>`;
  if (compact) return bar;
  return `${bar}<div class="mb-wld-legend">
    <span><i class="mb-dot mb-dot-win"></i><b>${fmtNum(wins)}</b> ${wins === 1 ? "Win" : "Wins"} (${wPct}%)</span>
    <span><i class="mb-dot mb-dot-draw"></i><b>${fmtNum(draws)}</b> ${draws === 1 ? "Draw" : "Draws"} (${dPct}%)</span>
    <span><i class="mb-dot mb-dot-loss"></i><b>${fmtNum(losses)}</b> ${losses === 1 ? "Loss" : "Losses"} (${lPct}%)</span>
  </div>`;
}

function meterHtml(label, valueText, pctValue, accent = "default", sub = "") {
  const clamped = Number.isFinite(Number(pctValue)) ? Math.max(0, Math.min(100, Number(pctValue))) : 0;
  const hasVal = pctValue !== null && pctValue !== undefined && !Number.isNaN(Number(pctValue));
  return `<div class="mb-meter-card">
    <div class="mb-meter-head">
      <span class="mb-meter-label">${esc(label)}</span>
      <strong class="mb-meter-val">${esc(valueText)}</strong>
    </div>
    <div class="mb-meter-track" aria-hidden="true"><i class="mb-meter-fill mb-fill-${accent}" style="width:${hasVal ? clamped : 0}%"></i></div>
    ${sub ? `<small class="mb-meter-sub">${esc(sub)}</small>` : ""}
  </div>`;
}

function tickerHtml(dashboard) {
  const ov = dashboard.overview || {};
  const tour = dashboard.tour || {};
  const items = [
    { label: "Games", value: fmtCompact(ov.totalGames || 0), hot: false },
    { label: "Words", value: fmtCompact(ov.totalWords || 0), hot: false },
    { label: "Win Rate", value: fmtPct(ov.winRate), hot: (ov.winRate ?? 0) >= 50 },
    { label: "Daily Streak", value: `${fmtNum(ov.dailyStreak || 0)}d`, hot: (ov.dailyStreak || 0) > 0 },
    { label: "Tour Clears", value: fmtNum(tour.completed || 0), hot: (tour.completed || 0) > 0 },
  ];
  return `<div class="mb-ticker" aria-label="Career summary">
    ${items
      .map(
        (it) => `<div class="mb-tick-slot${it.hot ? " is-hot" : ""}">
          <b>${esc(it.value)}</b>
          <span>${esc(it.label)}</span>
        </div>`,
      )
      .join("")}
  </div>`;
}

function tabCount(key, dashboard) {
  if (key === "overview") return dashboard.overview?.totalGames ?? 0;
  if (key === "tour") return dashboard.tour?.played ?? 0;
  if (key === "daily") return dashboard.daily?.played ?? 0;
  if (key === "party") return dashboard.party?.played ?? 0;
  if (key === "solo") return dashboard.solo?.played ?? 0;
  return 0;
}

function tabsHtml(dashboard) {
  return `<div class="mb-tabs" role="tablist" aria-label="Stats views">
    ${TABS.map((t) => {
      const active = state.tab === t.key;
      const count = tabCount(t.key, dashboard);
      return `<button type="button" role="tab" class="mb-tab${active ? " is-active" : ""}" data-action="mb-tab" data-tab="${t.key}" aria-selected="${active}">
        <span class="mb-tab-label">${esc(t.label)}</span>
        <span class="mb-tab-count">${fmtCompact(count)}</span>
      </button>`;
    }).join("")}
  </div>`;
}

function headerBandHtml(ctx) {
  const { who, requests, saved, dashboard } = ctx;
  return `<div class="mb-top-band">
    ${profileBar(who, requests, saved)}
    ${tickerHtml(dashboard)}
    ${tabsHtml(dashboard)}
  </div>`;
}

function overviewShowcaseHtml(dashboard) {
  const tour = dashboard.tour || {};
  const daily = dashboard.daily || {};
  const party = dashboard.party || {};
  const solo = dashboard.solo || {};

  const tourCity = tour.farthestCity || 1;
  const tourStamp = tour.completed
    ? qty(tour.completed, "clear")
    : tour.farthestCity
      ? tour.farthestCityName
      : "Start tour";

  const dailyStamp = daily.currentStreak
    ? `${daily.currentStreak}d streak`
    : daily.bestStreak
      ? `Best ${daily.bestStreak}d`
      : "Daily board";

  const partyDecided = (party.wins || 0) + (party.losses || 0) + (party.draws || 0);
  const partyStamp = partyDecided
    ? `${party.wins}W–${party.losses}L${party.draws ? `–${party.draws}D` : ""}`
    : "Head-to-head";

  const soloStamp = solo.favoriteSize && solo.favoriteSize !== "—" ? `${solo.favoriteSize} fav` : "Practice";

  return `<section class="mb-section">
    <div class="mb-sec-head">
      <h3>Mode Showcase</h3>
      <span class="mb-sec-meta">Select any mode for full breakdown</span>
    </div>
    <div class="mb-mode-grid">
      <button type="button" class="mb-mode-card mb-mode-tour" data-action="mb-tab" data-tab="tour">
        <div class="mb-mode-top">
          <span class="mb-mode-name">${icon("bolt", 18)}<strong>Tour</strong></span>
          <span class="mb-stamp mb-stamp-lime">${esc(tourStamp)}</span>
        </div>
        <div class="mb-mode-skyline">
          <div class="mb-mode-sky-copy">
            <strong>${esc(tour.farthestCity ? tour.farthestCityName : "Seattle")}</strong>
            <small>${tour.farthestCity ? `Farthest · Stop ${Math.min(8, tour.farthestCity)}/8` : "8 stops to Brooklyn"}</small>
          </div>
          <div class="mb-mode-sky-art" aria-hidden="true">${skyline(tourCity)}</div>
        </div>
        <div class="mb-mode-metrics">
          <span><b>${fmtNum(tour.played || 0)}</b><small>Tours</small></span>
          <span><b>${fmtCompact(tour.bestTotal || 0)}</b><small>Best pts</small></span>
          <span><b>${fmtPct(tour.winRate)}</b><small>Clear rate</small></span>
        </div>
        <span class="mb-mode-foot"><span>Open Tour almanac</span>${icon("arrow", 15)}</span>
      </button>

      <button type="button" class="mb-mode-card mb-mode-daily" data-action="mb-tab" data-tab="daily">
        <div class="mb-mode-top">
          <span class="mb-mode-name">${icon("calendar", 18)}<strong>Puzzles</strong></span>
          <span class="mb-stamp mb-stamp-violet">${esc(dailyStamp)}</span>
        </div>
        <div class="mb-mode-ticket">
          <div>
            <b>${fmtNum(daily.bestScore || 0)}</b>
            <small>Best daily pts</small>
          </div>
          <div>
            <b>${daily.bestStreak || 0}d</b>
            <small>Best streak</small>
          </div>
          <div>
            <b>${daily.byBoard?.big?.played || 0}</b>
            <small>5×5 Saturdays</small>
          </div>
        </div>
        <div class="mb-mode-metrics">
          <span><b>${fmtNum(daily.played || 0)}</b><small>Played</small></span>
          <span><b>${fmtNum(daily.avgScore || 0)}</b><small>Avg pts</small></span>
          <span><b>${daily.hasDiscovery ? `${daily.avgDiscovery}%` : fmtPct(daily.completionRate)}</b><small>${daily.hasDiscovery ? "Board found" : "Solved"}</small></span>
        </div>
        <span class="mb-mode-foot"><span>Open Puzzles almanac</span>${icon("arrow", 15)}</span>
      </button>

      <button type="button" class="mb-mode-card mb-mode-party" data-action="mb-tab" data-tab="party">
        <div class="mb-mode-top">
          <span class="mb-mode-name">${icon("group", 18)}<strong>Multiplayer</strong></span>
          <span class="mb-stamp mb-stamp-ink">${esc(partyStamp)}</span>
        </div>
        <div class="mb-mode-wld">
          ${wldBarHtml(party.wins || 0, party.draws || 0, party.losses || 0, true)}
          <div class="mb-mode-wld-sub">
            <span>${fmtPct(party.winRate)} win rate</span>
            <span>${party.uncontestedRate !== null && party.uncontestedRate !== undefined ? `${party.uncontestedRate}% uncontested` : `${fmtNum(party.totalWords || 0)} words`}</span>
          </div>
        </div>
        <div class="mb-mode-metrics">
          <span><b>${fmtNum(party.played || 0)}</b><small>Matches</small></span>
          <span><b>${fmtNum(party.bestRound ?? party.bestScore ?? 0)}</b><small>Best round</small></span>
          <span><b>${fmtNum(party.bestMatchTotal || 0)}</b><small>Best match</small></span>
        </div>
        <span class="mb-mode-foot"><span>Open Multiplayer almanac</span>${icon("arrow", 15)}</span>
      </button>

      <button type="button" class="mb-mode-card mb-mode-solo" data-action="mb-tab" data-tab="solo">
        <div class="mb-mode-top">
          <span class="mb-mode-name">${icon("solo", 18)}<strong>Solo</strong></span>
          <span class="mb-stamp mb-stamp-muted">${esc(soloStamp)}</span>
        </div>
        <div class="mb-mode-solo-meter">
          <div class="mb-solo-meter-row">
            <span>Board discovery</span>
            <b>${solo.hasDiscovery ? `${solo.avgDiscovery}%` : "—"}</b>
          </div>
          <div class="mb-meter-track" aria-hidden="true"><i class="mb-meter-fill mb-fill-lime" style="width:${solo.hasDiscovery ? Math.min(100, solo.avgDiscovery) : 0}%"></i></div>
        </div>
        <div class="mb-mode-metrics">
          <span><b>${fmtNum(solo.played || 0)}</b><small>Rounds</small></span>
          <span><b>${fmtNum(solo.bestScore || 0)}</b><small>Best pts</small></span>
          <span><b>${fmtNum(solo.avgScore || 0)}</b><small>Avg pts</small></span>
        </div>
        <span class="mb-mode-foot"><span>Open Solo almanac</span>${icon("arrow", 15)}</span>
      </button>
    </div>
  </section>`;
}

function overviewHighlightsHtml(dashboard) {
  const ov = dashboard.overview || {};
  const tour = dashboard.tour || {};
  const bestTourWord = ov.bestTourWord || tour.bestWord || { word: "", points: 0 };
  const longest = ov.longestWord || { word: "", length: 0, kind: "" };

  return `<section class="mb-section">
    <div class="mb-sec-head">
      <h3>All-Time Highlights</h3>
      <span class="mb-sec-meta">Career high-water marks</span>
    </div>
    <div class="mb-highlights-grid">
      <div class="mb-hi-card mb-hi-word">
        <h4>Best Tour Word</h4>
        ${tileWordHtml(bestTourWord.word, { size: "sm", emptyLabel: "Play a Tour run" })}
        <div class="mb-hi-foot">
          <b>${bestTourWord.points ? `${fmtNum(bestTourWord.points)} pts` : "—"}</b>
          <small>${bestTourWord.word ? `${bestTourWord.word.length} letters` : "Single-word record"}</small>
        </div>
      </div>

      <div class="mb-hi-card">
        <h4>Longest Word</h4>
        <div class="mb-hi-bigword">${longest.word ? esc(longest.word) : longest.length ? `${longest.length} letters` : "—"}</div>
        <div class="mb-hi-foot">
          <b>${longest.length ? `${longest.length} letters` : "No words yet"}</b>
          <small>${longest.kind ? modeLabel(longest.kind) : "Across all modes"}</small>
        </div>
      </div>

      <div class="mb-hi-card mb-hi-total">
        <h4>Best Tour Total</h4>
        <div class="mb-hi-score">${tour.bestTotal ? fmtNum(tour.bestTotal) : "—"}</div>
        <div class="mb-hi-foot">
          <b>${tour.bestTotal ? "points" : "No tours yet"}</b>
          <small>${tour.farthestCity ? `Farthest · ${esc(tour.farthestCityName)}` : "8 stops to Brooklyn"}</small>
        </div>
      </div>
    </div>
  </section>`;
}

function hasActiveFilters() {
  const f = state.filters;
  return f.mode !== "all" || f.outcome !== "all" || f.size !== "all" || f.query.trim() !== "";
}

function overviewHistoryListHtml(history) {
  if (!history.length) {
    return emptyModeCard(
      "No games recorded yet",
      "Finish a Daily puzzle, Solo practice, Multiplayer room, or Tour run and your full gig almanac will fill in here.",
      "daily",
      "Play Daily puzzle",
      "calendar",
    );
  }
  const filtered = filterHistory(history, state.filters);
  if (!filtered.length) {
    return `<div class="mb-empty mb-empty-filter">
      <strong>No matching games</strong>
      <p>Try widening your mode, result, grid size, or keyword filter.</p>
      ${btn("mb-filter-clear", icon("rotate", 16) + "Reset filters", "mb-chip-btn is-active")}
    </div>`;
  }
  const limit = state.limits.overview;
  const visible = filtered.slice(0, limit);
  const more =
    filtered.length > limit
      ? btn(
          "mb-more",
          `Show more (${fmtNum(filtered.length - limit)} remaining)`,
          "mb-more-btn",
          'data-scope="overview"',
        )
      : "";
  return `<div class="mb-rows">${visible.map(matchRow).join("")}</div>${more}`;
}

function overviewHistoryMetaText(history) {
  if (!history.length) return "0 games";
  const filtered = filterHistory(history, state.filters);
  if (filtered.length === history.length) return qty(history.length, "game");
  return `${fmtNum(filtered.length)} of ${fmtNum(history.length)}`;
}

function overviewHistorySectionHtml(history) {
  const f = state.filters;
  return `<section class="mb-section mb-history-section">
    <div class="mb-sec-head">
      <h3>Recent Match History</h3>
      <span class="mb-sec-meta mb-history-meta">${esc(overviewHistoryMetaText(history))}</span>
    </div>
    ${
      history.length
        ? `<div class="mb-filter-panel">
            <div class="mb-seg-row" role="group" aria-label="Filter by mode">
              ${MODE_FILTERS.map((m) =>
                btn(
                  "mb-filter-mode",
                  esc(m.label),
                  `mb-seg-btn${f.mode === m.key ? " is-active" : ""}`,
                  `data-value="${m.key}" aria-pressed="${f.mode === m.key}"`,
                ),
              ).join("")}
            </div>
            <div class="mb-chip-toolbar">
              <div class="mb-chip-group" role="group" aria-label="Filter by outcome">
                ${OUTCOME_FILTERS.map((o) =>
                  btn(
                    "mb-filter-outcome",
                    esc(o.label),
                    `mb-chip-btn${f.outcome === o.key ? " is-active" : ""}`,
                    `data-value="${o.key}" aria-pressed="${f.outcome === o.key}"`,
                  ),
                ).join("")}
              </div>
              <div class="mb-chip-group" role="group" aria-label="Filter by board size">
                ${SIZE_FILTERS.map((s) =>
                  btn(
                    "mb-filter-size",
                    esc(s.label),
                    `mb-chip-btn${f.size === s.key ? " is-active" : ""}`,
                    `data-value="${s.key}" aria-pressed="${f.size === s.key}"`,
                  ),
                ).join("")}
              </div>
            </div>
            <div class="mb-search-row">
              <div class="mb-search-wrap">
                <input
                  type="search"
                  class="mb-search-input"
                  value="${esc(f.query)}"
                  placeholder="Search words, cities…"
                  aria-label="Search match history"
                  autocomplete="off"
                  spellcheck="false"
                />
                <button
                  type="button"
                  class="mb-search-clear"
                  data-action="mb-clear-search"
                  aria-label="Clear search"
                  ${f.query ? "" : "hidden"}
                >${icon("close", 15)}</button>
              </div>
              ${
                hasActiveFilters()
                  ? btn("mb-filter-clear", icon("rotate", 15) + "Reset", "mb-chip-btn mb-reset-chip")
                  : ""
              }
            </div>
          </div>`
        : ""
    }
    <div class="mb-history-list" aria-live="polite">${overviewHistoryListHtml(history)}</div>
  </section>`;
}

function overviewTabHtml(ctx) {
  const { active, dashboard } = ctx;
  return `<div class="mb-panel mb-overview-panel" role="tabpanel">
    ${resumeStrip(active, dashboard.tour?.activeTour)}
    ${overviewShowcaseHtml(dashboard)}
    ${overviewHighlightsHtml(dashboard)}
    ${overviewHistorySectionHtml(dashboard.history || [])}
  </div>`;
}

function tourHeadlineHtml(tour) {
  const stopTag =
    tour.farthestCity > 8
      ? `Encore ${tour.farthestCity - 8}`
      : tour.farthestCity
        ? `Stop ${tour.farthestCity}/8`
        : "No stops";
  return `<section class="mb-tour-headline">
    <div class="mb-kpi-grid mb-kpi-5">
      <div class="mb-kpi-cell">
        <b>${fmtNum(tour.played)}</b>
        <span>Tours Played</span>
      </div>
      <div class="mb-kpi-cell mb-kpi-stamped">
        <b>${fmtNum(tour.completed)}</b>
        <span>Brooklyn Clears</span>
        ${tour.completed > 0 ? `<em class="mb-zine-sticker">Cleared</em>` : ""}
      </div>
      <div class="mb-kpi-cell">
        <b>${fmtPct(tour.winRate)}</b>
        <span>Win Rate</span>
      </div>
      <div class="mb-kpi-cell">
        <b>${fmtNum(tour.currentStreak)}</b>
        <span>Win Streak</span>
        <small>Best ${fmtNum(tour.bestStreak)}</small>
      </div>
      <div class="mb-kpi-cell mb-kpi-city">
        <b>${esc(tour.farthestCityName)}</b>
        <span>Farthest City</span>
        <em class="mb-zine-sticker mb-sticker-alt">${esc(stopTag)}</em>
      </div>
    </div>
  </section>`;
}

function tourShowcaseHtml(tour) {
  const bw = tour.bestWord || { word: "", points: 0, band: [] };
  const bg = tour.bestGig || { score: 0, cityName: "—", gigName: "" };
  const lw = tour.longestWord || { word: "", length: 0 };

  return `<section class="mb-section mb-word-showcase">
    <div class="mb-showcase-stage">
      <div class="mb-showcase-main">
        <div class="mb-sec-head">
          <h3>Highest Single Word</h3>
          ${bw.points ? `<span class="mb-score-stamp">${fmtNum(bw.points)} pts</span>` : ""}
        </div>
        ${tileWordHtml(bw.word, { size: "lg", emptyLabel: "Play a Tour gig to record your top word" })}
        <div class="mb-showcase-band">
          <span class="mb-band-label">Band on stage</span>
          ${bandLineupHtml(bw.band, 32)}
        </div>
      </div>

      <div class="mb-record-ledger">
        <div class="mb-ledger-item">
          <span>Highest Tour Total</span>
          <b>${tour.bestTotal ? `${fmtNum(tour.bestTotal)} pts` : "—"}</b>
        </div>
        <div class="mb-ledger-item">
          <span>Highest Single Gig</span>
          <b>${bg.score ? `${fmtNum(bg.score)} pts` : "—"}</b>
          <small>${bg.score ? `${esc(bg.cityName)} · ${esc(bg.gigName)}` : "Tracks new runs"}</small>
        </div>
        <div class="mb-ledger-item">
          <span>Avg Words / Gig</span>
          <b>${tour.avgWordsPerGig || 0}</b>
          <small>${fmtNum(tour.totalWords)} words · ${fmtNum(tour.totalGigs)} gigs</small>
        </div>
        <div class="mb-ledger-item">
          <span>Longest Word</span>
          <b>${lw.word ? esc(lw.word) : lw.length ? `${lw.length} letters` : "—"}</b>
          <small>${lw.length ? `${lw.length} letters` : "No words yet"}</small>
        </div>
      </div>
    </div>
  </section>`;
}

function tourChapterBarHtml() {
  return `<div class="mb-chapter-bar" role="group" aria-label="Tour sections">
    ${TOUR_CHAPTERS.map((ch) => {
      const active = state.tourChapter === ch.key;
      return btn(
        "mb-chapter",
        esc(ch.label),
        `mb-chapter-btn${active ? " is-active" : ""}`,
        `data-chapter="${ch.key}" aria-pressed="${active}"`,
      );
    }).join("")}
  </div>`;
}

function roadFunnelHtml(tour) {
  const cities = tour.cities || [];
  let chokepointCity = null;
  let worstRate = 100;
  for (const c of cities) {
    if (c.faced > 0 && c.rate !== null && c.rate < worstRate) {
      worstRate = c.rate;
      chokepointCity = c.city;
    }
  }
  return `<section class="mb-section mb-road-funnel">
    <div class="mb-sec-head">
      <h3>Road Funnel · Seattle to Brooklyn</h3>
      <span class="mb-sec-meta">Gig clear rate ${fmtPct(tour.gigClearRate)}</span>
    </div>
    <ol class="mb-road-grid">
      ${cities
        .map((c) => {
          const reached = c.faced > 0;
          const isStopper = chokepointCity === c.city;
          return `<li class="mb-city-stop${reached ? "" : " is-unreached"}${isStopper ? " is-chokepoint" : ""}" style="--city-ink:${c.ink}">
            <div class="mb-city-top">
              <span class="mb-city-num">0${c.city}</span>
              <strong>${esc(c.name)}</strong>
            </div>
            <div class="mb-city-sky">${skyline(c.city)}${isStopper ? `<span class="mb-stop-flag">Bottleneck</span>` : ""}</div>
            <div class="mb-city-bar" aria-hidden="true"><i style="width:${reached ? Math.max(4, c.rate || 0) : 0}%"></i></div>
            <div class="mb-city-meta">
              <b>${reached ? fmtPct(c.rate) : "—"}</b>
              <small>${reached ? `${c.cleared}/${c.faced} cleared` : "Unreached"}</small>
            </div>
          </li>`;
        })
        .join("")}
    </ol>
  </section>`;
}

function headlinerBoardHtml(tour) {
  const list = (tour.headliners || [])
    .slice()
    .sort((a, b) => {
      const af = a.faced > 0 ? 1 : 0;
      const bf = b.faced > 0 ? 1 : 0;
      if (af !== bf) return bf - af;
      if (af && a.faced !== b.faced) return b.faced - a.faced;
      return a.id - b.id;
    });
  const facedCount = list.filter((b) => b.faced > 0).length;

  return `<section class="mb-section mb-headliners">
    <div class="mb-sec-head">
      <h3>Headliner Matchups</h3>
      <span class="mb-sec-meta">${facedCount}/8 faced</span>
    </div>
    <div class="mb-boss-grid">
      ${list
        .map((b) => {
          const losses = Math.max(0, b.faced - b.cleared);
          const reached = b.faced > 0;
          return `<div class="mb-boss-card${reached ? "" : " is-unfaced"}">
            <div class="mb-boss-badge">${badge(b.id, 42)}</div>
            <div class="mb-boss-info">
              <div class="mb-boss-head">
                <strong>${esc(b.name)}</strong>
                <span class="mb-boss-wl">${reached ? `${b.cleared}W–${losses}L` : "Not faced"}</span>
              </div>
              <small class="mb-boss-hint">${esc(b.hint)}</small>
              <div class="mb-boss-meter">
                <span class="mb-boss-track" aria-hidden="true"><i style="width:${reached ? Math.max(4, b.rate || 0) : 0}%"></i></span>
                <b>${reached ? fmtPct(b.rate) : "—"}</b>
              </div>
            </div>
          </div>`;
        })
        .join("")}
    </div>
  </section>`;
}

function bandDeskHtml(tour) {
  const mostHired = (tour.cats?.mostHired || []).slice(0, 6);
  const bestWin = (tour.cats?.bestWinRate || []).slice(0, 6);
  const pairings = (tour.cats?.bestPairings || []).slice(0, 6);
  const peakHires = Math.max(1, ...mostHired.map((c) => c.hires));

  const hiredBlock = mostHired.length
    ? `<div class="mb-cat-list">${mostHired
        .map(
          (c) => `<div class="mb-cat-row">
            ${catPortrait(c.id, 34)}
            <div class="mb-cat-body">
              <div class="mb-cat-head">
                <strong>${esc(c.name)}</strong>
                <b>${qty(c.hires, "hire")}</b>
              </div>
              <span class="mb-cat-track" aria-hidden="true"><i style="width:${Math.max(8, Math.round((c.hires * 100) / peakHires))}%"></i></span>
            </div>
          </div>`,
        )
        .join("")}</div>`
    : `<p class="mb-note">Hire band cats in the Tour shop to build your roster stats.</p>`;

  const winBlock = bestWin.length
    ? `<div class="mb-cat-list">${bestWin
        .map((c) => {
          const losses = Math.max(0, c.runs - c.wins);
          return `<div class="mb-cat-row">
            ${catPortrait(c.id, 34)}
            <div class="mb-cat-body">
              <div class="mb-cat-head">
                <strong>${esc(c.name)}</strong>
                <b>${fmtPct(c.winRate)} <small>${c.wins}W–${losses}L</small></b>
              </div>
              <span class="mb-cat-track" aria-hidden="true"><i class="is-win" style="width:${c.winRate ? Math.max(6, c.winRate) : 0}%"></i></span>
            </div>
          </div>`;
        })
        .join("")}</div>`
    : `<p class="mb-note">Clear Brooklyn (City 8) with a band to unlock win-rate rankings.</p>`;

  const pairBlock = pairings.length
    ? `<div class="mb-pair-grid">${pairings
        .map(
          (p) => `<div class="mb-pair-ticket">
            <div class="mb-pair-portraits">
              ${catPortrait(p.a, 34)}
              <span class="mb-pair-plus" aria-hidden="true">+</span>
              ${catPortrait(p.b, 34)}
            </div>
            <div class="mb-pair-copy">
              <strong>${esc(p.names[0])} + ${esc(p.names[1])}</strong>
              <small>${p.wins}W in ${qty(p.runs, "run")}</small>
            </div>
            <span class="mb-pair-rate">${fmtPct(p.winRate)}</span>
          </div>`,
        )
        .join("")}</div>`
    : `<p class="mb-note">Clear Brooklyn with two or more cats together to reveal your top pairings.</p>`;

  return `<section class="mb-section mb-band-desk">
    <div class="mb-sec-head">
      <h3>Band & Chemistry Desk</h3>
      <span class="mb-sec-meta">${mostHired.length ? `${tour.cats.mostHired.length}/12 cats hired` : "Roster ledger"}</span>
    </div>
    <div class="mb-band-cols">
      <div class="mb-desk-card">
        <h4>Most-Hired Cats</h4>
        ${hiredBlock}
      </div>
      <div class="mb-desk-card">
        <h4>Highest Win-Rate Cats</h4>
        ${winBlock}
      </div>
    </div>
    <div class="mb-desk-card mb-desk-pairs">
      <h4>Top Band Pairings</h4>
      ${pairBlock}
    </div>
  </section>`;
}

function economyReceiptHtml(tour) {
  const ec = tour.economy || {};
  return `<section class="mb-section mb-receipt">
    <div class="mb-sec-head">
      <h3>Tour Economy Receipt</h3>
      <span class="mb-sec-meta">Avg $${ec.avgCashPerTour || 0} earned · ${ec.avgShakesPerTour || 0} shakes / tour</span>
    </div>
    <div class="mb-receipt-grid">
      <div class="mb-receipt-item">
        <span>Cash Earned</span>
        <b>$${fmtNum(ec.cashEarned || 0)}</b>
      </div>
      <div class="mb-receipt-item">
        <span>Cash Spent</span>
        <b>$${fmtNum(ec.cashSpent || 0)}</b>
      </div>
      <div class="mb-receipt-item">
        <span>Interest Earned</span>
        <b>$${fmtNum(ec.interestEarned || 0)}</b>
      </div>
      <div class="mb-receipt-item">
        <span>Shakes Used</span>
        <b>${fmtNum(ec.shakesUsed || 0)}</b>
      </div>
    </div>
  </section>`;
}

function modeHistoryHtml(runs, scope, heading, unit = "run") {
  const limit = state.limits[scope] || PAGE_STEP;
  const visible = runs.slice(0, limit);
  const more =
    runs.length > limit
      ? btn("mb-more", `Show more (${fmtNum(runs.length - limit)} remaining)`, "mb-more-btn", `data-scope="${scope}"`)
      : "";
  return `<section class="mb-section mb-mode-history">
    <div class="mb-sec-head">
      <h3>${esc(heading)}</h3>
      <span class="mb-sec-meta">${qty(runs.length, unit)}</span>
    </div>
    ${runs.length ? `<div class="mb-rows">${visible.map(matchRow).join("")}</div>${more}` : `<p class="mb-note">No ${esc(unit)}s recorded yet.</p>`}
  </section>`;
}

function tourTabHtml(ctx) {
  const { dashboard } = ctx;
  const tour = dashboard.tour || {};
  const tourRuns = (dashboard.history || []).filter((g) => g.kind === "tour");
  const resume = resumeStrip([], tour.activeTour);

  if (!tour.played) {
    return `<div class="mb-panel mb-tour-panel" role="tabpanel">
      ${resume}
      ${emptyModeCard(
        "Hit the road",
        "Build a band of stray cats, survive eight cities of Headliners, and track every stop, duo pairing, and cash receipt here.",
        "tour-start",
        "Start a Tour",
        "bolt",
      )}
    </div>`;
  }

  const ch = state.tourChapter;
  const showRoad = ch === "all" || ch === "road";
  const showBand = ch === "all" || ch === "band";
  const showWords = ch === "all" || ch === "words";

  return `<div class="mb-panel mb-tour-panel" role="tabpanel">
    ${resume}
    ${tourHeadlineHtml(tour)}
    ${tourShowcaseHtml(tour)}
    ${tourChapterBarHtml()}
    ${showRoad ? roadFunnelHtml(tour) + headlinerBoardHtml(tour) : ""}
    ${showBand ? bandDeskHtml(tour) + economyReceiptHtml(tour) : ""}
    ${showWords ? histogramHtml(tour.wordLengths, "Tour Word-Length Histogram") + modeHistoryHtml(tourRuns, "tour", "Tour Run Log", "tour") : ""}
    <div class="mb-cta-bar">
      ${btn("tour-start", icon("bolt", 18) + (tour.activeTour ? "Continue Tour" : "Start a Tour") + icon("arrow", 16), "btn primary mb-mode-cta")}
    </div>
  </div>`;
}

function dailyTabHtml(ctx) {
  const { active, dashboard } = ctx;
  const daily = dashboard.daily || {};
  const dailyRuns = (dashboard.history || []).filter((g) => g.kind === "daily");
  const resume = resumeStrip(active, null);

  if (!daily.played) {
    return `<div class="mb-panel mb-daily-panel" role="tabpanel">
      ${resume}
      ${emptyModeCard(
        "Today’s board is waiting",
        "Play the Daily puzzle to track your streak, board discovery percentage, and Saturday 5×5 records.",
        "daily",
        "Play Daily puzzle",
        "calendar",
      )}
    </div>`;
  }

  const std = daily.byBoard?.standard || { played: 0, best: 0, avg: 0 };
  const big = daily.byBoard?.big || { played: 0, best: 0, avg: 0 };

  return `<div class="mb-panel mb-daily-panel" role="tabpanel">
    ${resume}
    <section class="mb-section">
      <div class="mb-kpi-grid mb-kpi-5">
        <div class="mb-kpi-cell"><b>${fmtNum(daily.played)}</b><span>Puzzles</span></div>
        <div class="mb-kpi-cell mb-kpi-stamped"><b>${fmtNum(daily.currentStreak)}d</b><span>Streak</span><small>Best ${fmtNum(daily.bestStreak)}d</small></div>
        <div class="mb-kpi-cell"><b>${fmtNum(daily.bestScore)}</b><span>Best Score</span></div>
        <div class="mb-kpi-cell"><b>${fmtNum(daily.avgScore)}</b><span>Avg Score</span></div>
        <div class="mb-kpi-cell"><b>${daily.avgWords || 0}</b><span>Avg Words</span></div>
      </div>
    </section>

    <section class="mb-section">
      <div class="mb-sec-head">
        <h3>Accuracy & Board Coverage</h3>
        <span class="mb-sec-meta">${qty(daily.totalWords || 0, "word")} total</span>
      </div>
      <div class="mb-meter-grid">
        ${meterHtml("Completion Rate", fmtPct(daily.completionRate), daily.completionRate, "lime", `${daily.completed}/${daily.played} puzzles scored`)}
        ${meterHtml(
          "Board Discovery",
          daily.hasDiscovery ? `${daily.avgDiscovery}%` : "—",
          daily.hasDiscovery ? daily.avgDiscovery : null,
          "violet",
          daily.hasDiscovery ? "Avg share of valid board words found" : "Populates on new runs",
        )}
      </div>
    </section>

    <section class="mb-section">
      <div class="mb-sec-head">
        <h3>Saturday 5×5 vs 4×4 Classic</h3>
        <span class="mb-sec-meta">Format comparison</span>
      </div>
      <div class="mb-compare-grid">
        <div class="mb-compare-card">
          <div class="mb-compare-head">
            <h4>4×4 Classic</h4>
            <span class="mb-stamp mb-stamp-muted">${qty(std.played, "board")}</span>
          </div>
          <div class="mb-compare-nums">
            <span><b>${fmtNum(std.best)}</b><small>Best pts</small></span>
            <span><b>${fmtNum(std.avg)}</b><small>Avg pts</small></span>
          </div>
        </div>
        <div class="mb-compare-card mb-compare-big">
          <div class="mb-compare-head">
            <h4>5×5 Saturday Big</h4>
            <span class="mb-stamp mb-stamp-violet">${qty(big.played, "board")}</span>
          </div>
          <div class="mb-compare-nums">
            <span><b>${fmtNum(big.best)}</b><small>Best pts</small></span>
            <span><b>${fmtNum(big.avg)}</b><small>Avg pts</small></span>
          </div>
        </div>
      </div>
    </section>

    ${
      daily.bestWord?.word && daily.bestWord.word === daily.longestWord?.word
        ? `<section class="mb-section">
            <div class="mb-hi-card mb-hi-word">
              <h4>Best & Longest Daily Word</h4>
              ${tileWordHtml(daily.bestWord.word, { size: "sm" })}
              <div class="mb-hi-foot"><b>${daily.bestWord.points ? `${fmtNum(daily.bestWord.points)} pts` : "—"}</b><small>${daily.bestWord.word.length} letters · Daily record</small></div>
            </div>
          </section>`
        : daily.bestWord?.word || daily.longestWord?.length
          ? `<section class="mb-section mb-records-pair">
              <div class="mb-hi-card mb-hi-word">
                <h4>Top Scoring Word</h4>
                ${tileWordHtml(daily.bestWord?.word, { size: "sm", emptyLabel: "Tracks new runs" })}
                <div class="mb-hi-foot"><b>${daily.bestWord?.points ? `${fmtNum(daily.bestWord.points)} pts` : "—"}</b><small>Single word</small></div>
              </div>
              <div class="mb-hi-card">
                <h4>Longest Daily Word</h4>
                <div class="mb-hi-bigword">${daily.longestWord?.word ? esc(daily.longestWord.word) : daily.longestWord?.length ? `${daily.longestWord.length} letters` : "—"}</div>
                <div class="mb-hi-foot"><b>${daily.longestWord?.length ? `${daily.longestWord.length} letters` : "—"}</b><small>Daily record</small></div>
              </div>
            </section>`
          : ""
    }

    ${histogramHtml(daily.wordLengths, "Daily Word-Length Histogram")}
    <div class="mb-cta-bar">
      ${btn(
        "daily",
        icon("calendar", 18) +
          (dailyRuns.some((r) => r.day === new Date().toLocaleDateString("en-CA"))
            ? "View today’s Daily"
            : "Play Daily puzzle") +
          icon("arrow", 16),
        "btn primary mb-mode-cta",
      )}
    </div>
    ${modeHistoryHtml(dailyRuns, "daily", "Daily Puzzle History", "puzzle")}
  </div>`;
}

function partyTabHtml(ctx) {
  const { dashboard } = ctx;
  const party = dashboard.party || {};
  const partyRuns = (dashboard.history || []).filter((g) => g.kind === "party");

  if (!party.played) {
    return `<div class="mb-panel mb-party-panel" role="tabpanel">
      ${emptyModeCard(
        "Challenge your friends",
        "Host or join a live Multiplayer room to track your W–L–D ratio, uncontested word rate, and head-to-head highs.",
        "host",
        "Host a game",
        "group",
      )}
      <div class="mb-cta-bar">
        ${btn("join", icon("join", 18) + "Join a game" + icon("arrow", 16), "btn mb-mode-cta")}
      </div>
    </div>`;
  }

  return `<div class="mb-panel mb-party-panel" role="tabpanel">
    <section class="mb-section">
      <div class="mb-kpi-grid mb-kpi-5">
        <div class="mb-kpi-cell"><b>${fmtNum(party.played)}</b><span>Matches</span></div>
        <div class="mb-kpi-cell mb-kpi-stamped"><b>${fmtPct(party.winRate)}</b><span>Win Rate</span></div>
        <div class="mb-kpi-cell"><b>${fmtNum(party.bestMatchTotal)}</b><span>Best Match</span></div>
        <div class="mb-kpi-cell"><b>${fmtNum(party.bestRound ?? party.bestScore)}</b><span>Best Round</span></div>
        <div class="mb-kpi-cell"><b>${party.avgPlayers || 0}</b><span>Avg Room</span></div>
      </div>
    </section>

    <section class="mb-section mb-wld-box">
      <div class="mb-sec-head">
        <h3>Win · Draw · Loss Split</h3>
        <span class="mb-sec-meta">${party.wins}W – ${party.draws}D – ${party.losses}L</span>
      </div>
      ${wldBarHtml(party.wins || 0, party.draws || 0, party.losses || 0, false)}
    </section>

    <section class="mb-section">
      <div class="mb-sec-head">
        <h3>Uncontested & Board Discovery</h3>
        <span class="mb-sec-meta">${party.avgWords || 0} avg words / match</span>
      </div>
      <div class="mb-meter-grid">
        ${meterHtml(
          "Uncontested Rate",
          fmtPct(party.uncontestedRate),
          party.uncontestedRate,
          "lime",
          "Words only you found against the room",
        )}
        ${meterHtml(
          "Board Discovery",
          party.hasDiscovery ? `${party.avgDiscovery}%` : "—",
          party.hasDiscovery ? party.avgDiscovery : null,
          "violet",
          party.hasDiscovery ? "Avg share of valid board words found" : "Populates on new matches",
        )}
      </div>
    </section>

    ${
      party.bestWord?.word && party.bestWord.word === party.longestWord?.word
        ? `<section class="mb-section">
            <div class="mb-hi-card mb-hi-word">
              <h4>Best & Longest Word</h4>
              ${tileWordHtml(party.bestWord.word, { size: "sm" })}
              <div class="mb-hi-foot"><b>${party.bestWord.points ? `${fmtNum(party.bestWord.points)} pts` : "—"}</b><small>${party.bestWord.word.length} letters · Multiplayer record</small></div>
            </div>
          </section>`
        : party.bestWord?.word || party.longestWord?.length
          ? `<section class="mb-section mb-records-pair">
              <div class="mb-hi-card mb-hi-word">
                <h4>Best Word</h4>
                ${tileWordHtml(party.bestWord?.word, { size: "sm", emptyLabel: "Tracks new matches" })}
                <div class="mb-hi-foot"><b>${party.bestWord?.points ? `${fmtNum(party.bestWord.points)} pts` : "—"}</b><small>Single word</small></div>
              </div>
              <div class="mb-hi-card">
                <h4>Longest Word</h4>
                <div class="mb-hi-bigword">${party.longestWord?.word ? esc(party.longestWord.word) : party.longestWord?.length ? `${party.longestWord.length} letters` : "—"}</div>
                <div class="mb-hi-foot"><b>${party.longestWord?.length ? `${party.longestWord.length} letters` : "—"}</b><small>Multiplayer record</small></div>
              </div>
            </section>`
          : ""
    }

    ${histogramHtml(party.wordLengths, "Multiplayer Word-Length Histogram")}
    <div class="mb-cta-bar mb-cta-dual">
      ${btn("host", icon("group", 18) + "Host a game" + icon("arrow", 16), "btn primary mb-mode-cta")}
      ${btn("join", icon("join", 18) + "Join a game" + icon("arrow", 16), "btn mb-mode-cta")}
    </div>
    ${modeHistoryHtml(partyRuns, "party", "Multiplayer Match Log", "match")}
  </div>`;
}

function soloTabHtml(ctx) {
  const { dashboard } = ctx;
  const solo = dashboard.solo || {};
  const soloRuns = (dashboard.history || []).filter((g) => g.kind === "solo");

  if (!solo.played) {
    return `<div class="mb-panel mb-solo-panel" role="tabpanel">
      ${emptyModeCard(
        "Warm up on a solo board",
        "Play a Classic solo round to track your best score, favorite grid size, and board discovery percentage.",
        "classic",
        "Play Solo practice",
        "solo",
      )}
    </div>`;
  }

  return `<div class="mb-panel mb-solo-panel" role="tabpanel">
    <section class="mb-section">
      <div class="mb-kpi-grid mb-kpi-5">
        <div class="mb-kpi-cell"><b>${fmtNum(solo.played)}</b><span>Rounds</span></div>
        <div class="mb-kpi-cell mb-kpi-stamped"><b>${fmtNum(solo.bestScore)}</b><span>Best Score</span></div>
        <div class="mb-kpi-cell"><b>${fmtNum(solo.avgScore)}</b><span>Avg Score</span></div>
        <div class="mb-kpi-cell"><b>${solo.avgWords || 0}</b><span>Avg Words</span></div>
        <div class="mb-kpi-cell"><b>${esc(solo.favoriteSize)}</b><span>Favorite Grid</span></div>
      </div>
    </section>

    <section class="mb-section">
      <div class="mb-sec-head">
        <h3>Board Discovery & Records</h3>
        <span class="mb-sec-meta">${qty(solo.totalWords || 0, "word")} total</span>
      </div>
      <div class="mb-meter-grid">
        ${meterHtml(
          "Board Discovery",
          solo.hasDiscovery ? `${solo.avgDiscovery}%` : "—",
          solo.hasDiscovery ? solo.avgDiscovery : null,
          "lime",
          solo.hasDiscovery ? "Avg share of valid words spotted" : "Populates on new solo rounds",
        )}
        ${
          solo.bestWord?.word && solo.bestWord.word === solo.longestWord?.word
            ? `<div class="mb-hi-card mb-hi-word">
                <h4>Best & Longest Solo Word</h4>
                ${tileWordHtml(solo.bestWord.word, { size: "sm" })}
                <div class="mb-hi-foot"><b>${fmtNum(solo.bestWord.points)} pts</b><small>${solo.bestWord.word.length} letters</small></div>
              </div>`
            : `<div class="mb-hi-card">
                <h4>Longest Solo Word</h4>
                <div class="mb-hi-bigword">${solo.longestWord?.word ? esc(solo.longestWord.word) : solo.longestWord?.length ? `${solo.longestWord.length} letters` : "—"}</div>
                <div class="mb-hi-foot"><b>${solo.longestWord?.length ? `${solo.longestWord.length} letters` : "—"}</b><small>Solo length record</small></div>
              </div>`
        }
      </div>
    </section>

    ${
      solo.bestWord?.word && solo.bestWord.word !== solo.longestWord?.word
        ? `<section class="mb-section">
            <div class="mb-hi-card mb-hi-word">
              <h4>Best Solo Word</h4>
              ${tileWordHtml(solo.bestWord.word, { size: "sm" })}
              <div class="mb-hi-foot"><b>${fmtNum(solo.bestWord.points)} pts</b><small>${solo.bestWord.word.length} letters</small></div>
            </div>
          </section>`
        : ""
    }

    ${histogramHtml(solo.wordLengths, "Solo Word-Length Histogram")}
    <div class="mb-cta-bar">
      ${btn("classic", icon("solo", 18) + "Play Solo practice" + icon("arrow", 16), "btn primary mb-mode-cta")}
    </div>
    ${modeHistoryHtml(soloRuns, "solo", "Solo Round History", "round")}
  </div>`;
}

function renderInnerHtml(ctx) {
  let body = "";
  if (state.tab === "tour") body = tourTabHtml(ctx);
  else if (state.tab === "daily") body = dailyTabHtml(ctx);
  else if (state.tab === "party") body = partyTabHtml(ctx);
  else if (state.tab === "solo") body = soloTabHtml(ctx);
  else body = overviewTabHtml(ctx);
  return headerBandHtml(ctx) + body;
}

function updateHistoryOnly(root) {
  if (!root || !state.ctx) return;
  const history = state.ctx.dashboard?.history || [];
  const list = $(".mb-history-list", root);
  if (list) list.innerHTML = overviewHistoryListHtml(history);
  const meta = $(".mb-history-meta", root);
  if (meta) meta.textContent = overviewHistoryMetaText(history);
  const clearBtn = $(".mb-search-clear", root);
  if (clearBtn) clearBtn.hidden = !state.filters.query;
  const searchRow = $(".mb-search-row", root);
  if (searchRow) {
    const existingReset = $(".mb-reset-chip", searchRow);
    const active = hasActiveFilters();
    if (active && !existingReset) {
      searchRow.insertAdjacentHTML(
        "beforeend",
        btn("mb-filter-clear", icon("rotate", 15) + "Reset", "mb-chip-btn mb-reset-chip"),
      );
    } else if (!active && existingReset) {
      existingReset.remove();
    }
  }
}

function rerenderRoot(focusSelector = "") {
  const root = $(".mb-root", modal);
  if (!root || !state.ctx) return;
  root.innerHTML = renderInnerHtml(state.ctx);
  if (focusSelector) {
    const target = $(focusSelector, root);
    if (target) target.focus({ preventScroll: true });
  }
}

function bindRootEvents(root) {
  root.addEventListener("input", (e) => {
    if (!e.target.matches(".mb-search-input")) return;
    state.filters.query = e.target.value;
    state.limits.overview = PAGE_STEP;
    updateHistoryOnly(root);
  });

  root.addEventListener("keydown", (e) => {
    const tabBtn = e.target.closest('[role="tab"]');
    if (!tabBtn) return;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const keys = TABS.map((t) => t.key);
    const idx = keys.indexOf(tabBtn.dataset.tab);
    let next = idx;
    if (e.key === "ArrowRight") next = (idx + 1) % keys.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + keys.length) % keys.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = keys.length - 1;
    state.tab = keys[next];
    rerenderRoot(`[role="tab"][data-tab="${state.tab}"]`);
  });
}

export function renderMoneyball(ctx) {
  state.ctx = ctx;
  state.tab = "overview";
  state.tourChapter = "all";
  state.filters = { mode: "all", outcome: "all", size: "all", query: "" };
  state.limits = { overview: PAGE_STEP, tour: PAGE_STEP, daily: PAGE_STEP, party: PAGE_STEP, solo: PAGE_STEP };

  playerPanel("games", `<div class="mb-root mb-almanac">${renderInnerHtml(ctx)}</div>`);
  const root = $(".mb-root", modal);
  if (root) bindRootEvents(root);
}

export function moneyballAction(id, button) {
  const root = $(".mb-root", modal);
  if (!root || !state.ctx) return;

  if (id === "mb-tab") {
    const next = button.dataset.tab;
    if (!TABS.some((t) => t.key === next)) return;
    const fromCard = button.classList.contains("mb-mode-card");
    state.tab = next;
    rerenderRoot(`[role="tab"][data-tab="${next}"]`);
    if (fromCard) modal.scrollTop = 0;
    return;
  }

  if (id === "mb-chapter") {
    const next = button.dataset.chapter;
    if (!TOUR_CHAPTERS.some((c) => c.key === next)) return;
    state.tourChapter = next;
    rerenderRoot(`[data-action="mb-chapter"][data-chapter="${next}"]`);
    return;
  }

  if (id === "mb-filter-mode" || id === "mb-filter-outcome" || id === "mb-filter-size") {
    const val = button.dataset.value || "all";
    const field = id === "mb-filter-mode" ? "mode" : id === "mb-filter-outcome" ? "outcome" : "size";
    state.filters[field] = val;
    state.limits.overview = PAGE_STEP;
    for (const el of root.querySelectorAll(`[data-action="${id}"]`)) {
      const active = el.dataset.value === val;
      el.classList.toggle("is-active", active);
      el.setAttribute("aria-pressed", String(active));
    }
    updateHistoryOnly(root);
    return;
  }

  if (id === "mb-clear-search") {
    state.filters.query = "";
    state.limits.overview = PAGE_STEP;
    const input = $(".mb-search-input", root);
    if (input) {
      input.value = "";
      input.focus({ preventScroll: true });
    }
    updateHistoryOnly(root);
    return;
  }

  if (id === "mb-filter-clear") {
    state.filters = { mode: "all", outcome: "all", size: "all", query: "" };
    state.limits.overview = PAGE_STEP;
    const input = $(".mb-search-input", root);
    if (input) input.value = "";
    for (const field of ["mode", "outcome", "size"]) {
      for (const el of root.querySelectorAll(`[data-action="mb-filter-${field}"]`)) {
        const active = el.dataset.value === "all";
        el.classList.toggle("is-active", active);
        el.setAttribute("aria-pressed", String(active));
      }
    }
    updateHistoryOnly(root);
    const firstMode = $('[data-action="mb-filter-mode"][data-value="all"]', root);
    if (firstMode) firstMode.focus({ preventScroll: true });
    return;
  }

  if (id === "mb-more") {
    const scope = button.dataset.scope || state.tab;
    state.limits[scope] = (state.limits[scope] || PAGE_STEP) + PAGE_STEP;
    if (scope === "overview" && state.tab === "overview") {
      updateHistoryOnly(root);
    } else {
      rerenderRoot();
    }
  }
}
