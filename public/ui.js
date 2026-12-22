import { avatar } from "./avatars.js";
import { springFromRatio, runSprings, stepSpring } from "./manaburn/src/springs.mjs";
export const $ = (s, el = document) => el.querySelector(s);
export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "&": "&amp;" })[c],
  );
export const get = (k, def = "") => {
  try {
    return localStorage.getItem("frantic." + k) ?? def;
  } catch {
    return def;
  }
};
export const save = (k, v) => {
  try {
    localStorage.setItem("frantic." + k, v);
  } catch {}
};
export const reduce = matchMedia("(prefers-reduced-motion: reduce)");
export const clock = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
const paths = {
  qr: "M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM14 14h3v3h-3zM21 14v2m-7 5h2m4-2v2h1",
  bell: "M4 17h16l-2-4V9a6 6 0 0 0-12 0v4Zm6 3q2 3 4 0M12 3V1",
  pencil: "m4 16 13-13 4 4-13 13-5 1Zm10-10 4 4",
  dice: "M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm2 4h.1M17 7h.1M12 12h.1M7 17h.1M17 17h.1",
  undo: "M4 4v6h6M4 10a8 8 0 1 1 1 7",
  calendar: "M3 6q0-2 2-2h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2ZM7 2v4m10-4v4M3 9h18M9 15l2 2 4-4",
  history: "M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l4 2",
  key: "M16 3a5 5 0 1 1-3 9l-9 9-2-2 2-2-1-1 2-2 1 1 4-4a5 5 0 0 1 6-8Z M16 7h.1",
  sound: "M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8M19 5q7 7 0 14",
  mute: "M3 9h4l5-5v16l-5-5H3ZM16 9l6 6m0-6-6 6",
  settings:
    "M4 7h8m6 0h2M4 17h2m6 0h8M12 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M6 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  help: "M2 12a10 10 0 1 1 20 0 10 10 0 1 1-20 0M9 9c0-4.5 7-4.5 6 .4-.3 1.7-3 1.5-3 4M12 17h.01",
  back: "M20 12H4m7-7-7 7 7 7",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  close: "M5 5l14 14M19 5 5 19",
  join: "M4 9h16M4 15h16M10 4 7 20M17 4l-3 16",
  group:
    "M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M1 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1m1-15a3.5 3.5 0 0 1 0 7m2 3q5 0 5 5",
  solo: "M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0M5 20v-2q0-5 7-5t7 5v2Z",
  bolt: "M14 2 4 14h7l-1 8 10-12h-7Z",
  clock: "M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M10 2h4M12 10v4l3 1M18 8l2-2",
  download: "M4 15v6h16v-6M12 3v13m-5-5 5 5 5-5",
  share: "M5 10v10h14V10M12 15V2m-5 5 5-5 5 5",
  copy: "M9 9h12v12H9ZM15 5V3H3v12h2",
  check: "M4 12l5 5L20 6",
  rotate: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
  shuffle: "M4 6h2c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 3-2m6-8q1-2 3-2h3m-3-3 3 3-3 3",
  trophy: "M6 3h12v6a6 6 0 0 1-12 0ZM12 15v5m-5 1h10M6 5H2q0 6 4 6m12-6h4q0 6-4 6",
  flag: "M5 22V3q4-2 8 0t8 0v10q-4 2-8 0t-8 0",
  play: "M6 3v18l14-9Z",
  speed: "M13 19l9-7-9-7v14ZM2 19l9-7-9-7v14Z",
  length: "M3 7h18v10H3ZM7 7v4m5-4v3m5-3v4",
  chevron: "M6 9l6 6 6-6",
  bounty: "M12 2v5m0 10v5M2 12h5m10 0h5M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 12h.01",
  golden: "M8 3h8l5 7-9 11-9-11ZM3 10h18M9 10l3-7 3 7-3 11Z",
  quake: "M2 12h5l3-8 4 16 3-8h5",
  fog: "M3 8h12m-8 4h14M3 16h11m4 0h2M3 12h.1M19 8h2",
  book: "M12 6q-4-3-10-1v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14",
  table: "M3 5h18v14H3ZM3 10h18M9 10v9M15 10v9",
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z",
  grid: "M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z",
};
export const icon = (k, size = 22) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>';
export const btn = (id, label, cls = "btn", extra = "") =>
  '<button type="button" data-action="' +
  id +
  '" class="' +
  cls +
  '" ' +
  extra +
  ">" +
  label +
  "</button>";
export const ib = (id, k, label) =>
  btn(id, icon(k), "ib", 'aria-label="' + esc(label) + '" title="' + esc(label) + '"');
export const nameTag = (p) =>
  avatar(p.cat ?? p.seat, p.look) + "<strong>" + esc(p.name) + "</strong>";
export const modal = $("#modal");
export function popup(title, content, kind = "", back) {
  modal.className = kind;
  modal.innerHTML =
    '<div class="row">' +
    (back ? ib("sheet-back", "back", "Back") : "") +
    '<h2 id="mt">' +
    esc(title) +
    "</h2>" +
    ib("close", "close", "Close") +
    "</div>" +
    content;
  modal.setAttribute("aria-labelledby", "mt");
  if (!modal.open) modal.showModal();
  if (back) {
    const button = $('[data-action="sheet-back"]', modal);
    button.goBack = back;
    button.focus({ preventScroll: true });
  }
  modal.scrollTop = 0;
}
// Keep the current view as the dialog heading. Only the other view is a button.
export function playerPanel(view, content) {
  const games = view === "games";
  popup(games ? "My games" : "Settings", content, "daily-sheet player-sheet " + view);
  const heading = $("#mt", modal);
  heading.insertAdjacentHTML(
    games ? "afterend" : "beforebegin",
    btn(games ? "prefs" : "games", games ? "Settings" : "My games", "switch-view"),
  );
  $(".switch-view", modal).focus({ preventScroll: true });
}

export function pop(el, scale = 0.8) {
  if (!el || reduce.matches) return;
  const s = springFromRatio(430, 0.56, scale);
  s.t = 1;
  runSprings((dt) => {
    if (!el.isConnected) return true;
    const done = stepSpring(s, dt);
    el.style.scale = done ? "" : s.x;
    return done;
  });
}
let noticeTimeout;
export function toast(message) {
  const node =
    $("#notice") || Object.assign(document.createElement("div"), { id: "notice", role: "status" });
  (modal.open ? modal : document.body).append(node);
  node.textContent = message;
  node.classList.add("shown");
  clearTimeout(noticeTimeout);
  noticeTimeout = setTimeout(() => node.classList.remove("shown"), 2800);
}
export const update = (node, html) => {
  if (node && node._html !== html) {
    node.innerHTML = html;
    node._html = html;
  }
};
export const wordOf = (board, path) => path.map((i) => board[i]).join("");
export const mode = (s) => (s.mode === "dibs" ? "First Dibs" : "Classic");
export const strip = (s) =>
  [
    mode(s),
    s.size + "×" + s.size,
    clock(s.seconds),
    s.rounds + " round" + (s.rounds === 1 ? "" : "s"),
  ].join(" · ");
export const mods = (s) =>
  [
    s.bounty && "Bounty",
    s.golden && "Golden tile",
    s.fog && "Fog",
    s.quake && s.seconds > 45 && "Quake",
  ]
    .filter(Boolean)
    .join(" + ");
export const person = (r, n) => r.players.find((p) => p.seat === n);

export function tileGrid(board, interactive = false, gold = -1) {
  const n = Math.sqrt(board.length);
  return (
    '<div class="grid ' +
    (interactive ? "live" : "mini") +
    '" style="--n:' +
    n +
    '">' +
    board
      .map((v, i) => {
        const tag = interactive ? "button" : "div";
        return (
          "<" +
          tag +
          ' class="tile ' +
          (i === gold ? "gold" : "") +
          '" data-i="' +
          i +
          '"><span>' +
          (v === "QU" ? "Qu" : v) +
          "</span></" +
          tag +
          ">"
        );
      })
      .join("") +
    '<svg viewBox="0 0 100 100" class="trail" aria-hidden="true"><polyline points="" /></svg></div>'
  );
}
export function trace(el, path, fog = []) {
  const tiles = el.querySelectorAll(".tile"),
    n = Math.sqrt(tiles.length);
  const xy = (i) => [i % n, Math.floor(i / n)];
  tiles.forEach((tile, i) => {
    const active = path.includes(i),
      end = i === path.at(-1);
    tile.classList.toggle("marked", active);
    tile.classList.toggle("end", end);
    const hidden =
      fog.includes(i) && !path.some((j) => xy(i).every((v, k) => Math.abs(v - xy(j)[k]) <= 1));
    tile.classList.toggle("fog", hidden);
    tile.setAttribute(
      "aria-label",
      hidden ? "Hidden letter" : tile.textContent + (active ? ", selected" : ""),
    );
  });
  el.querySelector("polyline").setAttribute(
    "points",
    path
      .map((i) =>
        xy(i)
          .map((x) => ((x + 0.5) * 100) / n)
          .join(","),
      )
      .join(" "),
  );
}

// Chrome on desktop Linux crashes the tab when the system share sheet opens. Its user agent can
// claim to be a phone, so check the platform too, and copy the link there instead.
export const canShare = (data) => {
  const { userAgent, platform, share } = navigator;
  if (typeof share !== "function") return false;
  const linux =
    /Linux (x86|i\d86)/.test(platform) || (/Linux/.test(userAgent) && !/Android/.test(userAgent));
  if (linux && !/CrOS/.test(userAgent) && /\[native code\]/.test(Function.prototype.toString.call(share)))
    return false;
  return !navigator.canShare || navigator.canShare(data);
};
// "1 point", "2 points"
export const plural = (n, noun) => `${n} ${noun}${String(n) === "1" ? "" : "s"}`;
