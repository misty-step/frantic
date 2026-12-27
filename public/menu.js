import { openFilm } from "./film.js";
import { isMember } from "./account.js";
import {
  $,
  esc,
  btn,
  icon,
  ib,
  modal,
  popup,
  playerPanel,
  strip,
  mods,
  tileGrid,
  trace,
  get,
  nameTag,
  update,
} from "./ui.js";

import { MAX_SEATS } from "./capacity.js";
import qr from "./qr/qrcode.mjs";
export function home() {
  return (
    '<section class="home"><h1 class="cover"><img src="/copy-cats.webp" width="1254" height="888" fetchpriority="high" draggable="false" alt="Frantic"></h1>' +
    '<div class="start"><h2>Find the words <br>your friends <em>miss.</em></h2>' +
    '<div class="actions">' +
    btn("host", icon("group", 26) + "Host a game" + icon("arrow"), "btn primary") +
    btn("join", icon("join", 26) + "Join a game" + icon("arrow")) +
    btn(
      "daily",
      icon("calendar", 26) + "Daily puzzle" + icon("arrow"),
      "btn daily-ticket",
      'aria-haspopup="dialog"',
    ) +
    "</div>" +
    '<div class="side">' +
    btn("solo", icon("solo", 20) + "Play solo", "text", "data-live-feel") +
    btn("trailer", icon("play", 18) + "Watch trailer", "text", 'aria-haspopup="dialog"') +
    "</div></div></section>"
  );
}
const option = (field, val, label, chosen) =>
  btn(
    "opt",
    label,
    "opt",
    'aria-pressed="' + (chosen === val) + '" data-field="' + field + '" data-value="' + val + '"',
  );
const choices = (field, label, choices, current) =>
  '<div class="setting"><div class="label">' +
  label +
  '</div><div class="segments">' +
  choices.map(([v, l]) => option(field, v, l, current)).join("") +
  "</div></div>";
const toggle = (key, label, desc, checked, art = "") =>
  '<label class="toggle">' +
  (art ? icon(art) : "") +
  "<span><b>" +
  label +
  "</b><small>" +
  desc +
  '</small></span><input type="checkbox" name="' +
  key +
  '" ' +
  (checked ? "checked" : "") +
  "></label>";
export function boardLabel(size) {
  const grid =
    '<svg viewBox="0 0 36 36" aria-hidden="true">' +
    Array.from({ length: size * size }, (_, i) => {
      const step = 36 / size;
      return (
        '<rect x="' +
        ((i % size) * step + 0.8) +
        '" y="' +
        (Math.floor(i / size) * step + 0.8) +
        '" width="' +
        (step - 1.6) +
        '" height="' +
        (step - 1.6) +
        '" rx="1.2"/>'
      );
    }).join("") +
    "</svg>";
  return grid + size + " × " + size;
}
function pick(name, title, art, values, current) {
  return (
    '<label class="rule-pick">' +
    icon(art) +
    "<span>" +
    title +
    "</span>" +
    '<select name="' +
    name +
    '" aria-label="' +
    title +
    '">' +
    values
      .map(
        ([v, label]) =>
          '<option value="' +
          v +
          '"' +
          (v === current ? " selected" : "") +
          ">" +
          label +
          "</option>",
      )
      .join("") +
    "</select>" +
    icon("chevron", 16) +
    "</label>"
  );
}
export function rulesForm(s, solo = false) {
  const scoring = solo
    ? ""
    : pick(
        "mode",
        "Scoring",
        "trophy",
        [
          ["classic", "Classic"],
          ["dibs", "First Dibs"],
        ],
        s.mode,
      ) + '<small id="modeInfo"></small>';
  const rounds = solo
    ? ""
    : pick(
        "rounds",
        "Rounds",
        "flag",
        [
          [1, "1 round"],
          [3, "3 rounds"],
          [5, "5 rounds"],
        ],
        s.rounds,
      );
  return (
    '<div class="board-sizes" role="group" aria-label="Board size">' +
    [4, 5, 6].map((n) => option("size", n, boardLabel(n), s.size)).join("") +
    "</div>" +
    scoring +
    pick(
      "min",
      "Minimum",
      "length",
      [3, 4, 5, 6].map((n) => [n, n + " letters"]),
      s.min,
    ) +
    pick(
      "seconds",
      "Time per round",
      "clock",
      [
        [30, "30 sec"],
        [45, "45 sec"],
        [60, "1 min"],
        [90, "90 sec"],
        [120, "2 min"],
        [180, "3 min"],
      ],
      s.seconds,
    ) +
    rounds +
    '<details class="extras"><summary>' +
    icon("bolt") +
    'Extras<span id="extra-count"></span>' +
    icon("chevron", 16) +
    "</summary>" +
    toggle("bounty", "Bounty word", "Hidden word worth +10.", s.bounty, "bounty") +
    '<div id="twist" class="label"></div>' +
    toggle("golden", "Golden tile", "Use it for double points.", s.golden, "golden") +
    toggle("quake", "Board quake", "Outer ring shifts at 45s.", s.quake, "quake") +
    toggle("fog", "Fog tiles", "Swipe nearby to reveal.", s.fog, "fog") +
    "</details>"
  );
}
const twist = (s) => (s.rounds === 1 ? "Round twists" : "Twists from round two");
export const ruleText = (s) =>
  s.mode === "dibs"
    ? "Claim words first. Everyone sees them right away."
    : "Only words nobody else found score points.";
export function refreshOptions(s) {
  if ($("#twist")) {
    $("#twist").textContent = twist(s);
    const count = [s.bounty, s.golden, s.quake, s.fog].filter(Boolean).length;
    $("#extra-count").textContent = count ? count + " on" : "Off";
    const quake = $("[name=quake]");
    quake.disabled = s.seconds <= 45;
    if (quake.disabled) quake.checked = false;
    $("small", quake.closest("label")).textContent = quake.disabled
      ? "Needs at least 1 minute."
      : "Outer ring shifts at 45s.";
  }
  if ($("#modeInfo")) $("#modeInfo").textContent = ruleText(s);
}
export function openTrailer(sound) {
  openFilm(
    {
      title: "Launch trailer",
      wide: "/trailer/wide-60184a57dd.mp4",
      vertical: "/trailer/vertical-c942c85eef.mp4",
      track: "/films/launch.en.vtt",
    },
    sound,
  );
}
function settingLink(action, art, title, detail) {
  return btn(
    action,
    icon(art) + "<span>" + title + "<small>" + detail + "</small></span>" + icon("chevron", 16),
    "setting-link",
  );
}

export function openSettings(theme, sound, volume, pulse, haptic, full) {
  const shownVol = sound ? volume : 0;
  const volText = sound ? volume + "%" : "Muted";
  const deviceControls =
    choices(
      "theme",
      "Appearance",
      [
        ["system", "System"],
        ["light", "Light"],
        ["dark", "Dark"],
      ],
      theme,
    ) +
    toggle("sound", "Sound", "Play tile notes and game cues.", sound) +
    `<label class="volume-row${sound ? "" : " muted"}">
      <span class="volume-head"><b>Volume</b><output class="volume-val">${volText}</output></span>
      <input type="range" name="volume" min="0" max="100" step="5" value="${shownVol}" style="--vol:${shownVol}%" aria-label="Sound volume" aria-valuetext="${volText}">
    </label>` +
    `<label class="toggle"><span><b>Combo beat</b><small>Gentle rising beat during word combos.</small></span><input type="checkbox" name="pulse" ${pulse ? "checked" : ""} ${sound ? "" : "disabled"}></label>` +
    toggle("haptic", "Haptics", "Vibrate on supported phones.", haptic);
  const doneButton = btn("close", "Done", "btn primary");
  // Never interrupt a running game or wait for the account service to change device settings.
  if (!full) return popup("Settings", deviceControls + doneButton);
  const player = isMember()
    ? settingLink("daily-edit", "pencil", "Edit profile", "Name, handle and cat") +
      settingLink("daily-reminder", "bell", "Notifications", "Daily and friend alerts") +
      settingLink("daily-key", "key", "Account", "Passkey and sign out")
    : settingLink(
        "daily-key",
        "key",
        "Sign in",
        "Sync streaks and stats, add friends, get alerts",
      );
  playerPanel(
    "preferences",
    `<div class="prefs-body">
      <div class="prefs-grid">
        <section class="prefs-group" aria-label="Account and alerts">
          <div class="label prefs-heading">Account</div>
          ${player}
        </section>
        <section class="prefs-group" aria-label="Device controls">
          ${deviceControls}
        </section>
      </div>
      <div class="prefs-foot">${doneButton}</div>
    </div>`,
  );
}
export function how() {
  popup(
    "How to play",
    '<p>Race your friends on the same board. In Classic, any word two or more players find scores zero for everyone. The highest score wins.</p><div class="example">' +
      tileGrid(["F", "E", "L", "I", "A", "S", "K", "D", "N", "T", "B", "O", "V", "P", "Y", "R"]) +
      "<div><strong>FAST</strong><p>Link at least three letters, even diagonally. Lift to play. Trace back to undo.</p></div></div>" +
      "<p>Use each tile once per word. Swipe through neighboring tiles or tap them in order. Qu counts as two letters. When tapping, tap the last tile again to submit.</p>" +
      "<table><tr><th>Letters</th><td>3–4</td><td>5</td><td>6</td><td>7</td><td>8+</td></tr><tr><th>Points</th><td>1</td><td>2</td><td>3</td><td>5</td><td>11</td></tr></table>" +
      "<p>In <b>First Dibs</b>, the first person to claim a word keeps it.</p>" +
      "<small>On a keyboard, type the letters, or move with the arrow keys and select with Space. Enter submits, Backspace undoes a letter and Escape clears.</small>" +
      btn("close", "Got it", "btn primary"),
  );
  const el = $(".mini");
  let frame = 0;
  function loop() {
    if (!el.isConnected || !modal.open) return;
    trace(el, [0, 4, 5, 9].slice(0, (frame % 7) + 1));
    frame++;
    setTimeout(loop, 360);
  }

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) trace(el, [0, 4, 5, 9]);
  else loop();
}
export const nickname = (value) =>
  '<label class="field">Your name<input id="nickname" name="name" autocomplete="nickname" autocapitalize="words" placeholder="Enter your name" required maxlength="24" value="' +
  esc(value) +
  '"></label>';
export function entry(kind, code = "", name = get("name")) {
  let host = kind === "host";
  popup(
    host ? "Host a game" : "Join a game",
    '<form id="entry" data-kind="' +
      kind +
      '">' +
      (host
        ? ""
        : '<label class="field">Room code<input class="code-input" name="code" required autocapitalize="characters" autocomplete="off" maxlength="4" minlength="4" spellcheck="false" placeholder="ABCD" value="' +
          esc(code) +
          '"></label>') +
      '<div class="identity"><div id="portrait"></div>' +
      nickname(name) +
      '</div><div id="cats" role="group" aria-label="Choose your cat" hidden></div>' +
      '<p class="error" role="alert"></p><button class="btn primary">' +
      (host ? "Create room" : "Join game") +
      icon("arrow") +
      "</button></form>" +
      (host
        ? '<small class="center">Up to ' +
          MAX_SEATS +
          " players. Choose rules in the lobby.</small>"
        : ""),
  );
  // The dialog would focus its Close button. Start on the next thing to fill in.
  if (!host) $(code ? "#nickname" : ".code-input", modal).focus({ preventScroll: true });
}
export const invite = (code) => location.origin + "/?room=" + code;
export function lobby(r) {
  if (!$("#lobby")) {
    const codeImage = qr(0, "M");
    codeImage.addData(invite(r.code));
    codeImage.make();
    $("main").innerHTML =
      '<section class="panel" id="lobby"><div class="invite"><div><div class="label">Room code</div><h1>' +
      r.code +
      '</h1><div class="share">' +
      btn("share", icon("share", 18) + " Invite", "text") +
      btn("copy", icon("copy", 18) + " Copy link", "text") +
      '</div></div><div class="qr" aria-label="Scan to join" role="img">' +
      codeImage.createSvgTag({ scalable: true }) +
      '</div></div><div id="roster"></div><div id="setup"></div></section>';
  }
  const host = r.host === r.me;
  const previousRoster = $(".roster");
  const scrollTop = previousRoster?.scrollTop;
  update(
    $("#roster"),
    '<div class="label">Players · ' +
      r.players.length +
      "/" +
      MAX_SEATS +
      '</div><ul class="roster">' +
      r.players
        .map(
          (p) =>
            (p.seat === r.me ? '<li aria-current="true">' : "<li>") +
            nameTag(p) +
            (p.seat === r.me ? "<small>You</small>" : "") +
            (!p.active ? "<small>Away</small>" : "") +
            (r.host === p.seat
              ? '<span class="host">Host</span>'
              : host
                ? ib("remove-" + p.seat, "close", "Remove " + p.name)
                : "") +
            "</li>",
        )
        .join("") +
      "</ul>",
  );
  // Show a late arrival their cat without moving the page or losing the host’s place.
  const roster = $(".roster");
  if (!previousRoster) {
    const mine = roster.querySelector("[aria-current]");
    if (mine) roster.scrollTop = mine.offsetTop - (roster.clientHeight - mine.offsetHeight) / 2;
  } else if (previousRoster !== roster) {
    roster.scrollTop = scrollTop;
  }
  const s = r.settings;
  update(
    $("#setup"),
    '<div class="row"><div><b>' +
      strip(s) +
      "</b><small>" +
      s.min +
      "+ letters · " +
      ruleText(s) +
      "</small>" +
      (mods(s) ? "<small>" + mods(s) + "</small>" : "") +
      "</div>" +
      (host ? ib("edit", "settings", "Game settings") : "") +
      "</div>" +
      (host
        ? btn("start", icon("flag") + "Start game", "btn primary")
        : '<p class="center">Waiting for the host to start…</p>'),
  );
}
