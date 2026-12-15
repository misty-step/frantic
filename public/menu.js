import {
  $,
  esc,
  btn,
  icon,
  ib,
  modal,
  popup,
  strip,
  mods,
  tileGrid,
  trace,
  get,
  nameTag,
  update,
} from "./ui.js";

import qr from "./qr/qrcode.mjs";
const star =
  '<svg class="spark" viewBox="0 0 44 54" aria-hidden="true"><path d="M22 0C24 20 27 24 44 27Q24 28 22 54Q20 28 0 27Q20 24 22 0Z"/></svg>';
const bolt =
  '<svg class="flash" viewBox="0 0 49 68" aria-hidden="true"><path d="M25 2 3 39l18-2-9 29L46 23l-20 5L44 3Z"/></svg>';
export function home() {
  return (
    '<section class="home"><div class="cover"><div class="runner">' +
    star +
    bolt +
    '<img draggable="false" src="/runner.webp" alt="A grinning stopwatch sprinting in red sneakers">' +
    star +
    bolt +
    '</div><h1 aria-label="Frantic"><img src="/frantic.svg" alt="Frantic"/></h1></div>' +
    '<div class="start"><h2>Find the words <br>your friends <em>miss.</em></h2>' +
    '<div class="actions">' +
    btn("host", icon("group", 26) + "Host a game" + icon("arrow"), "btn primary") +
    btn("join", icon("join", 26) + "Join a game" + icon("arrow")) +
    "</div>" +
    '<div class="side">' +
    btn("solo", icon("solo", 20) + "Play solo", "text") +
    "<i></i>" +
    btn("pass", icon("pass", 20) + "Pass & play", "text") +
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
const toggle = (key, label, desc, checked) =>
  '<label class="toggle"><span><b>' +
  label +
  "</b><small>" +
  desc +
  '</small></span><input type="checkbox" name="' +
  key +
  '" ' +
  (checked ? "checked" : "") +
  "></label>";
export function rulesForm(s, solo = false) {
  const row = (f, k, v) => choices(f, k, v, s[f]);
  return (
    (solo
      ? ""
      : row("mode", "Scoring", [
          ["classic", "Classic"],
          ["dibs", "First Dibs"],
        ]) +
        '<small id="modeInfo">' +
        ruleText(s) +
        "</small>") +
    '<div class="cols">' +
    row("size", "Board", [
      [4, "4 × 4"],
      [5, "5 × 5"],
    ]) +
    row("min", "Minimum", [
      [3, "3 letters"],
      [4, "4 letters"],
    ]) +
    "</div>" +
    row("seconds", "Time per round", [
      [30, "30s"],
      [45, "45s"],
      [60, "1m"],
      [90, "90s"],
      [120, "2m"],
      [180, "3m"],
    ]) +
    (solo
      ? ""
      : row("rounds", "Rounds", [
          [1, "1"],
          [3, "3"],
          [5, "5"],
        ])) +
    '<div class="label">Extras</div>' +
    toggle("bounty", "Bounty word", "One hidden word is worth an extra 10 points.", s.bounty) +
    '<div class="label" id="twist">' +
    twist(s) +
    "</div>" +
    toggle("golden", "Golden tile", "Double the base points of words using it.", s.golden) +
    toggle("quake", "Board quake", "The outer ring shifts after 45 seconds.", s.quake) +
    toggle("fog", "Fog tiles", "Swipe next to hidden tiles to see them.", s.fog)
  );
}
export const twist = (s) => (s.rounds === 1 ? "Round twists" : "Twists from round two");
export const ruleText = (s) =>
  s.mode === "dibs"
    ? "Claim words first. Everyone sees them right away."
    : "Only words nobody else found score points.";
export function refreshOptions(s) {
  if ($("#twist")) {
    $("#twist").textContent = twist(s);
    const quake = $("[name=quake]");
    quake.disabled = s.seconds <= 45;
    if (quake.disabled) quake.checked = false;
    $("small", quake.closest("label")).textContent = quake.disabled
      ? "Choose a round longer than 45 seconds."
      : "The outer ring shifts after 45 seconds.";
  }
  if ($("#modeInfo")) $("#modeInfo").textContent = ruleText(s);
}
export function openSettings(theme, sound, haptic) {
  popup(
    "Settings",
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
      toggle("haptic", "Haptics", "Vibrate on supported phones.", haptic) +
      '<div class="fine">Made by <a href="https://mistystep.io" target="_blank">Misty Step</a> with <a href="https://manaburn.mistystep.io" target="_blank">Manaburn</a> and <a href="https://parlor.mistystep.io" target="_blank">Parlor</a>.<br><a href="/lexicon.txt" target="_blank">Dictionary credits</a></div>' +
      btn("close", "Done", "btn primary"),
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
      "<p>In <b>First Dibs</b>, the first person to claim a word keeps it. In <b>Pass & play</b>, take turns on one phone. You have eight seconds to find a fresh word.</p>" +
      "<small>Keyboard play uses arrow keys to move, Space to select, Enter to submit, Backspace to undo and Escape to clear.</small>" +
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
      nickname(name) +
      '<p class="error" role="alert"></p><button class="btn primary">' +
      (host ? "Create room" : "Join game") +
      icon("arrow") +
      "</button></form>" +
      (host ? '<small class="center">Choose rules and invite friends in the lobby.</small>' : ""),
  );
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
  update(
    $("#roster"),
    '<div class="label">Players · ' +
      r.players.length +
      '/12</div><ul class="roster">' +
      r.players
        .map(
          (p) =>
            "<li>" +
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
  const s = r.settings;
  update(
    $("#setup"),
    '<div class="row"><div><b>' +
      strip(s) +
      "</b><small>" +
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
