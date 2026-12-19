import { $, btn, esc, icon, modal, playerPanel } from "./ui.js";
import { filterHistory } from "./stats.js";
import { cityInk, skyline } from "./tour-cities.js";
import { badge } from "./tour-badges.js";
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

const TABS = [
  { key: "overview", label: "Overview", icon: "grid" },
  { key: "tour", label: "Tour", icon: "bolt" },
  { key: "daily", label: "Puzzles", icon: "calendar" },
  { key: "party", label: "Multiplayer", icon: "group" },
  { key: "solo", label: "Solo", icon: "solo" },
];

const MODE_FILTERS = [
  { value: "all", label: "All" },
  { value: "tour", label: "Tour" },
  { value: "daily", label: "Puzzles" },
  { value: "party", label: "Multiplayer" },
  { value: "solo", label: "Solo" },
];

const OUTCOME_FILTERS = [
  { value: "all", label: "Any result" },
  { value: "win", label: "Wins" },
  { value: "loss", label: "Losses" },
  { value: "draw", label: "Draws" },
];

const SIZE_FILTERS = [
  { value: "all", label: "Any grid" },
  { value: "4", label: "4×4" },
  { value: "5", label: "5×5" },
  { value: "6", label: "6×6" },
];

const CAT_SORTS = [
  { key: "hired", label: "Most Hired" },
  { key: "winrate", label: "Highest Win %" },
  { key: "pairings", label: "Top Pairings" },
];

const PAGE_STEP = 25;

const state = {
  ctx: null,
  tab: "overview",
  catSort: "hired",
  filterMode: "all",
  filterOutcome: "all",
  filterSize: "all",
  query: "",
  showLimit: PAGE_STEP,
};

function tabCount(dashboard, key) {
  if (key === "overview") return dashboard.overview.totalGames;
  if (key === "tour") return dashboard.tour.played;
  if (key === "daily") return dashboard.daily.played;
  if (key === "party") return dashboard.party.played;
  return dashboard.solo.played;
}

function bestStreakLabel(overview) {
  const daily = overview.bestDailyStreak || 0;
  const tour = overview.bestTourStreak || 0;
  if (daily === 0 && tour === 0) return "0";
  if (daily >= tour) return `${daily}d`;
  return `${tour}W`;
}

function bestStreakTitle(overview) {
  return `Best Daily streak: ${overview.bestDailyStreak || 0} days · Best Tour win streak: ${overview.bestTourStreak || 0}`;
}

function renderRail() {
  const { who, requests, saved, dashboard } = state.ctx;
  const { overview, tour } = dashboard;
  const navHtml = TABS.map((t) => {
    const active = state.tab === t.key;
    const count = tabCount(dashboard, t.key);
    return `<button type="button" data-action="mb-tab" data-tab="${t.key}" class="mb-nav-btn${active ? " is-active" : ""}" role="tab" aria-selected="${active}" tabindex="${active ? "0" : "-1"}">
      <span class="mb-nav-cut" aria-hidden="true"></span>
      ${icon(t.icon, 17)}
      <span class="mb-nav-label">${t.label}</span>
      <span class="mb-nav-count">${fmtCompact(count)}</span>
    </button>`;
  }).join("");

  return `<aside class="mb-rail" aria-label="Dossier navigation">
    <div class="mb-rail-profile">${profileBar(who, requests, saved)}</div>
    <nav class="mb-nav" role="tablist" aria-label="Game modes">${navHtml}</nav>
    <section class="mb-pulse-card" aria-label="Career pulse">
      <div class="mb-pulse-grid">
        <div class="mb-pulse-cell">
          <b>${fmtCompact(overview.totalGames)}</b>
          <span>Games</span>
        </div>
        <div class="mb-pulse-cell">
          <b>${fmtCompact(overview.totalWords)}</b>
          <span>Words</span>
        </div>
        <div class="mb-pulse-cell">
          <b>${fmtPct(overview.winRate)}</b>
          <span>Win rate</span>
        </div>
        <div class="mb-pulse-cell" title="${esc(bestStreakTitle(overview))}">
          <b>${bestStreakLabel(overview)}</b>
          <span>Best streak</span>
        </div>
      </div>
    </section>
    <div class="mb-rail-foot">
      ${btn("daily", icon("calendar", 16) + "<span>Today’s puzzle</span>" + icon("arrow", 15), "mb-quick-btn mb-quick-daily")}
      ${btn(
        "tour-start",
        icon("bolt", 16) + `<span>${tour.activeTour ? "Resume Tour" : "Start Tour"}</span>` + icon("arrow", 15),
        "mb-quick-btn mb-quick-tour",
      )}
    </div>
  </aside>`;
}

function kpiTape(items) {
  return `<div class="mb-kpi-tape" style="--cols:${items.length}">${items
    .map(
      (item) => `<div class="mb-kpi-cell">
        <span class="mb-kpi-label">${esc(item.label)}</span>
        <strong class="mb-kpi-val">${esc(item.value)}</strong>
        ${item.sub ? `<small class="mb-kpi-sub">${esc(item.sub)}</small>` : ""}
      </div>`,
    )
    .join("")}</div>`;
}

function renderEqualizer(buckets, heading = "Word lengths", totalWords = null) {
  const sum = buckets.reduce((acc, b) => acc + b.count, 0);
  const meta =
    totalWords !== null && totalWords > 0
      ? `${fmtNum(totalWords)} words`
      : sum > 0
        ? `${fmtNum(sum)} tracked`
        : "No lengths yet";
  if (sum === 0) {
    return `<section class="mb-card mb-equalizer-card">
      <div class="mb-subhead"><h4>${esc(heading)}</h4><span class="mb-inline-meta">${esc(meta)}</span></div>
      <p class="mb-empty-note">Word-length distribution populates on newly finished games.</p>
    </section>`;
  }
  const cols = buckets
    .map((b) => {
      const fillHeight = b.count > 0 ? Math.max(8, b.bar) : 0;
      return `<div class="mb-eq-col" title="${b.label} letters: ${fmtNum(b.count)} (${b.pct}%)">
        <span class="mb-eq-num">${fmtCompact(b.count)}</span>
        <div class="mb-eq-track">
          <div class="mb-eq-bar" style="height:${fillHeight}%"></div>
        </div>
        <span class="mb-eq-len">${esc(b.label)}</span>
        <small class="mb-eq-pct">${b.pct}%</small>
      </div>`;
    })
    .join("");
  return `<section class="mb-card mb-equalizer-card">
    <div class="mb-subhead"><h4>${esc(heading)}</h4><span class="mb-inline-meta">${esc(meta)}</span></div>
    <div class="mb-eq-grid" role="img" aria-label="${esc(
      buckets.map((b) => `${b.label} letters: ${b.count}`).join(", "),
    )}">${cols}</div>
  </section>`;
}

function renderModeCards(dashboard) {
  const { tour, daily, party, solo, overview } = dashboard;
  const partyDecided = party.wins + party.losses + party.draws;
  const winW = partyDecided ? (party.wins * 100) / partyDecided : 0;
  const drawW = partyDecided ? (party.draws * 100) / partyDecided : 0;
  const lossW = partyDecided ? (party.losses * 100) / partyDecided : 0;

  const cards = [
    {
      key: "tour",
      icon: "bolt",
      title: "Tour",
      primary: tour.completed
        ? qty(tour.completed, "clear")
        : tour.farthestCity
          ? tour.farthestCityName
          : "No tours",
      meta: tour.played
        ? `${qty(tour.played, "run")} · Best ${fmtCompact(tour.bestTotal)}`
        : "8 cities · Build your band",
      badge: tour.winRate !== null ? `${tour.winRate}% win` : "",
      extra: tour.bestWord?.word ? `<span class="mb-mode-stamp">${esc(tour.bestWord.word)}</span>` : "",
    },
    {
      key: "daily",
      icon: "calendar",
      title: "Puzzles",
      primary: daily.currentStreak
        ? `${daily.currentStreak}d streak`
        : daily.bestScore
          ? `${fmtNum(daily.bestScore)} best`
          : "No puzzles",
      meta: daily.played
        ? `${qty(daily.played, "board")} · Avg ${daily.avgScore}`
        : "Daily 4×4 · Sat 5×5",
      badge: daily.hasDiscovery ? `${daily.avgDiscovery}% board` : "",
      extra: "",
    },
    {
      key: "party",
      icon: "group",
      title: "Multiplayer",
      primary: partyDecided
        ? `${party.wins}–${party.losses}${party.draws ? "–" + party.draws : ""}`
        : "No matches",
      meta: party.played
        ? `${party.played} ${party.played === 1 ? "match" : "matches"} · ${party.winRate !== null ? party.winRate + "% win" : "Head-to-head"}`
        : "Race friends head-to-head",
      badge: party.uncontestedRate !== null ? `${party.uncontestedRate}% uncontested` : "",
      extra: partyDecided
        ? `<div class="mb-mini-wld" aria-hidden="true"><i class="w" style="width:${winW}%"></i><i class="d" style="width:${drawW}%"></i><i class="l" style="width:${lossW}%"></i></div>`
        : "",
    },
    {
      key: "solo",
      icon: "solo",
      title: "Solo",
      primary: solo.bestScore ? `${fmtNum(solo.bestScore)} best` : "No rounds",
      meta: solo.played
        ? `${qty(solo.played, "round")} · ${solo.favoriteSize} grid`
        : "Timed practice boards",
      badge: solo.hasDiscovery ? `${solo.avgDiscovery}% board` : "",
      extra: "",
    },
  ];

  const longestMeta = overview.longestWord?.word
    ? `<span class="mb-inline-meta">Longest: <b>${esc(overview.longestWord.word)}</b> (${overview.longestWord.length})</span>`
    : "";

  return `<section class="mb-section mb-modes-section">
    <div class="mb-head">
      <h3>Mode scouting</h3>
      ${longestMeta}
    </div>
    <div class="mb-mode-grid">
      ${cards
        .map(
          (c) => `<button type="button" data-action="mb-tab" data-tab="${c.key}" class="mb-mode-card mb-mode-${c.key}">
            <div class="mb-mode-top">
              <span class="mb-mode-name">${icon(c.icon, 16)}<span>${c.title}</span></span>
              ${c.badge ? `<span class="mb-mode-chip">${esc(c.badge)}</span>` : icon("arrow", 15)}
            </div>
            <strong class="mb-mode-stat">${esc(c.primary)}</strong>
            <div class="mb-mode-foot">
              <small>${esc(c.meta)}</small>
              ${c.extra}
            </div>
          </button>`,
        )
        .join("")}
    </div>
  </section>`;
}

function hasActiveFilters() {
  return (
    state.filterMode !== "all" ||
    state.filterOutcome !== "all" ||
    state.filterSize !== "all" ||
    state.query.trim() !== ""
  );
}

function getFilteredHistory() {
  const history = state.ctx?.dashboard?.history || [];
  return filterHistory(history, {
    mode: state.filterMode,
    outcome: state.filterOutcome,
    size: state.filterSize,
    query: state.query,
  });
}

function renderHistoryItemsHtml(filtered, total) {
  if (total === 0) {
    return emptyModeCard(
      "No finished games yet",
      "Play today’s Daily puzzle, start a Tour, or warm up in Solo practice. Every completed run lands in your dossier.",
      "daily",
      "Play today’s puzzle",
      "calendar",
    );
  }
  if (filtered.length === 0) {
    return `<div class="mb-empty mb-empty-filtered">
      <strong>No matches found</strong>
      <p>Try broadening your mode, result, grid size, or search keyword.</p>
      ${btn("mb-filter-clear", icon("rotate", 16) + "Reset filters", "mb-pill-reset")}
    </div>`;
  }
  const visible = filtered.slice(0, state.showLimit);
  const remaining = filtered.length - visible.length;
  return (
    `<div class="mb-rows">${visible.map((g) => matchRow(g)).join("")}</div>` +
    (remaining > 0
      ? btn("mb-more", `Show more (${fmtNum(remaining)} remaining)`, "mb-more-btn")
      : "")
  );
}

function historyCountLabel(filteredCount, totalCount) {
  if (totalCount === 0) return "0 games";
  if (filteredCount === totalCount) return qty(totalCount, "game");
  return `${fmtNum(filteredCount)} of ${fmtNum(totalCount)}`;
}

function renderOverviewHistory(dashboard) {
  const total = dashboard.history.length;
  const filtered = getFilteredHistory();
  const activeFilter = hasActiveFilters();

  const controls =
    total > 0
      ? `<div class="mb-filter-deck">
          <div class="mb-search-row">
            <div class="mb-search-wrap">
              <input
                type="search"
                class="mb-search"
                data-mb-search="1"
                value="${esc(state.query)}"
                placeholder="Search words, cities, tour codes…"
                aria-label="Search match history"
                autocomplete="off"
                spellcheck="false"
              />
              <button
                type="button"
                data-action="mb-search-clear"
                class="mb-search-clear"
                aria-label="Clear search"
                ${state.query ? "" : "hidden"}
              >${icon("close", 15)}</button>
            </div>
            <button
              type="button"
              data-action="mb-filter-clear"
              class="mb-filter-reset"
              ${activeFilter ? "" : "hidden"}
            >${icon("rotate", 14)}<span>Reset</span></button>
          </div>
          <div class="mb-filter-groups">
            <div class="mb-pill-group" role="group" aria-label="Filter by mode">
              ${MODE_FILTERS.map((f) =>
                btn(
                  "mb-filter-mode",
                  esc(f.label),
                  "mb-pill",
                  `data-value="${f.value}" aria-pressed="${state.filterMode === f.value}"`,
                ),
              ).join("")}
            </div>
            <div class="mb-pill-row-split">
              <div class="mb-pill-group" role="group" aria-label="Filter by outcome">
                ${OUTCOME_FILTERS.map((f) =>
                  btn(
                    "mb-filter-outcome",
                    esc(f.label),
                    "mb-pill",
                    `data-value="${f.value}" aria-pressed="${state.filterOutcome === f.value}"`,
                  ),
                ).join("")}
              </div>
              <div class="mb-pill-group" role="group" aria-label="Filter by grid size">
                ${SIZE_FILTERS.map((f) =>
                  btn(
                    "mb-filter-size",
                    esc(f.label),
                    "mb-pill",
                    `data-value="${f.value}" aria-pressed="${state.filterSize === f.value}"`,
                  ),
                ).join("")}
              </div>
            </div>
          </div>
        </div>`
      : "";

  return `<section class="mb-section mb-history-section">
    <div class="mb-head">
      <h3>Match ledger</h3>
      <span class="mb-history-count" aria-live="polite">${esc(historyCountLabel(filtered.length, total))}</span>
    </div>
    ${controls}
    <div class="mb-history-list">${renderHistoryItemsHtml(filtered, total)}</div>
  </section>`;
}

function renderOverviewTab() {
  const { active, dashboard } = state.ctx;
  return (
    resumeStrip(active, dashboard.tour.activeTour) +
    renderModeCards(dashboard) +
    renderOverviewHistory(dashboard)
  );
}

function renderTourHero(tour) {
  const hasWord = Boolean(tour.bestWord?.word);
  const gigSub = tour.bestGig.score
    ? `${tour.bestGig.cityName} · ${tour.bestGig.gigName}`
    : "No gig recorded";
  const longestSub = tour.longestWord.length ? `${tour.longestWord.length} letters` : "—";
  const wordsSub = `${fmtNum(tour.totalWords)} across ${qty(tour.totalGigs, "gig")}`;

  return `<section class="mb-tour-hero" aria-label="Tour record poster">
    <div class="mb-tour-poster-main">
      <span class="mb-poster-tag">Record word</span>
      <div class="mb-poster-word-row">
        <strong class="mb-poster-word">${esc(hasWord ? tour.bestWord.word : "—")}</strong>
        ${hasWord ? `<span class="mb-poster-score">${fmtNum(tour.bestWord.points)} pts</span>` : ""}
      </div>
      <div class="mb-poster-band">
        ${bandLineupHtml(tour.bestWord.band, 32)}
      </div>
    </div>
    <div class="mb-tour-callouts">
      <div class="mb-callout">
        <span>Highest Tour Total</span>
        <strong>${fmtNum(tour.bestTotal)}</strong>
        <small>${tour.completed ? qty(tour.completed, "Brooklyn clear") : `Best stop · ${tour.farthestCityName}`}</small>
      </div>
      <div class="mb-callout">
        <span>Highest Single Gig</span>
        <strong>${tour.bestGig.score ? fmtNum(tour.bestGig.score) : "—"}</strong>
        <small>${esc(gigSub)}</small>
      </div>
      <div class="mb-callout">
        <span>Longest Word</span>
        <strong>${esc(tour.longestWord.word || "—")}</strong>
        <small>${esc(longestSub)}</small>
      </div>
      <div class="mb-callout">
        <span>Avg Words / Gig</span>
        <strong>${tour.avgWordsPerGig}</strong>
        <small>${esc(wordsSub)}</small>
      </div>
    </div>
  </section>`;
}

function renderCityLadder(tour) {
  const cards = tour.cities
    .map((c) => {
      const ink = cityInk(c.city);
      const unvisited = c.faced === 0;
      const pctVal = c.rate ?? 0;
      return `<article class="mb-city-card${unvisited ? " is-unvisited" : ""}" style="--city-ink:${ink}">
        <div class="mb-city-scene">
          ${skyline(c.city)}
          <span class="mb-city-num">${String(c.city).padStart(2, "0")}</span>
        </div>
        <div class="mb-city-body">
          <div class="mb-city-top">
            <strong>${esc(c.name)}</strong>
            <span class="mb-city-rate">${fmtPct(c.rate)}</span>
          </div>
          <div class="mb-meter-track" aria-hidden="true">
            <div class="mb-meter-fill" style="width:${pctVal}%;background:${ink}"></div>
          </div>
          <small class="mb-city-counts">${unvisited ? "Not reached" : `${c.cleared}/${c.faced} cleared`}</small>
        </div>
      </article>`;
    })
    .join("");

  return `<section class="mb-section">
    <div class="mb-head">
      <h3>8-city route</h3>
      <span class="mb-inline-meta">${tour.gigsCleared}/${tour.totalGigs} gigs (${fmtPct(tour.gigClearRate)})</span>
    </div>
    <div class="mb-city-grid">${cards}</div>
  </section>`;
}

function renderHeadlinerWall(tour) {
  const totalFaced = tour.headliners.reduce((s, b) => s + b.faced, 0);
  const totalCleared = tour.headliners.reduce((s, b) => s + b.cleared, 0);
  const cards = tour.headliners
    .map((b) => {
      const unvisited = b.faced === 0;
      const pctVal = b.rate ?? 0;
      return `<article class="mb-boss-card${unvisited ? " is-unvisited" : ""}" title="${esc(b.hint)}">
        <div class="mb-boss-top">
          <span class="mb-boss-emblem">${badge(b.id, 44)}</span>
          <div class="mb-boss-title">
            <strong>${esc(b.name)}</strong>
            <small>${unvisited ? "Not faced" : `${b.cleared}/${b.faced} cleared`}</small>
          </div>
          <span class="mb-boss-rate">${fmtPct(b.rate)}</span>
        </div>
        <div class="mb-meter-track mb-boss-meter" aria-hidden="true">
          <div class="mb-meter-fill" style="width:${pctVal}%"></div>
        </div>
      </article>`;
    })
    .join("");

  return `<section class="mb-section">
    <div class="mb-head">
      <h3>Headliner bounties</h3>
      <span class="mb-inline-meta">${totalFaced ? `${totalCleared}/${totalFaced} cleared` : "Face bosses at Gig 3"}</span>
    </div>
    <div class="mb-boss-grid">${cards}</div>
  </section>`;
}

function renderEconomyLedger(economy) {
  const netSign = economy.netCash >= 0 ? "+" : "−";
  const netText = `Net ${netSign}$${fmtNum(Math.abs(economy.netCash))}`;
  return `<section class="mb-card mb-economy-card">
    <div class="mb-subhead">
      <h4>Economy ledger</h4>
      <span class="mb-inline-meta">${esc(netText)}</span>
    </div>
    <div class="mb-econ-grid">
      <div class="mb-econ-cell">
        <span>Cash Earned</span>
        <strong>$${fmtNum(economy.cashEarned)}</strong>
        <small>$${economy.avgCashPerTour} / tour</small>
      </div>
      <div class="mb-econ-cell">
        <span>Cash Spent</span>
        <strong>$${fmtNum(economy.cashSpent)}</strong>
        <small>Merch & rerolls</small>
      </div>
      <div class="mb-econ-cell">
        <span>Interest Earned</span>
        <strong>$${fmtNum(economy.interestEarned)}</strong>
        <small>Banked payout</small>
      </div>
      <div class="mb-econ-cell">
        <span>Shakes Used</span>
        <strong>${fmtNum(economy.shakesUsed)}</strong>
        <small>${economy.avgShakesPerTour} / tour</small>
      </div>
    </div>
  </section>`;
}

function renderBandList(tour, sortKey) {
  if (sortKey === "pairings") {
    const list = tour.cats.bestPairings || [];
    if (!list.length) {
      return `<p class="mb-empty-note">Clear Brooklyn with 2+ hired bandmates to reveal your strongest cat pairings.</p>`;
    }
    return `<ol class="mb-band-list">${list
      .map((p, idx) => {
        const losses = Math.max(0, p.runs - p.wins);
        return `<li class="mb-band-row mb-band-pair">
          <span class="mb-rank">${idx + 1}</span>
          <span class="mb-pair-portraits">${catPortrait(p.a, 32)}${catPortrait(p.b, 32)}</span>
          <div class="mb-band-info">
            <div class="mb-band-line">
              <strong>${esc(p.names[0])} + ${esc(p.names[1])}</strong>
              <span class="mb-band-stat"><b>${p.winRate}%</b> · ${p.wins}W–${losses}L</span>
            </div>
            <div class="mb-meter-track"><div class="mb-meter-fill" style="width:${p.winRate}%"></div></div>
          </div>
        </li>`;
      })
      .join("")}</ol>`;
  }

  const list = (sortKey === "winrate" ? tour.cats.bestWinRate : tour.cats.mostHired) || [];
  if (!list.length) {
    return `<p class="mb-empty-note">${
      sortKey === "winrate"
        ? "Clear Brooklyn (City 8) with a band lineup to unlock win-rate rankings."
        : "Hire bandmates at the Merch Table to populate your scouting desk."
    }</p>`;
  }
  const peakHires = Math.max(1, ...list.map((c) => c.hires));
  return `<ol class="mb-band-list">${list
    .slice(0, 8)
    .map((c, idx) => {
      const losses = Math.max(0, c.runs - c.wins);
      const barPct = sortKey === "winrate" ? c.winRate ?? 0 : Math.round((c.hires * 100) / peakHires);
      const statRight =
        sortKey === "winrate"
          ? `<b>${fmtPct(c.winRate)}</b> · ${c.wins}W–${losses}L · ${qty(c.hires, "hire")}`
          : `<b>${qty(c.hires, "hire")}</b> · ${c.wins}W–${losses}L · ${fmtPct(c.winRate)}`;
      return `<li class="mb-band-row">
        <span class="mb-rank">${idx + 1}</span>
        ${catPortrait(c.id, 36)}
        <div class="mb-band-info">
          <div class="mb-band-line">
            <strong>${esc(c.name)}</strong>
            <span class="mb-band-stat">${statRight}</span>
          </div>
          <div class="mb-meter-track"><div class="mb-meter-fill" style="width:${barPct}%"></div></div>
        </div>
      </li>`;
    })
    .join("")}</ol>`;
}

function renderBandDesk(tour) {
  return `<section class="mb-section mb-band-section">
    <div class="mb-head mb-head-wrap">
      <h3>Band scouting</h3>
      <div class="mb-seg-group" role="group" aria-label="Sort band scouting">
        ${CAT_SORTS.map((s) =>
          btn(
            "mb-cat-sort",
            esc(s.label),
            "mb-seg-btn",
            `data-sort="${s.key}" aria-pressed="${state.catSort === s.key}"`,
          ),
        ).join("")}
      </div>
    </div>
    <div class="mb-card mb-band-panel">${renderBandList(tour, state.catSort)}</div>
  </section>`;
}

function renderModeHistory(runs, title) {
  if (!runs.length) return "";
  return `<section class="mb-section">
    <div class="mb-head">
      <h3>${esc(title)}</h3>
      <span class="mb-inline-meta">${qty(runs.length, "game")}</span>
    </div>
    <div class="mb-rows">${runs.slice(0, 30).map((g) => matchRow(g)).join("")}</div>
  </section>`;
}

function renderTourTab() {
  const { dashboard } = state.ctx;
  const { tour, history } = dashboard;
  const tourRuns = history.filter((r) => r.kind === "tour");
  const resume = resumeStrip([], tour.activeTour);

  if (tour.played === 0) {
    return (
      resume +
      emptyModeCard(
        "Hit the road",
        "Play Tour mode to unlock your record word poster, 8-city clear rates, headliner bounties, economy ledger, and band scouting.",
        "tour-start",
        tour.activeTour ? "Resume Tour" : "Start a Tour",
        "bolt",
      )
    );
  }

  return (
    resume +
    renderTourHero(tour) +
    kpiTape([
      { label: "Tours", value: fmtNum(tour.played) },
      { label: "Clears", value: fmtNum(tour.completed) },
      { label: "Win rate", value: fmtPct(tour.winRate) },
      { label: "Streak", value: `${tour.currentStreak}`, sub: `Best ${tour.bestStreak}` },
      { label: "Farthest", value: tour.farthestCityName },
    ]) +
    renderCityLadder(tour) +
    renderHeadlinerWall(tour) +
    `<div class="mb-dual-row">
      ${renderEqualizer(tour.wordLengths, "Word lengths", tour.totalWords)}
      ${renderEconomyLedger(tour.economy)}
    </div>` +
    renderBandDesk(tour) +
    renderModeHistory(tourRuns, "Recent tours")
  );
}

function renderDailyTab() {
  const { active, dashboard } = state.ctx;
  const { daily, history } = dashboard;
  const dailyRuns = history.filter((r) => r.kind === "daily");
  const resume = resumeStrip(active, null);

  if (daily.played === 0) {
    return (
      resume +
      emptyModeCard(
        "No Daily puzzles finished",
        "One shared board every day, plus Saturday’s 5×5 Big Board. Finish today’s puzzle to start your streak.",
        "daily",
        "Play today’s puzzle",
        "calendar",
      )
    );
  }

  const std = daily.byBoard.standard;
  const big = daily.byBoard.big;
  const totalBoards = std.played + big.played;
  const stdShare = totalBoards ? Math.round((std.played * 100) / totalBoards) : 100;
  const bigShare = totalBoards ? 100 - stdShare : 0;

  return (
    resume +
    `<div class="mb-head">
      <h3>Daily puzzles</h3>
      <span class="mb-inline-meta">${fmtNum(daily.totalPoints)} lifetime pts</span>
    </div>` +
    kpiTape([
      { label: "Played", value: fmtNum(daily.played), sub: `${fmtPct(daily.completionRate)} complete` },
      { label: "Streak", value: `${daily.currentStreak}d`, sub: `Best ${daily.bestStreak}d` },
      { label: "Best score", value: fmtNum(daily.bestScore), sub: `Avg ${daily.avgScore}` },
      { label: "Discovery", value: daily.hasDiscovery ? `${daily.avgDiscovery}%` : "—", sub: `${daily.avgWords} words/day` },
    ]) +
    `<div class="mb-dual-row">
      <section class="mb-card mb-split-card">
        <div class="mb-subhead">
          <h4>4×4 vs Saturday 5×5</h4>
          <span class="mb-inline-meta">${std.played} · ${big.played}</span>
        </div>
        <div class="mb-board-split">
          <div class="mb-board-plate">
            <span class="mb-plate-title">4×4 Standard</span>
            ${
              std.played
                ? `<strong>${fmtNum(std.best)} <small>best</small></strong>
                   <small>${qty(std.played, "board")} · Avg ${std.avg}</small>`
                : `<strong>—</strong>
                   <small>No boards yet</small>`
            }
          </div>
          <div class="mb-board-plate mb-board-plate-big">
            <span class="mb-plate-title">5×5 Saturday</span>
            ${
              big.played
                ? `<strong>${fmtNum(big.best)} <small>best</small></strong>
                   <small>${qty(big.played, "board")} · Avg ${big.avg}</small>`
                : `<strong>—</strong>
                   <small>No boards yet</small>`
            }
          </div>
        </div>
        <div class="mb-split-bar" aria-hidden="true">
          <i class="std" style="width:${stdShare}%"></i>
          <i class="big" style="width:${bigShare}%"></i>
        </div>
        <div class="mb-word-highlights">
          <div>
            <span>Best word</span>
            <b>${esc(daily.bestWord.word || "—")}</b>
            <small>${daily.bestWord.points ? `${daily.bestWord.points} pts` : "—"}</small>
          </div>
          <div>
            <span>Longest word</span>
            <b>${esc(daily.longestWord.word || "—")}</b>
            <small>${daily.longestWord.length ? `${daily.longestWord.length} letters` : "—"}</small>
          </div>
        </div>
      </section>
      ${renderEqualizer(daily.wordLengths, "Word lengths", daily.totalWords)}
    </div>` +
    renderModeHistory(dailyRuns, "Daily puzzle history")
  );
}

function renderPartyTab() {
  const { dashboard } = state.ctx;
  const { party, history } = dashboard;
  const partyRuns = history.filter((r) => r.kind === "party");

  if (party.played === 0) {
    return emptyModeCard(
      "No multiplayer matches yet",
      "Host a room or join friends to track wins, draws, uncontested word rate, and board discovery.",
      "host",
      "Host a match",
      "group",
    );
  }

  const decided = party.wins + party.draws + party.losses;
  const wPct = decided ? Math.round((party.wins * 100) / decided) : 0;
  const dPct = decided ? Math.round((party.draws * 100) / decided) : 0;
  const lPct = decided ? Math.max(0, 100 - wPct - dPct) : 0;

  return (
    `<div class="mb-head">
      <h3>Multiplayer</h3>
      <span class="mb-inline-meta">Avg ${party.avgPlayers} players / match</span>
    </div>` +
    kpiTape([
      { label: "Matches", value: fmtNum(party.played) },
      { label: "Win rate", value: fmtPct(party.winRate), sub: `${party.wins}W–${party.losses}L–${party.draws}D` },
      { label: "Uncontested", value: fmtPct(party.uncontestedRate), sub: "Unique word rate" },
      { label: "Best match", value: fmtNum(party.bestMatchTotal), sub: `Best round ${fmtNum(party.bestRound ?? party.bestScore)}` },
    ]) +
    `<div class="mb-dual-row">
      <section class="mb-card mb-party-card">
        <div class="mb-subhead">
          <h4>Record & accuracy</h4>
          <span class="mb-inline-meta">${party.wins}W · ${party.draws}D · ${party.losses}L</span>
        </div>
        <div class="mb-wld-bar" role="img" aria-label="${party.wins} wins, ${party.draws} draws, ${party.losses} losses">
          <i class="w" style="width:${wPct}%"></i>
          <i class="d" style="width:${dPct}%"></i>
          <i class="l" style="width:${lPct}%"></i>
        </div>
        <div class="mb-wld-legend">
          <span><i class="dot w"></i>${party.wins} Wins (${wPct}%)</span>
          <span><i class="dot d"></i>${party.draws} Draws (${dPct}%)</span>
          <span><i class="dot l"></i>${party.losses} Losses (${lPct}%)</span>
        </div>
        <div class="mb-acc-rows">
          <div class="mb-acc-row">
            <div class="mb-acc-top"><span>Uncontested words</span><b>${fmtPct(party.uncontestedRate)}</b></div>
            <div class="mb-meter-track"><div class="mb-meter-fill" style="width:${party.uncontestedRate ?? 0}%"></div></div>
          </div>
          <div class="mb-acc-row">
            <div class="mb-acc-top"><span>Board discovery</span><b>${party.hasDiscovery ? `${party.avgDiscovery}%` : "—"}</b></div>
            <div class="mb-meter-track"><div class="mb-meter-fill" style="width:${party.hasDiscovery ? Math.min(100, party.avgDiscovery) : 0}%"></div></div>
          </div>
        </div>
        <div class="mb-word-highlights">
          ${
            party.bestWord.word && party.bestWord.word === party.longestWord.word
              ? `<div>
                  <span>Best & longest word</span>
                  <b>${esc(party.bestWord.word)}</b>
                  <small>${party.bestWord.points ? `${party.bestWord.points} pts · ` : ""}${party.longestWord.length} letters</small>
                </div>`
              : `<div>
                  <span>Best word</span>
                  <b>${esc(party.bestWord.word || "—")}</b>
                  <small>${party.bestWord.points ? `${party.bestWord.points} pts` : "—"}</small>
                </div>
                <div>
                  <span>Longest word</span>
                  <b>${esc(party.longestWord.word || "—")}</b>
                  <small>${party.longestWord.length ? `${party.longestWord.length} letters` : "—"}</small>
                </div>`
          }
        </div>
      </section>
      ${renderEqualizer(party.wordLengths, "Word lengths", party.totalWords)}
    </div>` +
    renderModeHistory(partyRuns, "Multiplayer history")
  );
}

function renderSoloTab() {
  const { dashboard } = state.ctx;
  const { solo, history } = dashboard;
  const soloRuns = history.filter((r) => r.kind === "solo");

  if (solo.played === 0) {
    return emptyModeCard(
      "No solo rounds yet",
      "Practice against the clock on 4×4, 5×5, or 6×6 boards to benchmark your score ceiling and board discovery.",
      "classic",
      "Start solo practice",
      "solo",
    );
  }

  return (
    `<div class="mb-head">
      <h3>Solo practice</h3>
      <span class="mb-inline-meta">Favorite grid · ${esc(solo.favoriteSize)}</span>
    </div>` +
    kpiTape([
      { label: "Rounds", value: fmtNum(solo.played) },
      { label: "Best score", value: fmtNum(solo.bestScore), sub: `Avg ${solo.avgScore}` },
      { label: "Avg words", value: `${solo.avgWords}`, sub: `${fmtNum(solo.totalWords)} total` },
      { label: "Discovery", value: solo.hasDiscovery ? `${solo.avgDiscovery}%` : "—", sub: `Grid ${solo.favoriteSize}` },
    ]) +
    `<div class="mb-dual-row">
      <section class="mb-card mb-solo-card">
        <div class="mb-subhead">
          <h4>Practice highlights</h4>
          <span class="mb-inline-meta">${qty(solo.totalWords, "word")}</span>
        </div>
        <div class="mb-word-highlights mb-word-highlights-lg">
          ${
            solo.bestWord.word && solo.bestWord.word === solo.longestWord.word
              ? `<div>
                  <span>Best & longest word</span>
                  <b>${esc(solo.bestWord.word)}</b>
                  <small>${solo.bestWord.points ? `${solo.bestWord.points} pts · ` : ""}${solo.longestWord.length} letters</small>
                </div>`
              : `<div>
                  <span>Longest word</span>
                  <b>${esc(solo.longestWord.word || "—")}</b>
                  <small>${solo.longestWord.length ? `${solo.longestWord.length} letters` : "—"}</small>
                </div>
                <div>
                  <span>Best word</span>
                  <b>${esc(solo.bestWord.word || "—")}</b>
                  <small>${solo.bestWord.points ? `${solo.bestWord.points} pts` : "—"}</small>
                </div>`
          }
        </div>
        <div class="mb-acc-rows">
          <div class="mb-acc-row">
            <div class="mb-acc-top"><span>Average board discovery</span><b>${solo.hasDiscovery ? `${solo.avgDiscovery}%` : "—"}</b></div>
            <div class="mb-meter-track"><div class="mb-meter-fill" style="width:${solo.hasDiscovery ? Math.min(100, solo.avgDiscovery) : 0}%"></div></div>
          </div>
        </div>
      </section>
      ${renderEqualizer(solo.wordLengths, "Word lengths", solo.totalWords)}
    </div>` +
    renderModeHistory(soloRuns, "Solo practice history")
  );
}

function renderStage() {
  if (state.tab === "tour") return renderTourTab();
  if (state.tab === "daily") return renderDailyTab();
  if (state.tab === "party") return renderPartyTab();
  if (state.tab === "solo") return renderSoloTab();
  return renderOverviewTab();
}

function renderDossier() {
  return `${renderRail()}<div class="mb-stage" role="tabpanel">${renderStage()}</div>`;
}

function refreshHistoryOnly(root) {
  const list = $(".mb-history-list", root);
  if (!list || !state.ctx) return;
  const total = state.ctx.dashboard.history.length;
  const filtered = getFilteredHistory();
  list.innerHTML = renderHistoryItemsHtml(filtered, total);

  const counter = $(".mb-history-count", root);
  if (counter) counter.textContent = historyCountLabel(filtered.length, total);

  const clearSearch = $('[data-action="mb-search-clear"]', root);
  if (clearSearch) clearSearch.hidden = !state.query;

  const resetBtn = $(".mb-filter-reset", root);
  if (resetBtn) resetBtn.hidden = !hasActiveFilters();
}

function syncFilterPills(root) {
  for (const el of root.querySelectorAll('[data-action="mb-filter-mode"]')) {
    el.setAttribute("aria-pressed", String(el.dataset.value === state.filterMode));
  }
  for (const el of root.querySelectorAll('[data-action="mb-filter-outcome"]')) {
    el.setAttribute("aria-pressed", String(el.dataset.value === state.filterOutcome));
  }
  for (const el of root.querySelectorAll('[data-action="mb-filter-size"]')) {
    el.setAttribute("aria-pressed", String(el.dataset.value === state.filterSize));
  }
}

function wireRootEvents(root) {
  root.addEventListener("input", (e) => {
    const input = e.target.closest("[data-mb-search]");
    if (!input) return;
    state.query = input.value;
    state.showLimit = PAGE_STEP;
    refreshHistoryOnly(root);
  });

  root.addEventListener("keydown", (e) => {
    const tabBtn = e.target.closest(".mb-nav-btn");
    if (!tabBtn) return;
    const keys = ["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const tabs = [...root.querySelectorAll(".mb-nav-btn")];
    const cur = tabs.indexOf(tabBtn);
    let nextIdx = cur;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") nextIdx = (cur + 1) % tabs.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") nextIdx = (cur - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;
    const target = tabs[nextIdx];
    if (target) {
      moneyballAction("mb-tab", target);
      target.focus({ preventScroll: true });
    }
  });
}

export function renderMoneyball(ctx) {
  state.ctx = ctx;
  state.tab = "overview";
  state.catSort = "hired";
  state.filterMode = "all";
  state.filterOutcome = "all";
  state.filterSize = "all";
  state.query = "";
  state.showLimit = PAGE_STEP;

  playerPanel("games", `<div class="mb-root mb-dossier" data-tab="overview">${renderDossier()}</div>`);
  const root = $(".mb-root", modal);
  if (root) wireRootEvents(root);
}

export function moneyballAction(id, button) {
  const root = $(".mb-root", modal);
  if (!root || !state.ctx) return;

  if (id === "mb-tab") {
    const nextTab = button?.dataset.tab;
    if (!nextTab || !TABS.some((t) => t.key === nextTab)) return;
    const fromStage = Boolean(button.closest(".mb-stage"));
    state.tab = nextTab;
    root.dataset.tab = nextTab;

    for (const navBtn of root.querySelectorAll(".mb-nav-btn")) {
      const active = navBtn.dataset.tab === nextTab;
      navBtn.classList.toggle("is-active", active);
      navBtn.setAttribute("aria-selected", String(active));
      navBtn.tabIndex = active ? 0 : -1;
    }

    const stage = $(".mb-stage", root);
    if (stage) stage.innerHTML = renderStage();

    if (fromStage) {
      const targetTab = $(`.mb-nav-btn[data-tab="${nextTab}"]`, root);
      targetTab?.focus({ preventScroll: true });
    }
    if (modal.scrollTop > 40) modal.scrollTop = 0;
    return;
  }

  if (id === "mb-cat-sort") {
    const nextSort = button?.dataset.sort;
    if (!nextSort || !CAT_SORTS.some((s) => s.key === nextSort)) return;
    state.catSort = nextSort;
    for (const seg of root.querySelectorAll('[data-action="mb-cat-sort"]')) {
      seg.setAttribute("aria-pressed", String(seg.dataset.sort === nextSort));
    }
    const panel = $(".mb-band-panel", root);
    if (panel) panel.innerHTML = renderBandList(state.ctx.dashboard.tour, nextSort);
    return;
  }

  if (id === "mb-filter-mode") {
    state.filterMode = button?.dataset.value || "all";
    state.showLimit = PAGE_STEP;
    syncFilterPills(root);
    refreshHistoryOnly(root);
    return;
  }

  if (id === "mb-filter-outcome") {
    state.filterOutcome = button?.dataset.value || "all";
    state.showLimit = PAGE_STEP;
    syncFilterPills(root);
    refreshHistoryOnly(root);
    return;
  }

  if (id === "mb-filter-size") {
    state.filterSize = button?.dataset.value || "all";
    state.showLimit = PAGE_STEP;
    syncFilterPills(root);
    refreshHistoryOnly(root);
    return;
  }

  if (id === "mb-search-clear") {
    state.query = "";
    state.showLimit = PAGE_STEP;
    const input = $("[data-mb-search]", root);
    if (input) {
      input.value = "";
      input.focus({ preventScroll: true });
    }
    refreshHistoryOnly(root);
    return;
  }

  if (id === "mb-filter-clear") {
    state.filterMode = "all";
    state.filterOutcome = "all";
    state.filterSize = "all";
    state.query = "";
    state.showLimit = PAGE_STEP;
    const input = $("[data-mb-search]", root);
    if (input) input.value = "";
    syncFilterPills(root);
    refreshHistoryOnly(root);
    const allPill = $('[data-action="mb-filter-mode"][data-value="all"]', root);
    allPill?.focus({ preventScroll: true });
    return;
  }

  if (id === "mb-more") {
    state.showLimit += PAGE_STEP;
    refreshHistoryOnly(root);
  }
}
