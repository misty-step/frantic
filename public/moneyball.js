import {
  bandLineupHtml,
  catPortrait,
  emptyModeCard,
  fmtCompact,
  fmtNum,
  fmtPct,
  formatMoneyballShare,
  matchRow,
  profileBar,
  qty,
  resumeStrip,
} from "./moneyball-shared.js";
import { cue } from "./feel.js";
import { copy } from "./scorecard.js";
import { filterHistory } from "./stats.js";
import { badge } from "./tour-badges.js";
import { cityInk, skyline } from "./tour-cities.js";
import { $, btn, esc, icon, modal, playerPanel, toast } from "./ui.js";

const MODE_META = {
  tour: { label: "Tour", short: "Tour", icon: "bolt", rateLabel: "Clear" },
  daily: { label: "Puzzles", short: "Puzzles", icon: "calendar", rateLabel: "Done" },
  party: { label: "Multiplayer", short: "Multi", icon: "group", rateLabel: "Win" },
  solo: { label: "Solo", short: "Solo", icon: "solo", rateLabel: "Board" },
};

const TABS = [
  { key: "overview", label: "Overview", icon: "table" },
  { key: "tour", label: "Tour", icon: "bolt" },
  { key: "daily", label: "Puzzles", icon: "calendar" },
  { key: "party", label: "Multiplayer", icon: "group" },
  { key: "solo", label: "Solo", icon: "solo" },
];

const SEARCH_ICON =
  '<svg class="mb-search-ico" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>';

const DEFAULT_LIMIT = 20;
const PAGE_STEP = 25;

const state = {
  ctx: null,
  tab: "overview",
  tourLens: "both",
  filters: { mode: "all", outcome: "all", size: "all", query: "" },
  limit: DEFAULT_LIMIT,
};

function resetFilters() {
  state.filters = { mode: "all", outcome: "all", size: "all", query: "" };
  state.limit = DEFAULT_LIMIT;
}

function hasActiveFilters(tab = state.tab) {
  const f = state.filters;
  return Boolean(
    (tab === "overview" && f.mode !== "all") ||
      f.outcome !== "all" ||
      f.size !== "all" ||
      f.query.trim(),
  );
}

function effectiveFilter(tab = state.tab) {
  return {
    mode: tab === "overview" ? state.filters.mode : tab,
    outcome: state.filters.outcome,
    size: state.filters.size,
    query: state.filters.query,
  };
}

function tabCount(key, dashboard) {
  if (key === "overview") return dashboard.overview.totalGames;
  if (key === "tour") return dashboard.tour.played;
  if (key === "daily") return dashboard.daily.played;
  if (key === "party") return dashboard.party.played;
  if (key === "solo") return dashboard.solo.played;
  return 0;
}

function longestLabel(longest) {
  if (!longest || !longest.length) return "—";
  return longest.word || `${longest.length}L`;
}

function rateTone(rate) {
  if (rate === null || rate === undefined) return "none";
  if (rate >= 70) return "high";
  if (rate >= 40) return "mid";
  return "low";
}

function modeSwitcher(dashboard) {
  return `<div class="mb-tabs" role="tablist" aria-label="Stats sections">${TABS.map((t) => {
    const active = state.tab === t.key;
    const count = tabCount(t.key, dashboard);
    return `<button type="button" role="tab" class="mb-tab${active ? " is-active" : ""}" data-action="mb-tab" data-tab="${t.key}" aria-selected="${active}" tabindex="${active ? "0" : "-1"}">${icon(t.icon, 16)}<span class="mb-tab-label">${t.label}</span><span class="mb-tab-count">${fmtCompact(count)}</span></button>`;
  }).join("")}</div>`;
}

function wordLengthSection(buckets = [], totalWords = 0, heading = "Word-Length Profile") {
  const sum = buckets.reduce((acc, b) => acc + b.count, 0);
  const stackSegments = sum
    ? buckets
        .map((b, idx) =>
          b.count > 0
            ? `<span class="mb-len-seg mb-seg-${idx}" style="flex:${b.count} 0 0" title="${esc(b.label)} letters: ${fmtNum(b.count)} (${b.pct}%)"></span>`
            : "",
        )
        .join("")
    : `<span class="mb-len-seg mb-seg-empty"></span>`;

  const rows = buckets
    .map(
      (b, idx) => `<div class="mb-len-row">
        <span class="mb-len-key"><i class="mb-len-dot mb-seg-${idx}" aria-hidden="true"></i>${esc(b.label)}L</span>
        <span class="mb-bar-track"><span class="mb-bar-fill mb-seg-${idx}" style="width:${sum ? Math.max(b.count ? 4 : 0, b.bar) : 0}%"></span></span>
        <span class="mb-len-val"><b>${fmtNum(b.count)}</b><small>${sum ? b.pct + "%" : "—"}</small></span>
      </div>`,
    )
    .join("");

  return `<section class="mb-panel mb-lengths">
    <div class="mb-panel-head">
      <h3 class="mb-sec-title">${esc(heading)}</h3>
      <span class="mb-head-meta">${sum ? qty(sum, "word") : totalWords ? qty(totalWords, "word") : "No splits yet"}</span>
    </div>
    <div class="mb-len-stack" role="img" aria-label="Word length distribution across 3, 4, 5, 6 and 7+ letter words">${stackSegments}</div>
    <div class="mb-len-rows">${rows}</div>
    ${!sum ? `<p class="mb-inline-note">Length buckets fill automatically on newly completed games.</p>` : ""}
  </section>`;
}

function historyFilterBar(tab, baseRuns) {
  const f = state.filters;
  const sizesPresent = new Set(baseRuns.map((r) => String(r.size)));
  const sizeChoices = ["all", "4", "5", "6"].filter(
    (s) => s === "all" || sizesPresent.has(s) || s === f.size || tab !== "daily",
  );
  const showMode = tab === "overview";
  const showOutcome = tab === "overview" || tab === "tour" || tab === "party";
  const outcomes =
    tab === "tour"
      ? [
          ["all", "Any result"],
          ["win", "Clears"],
          ["loss", "Last call"],
        ]
      : [
          ["all", "Any result"],
          ["win", "Win"],
          ["loss", "Loss"],
          ["draw", "Draw"],
        ];

  const modeGroup = showMode
    ? `<div class="mb-filter-group" role="group" aria-label="Filter by mode">${[
        ["all", "All modes"],
        ["tour", "Tour"],
        ["daily", "Puzzles"],
        ["party", "Multiplayer"],
        ["solo", "Solo"],
      ]
        .map(
          ([val, label]) =>
            `<button type="button" class="mb-chip${f.mode === val ? " is-on" : ""}" data-action="mb-filter-mode" data-value="${val}" aria-pressed="${f.mode === val}">${label}</button>`,
        )
        .join("")}</div>`
    : "";

  const outcomeGroup = showOutcome
    ? `<div class="mb-filter-group" role="group" aria-label="Filter by outcome">${outcomes
        .map(
          ([val, label]) =>
            `<button type="button" class="mb-chip${f.outcome === val ? " is-on" : ""}" data-action="mb-filter-outcome" data-value="${val}" aria-pressed="${f.outcome === val}">${label}</button>`,
        )
        .join("")}</div>`
    : "";

  const sizeGroup =
    sizeChoices.length > 2
      ? `<div class="mb-filter-group" role="group" aria-label="Filter by board size">${sizeChoices
          .map(
            (val) =>
              `<button type="button" class="mb-chip${f.size === val ? " is-on" : ""}" data-action="mb-filter-size" data-value="${val}" aria-pressed="${f.size === val}">${val === "all" ? "Any grid" : `${val}×${val}`}</button>`,
          )
          .join("")}</div>`
      : "";

  return `<div class="mb-filter-bar">
    <div class="mb-filter-controls">
      ${modeGroup}
      ${outcomeGroup}
      ${sizeGroup}
    </div>
    <div class="mb-search-row">
      <label class="mb-search-wrap">
        <span class="mb-sr-only">Search match history</span>
        ${SEARCH_ICON}
        <input type="search" class="mb-search" data-mb-search value="${esc(f.query)}" placeholder="Search word, city, tour code, date…" autocomplete="off" spellcheck="false" />
      </label>
      <span class="mb-clear-wrap">${clearButtonHtml(tab)}</span>
    </div>
  </div>`;
}

function clearButtonHtml(tab = state.tab) {
  return hasActiveFilters(tab)
    ? `<button type="button" class="mb-clear-btn" data-action="mb-clear-filters">Reset</button>`
    : "";
}

function historyCountText(filteredCount, totalCount) {
  if (!totalCount) return "0 games";
  return filteredCount === totalCount
    ? qty(totalCount, "game")
    : `${fmtNum(filteredCount)} of ${fmtNum(totalCount)}`;
}

function historyListHtml(filtered, totalBase) {
  if (!totalBase) return "";
  if (!filtered.length) {
    return `<div class="mb-empty mb-empty-compact">
      <strong>No matches fit these filters</strong>
      <p>Try widening the outcome, grid size, or search term.</p>
      <button type="button" class="mb-clear-btn mb-clear-inline" data-action="mb-clear-filters">Reset filters</button>
    </div>`;
  }
  const visible = filtered.slice(0, state.limit);
  const remaining = filtered.length - visible.length;
  return (
    `<div class="mb-rows">${visible.map(matchRow).join("")}</div>` +
    (remaining > 0
      ? `<button type="button" class="mb-more-btn" data-action="mb-more">Show ${Math.min(remaining, PAGE_STEP)} more (${fmtNum(remaining)} left)</button>`
      : "")
  );
}

function historySection(history, tab, heading = "Recent Match History") {
  const baseRuns = tab === "overview" ? history : history.filter((r) => r.kind === tab);
  if (!baseRuns.length) {
    if (tab !== "overview") return "";
    return `<section class="mb-history-section">
      <div class="mb-panel-head">
        <h3 class="mb-sec-title">${esc(heading)}</h3>
        <span class="mb-head-meta mb-history-count">0 games</span>
      </div>
      <div class="mb-empty">
        <strong>Your press sheet is blank</strong>
        <p>Play a Daily puzzle, take a band on Tour, or warm up Solo to start printing your Moneyball box score.</p>
        <div class="mb-empty-actions">
          ${btn("daily", icon("calendar", 17) + "Daily puzzle" + icon("arrow", 16), "btn primary mb-empty-cta")}
          ${btn("tour-start", icon("bolt", 17) + "Start Tour" + icon("arrow", 16), "btn secondary mb-empty-cta")}
          ${btn("classic", icon("solo", 17) + "Solo practice" + icon("arrow", 16), "btn secondary mb-empty-cta")}
        </div>
      </div>
    </section>`;
  }

  const filtered = filterHistory(history, effectiveFilter(tab));
  return `<section class="mb-history-section" data-history-tab="${tab}">
    <div class="mb-panel-head">
      <h3 class="mb-sec-title">${esc(heading)}</h3>
      <span class="mb-head-meta mb-history-count">${historyCountText(filtered.length, baseRuns.length)}</span>
    </div>
    ${historyFilterBar(tab, baseRuns)}
    <div class="mb-history-list">${historyListHtml(filtered, baseRuns.length)}</div>
  </section>`;
}

function renderOverview(dashboard) {
  const { overview, history } = dashboard;
  const avgWords = overview.totalGames
    ? (overview.totalWords / overview.totalGames).toFixed(1).replace(/\.0$/, "")
    : "0";
  const longKind = overview.longestWord.kind
    ? MODE_META[overview.longestWord.kind]?.short || ""
    : "";
  const longestSub = overview.longestWord.length
    ? `${overview.longestWord.length} letters${longKind ? " · " + longKind : ""}`
    : "No words yet";
  const winSub = overview.decided
    ? `${fmtNum(overview.wins)}W of ${fmtNum(overview.decided)}`
    : "Tour & Multi";
  const gamesSub =
    overview.dailyStreak > 0
      ? `${overview.dailyStreak}d daily streak`
      : overview.tourStreak > 0
        ? `${overview.tourStreak} tour streak`
        : "Across 4 modes";

  const banner = `<section class="mb-banner mb-banner-overview" aria-label="Career summary">
    <div class="mb-kpi">
      <span class="mb-kpi-label">Total Games</span>
      <strong class="mb-kpi-val">${fmtNum(overview.totalGames)}</strong>
      <small class="mb-kpi-sub">${esc(gamesSub)}</small>
    </div>
    <div class="mb-kpi">
      <span class="mb-kpi-label">Total Words</span>
      <strong class="mb-kpi-val" title="${fmtNum(overview.totalWords)} words">${fmtCompact(overview.totalWords)}</strong>
      <small class="mb-kpi-sub">${avgWords} avg / game</small>
    </div>
    <div class="mb-kpi mb-kpi-accent">
      <span class="mb-kpi-label">Win Rate</span>
      <strong class="mb-kpi-val">${fmtPct(overview.winRate)}</strong>
      <small class="mb-kpi-sub">${esc(winSub)}</small>
    </div>
    <div class="mb-kpi mb-kpi-word">
      <span class="mb-kpi-label">Longest Word</span>
      <strong class="mb-kpi-val mb-word-val">${esc(longestLabel(overview.longestWord))}</strong>
      <small class="mb-kpi-sub">${esc(longestSub)}</small>
    </div>
  </section>`;

  const matrixRows = overview.modes
    .map((m) => {
      const meta = MODE_META[m.key];
      const played = m.games > 0;
      const bestText = played && m.bestScore > 0 ? fmtCompact(m.bestScore) : "—";
      const avgText = played && m.avgScore > 0 ? fmtCompact(m.avgScore) : "—";
      const rateVal = m.winRate;
      const rateBar = rateVal !== null && rateVal !== undefined && rateVal > 0 ? Math.max(4, Math.min(100, rateVal)) : 0;
      const longText = longestLabel(m.longest);
      return `<button type="button" class="mb-mx-row${played ? "" : " is-empty"}" data-action="mb-tab" data-tab="${m.key}" aria-label="Open ${meta.label} stats">
        <span class="mb-mx-cell mb-mx-mode">
          <span class="mb-mx-ico">${icon(meta.icon, 17)}</span>
          <span class="mb-mx-name">${meta.label}</span>
        </span>
        <span class="mb-mx-cell mb-mx-num" data-col="Played"><b>${fmtNum(m.games)}</b></span>
        <span class="mb-mx-cell mb-mx-rate" data-col="${meta.rateLabel} %">
          <span class="mb-mx-rate-top"><b>${fmtPct(rateVal)}</b><small>${meta.rateLabel}</small></span>
          <span class="mb-mini-track"><span class="mb-mini-fill mb-tone-${rateTone(rateVal)}" style="width:${rateBar}%"></span></span>
        </span>
        <span class="mb-mx-cell mb-mx-num" data-col="Best"><b>${bestText}</b></span>
        <span class="mb-mx-cell mb-mx-num" data-col="Avg"><b>${avgText}</b></span>
        <span class="mb-mx-cell mb-mx-long" data-col="Longest"><b>${esc(longText)}</b></span>
        <span class="mb-mx-cell mb-mx-hi">
          <span class="mb-hi-tag">${esc(m.primary)}</span>
          <span class="mb-mx-chev">${icon("chevron", 15)}</span>
        </span>
      </button>`;
    })
    .join("");

  const matrix = `<section class="mb-panel mb-matrix-wrap">
    <div class="mb-panel-head">
      <h3 class="mb-sec-title">Cross-Mode Box Score</h3>
      <span class="mb-head-meta">Click any mode to inspect</span>
    </div>
    <div class="mb-matrix">
      <div class="mb-mx-head" aria-hidden="true">
        <span>Mode</span>
        <span class="mb-col-r">Played</span>
        <span>Win / Clear %</span>
        <span class="mb-col-r">Best</span>
        <span class="mb-col-r">Avg</span>
        <span>Longest</span>
        <span class="mb-col-r">Highlight</span>
      </div>
      <div class="mb-mx-body">${matrixRows}</div>
    </div>
  </section>`;

  return banner + matrix + historySection(history, "overview", "Recent Match History");
}

function renderCityRow(c, expanded) {
  const tone = rateTone(c.rate);
  const fill = c.faced && c.rate > 0 ? Math.max(4, c.rate) : 0;
  const ink = cityInk(c.city);
  return `<div class="mb-surv-row mb-city-row${expanded ? " is-expanded" : ""}${c.faced ? "" : " is-unfaced"}">
    <span class="mb-city-sky" style="--city-ink:${ink}">${skyline(c.city)}</span>
    <span class="mb-surv-info">
      <span class="mb-surv-top">
        <span class="mb-stop-num">${String(c.city).padStart(2, "0")}</span>
        <strong>${esc(c.name)}</strong>
      </span>
      <span class="mb-bar-track mb-surv-track"><span class="mb-bar-fill mb-city-fill" style="width:${fill}%;--city-ink:${ink}"></span></span>
    </span>
    <span class="mb-surv-stat mb-tone-txt-${tone}">
      <b>${fmtPct(c.rate)}</b>
      <small>${c.faced ? `${c.cleared}/${c.faced}` : "0/0"}</small>
    </span>
  </div>`;
}

function renderHeadlinerRow(b, expanded) {
  const tone = rateTone(b.rate);
  const fill = b.faced && b.rate > 0 ? Math.max(4, b.rate) : 0;
  return `<div class="mb-surv-row mb-boss-row${expanded ? " is-expanded" : ""}${b.faced ? "" : " is-unfaced"}" title="${esc(b.hint)}">
    <span class="mb-boss-badge">${badge(b.id, expanded ? 40 : 36)}</span>
    <span class="mb-surv-info">
      <span class="mb-surv-top">
        <strong>${esc(b.name)}</strong>
      </span>
      ${expanded ? `<small class="mb-boss-hint">${esc(b.hint)}</small>` : ""}
      <span class="mb-bar-track mb-surv-track"><span class="mb-bar-fill mb-tone-${tone}" style="width:${fill}%"></span></span>
    </span>
    <span class="mb-surv-stat mb-tone-txt-${tone}">
      <b>${fmtPct(b.rate)}</b>
      <small>${b.faced ? `${b.cleared}/${b.faced}` : "0/0"}</small>
    </span>
  </div>`;
}

function renderRivalsPanel(tour) {
  const lens = state.tourLens;
  const showCities = lens === "both" || lens === "cities";
  const showHeadliners = lens === "both" || lens === "headliners";
  const expanded = lens !== "both";

  const toggle = `<div class="mb-lens-toggle" role="group" aria-label="Survival view">${[
    ["both", "Both"],
    ["cities", "Cities (8)"],
    ["headliners", "Headliners (8)"],
  ]
    .map(
      ([val, label]) =>
        `<button type="button" class="mb-lens-btn${lens === val ? " is-on" : ""}" data-action="mb-tour-lens" data-lens="${val}" aria-pressed="${lens === val}">${label}</button>`,
    )
    .join("")}</div>`;

  const citiesBlock = showCities
    ? `<div class="mb-surv-group">
        ${lens === "both" ? `<div class="mb-subhead"><span>Cities (1–8)</span><small>Clear</small></div>` : ""}
        <div class="mb-surv-list">${tour.cities.map((c) => renderCityRow(c, expanded)).join("")}</div>
      </div>`
    : "";

  const bossesBlock = showHeadliners
    ? `<div class="mb-surv-group">
        ${lens === "both" ? `<div class="mb-subhead"><span>Headliners (8)</span><small>Clear</small></div>` : ""}
        <div class="mb-surv-list">${tour.headliners.map((b) => renderHeadlinerRow(b, expanded)).join("")}</div>
      </div>`
    : "";

  return `<section class="mb-panel mb-rivals-panel">
    <div class="mb-panel-head mb-rivals-head">
      <h3 class="mb-sec-title">Survival &amp; Rivals</h3>
      ${toggle}
    </div>
    <div class="mb-rivals-body mb-lens-${lens}">
      ${citiesBlock}
      ${bossesBlock}
    </div>
  </section>`;
}

function renderTour(dashboard) {
  const { tour, history } = dashboard;
  if (!tour.played) {
    return emptyModeCard(
      "No tours on the books",
      "Take a band from Seattle to Brooklyn to track city clear rates, headliner splits, record words, and cat win rates.",
      "tour-start",
      "Start a Tour",
      "bolt",
    );
  }

  const ribbon = `<section class="mb-ribbon mb-ribbon-6" aria-label="Tour box-score summary">
    <div class="mb-cell"><span>Tours</span><b>${fmtNum(tour.played)}</b></div>
    <div class="mb-cell${tour.completed ? " is-hot" : ""}"><span>Brooklyn Clears</span><b>${fmtNum(tour.completed)}</b></div>
    <div class="mb-cell"><span>Win Rate</span><b>${fmtPct(tour.winRate)}</b></div>
    <div class="mb-cell"><span>Streak / Best</span><b>${tour.currentStreak} / ${tour.bestStreak}</b></div>
    <div class="mb-cell"><span>Farthest City</span><b class="mb-cell-text">${esc(tour.farthestCityName)}</b></div>
    <div class="mb-cell"><span>Avg Words / Gig</span><b>${tour.avgWordsPerGig}</b></div>
  </section>`;

  const bestWord = tour.bestWord;
  const wordStamp = `<section class="mb-record-stamp" aria-label="Record single word">
    <div class="mb-stamp-top">
      <div>
        <h3 class="mb-stamp-title">Record Single Word</h3>
        <strong class="mb-stamp-word">${esc(bestWord.word || "—")}</strong>
      </div>
      <div class="mb-stamp-pts">
        <b>${bestWord.points ? fmtNum(bestWord.points) : "—"}</b>
        <small>pts</small>
      </div>
    </div>
    <div class="mb-stamp-band">
      <div class="mb-stamp-band-head">
        <span class="mb-stamp-band-label">Band Lineup</span>
        ${bestWord.word ? btn("mb-share-record", icon("share", 15) + "<span>Share record</span>", "mb-stamp-share") : ""}
      </div>
      ${bandLineupHtml(bestWord.band, 30)}
    </div>
  </section>`;

  const gigSub = tour.bestGig.score
    ? `${tour.bestGig.cityName} · ${tour.bestGig.gigName}`
    : "No gig recorded";
  const recStrip = `<div class="mb-rec-strip">
    <div class="mb-rec-cell">
      <span>Highest Tour Total</span>
      <strong>${tour.bestTotal ? fmtNum(tour.bestTotal) : "—"}</strong>
      <small>${tour.gigClearRate !== null ? `${tour.gigsCleared}/${tour.totalGigs} gigs (${tour.gigClearRate}%)` : "Cumulative pts"}</small>
    </div>
    <div class="mb-rec-cell">
      <span>Highest Single Gig</span>
      <strong>${tour.bestGig.score ? fmtNum(tour.bestGig.score) : "—"}</strong>
      <small>${esc(gigSub)}</small>
    </div>
    <div class="mb-rec-cell">
      <span>Longest Word</span>
      <strong class="mb-word-val">${esc(longestLabel(tour.longestWord))}</strong>
      <small>${tour.longestWord.length ? `${tour.longestWord.length} letters` : "—"}</small>
    </div>
  </div>`;

  const mainSplit = `<div class="mb-split-2up mb-tour-split">
    <div class="mb-col-left">
      ${wordStamp}
      ${recStrip}
      ${wordLengthSection(tour.wordLengths, tour.totalWords, "Word-Length Distribution")}
    </div>
    <div class="mb-col-right">
      ${renderRivalsPanel(tour)}
    </div>
  </div>`;

  // Band Front Office (3-column leaderboard)
  const topHired = tour.cats.mostHired.slice(0, 5);
  const maxHires = Math.max(1, ...topHired.map((c) => c.hires));
  const colHired = topHired.length
    ? topHired
        .map(
          (c, i) => `<div class="mb-cat-row">
            <span class="mb-rank">${i + 1}</span>
            ${catPortrait(c.id, 32)}
            <span class="mb-cat-main">
              <strong>${esc(c.name)}</strong>
              <span class="mb-bar-track mb-cat-track"><span class="mb-bar-fill" style="width:${Math.max(8, Math.round((c.hires * 100) / maxHires))}%"></span></span>
            </span>
            <span class="mb-cat-stat"><b>${fmtNum(c.hires)}×</b><small>${qty(c.runs, "run")}</small></span>
          </div>`,
        )
        .join("")
    : `<p class="mb-inline-note">Hire bandmates at the Merch Table to populate roster rankings.</p>`;

  const topWin = tour.cats.bestWinRate.slice(0, 5);
  const colWin = topWin.length
    ? topWin
        .map(
          (c, i) => `<div class="mb-cat-row">
            <span class="mb-rank">${i + 1}</span>
            ${catPortrait(c.id, 32)}
            <span class="mb-cat-main">
              <strong>${esc(c.name)}</strong>
              <span class="mb-bar-track mb-cat-track"><span class="mb-bar-fill mb-tone-${rateTone(c.winRate)}" style="width:${Math.max(c.winRate ? 6 : 0, c.winRate || 0)}%"></span></span>
            </span>
            <span class="mb-cat-stat"><b>${fmtPct(c.winRate)}</b><small>${c.wins}W–${c.runs - c.wins}L</small></span>
          </div>`,
        )
        .join("")
    : `<p class="mb-inline-note">Clear Brooklyn with cats on stage to rank win rates.</p>`;

  const topPairs = tour.cats.bestPairings.slice(0, 5);
  const colPairs = topPairs.length
    ? topPairs
        .map(
          (p) => `<div class="mb-cat-row mb-pair-row">
            <span class="mb-pair-pics">${catPortrait(p.a, 28)}${catPortrait(p.b, 28)}</span>
            <span class="mb-cat-main">
              <strong>${esc(p.names[0])} + ${esc(p.names[1])}</strong>
              <span class="mb-bar-track mb-cat-track"><span class="mb-bar-fill mb-tone-${rateTone(p.winRate)}" style="width:${Math.max(p.winRate ? 6 : 0, p.winRate)}%"></span></span>
            </span>
            <span class="mb-cat-stat"><b>${p.winRate}%</b><small>${p.wins}/${p.runs}</small></span>
          </div>`,
        )
        .join("")
    : `<p class="mb-inline-note">Clear Brooklyn with 2+ cats together to track winning pairings.</p>`;

  const frontOffice = `<section class="mb-panel mb-front-office">
    <div class="mb-panel-head">
      <h3 class="mb-sec-title">Band Front Office</h3>
      <span class="mb-head-meta">${tour.cats.mostHired.length} of 12 cats drafted</span>
    </div>
    <div class="mb-fo-grid">
      <div class="mb-fo-col">
        <h4 class="mb-col-title">Most Hired</h4>
        ${colHired}
      </div>
      <div class="mb-fo-col">
        <h4 class="mb-col-title">Highest Win Rate</h4>
        ${colWin}
      </div>
      <div class="mb-fo-col">
        <h4 class="mb-col-title">Best Pairings</h4>
        ${colPairs}
      </div>
    </div>
  </section>`;

  // Cash Flow & Shakes Strip
  const eco = tour.economy;
  const maxCash = Math.max(1, eco.cashEarned, eco.cashSpent);
  const earnedPct = eco.cashEarned ? Math.max(4, Math.round((eco.cashEarned * 100) / maxCash)) : 0;
  const spentPct = eco.cashSpent ? Math.max(4, Math.round((eco.cashSpent * 100) / maxCash)) : 0;
  const interestShare = eco.cashEarned
    ? `${Math.round((eco.interestEarned * 100) / eco.cashEarned)}% of income`
    : "Banked payouts";

  const economy = `<section class="mb-panel mb-economy-strip">
    <div class="mb-panel-head">
      <h3 class="mb-sec-title">Cash Flow &amp; Shakes</h3>
      <span class="mb-head-meta">Net ${eco.netCash >= 0 ? "+" : "-"}$${fmtNum(Math.abs(eco.netCash))} · $${eco.avgCashPerTour}/tour</span>
    </div>
    <div class="mb-eco-grid">
      <div class="mb-eco-bars">
        <div class="mb-eco-bar-row">
          <span class="mb-eco-label">Cash Earned</span>
          <span class="mb-bar-track mb-eco-track"><span class="mb-bar-fill mb-eco-earned" style="width:${earnedPct}%"></span></span>
          <strong class="mb-eco-val">$${fmtNum(eco.cashEarned)}</strong>
        </div>
        <div class="mb-eco-bar-row">
          <span class="mb-eco-label">Cash Spent</span>
          <span class="mb-bar-track mb-eco-track"><span class="mb-bar-fill mb-eco-spent" style="width:${spentPct}%"></span></span>
          <strong class="mb-eco-val">$${fmtNum(eco.cashSpent)}</strong>
        </div>
      </div>
      <div class="mb-eco-callouts">
        <div class="mb-eco-box">
          <span>Interest Earned</span>
          <strong>$${fmtNum(eco.interestEarned)}</strong>
          <small>${esc(interestShare)}</small>
        </div>
        <div class="mb-eco-box">
          <span>Shakes Used</span>
          <strong>${fmtNum(eco.shakesUsed)}</strong>
          <small>${eco.avgShakesPerTour} avg / tour</small>
        </div>
      </div>
    </div>
  </section>`;

  return (
    ribbon +
    mainSplit +
    frontOffice +
    economy +
    historySection(history, "tour", "Tour Run Ledger")
  );
}

function renderDaily(dashboard) {
  const { daily, history } = dashboard;
  if (!daily.played) {
    return emptyModeCard(
      "No Daily puzzles yet",
      "Same board for everyone every day, plus a 5×5 Big Board on Saturdays. Play today’s puzzle to start your streak.",
      "daily",
      "Open Daily puzzle",
      "calendar",
    );
  }

  const banner = `<section class="mb-banner mb-banner-5" aria-label="Daily puzzle stats">
    <div class="mb-kpi">
      <span class="mb-kpi-label">Puzzles</span>
      <strong class="mb-kpi-val">${fmtNum(daily.played)}</strong>
      <small class="mb-kpi-sub">${daily.currentStreak}d cur · ${daily.bestStreak}d best</small>
    </div>
    <div class="mb-kpi mb-kpi-accent">
      <span class="mb-kpi-label">Completion</span>
      <strong class="mb-kpi-val">${fmtPct(daily.completionRate)}</strong>
      <small class="mb-kpi-sub">${fmtNum(daily.completed)}/${fmtNum(daily.played)} scored</small>
    </div>
    <div class="mb-kpi">
      <span class="mb-kpi-label">Best Score</span>
      <strong class="mb-kpi-val">${fmtNum(daily.bestScore)}</strong>
      <small class="mb-kpi-sub">${daily.bestWord.word ? esc(daily.bestWord.word) + " · " + daily.bestWord.points + " pts" : "Single board"}</small>
    </div>
    <div class="mb-kpi">
      <span class="mb-kpi-label">Avg Score</span>
      <strong class="mb-kpi-val">${daily.avgScore}</strong>
      <small class="mb-kpi-sub">${daily.avgWords} words / day</small>
    </div>
    <div class="mb-kpi mb-kpi-word">
      <span class="mb-kpi-label">Longest Word</span>
      <strong class="mb-kpi-val mb-word-val">${esc(longestLabel(daily.longestWord))}</strong>
      <small class="mb-kpi-sub">${daily.longestWord.length ? `${daily.longestWord.length} letters` : "—"}</small>
    </div>
  </section>`;

  const std = daily.byBoard.standard;
  const big = daily.byBoard.big;
  const peakBest = Math.max(1, std.best, big.best);
  const discPct = daily.hasDiscovery && daily.avgDiscovery > 0 ? Math.min(100, Math.max(2, Math.round(daily.avgDiscovery))) : 0;

  const breakdown = `<section class="mb-panel">
    <div class="mb-panel-head">
      <h3 class="mb-sec-title">4×4 vs Saturday 5×5</h3>
      <span class="mb-head-meta">${fmtNum(daily.totalWords)} total words</span>
    </div>
    <div class="mb-board-compare">
      <div class="mb-board-row">
        <div class="mb-board-top">
          <strong>4×4 Standard</strong>
          <span>${qty(std.played, "board")}</span>
        </div>
        <span class="mb-bar-track"><span class="mb-bar-fill" style="width:${std.best ? Math.max(6, Math.round((std.best * 100) / peakBest)) : 0}%"></span></span>
        <div class="mb-board-nums">
          <span>Best <b>${std.played ? fmtNum(std.best) : "—"}</b></span>
          <span>Avg <b>${std.played ? std.avg : "—"}</b></span>
        </div>
      </div>
      <div class="mb-board-row">
        <div class="mb-board-top">
          <strong>5×5 Saturday Big</strong>
          <span>${qty(big.played, "board")}</span>
        </div>
        <span class="mb-bar-track"><span class="mb-bar-fill mb-bar-violet" style="width:${big.best ? Math.max(6, Math.round((big.best * 100) / peakBest)) : 0}%"></span></span>
        <div class="mb-board-nums">
          <span>Best <b>${big.played ? fmtNum(big.best) : "—"}</b></span>
          <span>Avg <b>${big.played ? big.avg : "—"}</b></span>
        </div>
      </div>
    </div>
    <div class="mb-meter-card">
      <div class="mb-meter-top">
        <span>Avg Board Discovery</span>
        <strong>${daily.hasDiscovery ? `${daily.avgDiscovery}%` : "—"}</strong>
      </div>
      <span class="mb-bar-track"><span class="mb-bar-fill mb-tone-high" style="width:${discPct}%"></span></span>
      <small class="mb-meter-sub">Share of solvable words found per puzzle</small>
    </div>
  </section>`;

  return (
    banner +
    `<div class="mb-split-2up">${breakdown}${wordLengthSection(daily.wordLengths, daily.totalWords, "Word-Length Distribution")}</div>` +
    historySection(history, "daily", "Daily Puzzle Ledger")
  );
}

function renderParty(dashboard) {
  const { party, history } = dashboard;
  if (!party.played) {
    return emptyModeCard(
      "No Multiplayer matches yet",
      "Host a room or join friends with a 4-letter code to track wins, draws, losses, and uncontested word accuracy.",
      "host",
      "Host a room",
      "group",
    );
  }

  const decided = party.wins + party.losses + party.draws;
  const wld = `${party.wins}–${party.losses}–${party.draws}`;
  const banner = `<section class="mb-banner mb-banner-5" aria-label="Multiplayer stats">
    <div class="mb-kpi">
      <span class="mb-kpi-label">Matches</span>
      <strong class="mb-kpi-val">${fmtNum(party.played)}</strong>
      <small class="mb-kpi-sub">${party.avgPlayers} avg players</small>
    </div>
    <div class="mb-kpi mb-kpi-accent">
      <span class="mb-kpi-label">W–L–D</span>
      <strong class="mb-kpi-val">${wld}</strong>
      <small class="mb-kpi-sub">${fmtPct(party.winRate)} win rate</small>
    </div>
    <div class="mb-kpi">
      <span class="mb-kpi-label">Best Match</span>
      <strong class="mb-kpi-val">${fmtNum(party.bestMatchTotal)}</strong>
      <small class="mb-kpi-sub">Best round ${fmtNum(party.bestRound ?? party.bestScore)}</small>
    </div>
    <div class="mb-kpi">
      <span class="mb-kpi-label">Avg Score</span>
      <strong class="mb-kpi-val">${party.avgScore}</strong>
      <small class="mb-kpi-sub">${party.avgWords} words / match</small>
    </div>
    <div class="mb-kpi mb-kpi-word">
      <span class="mb-kpi-label">Longest Word</span>
      <strong class="mb-kpi-val mb-word-val">${esc(longestLabel(party.longestWord))}</strong>
      <small class="mb-kpi-sub">${party.longestWord.length ? `${party.longestWord.length} letters` : "—"}</small>
    </div>
  </section>`;

  const wldBar = decided
    ? [
        party.wins ? `<span class="mb-wld-w" style="flex:${party.wins} 0 0" title="Wins: ${party.wins}"></span>` : "",
        party.draws ? `<span class="mb-wld-d" style="flex:${party.draws} 0 0" title="Draws: ${party.draws}"></span>` : "",
        party.losses ? `<span class="mb-wld-l" style="flex:${party.losses} 0 0" title="Losses: ${party.losses}"></span>` : "",
      ].join("")
    : `<span class="mb-len-seg mb-seg-empty"></span>`;

  const uncontestedVal = party.uncontestedRate;
  const uncontestedBar = uncontestedVal !== null && uncontestedVal > 0 ? Math.max(4, uncontestedVal) : 0;

  const breakdown = `<section class="mb-panel">
    <div class="mb-panel-head">
      <h3 class="mb-sec-title">Outcome &amp; Accuracy</h3>
      <span class="mb-head-meta">${fmtNum(party.totalWords)} total words</span>
    </div>
    <div class="mb-wld-block">
      <div class="mb-wld-bar" role="img" aria-label="Wins ${party.wins}, Draws ${party.draws}, Losses ${party.losses}">${wldBar}</div>
      <div class="mb-wld-legend">
        <span><i class="mb-dot mb-wld-w" aria-hidden="true"></i>Wins <b>${party.wins}</b></span>
        <span><i class="mb-dot mb-wld-d" aria-hidden="true"></i>Draws <b>${party.draws}</b></span>
        <span><i class="mb-dot mb-wld-l" aria-hidden="true"></i>Losses <b>${party.losses}</b></span>
      </div>
    </div>
    <div class="mb-meter-card">
      <div class="mb-meter-top">
        <span>Uncontested Accuracy</span>
        <strong>${fmtPct(uncontestedVal)}</strong>
      </div>
      <span class="mb-bar-track"><span class="mb-bar-fill mb-tone-${rateTone(uncontestedVal)}" style="width:${uncontestedBar}%"></span></span>
      <small class="mb-meter-sub">${uncontestedVal !== null ? "Share of your words nobody else in the room found" : "Tracks automatically on newly finished matches"}</small>
    </div>
    <div class="mb-mini-stats">
      <div><span>Best Round</span><b>${fmtNum(party.bestRound ?? party.bestScore)} pts</b></div>
      <div><span>Board Discovery</span><b>${party.hasDiscovery ? `${party.avgDiscovery}%` : "—"}</b></div>
    </div>
  </section>`;

  return (
    banner +
    `<div class="mb-split-2up">${breakdown}${wordLengthSection(party.wordLengths, party.totalWords, "Word-Length Distribution")}</div>` +
    historySection(history, "party", "Multiplayer Match Ledger")
  );
}

function renderSolo(dashboard) {
  const { solo, history } = dashboard;
  if (!solo.played) {
    return emptyModeCard(
      "No Solo rounds yet",
      "Practice against the clock on any board size to track your discovery rate, best score, and favorite grid.",
      "classic",
      "Start Solo practice",
      "solo",
    );
  }

  const banner = `<section class="mb-banner mb-banner-5" aria-label="Solo practice stats">
    <div class="mb-kpi">
      <span class="mb-kpi-label">Rounds</span>
      <strong class="mb-kpi-val">${fmtNum(solo.played)}</strong>
      <small class="mb-kpi-sub">${fmtNum(solo.totalWords)} total words</small>
    </div>
    <div class="mb-kpi mb-kpi-accent">
      <span class="mb-kpi-label">Discovery</span>
      <strong class="mb-kpi-val">${solo.hasDiscovery ? `${solo.avgDiscovery}%` : "—"}</strong>
      <small class="mb-kpi-sub">Board coverage</small>
    </div>
    <div class="mb-kpi">
      <span class="mb-kpi-label">Best Score</span>
      <strong class="mb-kpi-val">${fmtNum(solo.bestScore)}</strong>
      <small class="mb-kpi-sub">${solo.bestWord.word ? esc(solo.bestWord.word) + " · " + solo.bestWord.points + " pts" : "Single round"}</small>
    </div>
    <div class="mb-kpi">
      <span class="mb-kpi-label">Avg Score</span>
      <strong class="mb-kpi-val">${solo.avgScore}</strong>
      <small class="mb-kpi-sub">${solo.avgWords} words / rd</small>
    </div>
    <div class="mb-kpi mb-kpi-word">
      <span class="mb-kpi-label">Longest Word</span>
      <strong class="mb-kpi-val mb-word-val">${esc(longestLabel(solo.longestWord))}</strong>
      <small class="mb-kpi-sub">${solo.longestWord.length ? `${solo.longestWord.length} letters` : "—"}</small>
    </div>
  </section>`;

  const discPct = solo.hasDiscovery && solo.avgDiscovery > 0 ? Math.min(100, Math.max(2, Math.round(solo.avgDiscovery))) : 0;
  const breakdown = `<section class="mb-panel">
    <div class="mb-panel-head">
      <h3 class="mb-sec-title">Solo Performance</h3>
      <span class="mb-head-meta">Favorite grid ${esc(solo.favoriteSize)}</span>
    </div>
    <div class="mb-meter-card">
      <div class="mb-meter-top">
        <span>Avg Board Discovery</span>
        <strong>${solo.hasDiscovery ? `${solo.avgDiscovery}%` : "—"}</strong>
      </div>
      <span class="mb-bar-track"><span class="mb-bar-fill mb-tone-high" style="width:${discPct}%"></span></span>
      <small class="mb-meter-sub">Average percentage of all legal words cleared on a board</small>
    </div>
    <div class="mb-mini-stats mb-mini-stats-3">
      <div><span>Favorite Size</span><b>${esc(solo.favoriteSize)}</b></div>
      <div><span>Avg Words / Rd</span><b>${solo.avgWords}</b></div>
      <div><span>${solo.bestWord.word && solo.bestWord.word === solo.longestWord.word ? "Top Word Score" : "Best Word"}</span><b class="mb-word-val">${solo.bestWord.word && solo.bestWord.word === solo.longestWord.word ? `${fmtNum(solo.bestWord.points)} pts` : esc(solo.bestWord.word || "—")}</b></div>
    </div>
  </section>`;

  return (
    banner +
    `<div class="mb-split-2up">${breakdown}${wordLengthSection(solo.wordLengths, solo.totalWords, "Word-Length Distribution")}</div>` +
    historySection(history, "solo", "Solo Round Ledger")
  );
}

function renderActiveTab(dashboard) {
  if (state.tab === "tour") return renderTour(dashboard);
  if (state.tab === "daily") return renderDaily(dashboard);
  if (state.tab === "party") return renderParty(dashboard);
  if (state.tab === "solo") return renderSolo(dashboard);
  return renderOverview(dashboard);
}

function renderBody() {
  const { who, requests, active, saved, dashboard } = state.ctx;
  const shareable = tabCount(state.tab, dashboard) > 0;
  return (
    `<div class="mb-top">` +
    profileBar(who, requests, saved, shareable) +
    modeSwitcher(dashboard) +
    resumeStrip(active, dashboard.tour.activeTour) +
    `</div>` +
    `<div class="mb-panel-body" role="tabpanel">${renderActiveTab(dashboard)}</div>`
  );
}

function patchRoot(focusSelector = null) {
  const root = $(".mb-root", modal);
  if (!root || !state.ctx) return;
  root.innerHTML = renderBody();
  if (focusSelector) {
    $(focusSelector, root)?.focus({ preventScroll: true });
  }
}

function patchHistoryListOnly() {
  const root = $(".mb-root", modal);
  if (!root || !state.ctx) return;
  const { history } = state.ctx.dashboard;
  const tab = state.tab;
  const baseRuns = tab === "overview" ? history : history.filter((r) => r.kind === tab);
  const filtered = filterHistory(history, effectiveFilter(tab));

  const list = $(".mb-history-list", root);
  if (list) list.innerHTML = historyListHtml(filtered, baseRuns.length);

  const countEl = $(".mb-history-count", root);
  if (countEl) countEl.textContent = historyCountText(filtered.length, baseRuns.length);

  const clearWrap = $(".mb-clear-wrap", root);
  if (clearWrap) clearWrap.innerHTML = clearButtonHtml(tab);
}

function patchHistorySection(focusSelector = null) {
  const root = $(".mb-root", modal);
  if (!root || !state.ctx) return;
  const sec = $(".mb-history-section", root);
  if (!sec) return patchRoot(focusSelector);
  const heading = $(".mb-sec-title", sec)?.textContent || "Recent Match History";
  sec.outerHTML = historySection(state.ctx.dashboard.history, state.tab, heading);
  if (focusSelector) {
    $(focusSelector, root)?.focus({ preventScroll: true });
  }
}

function wireRootEvents(root) {
  root.addEventListener("input", (e) => {
    const field = e.target.closest("[data-mb-search]");
    if (!field) return;
    state.filters.query = field.value;
    state.limit = DEFAULT_LIMIT;
    patchHistoryListOnly();
  });

  root.addEventListener("keydown", (e) => {
    const tabBtn = e.target.closest('[role="tab"][data-action="mb-tab"]');
    if (!tabBtn) return;
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") {
      return;
    }
    e.preventDefault();
    const idx = TABS.findIndex((t) => t.key === tabBtn.dataset.tab);
    if (idx < 0) return;
    const nextIdx =
      e.key === "ArrowRight"
        ? (idx + 1) % TABS.length
        : e.key === "ArrowLeft"
          ? (idx - 1 + TABS.length) % TABS.length
          : e.key === "Home"
            ? 0
            : TABS.length - 1;
    const nextTab = TABS[nextIdx].key;
    state.tab = nextTab;
    resetFilters();
    patchRoot(`[data-action="mb-tab"][data-tab="${nextTab}"]`);
  });
}

export function renderMoneyball(ctx) {
  state.ctx = ctx;
  state.tab = "overview";
  state.tourLens = "both";
  resetFilters();
  playerPanel("games", `<div class="mb-root mb-press">${renderBody()}</div>`);
  const root = $(".mb-root", modal);
  if (root) wireRootEvents(root);
}

function confirmShareButton(button, label) {
  if (!button || !button.isConnected) return;
  const original = button.dataset.origHtml || button.innerHTML;
  button.dataset.origHtml = original;
  button.innerHTML = icon("check", 16) + `<span>${esc(label)}</span>`;
  button.classList.add("is-copied");
  clearTimeout(button._copyTimer);
  button._copyTimer = setTimeout(() => {
    if (!button.isConnected) return;
    button.innerHTML = original;
    button.classList.remove("is-copied");
  }, 2200);
}

async function shareStats(button, recordOnly = false) {
  const { dashboard, who } = state.ctx;
  const payload = formatMoneyballShare(state.tab, dashboard, who, {
    origin: location.origin,
    recordOnly,
  });
  const isLinuxDesktopNative =
    typeof navigator.share === "function" &&
    /Linux/i.test(navigator.userAgent) &&
    !/Android/i.test(navigator.userAgent) &&
    /\[native code\]/.test(Function.prototype.toString.call(navigator.share));
  const native =
    typeof navigator.share === "function" &&
    !isLinuxDesktopNative &&
    (!navigator.canShare || navigator.canShare({ title: payload.title, text: payload.text }));
  if (native) {
    try {
      await navigator.share({ title: payload.title, text: payload.text });
      cue("success");
      confirmShareButton(button, "Shared");
      toast(recordOnly ? "Record shared" : "Stats shared");
      return;
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
  }
  const copied = await copy(payload.text, recordOnly ? "Record copied" : "Stats copied");
  if (copied) {
    cue("success");
    confirmShareButton(button, "Copied");
  }
}

export function moneyballAction(id, button) {
  if (!state.ctx) return;
  const root = $(".mb-root", modal);
  if (!root) return;

  if (id === "mb-share" || id === "mb-share-record") {
    return shareStats(button, id === "mb-share-record");
  }

  if (id === "mb-tab") {
    const nextTab = button.dataset.tab;
    if (!nextTab || !TABS.some((t) => t.key === nextTab)) return;
    const fromMatrix = button.classList.contains("mb-mx-row");
    state.tab = nextTab;
    resetFilters();
    patchRoot(`[data-action="mb-tab"][data-tab="${nextTab}"]`);
    if (fromMatrix) modal.scrollTop = 0;
    return;
  }

  if (id === "mb-tour-lens") {
    const nextLens = button.dataset.lens;
    if (!["both", "cities", "headliners"].includes(nextLens)) return;
    state.tourLens = nextLens;
    const panel = $(".mb-rivals-panel", root);
    if (panel) {
      panel.outerHTML = renderRivalsPanel(state.ctx.dashboard.tour);
      $(`[data-action="mb-tour-lens"][data-lens="${nextLens}"]`, root)?.focus({
        preventScroll: true,
      });
    } else {
      patchRoot(`[data-action="mb-tour-lens"][data-lens="${nextLens}"]`);
    }
    return;
  }

  if (id === "mb-filter-mode") {
    const val = button.dataset.value || "all";
    state.filters.mode = val;
    state.limit = DEFAULT_LIMIT;
    patchHistorySection(`[data-action="mb-filter-mode"][data-value="${val}"]`);
    return;
  }

  if (id === "mb-filter-outcome") {
    const val = button.dataset.value || "all";
    state.filters.outcome = val;
    state.limit = DEFAULT_LIMIT;
    patchHistorySection(`[data-action="mb-filter-outcome"][data-value="${val}"]`);
    return;
  }

  if (id === "mb-filter-size") {
    const val = button.dataset.value || "all";
    state.filters.size = val;
    state.limit = DEFAULT_LIMIT;
    patchHistorySection(`[data-action="mb-filter-size"][data-value="${val}"]`);
    return;
  }

  if (id === "mb-clear-filters") {
    resetFilters();
    patchHistorySection("[data-mb-search]");
    return;
  }

  if (id === "mb-more") {
    state.limit += PAGE_STEP;
    patchHistoryListOnly();
  }
}
