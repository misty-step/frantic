import { avatar, bandAvatar } from "./avatars.js";
import { isMember } from "./account.js";
import { formatMoneyballShare } from "./stats.js";
import { bands } from "./tour-meta.js";
import { btn, clock, esc, icon, nameTag } from "./ui.js";

export { formatMoneyballShare };

export const catInks = [
  "#96eadf",
  "#ff966d",
  "#96eadf",
  "#ff9cce",
  "#bdb1ff",
  "#d0fb37",
  "#ffcc41",
  "#ffcc41",
  "#bdb1ff",
  "#ff7a45",
  "#d0fb37",
  "#ff966d",
];

export const fmtNum = (n) => Number(n || 0).toLocaleString("en-US");
export const fmtCompact = (n) => {
  const v = Number(n || 0);
  if (v >= 1000000) return (v / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
  if (v >= 100000) return Math.round(v / 1000) + "k";
  return v.toLocaleString("en-US");
};
export const fmtPct = (v) => (v === null || v === undefined ? "—" : `${v}%`);
export const qty = (n, word) => `${fmtNum(n)} ${word}${n === 1 ? "" : "s"}`;

export const stampDay = (day, options = { month: "short", day: "numeric", year: "numeric" }) =>
  new Date(day).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });

export const fmtDate = (g) =>
  g.kind === "daily" && g.day
    ? stampDay(g.day)
    : new Date(g.ended).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });

export function catPortrait(id, size = 32) {
  return `<span class="mb-cat-frame" style="--stock:${catInks[id % catInks.length]};--sz:${size}px">${bandAvatar(id)}</span>`;
}

export function bandLineupHtml(ids = [], size = 30) {
  if (!ids?.length) return `<span class="mb-muted">Solo stage (no cats hired)</span>`;
  return `<div class="mb-lineup">${ids
    .map(
      (id) =>
        `<span class="mb-cat-pill" title="${esc(bands[id]?.name || "")}">${catPortrait(id, size)}<span>${esc(bands[id]?.name || "")}</span></span>`,
    )
    .join("")}</div>`;
}

export function profileBar(who, requests, saved, shareable = false) {
  const shareButton = shareable
    ? btn("mb-share", icon("share", 17) + "<span>Share stats</span>", "mb-share-btn")
    : "";
  return (
    `<div class="profile mb-profile">` +
    (isMember()
      ? btn(
          "daily-edit",
          avatar(who.cat, who.look) +
            `<span><strong>${esc(who.name)}</strong><small>${who.handle ? "@" + esc(who.handle) : "Edit profile"}</small></span>` +
            icon("pencil", 16),
          "edit-identity",
          'aria-label="Edit profile"',
        )
      : nameTag(who)) +
    `<div class="mb-profile-actions">` +
    shareButton +
    (isMember()
      ? btn(
          "daily-friends",
          icon("group", 19) +
            "Friends" +
            (requests ? `<b aria-label="${qty(requests, "request")}">${requests}</b>` : ""),
          "friends-entry",
        )
      : `<small class="guest-label">Guest</small>`) +
    `</div></div>` +
    (!isMember()
      ? btn(
          "daily-key",
          icon("key", 18) + "Create account or sign in" + icon("arrow", 18),
          "save-games",
        )
      : "") +
    (!saved ? `<p class="mb-sync-note" role="status">Some games are saved locally and waiting to sync.</p>` : "")
  );
}

export function resumeStrip(activeDaily = [], activeTour = null) {
  const parts = [];
  for (const { day } of activeDaily || []) {
    parts.push(
      btn(
        "daily-open",
        icon("clock", 17) + `<span>Resume Daily · ${stampDay(day, { month: "short", day: "numeric" })}</span>` + icon("arrow", 16),
        "mb-resume-pill mb-resume-daily",
        `data-day="${esc(day)}"`,
      ),
    );
  }
  if (activeTour) {
    parts.push(
      btn(
        "tour-resume",
        icon("bolt", 17) +
          `<span>Resume Tour · ${esc(activeTour.cityName)} (${esc(activeTour.gigName)}) · ${fmtNum(activeTour.total)} pts</span>` +
          icon("arrow", 16),
        "mb-resume-pill mb-resume-tour",
      ),
    );
  }
  return parts.length ? `<div class="mb-resume-bar">${parts.join("")}</div>` : "";
}

function outcomeBadge(g) {
  if (g.kind === "tour") {
    return g.won
      ? `<span class="mb-tag mb-tag-win">Brooklyn clear</span>`
      : `<span class="mb-tag mb-tag-muted">City ${g.city}</span>`;
  }
  if (g.kind === "party") {
    if (g.outcome === "win") return `<span class="mb-tag mb-tag-win">Win</span>`;
    if (g.outcome === "draw") return `<span class="mb-tag mb-tag-draw">Draw</span>`;
    if (g.outcome === "loss") return `<span class="mb-tag mb-tag-loss">Loss</span>`;
  }
  if (g.kind === "daily") {
    return g.size === 5
      ? `<span class="mb-tag mb-tag-violet">5×5 Big</span>`
      : `<span class="mb-tag mb-tag-muted">4×4</span>`;
  }
  return `<span class="mb-tag mb-tag-muted">${g.size}×${g.size}</span>`;
}

function ordinal(n) {
  const num = Number(n) || 1;
  const mod100 = num % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
  const mod10 = num % 10;
  if (mod10 === 1) return `${num}st`;
  if (mod10 === 2) return `${num}nd`;
  if (mod10 === 3) return `${num}rd`;
  return `${num}th`;
}

export function matchRow(g) {
  const daily = g.kind === "daily";
  const modeTitle =
    g.kind === "tour"
      ? `Tour · ${esc(g.cityName)}`
      : daily
        ? "Daily puzzle"
        : g.kind === "party"
          ? g.players > 1
            ? `Multiplayer · ${ordinal(g.place)} of ${g.players}`
            : "Multiplayer · Solo room"
          : "Solo practice";
  const subMeta = [
    fmtDate(g),
    g.rounds > 1 ? (g.completed ? `${g.rounds} rounds` : `Rd ${g.round}/${g.rounds}`) : "",
    g.bestWord ? g.bestWord : g.longestWord ? g.longestWord : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const title = `<span class="mb-row-main"><strong>${modeTitle} ${outcomeBadge(g)}</strong><small>${esc(subMeta)}</small></span>`;
  const score = `<span class="mb-row-score"><b>${fmtNum(g.points)} pts</b><small>${qty(g.count, "word")}</small></span>`;

  if (daily) {
    return btn(
      "daily-open",
      icon("calendar", 19) + title + score + icon("chevron", 16),
      "game-row mb-row mb-row-daily",
      `data-day="${esc(g.day)}"`,
    );
  }
  if (g.kind === "tour") {
    const details = [
      g.won ? "Brooklyn cleared" : `Stopped at ${g.cityName}`,
      `Gig ${g.gig}/3`,
      `${g.size}×${g.size}`,
      g.remix ? "Remix board" : "Standard board",
      g.shakes ? `${g.shakes} shake${g.shakes === 1 ? "" : "s"}` : "",
      g.cashEarned ? `$${g.cashEarned} earned` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const wordNote = g.bestWord
      ? `Best word <b>${esc(g.bestWord)}</b> · ${fmtNum(g.bestPoints)} pts`
      : "No best word recorded";
    const longNote =
      g.longestWord && g.longestWord !== g.bestWord
        ? ` · Longest <b>${esc(g.longestWord)}</b> (${g.longestWord.length})`
        : "";
    return `<details class="past-game mb-past"><summary class="game-row mb-row mb-row-tour">${icon("bolt", 19)}${title}${score}${icon("chevron", 16)}</summary>
      <div class="mb-past-body">
        <small>${esc(details)}</small>
        <small>${wordNote}${longNote}</small>
        ${g.band?.length ? `<div class="mb-past-band">${bandLineupHtml(g.band, 24)}</div>` : ""}
        ${g.seed ? btn("tour-link", icon("rotate", 15) + "Replay " + esc(g.seed), "text mb-replay-btn", `data-seed="${esc(g.seed)}"`) : ""}
      </div></details>`;
  }

  const settings = `${g.mode === "dibs" ? "First Dibs" : "Classic"} · ${g.size}×${g.size} · ${g.min}+ letters · ${clock(g.seconds)}`;
  const highlights = g.topWords?.length
    ? `<div class="mb-word-chips">${g.topWords.map((w) => `<span>${esc(w)}</span>`).join("")}</div>`
    : "";
  const discovery = g.discoveryPct !== null ? ` · ${g.discoveryPct}% of board` : "";
  const longestText = g.longestWord
    ? `${esc(g.longestWord)} (${g.longest} letters)`
    : qty(g.longest, "letter");
  const roundBreakdown =
    g.kind === "party" && g.roundPoints?.length > 1
      ? `<small>Rounds · ${g.roundPoints.map((rp) => `Rd ${rp.round}: ${fmtNum(rp.points)} pts`).join(" · ")}</small>`
      : "";
  return `<details class="past-game mb-past"><summary class="game-row mb-row mb-row-${g.kind}">${icon(g.kind === "party" ? "group" : "solo", 19)}${title}${score}${icon("chevron", 16)}</summary>
    <div class="mb-past-body">
      <small>${esc(settings)}${esc(discovery)}</small>
      <small>Longest word · ${longestText}${g.kind === "party" ? ` · Match total · ${fmtNum(g.total)} pts` : ""}</small>
      ${roundBreakdown}
      ${highlights}
    </div></details>`;
}

export function emptyModeCard(title, detail, actionId, actionLabel, iconName = "bolt") {
  return `<div class="mb-empty">
    <strong>${esc(title)}</strong>
    <p>${esc(detail)}</p>
    ${actionId ? btn(actionId, icon(iconName, 17) + actionLabel + icon("arrow", 16), "btn primary mb-empty-cta") : ""}
  </div>`;
}
