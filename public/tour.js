import { $, btn, ib, icon, modal, popup, get, save, toast, esc, reduce } from "./ui.js";
import { art } from "./tour-art.js";
import { skyline, cityInk } from "./tour-cities.js";
import { badge } from "./tour-badges.js";
import { BAND_SPRITE, portrait, card, feature, cutCard, packChoice } from "./tour-cards.js";
import { tourCode, parseCode, tourTicketPath } from "./tour-code.js";
import { wireBand } from "./tour-band.js";
import { wireBoard } from "./board.js";
import { cue, stopPulse, setComboHeat } from "./feel.js";
import { enqueue, request } from "./account.js";
import { copy } from "./scorecard.js";
import { riff } from "./tour-music.js";
import {
  classifyStepImpact,
  classifyWordLanding,
  classifyActionImpact,
  triggerImpactFrame,
  spawnStepPopup,
} from "./juice.js";
import {
  cities,
  gigs,
  bands,
  bosses,
  headliner,
  tier,
  estimateTier,
  cutouts,
  finishes,
  run,
  newSeed,
  target,
  hecklerWords,
  letters,
  preview,
  play,
  shake,
  use,
  discard,
  buy,
  reroll,
  sell,
  move,
  next,
  finalizeTourStats,
} from "./tour-engine.js";

const main = $("main"),
  header = $("header");
const num = (n) => n.toLocaleString("en-US");
const place = (s) => cities[s.city - 1] || "Encore " + (s.city - 8);
const city = (s) => "City " + s.city;
const actionBtn = (a, label, cls = "", value = "", disabled = false) =>
  btn("tour-" + a, label, cls, `data-value="${value}" ${disabled ? "disabled" : ""}`);
const codeButton = (s) =>
  actionBtn("copy", icon("copy", 16) + tourCode(s), "btn secondary tour-copy", tourCode(s));
const format = (s) => `${s.size}×${s.size}${s.remix ? " · Remix" : ""}`;
const posterAlt = (c) =>
  `Frantic Tour · ${c.seed || tourCode(c)} · City ${c.city} · ${num(c.points ?? c.total ?? 0)} points · ${c.count || 0} words · Best word ${num(c.best || 0)}`;
const verifiedPosterImg = (id, card) =>
  `<img class="tour-poster" src="${tourTicketPath(id)}.png" width="1200" height="630" alt="${esc(posterAlt(card))}">`;
const ticketCache = new Map();

function snapshotKey(state) {
  const band = (state.band || []).map((c) => c.id).join(",");
  const won = state.city > 8 || (state.city === 8 && state.gig === 3 && state.score >= state.goal);
  return [
    state.token,
    tourCode(state),
    state.city,
    state.gig,
    state.total,
    state.best,
    state.count,
    band,
    Number(won),
    state.phase === "over" ? "final" : "live",
  ].join("|");
}

function tourPayload(state, finalize = false) {
  const st = finalize ? finalizeTourStats(state) : state.stats || {};
  const { token, city, gig, word, best, count, total } = state;
  const band = (state.band || []).map((c) => c.id);
  return {
    kind: "tour",
    token,
    ended: Date.now(),
    seed: tourCode(state),
    city,
    gig,
    word: word || "",
    best: best || 0,
    count: count || 0,
    points: total || 0,
    won: city > 8 || (city === 8 && gig === 3 && state.score >= state.goal),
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

async function ensureTourTicket(state) {
  const key = snapshotKey(state);
  if (ticketCache.has(key)) return ticketCache.get(key);
  const ticket = await request("share", {
    kind: "tour",
    token: state.token,
    seed: tourCode(state),
    log: Array.isArray(state.log) ? state.log : [],
  });
  ticketCache.set(key, ticket);
  return ticket;
}

function loadPosterSlot(state) {
  const slot = $("#final-poster", main);
  if (!slot) return;
  const token = state.token;
  const key = snapshotKey(state);
  ensureTourTicket(state)
    .then(({ id, card }) => {
      if (!slot.isConnected || !s || s.token !== token || snapshotKey(s) !== key) return;
      slot.innerHTML = verifiedPosterImg(id, card);
    })
    .catch(() => {
      if (slot.isConnected) {
        slot.innerHTML = `<span class="poster-status">${esc(posterAlt(state))}</span>`;
      }
    });
}

let s,
  board,
  mode = "",
  slots = [],
  cutIndex,
  sequence,
  quit,
  inspector = null,
  calcFinish = "",
  calcLength = 5,
  speed = Number(get("tour.speed", 1)) || 1;

function saved() {
  try {
    const last = JSON.parse(get("tour.active"));
    if (
      last?.version === 1 &&
      typeof last.seed === "string" &&
      parseCode(last.seed)?.seed === last.seed
    )
      return { size: 4, remix: false, ...last };
  } catch {}
}
function persist() {
  save("tour.active", s.phase === "over" ? "" : JSON.stringify(s));
  if (s.phase !== "over" && !get("tour.active"))
    toast("Device storage unavailable. Keep this tab open.");
}
function record() {
  enqueue(tourPayload(s, true));
}
function invite(button) {
  const meta = !button && $('meta[name="frantic-tour"]');
  const verified = meta
    ? {
        id: meta.content,
        seed: meta.dataset.seed,
        city: Number(meta.dataset.city) || 1,
        points: Number(meta.dataset.points) || 0,
        best: Number(meta.dataset.best) || 0,
        count: Number(meta.dataset.count) || 0,
      }
    : null;
  const setup = parseCode(
    verified?.seed || button?.dataset.seed || new URL(location.href).searchParams.get("tour"),
  );
  if (!setup) return enterCode();
  const card = verified
    ? `<div class="tour-poster-slot">${verifiedPosterImg(verified.id, verified)}</div>`
    : "";
  const verifiedLine = verified
    ? `<p><b>${num(verified.points)} pts · ${verified.count} ${verified.count === 1 ? "word" : "words"} · City ${verified.city}</b><br>Same bag, shops and headliners. Your choices change the show.</p>`
    : `<p><b>Seattle · ${format(setup)}</b><br>Same bag, shops and headliners. Your choices change the show.</p>`;
  popup(
    "Tour challenge",
    card +
      verifiedLine +
      codeButton(setup) +
      actionBtn("new", "Play this tour", "btn primary", tourCode(setup)),
    "tour-sheet",
  );
}
function enterCode() {
  popup(
    "Tour code",
    `<form id="tour-form"><label>Tour code<input required maxlength="9" placeholder="M8TDFV or M8TDFV-5R" autocomplete="off" autocapitalize="characters"></label><p role="alert"></p><button class="btn primary">Play this tour</button></form>`,
    "tour-sheet",
  );
  $("#tour-form").onsubmit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const seed = $("#tour-form input").value.trim().toUpperCase();
    if (!parseCode(seed))
      $("#tour-form p").textContent = "Enter the full code, like M8TDFV or M8TDFV-5R.";
    else start(seed);
  };
}
function start(code, replace = false) {
  const setup = code ? parseCode(code) : { seed: newSeed() };
  if (!setup) return enterCode();
  if (!replace && saved())
    return popup(
      "Replace saved tour?",
      `<p>This will end your unfinished tour in ${esc(place(saved()))}.</p>` +
        actionBtn("replace", "Start over", "btn primary", code) +
        btn("close", "Cancel", "btn secondary"),
      "tour-sheet",
    );
  if (replace) {
    s = saved();
    if (s) record();
  }
  mount({ ...run(setup.seed, setup), token: crypto.randomUUID(), version: 1 });
}
function mount(state) {
  new Image().src = BAND_SPRITE;
  s = state;
  mode = "";
  inspector = null;
  modal.close();
  history.replaceState(null, "", "/?tour=resume");
  document.body.className = "on-tour";
  const speaker = $("[data-action=sound]", header),
    prefs = $("[data-action=prefs]", header);
  header.innerHTML =
    ib("tour-menu", "back", "Tour menu") +
    '<span class="brand-lockup"><img class="brand-mark" src="/copycat-mark.webp" width="34" height="34" alt="" aria-hidden="true"><img class="brand" src="/wordmark.webp" alt="Frantic"></span><nav>' +
    btn(
      "tour-scores",
      icon("table", 18) + "<span>Scores</span>",
      "scores-key",
      'aria-label="Score Table and Run Info" title="Score Table & Run Info"',
    ) +
    ib("tour-help", "help", "How to play Tour") +
    "</nav>";
  $("nav", header).append(speaker, prefs);
  render();
  riff("open");
}
function cityScene() {
  return `<div class="city-scene" aria-hidden="true">${skyline(s.city)}</div>`;
}
function route() {
  return `<div class="route" aria-label="Tour stops">${cities
    .map((name, i) => {
      const stop = i + 1,
        here = s.city === stop,
        played = s.city > stop;
      return `<span style="--city:${cityInk(stop)}" ${here ? 'aria-current="step"' : ""}>
       ${skyline(stop)}<small>${played ? "✓ Played" : here ? "On stage" : "Stop 0" + stop}</small>${name}</span>`;
    })
    .join("")}</div>`;
}
function menu() {
  inspector = null;
  popup(
    "On tour",
    `<p>${place(s)} · ${gigs[s.gig - 1]} · ${format(s)}</p>${route()}${codeButton(s)}` +
      `<div class="sheet-actions">` +
      actionBtn("leave", icon("home", 18) + "Save & go home", "btn primary") +
      `<div class="row">` +
      actionBtn("scores", icon("table", 17) + "Score Table", "btn secondary") +
      actionBtn("roster", icon("grid", 17) + "All Cats", "btn secondary") +
      `</div>` +
      actionBtn("share", icon("share", 18) + "Share tour", "btn secondary") +
      actionBtn("end", "End tour", "btn danger") +
      `</div>`,
    "tour-sheet",
  );
}
function help() {
  inspector = null;
  popup(
    "Tour guide",
    `<p>Swipe a word or tap letters and hit Play. Beat the target in five different words. Take all the time you need.</p>
 <p><b>Keyboard</b> · Move with the arrows, pick a tile with Space and play with Enter. Backspace retraces a step.</p>
 <p><b>Pin & shake</b> keeps up to four tiles and draws a new board. Three shakes per gig. Tap Bag to see what’s waiting.</p>
 <p><b>Build your band.</b> Start Opening Gig solo, then hire your first bandmate at the Merch Table. Longer words start stronger. Add tile points, then trigger cats from left to right. Drag cats into order, or tap any portrait to inspect, move or sell. A word can earn up to four times the gig target or 10,000 points, whichever is higher.</p>
 ${tiersSummary()}
 <p><b>Headliners</b> · Gig 3 in each city has a special rule. Each of the eight headliners gets one show before anyone repeats. Watch for the gold ticket.</p>
 <p>Unused words pay $1 each. Save $5 to earn $1 interest, up to $5. Buy upgrades between gigs. Clear three gigs in each city to reach Brooklyn and unlock Encore.</p>
 ${route()}` + btn("close", "Back to the show", "btn primary"),
    "tour-sheet",
  );
}
function tiersSummary() {
  return `<div class="mini-tiers">${[3, 4, 5, 6, 7]
    .map((n) => {
      const t = tier(s, n);
      return `<div class="row"><span>${n}${n === 7 ? "+" : ""} · ${t.name} <small>Lv ${t.level}</small></span><b><em class="chip-pill">${t.p}</em> × <em class="mult-pill">${t.m}</em></b></div>`;
    })
    .join("")}</div>`;
}
function scoreRowAriaLabel(n, est) {
  const finishName =
    calcFinish === "foil"
      ? " with Foil"
      : calcFinish === "hot"
        ? " with Hot Ink"
        : calcFinish === "glass"
          ? " with Glass"
          : "";
  return `${n}${n === 7 ? "+" : ""} letters, ${est.name}, Level ${est.level}: ${est.p} base × ${est.m} mult, estimated ~${num(est.estTotal)} points${finishName}`;
}
function scoreTableRowsHtml() {
  return [3, 4, 5, 6, 7]
    .map((n) => {
      const est = estimateTier(s, n, calcFinish);
      const selected = n === calcLength;
      return `<button type="button" data-action="tour-calc-len" data-value="${n}" class="score-row ${selected ? "selected" : ""}" aria-pressed="${selected}" aria-label="${esc(scoreRowAriaLabel(n, est))}">
        <span class="sr-word"><b>${n}${n === 7 ? "+" : ""} letters</b><small>${est.name}</small></span>
        <span class="sr-lv ${est.level > 1 ? "upgraded" : ""}">Lv ${est.level}</span>
        <span class="sr-formula"><em class="chip-pill">${est.p}</em> <i class="sr-op">×</i> <em class="mult-pill">${est.m}</em></span>
        <strong class="sr-est">~${num(est.estTotal)}</strong>
      </button>`;
    })
    .join("");
}
function calcPreviewInnerHtml() {
  const activeEst = estimateTier(s, calcLength, calcFinish);
  const allNotes = [
    ...(activeEst.notes || []),
    ...(activeEst.capped ? [`Capped at ${num(activeEst.limit)} (4× gig target)`] : []),
  ];
  const stepsHtml = allNotes.length
    ? `<div class="calc-steps">${allNotes
        .map((note) => {
          const cls = /×|Capped/i.test(note) ? "xmult" : /mult/i.test(note) ? "mult" : "";
          return `<span class="calc-step ${cls}">${esc(note)}</span>`;
        })
        .join("")}</div>`
    : "";
  const hintsHtml = (activeEst.hints || []).length
    ? `<small class="calc-notes">Situational: ${esc(activeEst.hints.join(" · "))}</small>`
    : "";
  return `<div class="calc-preview-head">
      <b>${activeEst.length}${activeEst.length === 7 ? "+" : ""}-letter ${activeEst.name} · Lv ${activeEst.level}</b>
      <strong>~${num(activeEst.estTotal)} pts</strong>
    </div>
    <p class="calc-math">
      <em class="chip-pill">${esc(activeEst.chipFormula)}</em>
      <span class="calc-op"> × </span>
      <em class="mult-pill">${esc(activeEst.multFormula)}</em>
    </p>
    ${stepsHtml || `<small class="calc-notes">Bare band estimate (~5 pts/letter). Hire cats or buy zines to scale.</small>`}
    ${hintsHtml}
    <small class="calc-next">Next ${activeEst.name} zine: <b>+${activeEst.dp} base pts</b> and <b>+${activeEst.dm} mult</b></small>`;
}
function updateScoreCalculatorInPlace() {
  const table = $("#calc-score-rows", modal);
  const previewBox = $("#calc-preview-live", modal);
  if (!table || !previewBox) return false;
  modal.querySelectorAll('[data-action="tour-calc-mod"]').forEach((btnEl) => {
    const active = (btnEl.dataset.value || "") === calcFinish;
    btnEl.classList.toggle("active", active);
    btnEl.setAttribute("aria-pressed", String(active));
  });
  table.querySelectorAll('[data-action="tour-calc-len"]').forEach((rowEl) => {
    const n = Number(rowEl.dataset.value);
    const est = estimateTier(s, n, calcFinish);
    const selected = n === calcLength;
    rowEl.classList.toggle("selected", selected);
    rowEl.setAttribute("aria-pressed", String(selected));
    rowEl.setAttribute("aria-label", scoreRowAriaLabel(n, est));
    const estEl = $(".sr-est", rowEl);
    if (estEl) estEl.textContent = "~" + num(est.estTotal);
  });
  previewBox.innerHTML = calcPreviewInnerHtml();
  return true;
}
function scoreTableSheet(tab = "scores", { focusTab = false } = {}) {
  inspector = null;
  const finishesList = [
    ["", "Plain"],
    ["foil", "+ Foil"],
    ["hot", "× Hot"],
    ["glass", "◇ Glass"],
  ];
  const nextCity = s.city + Number(s.gig === 3 && s.phase !== "play");
  const foeId = s.boss >= 0 ? s.boss : headliner(s.seed, nextCity);
  const foe = bosses[foeId];

  const tabsHtml = `<div class="info-tabs" role="tablist" aria-label="Run Info views">
    <button type="button" role="tab" id="tab-scores" aria-controls="run-info-panel" aria-selected="${tab === "scores"}" tabindex="${tab === "scores" ? "0" : "-1"}" data-action="tour-scores" class="info-tab ${tab === "scores" ? "active" : ""}">${icon("table", 16)}Score Table</button>
    <button type="button" role="tab" id="tab-roster" aria-controls="run-info-panel" aria-selected="${tab === "roster"}" tabindex="${tab === "roster" ? "0" : "-1"}" data-action="tour-roster" class="info-tab ${tab === "roster" ? "active" : ""}">${icon("grid", 16)}All Cats (${bands.length})</button>
  </div>`;

  if (tab === "roster") {
    const grid = `<div class="roster-grid">${bands
      .map((b) => {
        const slot = s.band.findIndex((m) => m.id === b.id);
        return btn(
          "tour-inspect-cat",
          `${portrait(b.id)}<span class="roster-name"><b>${b.name}</b><small>${slot >= 0 ? `In band · #${slot + 1}` : `$${b.cost}`}</small></span>`,
          `roster-card ${slot >= 0 ? "owned" : ""}`,
          `data-value="${b.id}"`,
        );
      })
      .join("")}</div>`;
    popup(
      "Run Info",
      tabsHtml +
        `<div id="run-info-panel" role="tabpanel" aria-labelledby="tab-roster">` +
        `<p class="roster-hint">Select any bandmate to inspect details and browse all ${bands.length} cats with Prev/Next, arrow keys, or swipe.</p>` +
        grid +
        `</div>` +
        btn("close", "Back to tour", "btn primary"),
      "tour-sheet run-info-sheet",
    );
    if (focusTab) $("#tab-roster", modal)?.focus({ preventScroll: true });
    return;
  }

  const rows = scoreTableRowsHtml();

  const finishBar = `<div class="calc-finishes" role="group" aria-label="Preview tile finish">${finishesList
    .map(([mod, label]) =>
      btn(
        "tour-calc-mod",
        label,
        `calc-chip ${calcFinish === mod ? "active" : ""}`,
        `data-value="${mod}" aria-pressed="${calcFinish === mod}"`,
      ),
    )
    .join("")}</div>`;

  const breakdown = `<div id="calc-preview-live" class="calc-preview" aria-live="polite" aria-atomic="true">${calcPreviewInnerHtml()}</div>`;

  const playedHtml =
    s.phase === "play"
      ? `<div class="run-meta"><span><b>Set list (${s.words.length}/5):</b> ${s.words.length ? esc(s.words.join(" · ")) : "None played yet"}</span></div>`
      : "";

  const legend = `<div class="tile-legend"><span>Tile pts:</span> <b>AEIOUNRTLS +4</b> · <b>Mid +7</b> · <b>KJXQZ +12</b> · <b>2-letter +10</b> · <b>ING +14</b></div>`;

  popup(
    "Run Info",
    tabsHtml +
      `<div id="run-info-panel" role="tabpanel" aria-labelledby="tab-scores">` +
      `<div class="run-bar"><span>${place(s)} · Gig ${s.gig}/3</span><span>Band ${s.band.length}/5</span><b>$${s.cash}</b></div>` +
      finishBar +
      `<div id="calc-score-rows" class="score-table" role="region" aria-label="Word-length score calculator">
        <div class="score-head"><span>Word</span><span>Lvl</span><span>Base × Mult</span><span>Est. Score</span></div>
        ${rows}
      </div>` +
      breakdown +
      legend +
      playedHtml +
      `<div class="run-boss"><small>${s.boss >= 0 ? "Active headliner" : "City " + nextCity + " headliner"}</small><b>${foe.name}</b> — ${foe.desc}</div>` +
      `</div>` +
      btn("close", "Back to tour", "btn primary"),
    "tour-sheet run-info-sheet",
  );
  if (focusTab) $("#tab-scores", modal)?.focus({ preventScroll: true });
}

const finish = (t) => finishes[t.mod];
const glyph = (t) => (t.mod === "wild" ? "★" : t.letter);
function bag() {
  inspector = null;
  const shown = s.board.map((t) => t.id);
  const group = (list) =>
    `<div class="type-case">${list.map((t) => `<b class="ink-${t.mod || "plain"}">${glyph(t)}<sup>${finish(t)?.[2] || ""}</sup></b>`).join("")}</div>`;
  popup(
    "Print Bag · " + s.bag.length,
    `<div class="bag-top">${art("bag", 0, 60)}<div>${format(s)}<strong>${s.board.length} on stage</strong></div></div>${group(s.board)}
 <h3>Waiting · ${s.bag.length - s.board.length}</h3>${group(s.bag.filter((t) => !shown.includes(t.id)))}
 ${Object.entries(finishes)
   .map(
     ([id, [name, desc, symbol]]) => `<p><b class="ink-${id}">${symbol} ${name}</b> · ${desc}</p>`,
   )
   .join("")}
 <p>Glass loses its finish at ${s.board.length} tiles. Each linked tile counts all its letters.</p>` +
      codeButton(s),
    "tour-sheet",
  );
}
function bandButton(c, i) {
  return btn(
    "tour-cat",
    portrait(c.id),
    "band-cat",
    `data-value="${i}" aria-label="${bands[c.id].name}"`,
  );
}
function band() {
  const emptyCount = Math.max(0, 5 - s.band.length);
  const empties = Array.from({ length: emptyCount }, (_, k) =>
    btn(
      "tour-roster",
      '<span aria-hidden="true">+</span>',
      "band-slot",
      `aria-label="${k === 0 && !s.band.length ? "Browse all 12 bandmates" : "Empty band slot · browse bandmates"}" title="Browse all 12 bandmates"`,
    ),
  ).join("");
  return `<div class="lineup">${s.band.map(bandButton).join("")}${empties}
 ${actionBtn("bag", art("bag", 0, 34) + "Bag", "bag-key")}</div>`;
}
function arrangeBand() {
  wireBand(
    $(".lineup", main),
    (from, to) => {
      if (sequence?.done) return false;
      if (sequence) stopShow();
      if (!move(s, from, to - from)) return false;
      persist();
      board?.refresh();
      riff(s.band[to].id);
      return true;
    },
    () => cue("tile"),
  );
}

// Cat Inspector Cycling across Band, Shop, and Collection (Prev/Next buttons, Left/Right keys, mobile swipe)
function catCycleBar(pos, total, contextLabel) {
  const multi = total > 1;
  return `<div class="cat-cycle" role="group" aria-label="Browse cats">
    ${btn("tour-cat-prev", icon("back", 16) + "Prev", "btn secondary cycle-btn", `aria-label="Previous cat" title="Previous cat (Left arrow)" ${multi ? "" : "disabled"}`)}
    <span class="cycle-count" aria-live="polite" aria-atomic="true"><span>${esc(contextLabel)}</span> <b>${pos + 1} / ${total}</b></span>
    ${btn("tour-cat-next", "Next" + icon("arrow", 16), "btn secondary cycle-btn", `aria-label="Next cat" title="Next cat (Right arrow)" ${multi ? "" : "disabled"}`)}
  </div>`;
}
function attachSwipe(container) {
  if (!container) return;
  let startX = 0,
    startY = 0,
    tracking = false;
  container.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      startX = e.clientX;
      startY = e.clientY;
      tracking = true;
    },
    { passive: true },
  );
  container.addEventListener("pointerup", (e) => {
    if (!tracking) return;
    tracking = false;
    const dx = e.clientX - startX,
      dy = e.clientY - startY;
    if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      stepInspector(dx < 0 ? 1 : -1);
    }
  });
  container.addEventListener("pointercancel", () => {
    tracking = false;
  });
}
function renderInspector(dir = 0, { silent = false, focusAction = "" } = {}) {
  if (!inspector || !s) return;
  const { kind, index } = inspector;
  let catId,
    title,
    body = "",
    backFn;
  if (kind === "band") {
    if (!s.band.length) {
      inspector = null;
      modal.close();
      return;
    }
    const i = ((index % s.band.length) + s.band.length) % s.band.length;
    inspector.index = i;
    const c = s.band[i],
      b = bands[c.id];
    catId = c.id;
    title = b.name;
    body =
      catCycleBar(i, s.band.length, "Your band") +
      `<div class="cat-stage">${card(s, c.id, i)}</div>` +
      `<div class="slot-caption">Slot ${i + 1} of ${s.band.length} · ${s.band.length > 1 ? "Drag cats or use Left/Right to reorder" : "Plays left to right"}</div>` +
      `<div class="row">` +
      actionBtn("left", icon("back", 16) + "Move left", "btn secondary", i, i === 0) +
      actionBtn("right", "Move right" + icon("arrow", 16), "btn secondary", i, i === s.band.length - 1) +
      `</div>` +
      actionBtn("sell", "Sell for $" + Math.floor(b.cost / 2), "btn danger", i) +
      btn("tour-browse-all", icon("grid", 16) + `Browse all ${bands.length} cats`, "btn secondary", `data-value="${c.id}"`);
  } else if (kind === "shop") {
    const catOffers = s.shop?.items
      .map((item, j) => ({ item, j }))
      .filter(({ item }) => item.type === "cat");
    if (!catOffers?.length) {
      inspector = null;
      modal.close();
      return;
    }
    const pos = ((index % catOffers.length) + catOffers.length) % catOffers.length;
    inspector.index = pos;
    const { item, j } = catOffers[pos];
    catId = item.id;
    title = bands[catId].name;
    const why = item.sold
      ? "Already hired"
      : s.band.length === 5
        ? "Sell a cat to make room"
        : item.cost > s.cash
          ? "Need $" + (item.cost - s.cash) + " more"
          : "";
    body =
      catCycleBar(pos, catOffers.length, "Merch Table") +
      `<div class="cat-stage">${card(s, catId)}</div>` +
      `<div class="slot-caption">$${s.cash} in cash · ${s.band.length}/5 band slots</div>` +
      actionBtn("buy", why || "Hire · $" + item.cost, "btn primary", j, !!why) +
      btn("tour-browse-all", icon("grid", 16) + `Browse all ${bands.length} cats`, "btn secondary", `data-value="${catId}"`);
  } else {
    const id = ((index % bands.length) + bands.length) % bands.length;
    inspector.index = id;
    catId = id;
    const b = bands[id];
    title = b.name;
    const ownedAt = s.band.findIndex((m) => m.id === id);
    backFn = () => scoreTableSheet("roster");
    body =
      catCycleBar(id, bands.length, "Band Roster") +
      `<div class="cat-stage">${card(s, id, ownedAt >= 0 ? ownedAt : undefined)}</div>` +
      `<div class="slot-caption">${ownedAt >= 0 ? `In your band · Slot ${ownedAt + 1}` : `Merch Table hire · $${b.cost}`}</div>` +
      btn("tour-roster", icon("grid", 17) + "All Cats", "btn secondary");
  }
  if (!silent) riff(catId);
  popup(title, body, "tour-sheet cat-inspector", backFn);
  const stage = $(".cat-stage", modal);
  if (dir && stage && !reduce.matches) {
    pop(
      stage,
      [
        { transform: `translateX(${dir > 0 ? 24 : -24}px) scale(.97)`, opacity: 0.45 },
        { transform: "none", opacity: 1 },
      ],
      180,
    );
  }
  if (focusAction) {
    const fallback = focusAction === "left" ? "right" : focusAction === "right" ? "left" : focusAction;
    const targetBtn =
      $(`[data-action="tour-${focusAction}"]:not(:disabled)`, modal) ||
      $(`[data-action="tour-${fallback}"]:not(:disabled)`, modal);
    targetBtn?.focus({ preventScroll: true });
  }
  attachSwipe(stage);
}
function stepInspector(delta, focusAction = "") {
  if (!inspector || !modal.open) return;
  inspector.index += delta;
  cue("tap");
  renderInspector(delta, { focusAction });
}
function catInfo(i) {
  inspector = { kind: "band", index: i };
  renderInspector(0);
}
function inspectCollection(id, focusAction = "") {
  inspector = { kind: "collection", index: id };
  renderInspector(0, { focusAction });
}
document.addEventListener("keydown", (e) => {
  if (!modal.open || !s) return;
  if (e.target?.matches("input, textarea, select")) return;
  if (e.target?.matches('[role="tab"]')) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const nextTab = e.target.id === "tab-scores" ? "roster" : "scores";
      scoreTableSheet(nextTab, { focusTab: true });
    }
    return;
  }
  if (!inspector) return;
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    stepInspector(-1, "cat-prev");
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    stepInspector(1, "cat-next");
  }
});
modal.addEventListener("close", () => {
  inspector = null;
});

function tools() {
  return s.pocket
    .map((id, i) =>
      btn(
        "tour-cut",
        art("cut", id, 32) + `<span>${cutouts[id].name}</span>`,
        "use-cut",
        `data-value="${i}" aria-label="${cutouts[id].name}"`,
      ),
    )
    .join("");
}
function speedTip() {
  const nextSpeed = speed === 4 ? 1 : speed * 2;
  return `Animation speed: ${speed}× (click for ${nextSpeed}×)`;
}
function speedButton() {
  const tip = speedTip();
  return btn(
    "tour-speed",
    `${icon("speed", 14)}<b>${speed}×</b><span>Speed</span>`,
    "speed",
    `aria-label="${tip}" title="${tip}"`,
  );
}
function wordCounter() {
  return actionBtn(
    "list",
    `<b><span>${5 - s.words.length}</span> ${s.words.length === 4 ? "word" : "words"}</b> <i>${"●".repeat(5 - s.words.length)}${"○".repeat(s.words.length)}</i>`,
    "word-counter",
  );
}
function gig() {
  const boss = bosses[s.boss];
  const fireAhead = !boss && headliner(s.seed, s.city) === 3;
  return `<div class="tour-gig">
 <div class="tour-desk">
 <div class="venue" style="--city:${cityInk(s.city)}"><div><small>${city(s)} · Gig ${s.gig}/3</small><h1>${place(s)}</h1></div>
 ${cityScene()}
 <div class="gig-total"><b>${num(s.score)}</b><small>of ${num(s.goal)} pts</small></div>
 <div class="gig-meter"><i style="width:${Math.min(100, (100 * s.score) / s.goal)}%"></i></div></div>
 ${boss ? liveTicket(boss) : fireAhead ? liveTicket(bosses[3], true) : ""}
 <div class="band-desk"><div class="tour-label">${s.band.length ? `Your band ${icon("arrow", 16)}` : "Empty band · Solo gig"} <div class="eq" aria-hidden="true">${"<i></i>".repeat(7)}</div> <b>$${s.cash}</b></div>${band()}</div>
 <div class="tour-wide"><h2>Set list</h2><div class="played-words">${s.words.map((w, i) => `<b>${i + 1} &nbsp; ${w}</b>`).join("") || "<p>Five words. Three shakes. No clock.</p>"}</div>
 ${route()}${codeButton(s)}</div></div>
 <div class="tour-amp">
 <div class="gig-row gig-tools">${wordCounter()}
 ${s.hunt ? `<small aria-label="Bounty · ${s.hunt.length} letters">◎ ${s.hunt.length}<span> letters</span></small>` : ""}
 ${s.pocket.length ? `<div class="cuts">${tools()}</div>` : ""}
 ${speedButton()}</div>
 <div class="board-space"><div class="gig-board" style="--side:${s.size}">${s.board
   .map(
     (
       t,
       i,
     ) => `<button data-i="${i}" class="gig-tile ${glyph(t).length > 1 ? "long" : ""} ink-${t.mod || "plain"} ${t.cover ? "censor" : ""}" ${t.burn || t.cover ? "disabled" : ""} aria-label="${t.burn ? "Burnt" : t.cover ? "Hidden" : glyph(t) + " " + (finish(t)?.[0] || "")}">
 <span>${t.burn ? "" : t.cover ? "▰" : glyph(t)}</span>${!t.cover && !t.burn ? `<sup>${finish(t)?.[2] || ""}</sup>${s.hunt?.i === i ? "<i>◎</i>" : ""}` : ""}</button>`,
   )
   .join("")}
 <svg aria-hidden="true" viewBox="0 0 ${s.size * 100} ${s.size * 100}"><polyline/></svg></div></div>
 <div class="console" aria-live="off"></div>
 <div id="tour-announce" class="sr-only" aria-live="polite" aria-atomic="true"></div>
 <div class="tour-controls"></div>
 </div></div>`;
}
function meter(k) {
  const bars = document.querySelectorAll(".eq i");
  bars.forEach((bar, j) =>
    pop(
      bar,
      [
        { transform: "scaleY(.15)" },
        { transform: `scaleY(${0.35 + 0.65 * Math.abs(Math.sin(j + k))})`, offset: 0.23 },
        { transform: "scaleY(.15)" },
      ],
      260 + j * 14,
    ),
  );
}
function confetti(parent) {
  if (reduce.matches) return;
  for (let k = 0; k < 28; k++) {
    const piece = document.createElement("i");
    piece.className = "tour-spark";
    const a = k * 2.4,
      r = 65 + (k % 7) * 23;
    piece.style.background = ["var(--lime)", "var(--violet)", "var(--cream)", "var(--night)"][
      k % 4
    ];
    parent.append(piece);
    piece.animate(
      [
        { transform: "scale(0)" },
        {
          transform: `translate(${r * Math.sin(a)}px,${r * Math.cos(a) - 48}px) rotate(${k * 23}deg)`,
          opacity: 1,
          offset: 0.56,
        },
        {
          transform: `translate(${r * 1.2 * Math.sin(a)}px,${r * Math.cos(a) + 75}px) rotate(${k * 65}deg)`,
          opacity: 0,
        },
      ],
      { duration: 660 + (k % 5) * 60, easing: "ease-out" },
    ).onfinish = () => piece.remove();
  }
}
function floatTag(parent, text, kind = "chip") {
  if (!parent || reduce.matches) return;
  const tag = document.createElement("strong");
  tag.className = `float-tag ${kind}`;
  tag.textContent = text;
  parent.append(tag);
  tag.onanimationend = () => tag.remove();
}
function status(text, detail = "") {
  const box = $(".console");
  box.innerHTML = `<b>${text}</b><span>${detail}</span>`;
}
function prompt() {
  $(".console").classList.remove("missed");
  if (mode === "pin") return status("Pin up to 4", s.pins.length + " / 4");
  if (mode === "cut")
    return status(cutouts[s.pocket[cutIndex]].name, "Pick tile " + (slots.length + 1));
  if (s.swept === s.words.length) return status("Free reshuffle", s.boss === 3 ? "Ash cleared" : "Fresh tiles");
  if (s.last && !s.lastScore && bosses[s.boss])
    return status("<del>" + s.last + "</del>", bosses[s.boss].name + " · 0 pts");
  status(s.last || "Trace a word", s.last ? "+ " + num(s.lastScore) : "3+ letters");
}
function controls(path = []) {
  const buttons = $(".tour-controls");
  if (mode)
    buttons.innerHTML =
      actionBtn("cancel", "Cancel", "btn secondary") +
      (mode === "pin"
        ? actionBtn("shake", icon("shuffle") + "Shake · " + s.shakes, "btn primary")
        : "");
  else
    buttons.innerHTML = path.length
      ? actionBtn("clear", icon("undo") + "Clear", "btn secondary") +
        actionBtn("submit", "Play word", "btn primary")
      : actionBtn(
          "pin",
          icon("shuffle") + "Pin & shake · " + s.shakes,
          "btn primary",
          "",
          !s.shakes,
        );
}
function marks(path) {
  const cells = [...$(".gig-board").querySelectorAll("button")];
  cells.forEach((b, i) => {
    b.classList.toggle("traced", path.includes(i));
    b.classList.toggle("pinned", s.pins.includes(i) || slots.includes(i));
  });
  $(".gig-board polyline").setAttribute(
    "points",
    path
      .map((i) =>
        [((i % s.size) + 0.5) * 102 - s.size, (Math.floor(i / s.size) + 0.5) * 102 - s.size].join(
          ",",
        ),
      )
      .join(" "),
  );
}
function animatePin(tile, locked) {
  if (!tile || reduce.matches) return;
  if (locked) {
    const impact = classifyActionImpact("pin", { reducedMotion: false });
    pop(
      tile,
      [
        { transform: "scale(.82) translateY(3px)" },
        { transform: "scale(.82) translateY(3px)", offset: 0.14 },
        { transform: "scale(1.1) translateY(-2px)", offset: 0.48 },
        { transform: "scale(.97) translateY(1px)", offset: 0.76 },
        { transform: "none" },
      ],
      280 + impact.hitstopMs,
    );
    const ring = document.createElement("i");
    ring.className = "pin-ring";
    tile.append(ring);
    ring.onanimationend = () => ring.remove();
    floatTag(tile, "PIN", "cash");
  } else {
    pop(
      tile,
      [
        { transform: "scale(1.06)" },
        { transform: "scale(.95)", offset: 0.55 },
        { transform: "none" },
      ],
      180,
    );
  }
}
function animateCutout(cutId, usedSlots, rects) {
  if (reduce.matches) return;
  const grid = $(".gig-board");
  if (!grid) return;
  const labels = ["SWAPPED!", "★ WILD!", "COPIED!", "INKED!", "CUT!"];
  if (cutId === 0 && usedSlots.length === 2 && rects?.length === 2) {
    const [a, b] = usedSlots;
    const nodeA = grid.querySelector(`[data-i="${a}"]`),
      nodeB = grid.querySelector(`[data-i="${b}"]`);
    const dx = rects[1].left - rects[0].left,
      dy = rects[1].top - rects[0].top;
    pop(
      nodeA,
      [
        { transform: `translate(${dx}px, ${dy}px) scale(1.08)` },
        { transform: "scale(.94)", offset: 0.72 },
        { transform: "none" },
      ],
      300,
    );
    pop(
      nodeB,
      [
        { transform: `translate(${-dx}px, ${-dy}px) scale(1.08)` },
        { transform: "scale(.94)", offset: 0.72 },
        { transform: "none" },
      ],
      300,
    );
    floatTag(nodeA, "SWAP", "cash");
    return;
  }
  const targetIdx = cutId === 2 ? usedSlots[1] : usedSlots[0];
  const tile = grid.querySelector(`[data-i="${targetIdx}"]`);
  if (!tile) return;
  pop(
    tile,
    [
      { transform: "scale(.7)" },
      { transform: "scale(1.12)", background: "#d0fb37", color: "#11110f", offset: 0.45 },
      { transform: "none" },
    ],
    340,
  );
  floatTag(tile, labels[cutId] || "DONE!", cutId === 1 ? "mult" : "cash");
}
function wire() {
  const grid = $(".gig-board");
  marks([]);
  prompt();
  controls();
  if (mode) {
    grid.onclick = (e) => {
      const tile = e.target.closest("[data-i]");
      if (!tile) return;
      const i = +tile.dataset.i;
      if (mode === "pin") {
        let locked = false;
        if (s.pins.includes(i)) s.pins.splice(s.pins.indexOf(i), 1);
        else if (s.pins.length < 4) {
          s.pins.push(i);
          locked = true;
        } else return toast("Pin up to four tiles.");
        persist();
        riff(locked ? "pin" : "unpin");
        marks([]);
        prompt();
        animatePin(tile, locked);
        return;
      } else {
        slots.push(i);
        animatePin(tile, true);
        if (slots.length === cutouts[s.pocket[cutIndex]].targets) {
          const usedCutId = s.pocket[cutIndex];
          const usedSlots = slots.slice();
          const rects = usedSlots.map((idx) =>
            grid.querySelector(`[data-i="${idx}"]`)?.getBoundingClientRect(),
          );
          if (use(s, cutIndex, slots)) {
            mode = "";
            slots = [];
            riff("shop");
            render();
            animateCutout(usedCutId, usedSlots, rects);
            return;
          }
          slots.length = 0;
          toast(
            [
              "Pick two different tiles.",
              "Pick a visible tile.",
              "Copy onto a neighboring tile.",
              "Choose a plain tile without a finish.",
              "Keep at least " + s.board.length + " tiles.",
            ][s.pocket[cutIndex]],
          );
        }
      }
      riff("pin");
      marks([]);
      prompt();
    };
    return;
  }
  let n = 0,
    missed = false;
  board = wireBoard(grid, {
    letters: () => letters(s),
    onChange(path) {
      if (sequence) stopShow();
      if (path.length > n) {
        cue("tile", path.length - 1);
        meter(path.length);
        const picked = grid.querySelector(`[data-i="${path.at(-1)}"]`);
        pop(
          picked,
          [{ transform: "scale(.9)" }, { transform: "scale(1.06)", offset: 0.45 }, { transform: "none" }],
          150,
        );
      } else if (path.length) cue("back");
      n = path.length;
      marks(path);
      controls(path);
      if (!missed) $(".console").classList.remove("missed");
      if (!n) {
        if (!missed) prompt();
        return;
      }
      if (missed) {
        missed = false;
        $(".console").classList.remove("missed");
        grid.querySelectorAll(".flub").forEach((t) => t.classList.remove("flub"));
      }
      const r = preview(s, path),
        raw = path.map((i) => letters(s)[i]).join("");
      status(
        r?.word || raw,
        r?.cancel
          ? r.cancel + " · 0 pts"
          : r
            ? num(r.total) + " pts"
            : s.words.includes(raw)
              ? "Already played"
              : "",
      );
    },
    onMiss(text, rejected) {
      if (sequence) stopShow();
      cue("miss");
      missed = !!rejected;
      const box = $(".console");
      box.classList.add("missed");
      status(text, "Not on the board" + (rejected ? "<small>No turn lost</small>" : ""));
      pop(
        box,
        [-5, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        180,
      );
    },
    onSubmit(path) {
      const r = play(s, path);
      if (!r) {
        cue("miss");
        missed = true;
        const tiles = letters(s);
        const raw = path.map((i) => tiles[i]).join("");
        const why =
          raw.length < 3
            ? "Need 3+ letters"
            : s.words.includes(raw)
              ? "Already played"
              : raw.includes("*")
                ? "No unused match"
                : "Not in dictionary";
        const box = $(".console");
        box.classList.add("missed");
        status(raw, `${why}<small>No turn lost</small>`);
        for (const i of path) grid.querySelector('[data-i="' + i + '"]').classList.add("flub");
        pop(
          box,
          [-5, 5, -4, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
          260,
        );
        return;
      }
      s.last = r.word;
      s.lastScore = r.total;
      persist();
      if (s.phase === "over") record();
      show(r);
    },
  });
}

function pop(node, frames, duration = 220) {
  if (!reduce.matches) node?.animate(frames, { duration, easing: "cubic-bezier(.2,.8,.3,1)" });
}
function stopShow() {
  if (!sequence) return;
  const { done, pending, counter } = sequence;
  $(".word-counter").outerHTML = counter;
  $(".old-stage")?.remove();
  document
    .querySelectorAll(".synergy-link")
    .forEach((el) => el.classList.remove("synergy-link"));
  $(".tour-amp")?.classList.remove("impact-flash", "impact-tier-2", "impact-tier-3");
  if (!done) {
    $(".gig-total b").textContent = num(s.score);
    $(".gig-meter i").style.width = Math.min(100, (100 * s.score) / s.goal) + "%";
    const cashNode = $(".band-desk .tour-label b");
    if (cashNode) cashNode.textContent = "$" + s.cash;
  }
  sequence = null;
  clearTimeout(pending);
  const box = $(".console");
  box?.classList.remove("scoring");
  if (box) box.onclick = null;
  if (done) {
    render();
    return;
  }
  if (box) {
    marks([]);
    controls();
    prompt();
  }
}
function formatCatBadge(step) {
  const tags = [];
  if (step.dp > 0) tags.push({ text: `+${num(step.dp)}`, kind: "chip" });
  if (step.dm > 0) tags.push({ text: `+${num(step.dm)} MULT`, kind: "mult" });
  if (step.xm && step.xm !== 1) tags.push({ text: `×${step.xm}`, kind: "xmult" });
  if (step.dc > 0) tags.push({ text: `+$${step.dc}`, kind: "cash" });
  if (!tags.length && step.note) tags.push({ text: step.note.toUpperCase(), kind: "cash" });
  return tags;
}
function show(r) {
  // Commit before the first beat. Visual hitstop and popups are strictly
  // presentation-only: skipping or reducing motion never alters s.score or r.total.
  board.destroy();
  board = null;
  const done = s.phase !== "play";
  const old = $(".gig-board").cloneNode(true);
  renderPlay();
  const live = $(".gig-board"),
    box = $(".console"),
    amp = $(".tour-amp");
  live.before(old);
  old.classList.add("old-stage");
  old.inert = true;
  const strip = $(".word-counter");
  strip.innerHTML = `<b>${r.word}</b> <small>Tap score to skip</small>`;
  const counter = wordCounter();
  const frame = { done, counter };
  sequence = frame;
  box.onclick = stopShow;
  box.classList.add("scoring");
  if (done) {
    board.destroy();
    board = null;
    $(".tour-controls").innerHTML = actionBtn("skip", "Skip count", "btn secondary");
  }
  const steps = reduce.matches || r.cancel ? [] : r.steps.slice();
  let beat = 0,
    catProcs = 0,
    multHits = 0;
  const score = $(".gig-total b");
  const cashNode = $(".band-desk .tour-label b");
  const before = s.score - r.total;
  let runningCash =
    s.cash - (s.loot ? Object.values(s.loot).reduce((sum, v) => sum + v, 0) : 0) - (r.cash || 0);
  if (cashNode) cashNode.textContent = "$" + runningCash;

  function countUp(start) {
    if (sequence !== frame) return;
    const progress = Math.min(1, ((performance.now() - start) * Math.sqrt(speed)) / 440);
    score.textContent = num(before + Math.round(r.total * (1 - (1 - progress) ** 3)));
    if (progress < 1) requestAnimationFrame(() => countUp(start));
  }
  function advance() {
    if (sequence !== frame) return;
    const step = steps.shift();
    if (step) {
      meter(beat);
      if (step.cat !== undefined) catProcs++;
      const subtotal = steps.length ? Math.round(step.p * step.m) : r.total;
      const chipHit = beat === 0 || (step.dp || 0) > 0;
      const multHit = beat === 0 || (step.dm || 0) > 0 || (step.xm && step.xm !== 1);
      if (multHit && beat > 0) multHits++;
      const impact = classifyStepImpact(step, {
        speed,
        catProcs,
        band: s.band,
        reducedMotion: reduce.matches,
      });
      const beatLabel =
        step.kind === "base" && step.level ? `${step.label} · Lv ${step.level}` : step.label;
      const deltaBadge =
        step.kind === "base"
          ? `<span class="beat-delta base">Base</span>`
          : step.xm && step.xm !== 1
            ? `<span class="beat-delta xmult">×${step.xm}</span>`
            : step.dm > 0
              ? `<span class="beat-delta mult">+${num(step.dm)} mult</span>`
              : step.dp > 0
                ? `<span class="beat-delta chip">+${num(step.dp)}</span>`
                : step.dc > 0
                  ? `<span class="beat-delta cash">+$${step.dc}</span>`
                  : "";
      box.innerHTML = `<div class="balatro-beat">
        <span class="beat-tag ${step.kind || ""}">${esc(beatLabel)}</span>
        ${deltaBadge}
        <div class="eq-pills">
          <em class="chip-pill ${chipHit ? "hit" : ""}">${num(step.p)}</em>
          <i class="eq-x">×</i>
          <em class="mult-pill ${multHit ? "hit" : ""} ${step.xm && step.xm !== 1 ? "xmult" : ""}">${num(step.m)}</em>
        </div>
      </div>
      <strong class="eq-total">${num(subtotal)} <small>pts</small></strong>`;

      const chipEl = $(".chip-pill", box),
        multEl = $(".mult-pill", box),
        totEl = $(".eq-total", box);
      if (chipHit)
        pop(
          chipEl,
          [{ transform: "scale(.82)" }, { transform: "scale(1.18)", offset: 0.45 }, { transform: "none" }],
          180 / Math.sqrt(speed),
        );
      if (multHit)
        pop(
          multEl,
          [{ transform: "scale(.82)" }, { transform: `scale(${impact.tier >= 3 ? 1.34 : 1.22})`, offset: 0.45 }, { transform: "none" }],
          200 / Math.sqrt(speed),
        );
      pop(totEl, [{ transform: "translateY(5px) scale(.94)" }, { transform: "none" }], 130);

      const bandCats = document.querySelectorAll(".band-cat");
      const source =
        step.cat !== undefined
          ? bandCats[step.cat]
          : step.boss !== undefined
            ? $(".gig-boss")
            : old.querySelector('[data-i="' + step.i + '"]');

      if (impact.tier >= 2) {
        triggerImpactFrame(amp, impact, { reducedMotion: reduce.matches });
        setComboHeat(Math.min(8, multHits + impact.tier));
      }
      if (impact.callout) {
        spawnStepPopup(
          box,
          impact.callout,
          impact.synergy ? "synergy" : step.xm && step.xm > 1 ? "xmult" : "mult",
          { big: impact.tier >= 3, reducedMotion: reduce.matches },
        );
      }

      if (step.cat !== undefined && source) {
        pop(
          source,
          [
            { transform: "translateY(0) scale(.92)" },
            {
              transform: `translateY(${impact.tier >= 3 ? -13 : -10}px) scale(${impact.tier >= 3 ? 1.22 : 1.16})`,
              boxShadow: "0 7px var(--night), 0 0 0 3px var(--lime)",
              offset: 0.42,
            },
            { transform: "translateY(0) scale(1)" },
          ],
          320 / Math.sqrt(speed),
        );
        if (impact.synergy && impact.partnerSlot >= 0) {
          const partner = bandCats[impact.partnerSlot];
          if (partner) {
            source.classList.add("synergy-link");
            partner.classList.add("synergy-link");
            pop(
              partner,
              [
                { transform: "scale(.95)" },
                { transform: "translateY(-8px) scale(1.14)", offset: 0.45 },
                { transform: "none" },
              ],
              320 / Math.sqrt(speed),
            );
            setTimeout(() => {
              source.classList.remove("synergy-link");
              partner.classList.remove("synergy-link");
            }, Math.max(240, 360 / Math.sqrt(speed)));
          }
        }
        const badges = formatCatBadge(step);
        badges.forEach((b, idx) => {
          setTimeout(() => floatTag(source, b.text, b.kind), idx * 90);
        });
        if (step.dc > 0 && cashNode) {
          runningCash += step.dc;
          cashNode.textContent = "$" + runningCash;
          pop(cashNode, [{ transform: "scale(1.45)" }, { transform: "none" }], 280);
        }
      } else if (step.boss !== undefined && source) {
        pop(
          source,
          [-5, 5, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
          260,
        );
        floatTag(source, "÷2", "mult");
      } else if (step.i !== undefined && source) {
        source.style.transformOrigin =
          step.i % s.size === s.size - 1 ? "right" : step.i % s.size === 0 ? "left" : "center";
        pop(
          source,
          [
            { transform: "scale(.9)" },
            { transform: "scale(1.07)", background: "#d0fb37", color: "#11110f", offset: 0.38 },
            { transform: "scale(1)" },
          ],
          220 / Math.sqrt(speed),
        );
        if (step.dp > 0) floatTag(source, "+" + num(step.dp), "chip");
        if (step.dm > 0) floatTag(source, `+${step.dm}×`, "mult");
        if (step.xm && step.xm !== 1) floatTag(source, `×${step.xm}`, "xmult");
      }

      const soundEvent =
        impact.synergy && step.cat === undefined
          ? "synergy"
          : step.voice ?? (step.xm && step.xm > 1 ? "xmult" : step.repeat ? "repeat" : "note");
      riff(soundEvent, beat++, speed, {
        escalation: multHits,
        xm: step.xm,
        synergy: impact.synergy,
      });
      const baseDelay =
        (step.cat !== undefined || step.boss !== undefined
          ? 410
          : beat === 1
            ? 320
            : step.repeat
              ? 145
              : 205) / speed;
      frame.pending = setTimeout(advance, baseDelay + impact.hitstopMs);
    } else {
      old.remove();
      const finalStep = r.steps.at(-1);
      const srNode = $("#tour-announce");
      if (srNode) {
        srNode.textContent = r.cancel
          ? `${r.word} canceled by ${r.cancel}, 0 points.`
          : `${r.word}: ${finalStep ? `${num(finalStep.p)} points times ${num(finalStep.m)} multiplier equals ` : ""}${num(r.total)} points. Gig total ${num(s.score)} of ${num(s.goal)}.`;
      }
      if (r.cancel) status("<del>" + r.word + "</del>", r.cancel + " · 0 pts");
      else if (reduce.matches && finalStep)
        status(r.word, `${num(finalStep.p)} × ${num(finalStep.m)} = +${num(r.total)} pts`);
      else status(r.word, "+" + num(r.total) + " pts");
      const landImpact = classifyWordLanding({
        total: r.total,
        goal: s.goal,
        length: r.word.length,
        catProcs,
        cleared: done && s.phase !== "over",
        bounty: r.bounty,
        speed,
        reducedMotion: reduce.matches,
      });
      if (!r.total) cue("clash");
      else riff(done && s.phase !== "over" ? "win" : "land", catProcs, speed, { tier: landImpact.tier });
      if (landImpact.tier >= 2) {
        triggerImpactFrame(amp, landImpact, { reducedMotion: reduce.matches });
        if (landImpact.callout && !(done && s.phase !== "over")) {
          spawnStepPopup(
            box,
            `${landImpact.callout} +${num(r.total)}`,
            landImpact.tier >= 3 ? "synergy" : "cash",
            { big: landImpact.tier >= 3, reducedMotion: reduce.matches },
          );
        }
      }
      if (done && s.phase !== "over") {
        live.insertAdjacentHTML("beforeend", `<strong class="gig-stamp">Gig cleared!</strong>`);
        confetti(live);
      }
      if (r.quake || r.swept) {
        cue("quake");
        shakeBoard([]);
      }
      if (reduce.matches || !r.total) score.textContent = num(s.score);
      else countUp(performance.now());
      $(".gig-meter i").style.width = Math.min(100, (100 * s.score) / s.goal) + "%";
      pop(
        score,
        [
          { transform: "scale(.88)" },
          { transform: `scale(${landImpact.tier >= 3 ? 1.5 : 1.4})`, offset: 0.42 },
          { transform: "scale(1)" },
        ],
        380,
      );
      pop(
        box,
        [{ transform: "scale(.95)" }, { transform: "scaleX(1) scaleY(1.06)", offset: 0.45 }, { transform: "scale(1)" }],
        260,
      );
      frame.pending = setTimeout(
        stopShow,
        reduce.matches ? 320 : (done ? 1150 : 720) / Math.sqrt(speed) + landImpact.hitstopMs,
      );
    }
  }
  score.textContent = num(before);
  $(".gig-meter i").style.width = Math.min(100, (100 * before) / s.goal) + "%";
  advance();
}
function shakeBoard(pinned = []) {
  if (reduce.matches) return;
  const impact = classifyActionImpact("shake", { count: pinned.length, reducedMotion: false });
  const amp = $(".tour-amp");
  const grid = $(".gig-board");
  if (amp) triggerImpactFrame(amp, impact, { reducedMotion: false });
  if (grid) {
    grid.animate(
      [
        { transform: "scale(.965)" },
        { transform: "translate(-7px, 2px) scale(1.015)", offset: 0.16 },
        { transform: "translate(7px, -2px)", offset: 0.32 },
        { transform: "translate(-5px, -2px)", offset: 0.48 },
        { transform: "translate(5px, 2px)", offset: 0.64 },
        { transform: "translate(-2px, 1px)", offset: 0.8 },
        { transform: "none" },
      ],
      { duration: 300, delay: impact.hitstopMs, easing: "cubic-bezier(.2,.8,.3,1)" },
    );
  }
  document.querySelectorAll(".gig-tile").forEach((t, i) => {
    if (pinned.includes(i)) {
      pop(
        t,
        [
          { transform: "scale(1)" },
          { transform: "scale(1.07)", boxShadow: "0 0 0 3px var(--lime), 0 2px var(--cut)", offset: 0.45 },
          { transform: "none" },
        ],
        280,
      );
      return;
    }
    const wave = ((i % s.size) + Math.floor(i / s.size)) * 34;
    t.animate(
      [
        { transform: "translateY(-16px) scale(.64)", opacity: 0.15 },
        { transform: "translateY(4px) scale(1.05)", opacity: 1, offset: 0.72 },
        { transform: "none", opacity: 1 },
      ],
      {
        duration: 240,
        delay: impact.hitstopMs + 35 + wave,
        easing: "cubic-bezier(.2,.85,.3,1)",
        fill: "backwards",
      },
    );
  });
}
function bounce() {
  if (reduce.matches) return;
  document.querySelectorAll(".gig-tile").forEach((t, i) => {
    const wave = ((i % s.size) + Math.floor(i / s.size)) * 28;
    t.animate(
      [
        { transform: "translateY(-10px) scale(.72)", opacity: 0.2 },
        { transform: "translateY(2px) scale(1.04)", opacity: 1, offset: 0.74 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 210, delay: wave, easing: "cubic-bezier(.2,.8,.3,1)", fill: "backwards" },
    );
  });
}
function animateShelf() {
  if (reduce.matches) return;
  document.querySelectorAll(".shelf .offer").forEach((el, idx) => {
    el.animate(
      [
        { transform: "translateY(14px) scale(.86)", opacity: 0 },
        { transform: "translateY(-3px) scale(1.03)", opacity: 1, offset: 0.72 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 220, delay: idx * 36, easing: "cubic-bezier(.2,.85,.3,1)", fill: "backwards" },
    );
  });
}
function renderPlay() {
  main.innerHTML = gig();
  arrangeBand();
  wire();
}
function liveTicket(boss, upcoming = false) {
  const label = upcoming ? "Gig 3 ahead" : s.boss === 4 ? `See ${s.marks.length} claims` : "Headliner";
  return actionBtn(
    "boss",
    badge(upcoming ? 3 : s.boss) +
      `<span><span class="billing"><b>${boss.name}</b><small>${label} ${icon("chevron", 12)}</small></span>${upcoming ? "In gig 3, each word burns its first and last tiles." : boss.hint}</span>`,
    "gig-boss live",
  );
}
function billing(id, label) {
  const foe = bosses[id];
  const words = id === 4 ? hecklerWords(s) : [];
  return `<div class="gig-boss">${badge(id, 54)}<div>
    <div class="billing"><b>${foe.name}</b><small>${label}</small></div>
    ${foe.desc}
    ${words.length ? `<details class="claims"><summary>Preview ${words.length} claimed words ${icon("chevron", 15)}</summary>${words.map((w) => `<del>${w}</del>`).join(" ")}</details>` : ""}
  </div></div>`;
}
function payout() {
  const { base, interest, spare, bonus } = s.loot;
  return `<details class="payout"><summary>${art("cash", 0, 42)}<span>Gig payout <b>+$${base + interest + spare + bonus}</b></span>
  <strong>${num(s.score)} <small>pts</small></strong>${icon("chevron", 17)}</summary>
  <div>${[
    ["Gig fee", base],
    ["Interest", interest],
    ["Unused words", spare],
    ["Band bonus", bonus],
  ]
    .map(([name, money]) => `<span>${name}<b>$${money}</b></span>`)
    .join("")}</div></details>`;
}
function shop() {
  const nextCity = s.city + Number(s.gig === 3),
    gig = (s.gig % 3) + 1;
  const foe = headliner(s.seed, nextCity);
  const title =
    gig === 1 ? place({ city: nextCity }) + " opener" : gig === 2 ? gigs[1] : bosses[foe].name;
  const cueText = "Gig " + gig + " of 3";
  return `<div class="merch">
    <div class="merch-info">
    <div class="tour-ticket" style="--city:${cityInk(s.city)}"><div><small>${place(s)} · ${gigs[s.gig - 1]} ✓</small>
    <h1>Merch Table</h1></div>${cityScene()}<b><small>Cash</small>$${s.cash}</b></div>
    ${payout()}
    <div class="band-desk"><div class="tour-label">${s.band.length ? `Your band ${icon("arrow", 15)}` : "Build your band"}<small>${s.band.length > 1 ? "Drag to move" : s.band.length ? "Tap to inspect" : "Hire your first cat"}</small></div>${band()}</div>
    ${s.pocket.length ? `<div class="gig-row cuts">${tools()}</div>` : ""}
    ${billing(foe, gig === 3 ? "Headliner · Next" : (gig === 1 ? place({ city: nextCity }) : "Later") + " · Headliner 3/3")}
    </div>
    <div class="market"><div class="shelf">${s.shop.items
      .map(({ type, id, cost, sold }, j) => {
        const name =
          type === "cat"
            ? bands[id].name
            : type === "cut"
              ? cutouts[id].name
              : type === "pack"
                ? "Type Pack"
                : tier(s, id).name + " zine";
        const fine =
          type === "zine"
            ? id + (id === 7 ? "+" : "") + " letters · Lv " + (tier(s, id).level + (sold ? 0 : 1))
            : type === "pack"
              ? "Pick 1 of 3"
              : type === "cut"
                ? "Cutout"
                : "";
        return actionBtn(
          "offer",
          `${type === "cat" ? portrait(id, true) : art(type, id, 76)}<span class="bill"><b>${name}</b>${fine ? `<small>${fine}</small>` : ""}</span><em>${sold ? "Sold" : "$" + cost}</em>`,
          "offer " + type,
          j,
          sold,
        );
      })
      .join("")}</div>
    <div class="trade">${actionBtn("reroll", icon("shuffle", 17) + "Reroll $" + (4 + s.shop.rolls), "btn secondary reroll-btn", "", s.cash < 4 + s.shop.rolls)}
    ${actionBtn("next", `<span><small>Next · ${cueText} · ${num(target(nextCity, gig, s))} pts</small>Play ${title}</span>` + icon("arrow", 20), "btn primary")}</div>
    </div></div>`;
}
function offer(j) {
  const item = s.shop.items[j];
  if (item.type === "cat") {
    const catIndex = s.shop.items
      .slice(0, j + 1)
      .filter((x) => x.type === "cat").length - 1;
    inspector = { kind: "shop", index: catIndex };
    renderInspector(0);
    return;
  }
  inspector = null;
  const { id, type, cost, choices } = item;
  const pack = type === "pack";
  const name =
    type === "cut" ? cutouts[id].name : pack ? "Type Pack" : tier(s, id).name + " zine";
  const why =
    type === "cut" && s.pocket.length === 2
      ? "Two Cutouts already packed"
      : cost > s.cash
        ? "Need $" + (cost - s.cash) + " more"
        : "";
  popup(
    name,
    feature(s, type, id) +
      `<div class="slot-caption">${pack ? "$" + cost + " per pack · " : ""}$${s.cash} in cash</div>` +
      (pack
        ? choices
            .map((x, i) => actionBtn("buy", packChoice(x), "pick-type", j + "-" + i, !!why))
            .join("") + (why ? `<strong>${why}</strong>` : "")
        : actionBtn("buy", why || "Buy · $" + cost, "btn primary", j, !!why)),
    "tour-sheet",
  );
}
function finalScreen() {
  const win = s.phase === "milestone";
  return `<div class="tour-final"><small>${city(s)} · ${place(s)} · ${gigs[s.gig - 1]}</small><h1>${win ? (s.city === 8 ? "Sold out!" : "Halfway there!") : s.city > 8 ? "What an encore!" : "Last call!"}</h1>
 <div id="final-poster" class="tour-poster-slot" role="status"><span class="poster-status">Printing tour poster…</span></div>
 <div class="tour-stats"><span><small>Total points</small>${num(s.total)}</span><span><small>Words</small>${s.count}</span>${s.word ? `<span><small>Best word</small>${s.word}</span>` : ""}</div>
 ${actionBtn(win ? "next" : "new", win ? (s.city === 8 ? "Play Encore" : "Keep touring") : "New tour", "btn primary")}
 <div class="row final-actions">${actionBtn("share", icon("share", 18) + "Share poster", "btn secondary")}${codeButton(s)}</div>
 ${win && s.city === 8 ? actionBtn("bow", "Take a bow", "btn secondary") : win ? actionBtn("leave", icon("home", 18) + "Save & go home", "btn secondary") : actionBtn("leave", icon("home", 18) + "Go home", "btn secondary")}</div>`;
}
function render() {
  board?.destroy();
  board = null;
  mode = s.pins.length ? "pin" : "";
  slots = [];
  persist();
  if (s.phase === "play") renderPlay();
  else if (s.phase === "shop") {
    stopPulse();
    main.innerHTML = shop();
    arrangeBand();
  } else {
    stopPulse();
    main.innerHTML = finalScreen();
    loadPosterSlot(s);
    if (s.phase === "milestone") confetti($(".tour-final"));
    riff(s.phase === "milestone" ? "win" : "loss");
  }
  window.scrollTo(0, 0);
}
function leave() {
  stopPulse();
  board?.destroy();
  board = null;
  inspector = null;
  s = null;
  quit();
}
async function share() {
  const activeState = s;
  popup(
    "Share tour",
    '<div id="tour-card" class="tour-poster-slot" role="status"><span class="poster-status">Making your poster…</span></div>',
    "tour-sheet tour-share-sheet",
  );
  const slot = $("#tour-card", modal);
  let ticket;
  try {
    ticket = await ensureTourTicket(activeState);
  } catch {
    if (slot.isConnected) {
      slot.innerHTML = '<span class="poster-status">Couldn’t save your tour card. Try again.</span>';
      slot.insertAdjacentHTML("afterend", actionBtn("share", "Try again", "btn primary"));
    }
    return;
  }
  if (!slot.isConnected || !modal.open) return;
  const path = tourTicketPath(ticket.id);
  const url = new URL(path, location.origin).href;
  const pngUrl = url + ".png";
  const img = document.createElement("img");
  img.className = "tour-poster";
  img.width = 1200;
  img.height = 630;
  img.alt = posterAlt(ticket.card);
  img.onload = () => {
    const dl = $("#tour-download", modal);
    if (dl) dl.hidden = false;
  };
  img.onerror = () => {
    slot.innerHTML = `<span class="poster-status">${esc(img.alt)}</span>`;
  };
  img.src = pngUrl;
  slot.replaceChildren(img);
  const native = navigator.share && (!navigator.canShare || navigator.canShare({ url }));
  slot.insertAdjacentHTML(
    "afterend",
    `<small>Friends see your score card and can replay tour <b>${esc(ticket.card.seed)}</b>.</small>` +
      (native
        ? btn("tour-send", icon("share") + "Share poster", "btn primary")
        : btn("tour-copy-link", icon("copy") + "Copy tour link", "btn primary")) +
      '<div class="daily-links">' +
      (native ? btn("tour-copy-link", icon("copy", 18) + "Copy link", "text") : "") +
      `<a id="tour-download" class="text" download="frantic-tour-${esc(ticket.card.seed)}.png" href="${pngUrl}" hidden>${icon("download", 18)}Save image</a></div>`,
  );
  const copyLink = () => copy(url, "Tour link copied");
  $("[data-action=tour-copy-link]", modal).onclick = copyLink;
  if (native) {
    $("[data-action=tour-send]", modal).onclick = async () => {
      try {
        await navigator.share({ url });
      } catch (e) {
        if (e.name !== "AbortError") await copyLink();
      }
    };
  }
}
export async function action(id, button, home) {
  quit = home;
  const a = id.slice(5),
    v = button?.dataset.value,
    i = Number(v);
  if (a === "link") return invite(button);
  if (a === "code") return enterCode();
  if (a === "copy") {
    await navigator.clipboard.writeText(v);
    return toast("Tour code copied");
  }
  if (a === "start" || a === "resume" || a === "configured") {
    const last = saved();
    if (last && a !== "configured") return mount(last);
    if (a === "resume") return home();
    return start(
      tourCode({
        seed: newSeed(),
        size: Number($('[name="tour-size"]:checked')?.value) || 4,
        remix: $('[name="tour-remix"]')?.checked,
      }),
    );
  }
  if (a === "new" && !v && s) return start(tourCode({ ...s, seed: newSeed() }));
  if (a === "new" || a === "replace") return start(v, a === "replace");
  if (!s) return;
  const wasDone = sequence?.done;
  const counting = !!sequence;
  if (sequence) stopShow();
  if ((counting && a === "list") || a === "skip" || (wasDone && a !== "menu")) return;
  if (a === "menu") return s.phase === "over" ? leave() : menu();
  if (a === "help") return help();
  if (a === "scores" || a === "list") return scoreTableSheet("scores");
  if (a === "roster") return scoreTableSheet("roster");
  if (a === "inspect-cat") return inspectCollection(i);
  if (a === "browse-all") return inspectCollection(i, "cat-next");
  if (a === "calc-len") {
    calcLength = i;
    if (!updateScoreCalculatorInPlace()) scoreTableSheet("scores");
    return;
  }
  if (a === "calc-mod") {
    calcFinish = v || "";
    if (!updateScoreCalculatorInPlace()) scoreTableSheet("scores");
    return;
  }
  if (a === "cat-prev") return stepInspector(-1, "cat-prev");
  if (a === "cat-next") return stepInspector(1, "cat-next");
  if (a === "leave") return leave();
  if (a === "share") return share();
  if (a === "send" || a === "copy-link") return;
  if (a === "end")
    return popup(
      "End this tour?",
      `<p>Save this result to My games and retire the band.</p>` +
        actionBtn("bow", "End tour", "btn primary") +
        btn("close", "Keep playing", "btn secondary"),
      "tour-sheet",
    );
  if (a === "bow") {
    record();
    s.phase = "over";
    modal.close();
    return render();
  }
  if (a === "boss") {
    const id = s.boss < 0 ? 3 : s.boss;
    const foe = bosses[id];
    return popup(
      s.boss < 0 ? "Gig 3 · " + foe.name : foe.name,
      `<div class="gig-boss">${badge(id)}<div>${foe.desc}</div></div>` +
        (s.marks.length
          ? `<div class="claims"><h3>Claimed words</h3>${s.marks.map((w) => `<del>${w}</del>`).join(" ")}</div>`
          : "") +
        btn("close", "Back to the gig", "btn primary"),
      "tour-sheet",
    );
  }
  if (a === "bag") return bag();
  if (a === "speed") {
    speed = speed === 4 ? 1 : speed * 2;
    save("tour.speed", speed);
    const tip = speedTip();
    button.innerHTML = `${icon("speed", 14)}<b>${speed}×</b><span>Speed</span>`;
    button.setAttribute("aria-label", tip);
    button.setAttribute("title", tip);
    pop(button, [{ transform: "scale(.82)" }, { transform: "scale(1.12)", offset: 0.5 }, { transform: "none" }], 160);
    return;
  }
  if (a === "cat") return catInfo(i);
  if (a === "left" || a === "right") {
    const dir = a === "left" ? -1 : 1;
    if (!move(s, i, dir)) return;
    const nextIndex = i + dir;
    riff("pin");
    render();
    const moved = document.querySelectorAll(".band-cat")[nextIndex];
    pop(
      moved,
      [{ transform: "scale(.78)" }, { transform: "scale(1.15)", offset: 0.65 }, { transform: "scale(1)" }],
      260,
    );
    inspector = { kind: "band", index: nextIndex };
    renderInspector(0, { silent: true, focusAction: a });
    return;
  }
  if (a === "sell") sell(s, i);
  if (a === "offer") return offer(i);
  let bought = null;
  if (a === "buy") {
    const [j, pick] = v.split("-").map(Number);
    const purchased = s.shop?.items[j];
    if (!buy(s, j, pick)) return;
    bought = { type: purchased.type, j };
    riff("shop");
  }
  if (a === "reroll") {
    reroll(s);
    riff("shake");
  }
  if (a === "next") {
    next(s);
    riff(s.phase === "shop" ? "shop" : "open");
  }
  if (a === "cut") {
    const c = cutouts[s.pocket[i]];
    return popup(
      c.name,
      cutCard(s, c.id) +
        (s.phase === "play"
          ? actionBtn("use", "Pick a tile", "btn primary", i)
          : '<div class="slot-caption">Use during a gig</div>') +
        actionBtn("discard", "Discard", "btn danger", i),
      "tour-sheet cut-sheet",
    );
  }
  if (a === "discard") discard(s, i);
  if (a === "submit") return board.submit();
  if (a === "clear") return board.reset();
  if (a === "pin" || a === "use") {
    modal.close();
    board?.destroy();
    board = null;
    if (a === "use") s.pins = [];
    mode = a === "pin" ? "pin" : "cut";
    slots = [];
    cutIndex = i;
    wire();
    return;
  }
  if (a === "cancel") s.pins = [];
  let shakenPins = [];
  if (a === "shake") {
    shakenPins = s.pins.slice();
    if (!shake(s)) return toast("Unpin a tile first.");
    riff("shake");
  }
  modal.close();
  render();
  if (a === "shake") shakeBoard(shakenPins);
  if (a === "next") bounce();
  if (a === "reroll") animateShelf();
  if (a === "next" && s.phase === "play") {
    pop(
      $(".city-scene svg"),
      [
        { transform: "translateY(75%)" },
        { transform: "translateY(-4%)", offset: 0.78 },
        { transform: "none" },
      ],
      440,
    );
    pop(
      $(".gig-boss>svg"),
      [
        { transform: "rotate(14deg) scale(1.55)", opacity: 0 },
        { transform: "rotate(-6deg) scale(.9)", offset: 0.69 },
        { transform: "none" },
      ],
      410,
    );
  }
  if (bought) {
    pop(
      $(".tour-ticket>b"),
      [{ transform: "scale(.75)" }, { transform: "scale(1.16)", offset: 0.65 }, { transform: "scale(1)" }],
      260,
    );
    if (bought.type === "cat") {
      const hired = document.querySelectorAll(".band-cat")[s.band.length - 1];
      pop(
        hired,
        [
          { transform: "scale(.35) translateY(16px)", opacity: 0 },
          { transform: "scale(1.18) translateY(-6px)", opacity: 1, offset: 0.62 },
          { transform: "none", opacity: 1 },
        ],
        340,
      );
      floatTag(hired, "HIRED!", "cash");
    } else if (bought.type === "zine") {
      const offerBtn = document.querySelectorAll(".shelf .offer")[bought.j];
      pop(offerBtn, [{ transform: "scale(.94)" }, { transform: "scale(1.06)", offset: 0.5 }, { transform: "none" }], 260);
      floatTag(offerBtn, "LV UP!", "mult");
    } else if (bought.type === "cut") {
      const cutBtn = document.querySelectorAll(".cuts .use-cut")[s.pocket.length - 1];
      pop(cutBtn, [{ transform: "scale(.6)" }, { transform: "scale(1.14)", offset: 0.62 }, { transform: "none" }], 280);
    } else if (bought.type === "pack") {
      const bagBtn = $(".bag-key");
      pop(bagBtn, [{ transform: "scale(.85)" }, { transform: "scale(1.16)", offset: 0.55 }, { transform: "none" }], 280);
      floatTag(bagBtn, "+1 TILE", "chip");
    }
  }
}
