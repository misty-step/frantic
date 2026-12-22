import { track } from "./metrics.js";
import { post } from "./api.js";
import { accountKey, request, remember } from "./account.js";
import { account, dailyAction, preview, leaders, invitation } from "./daily.js";
import { arrive } from "./signin.js";
import { chooseCat, noRoom } from "./picker.js";
import { avatar } from "./avatars.js";
import { createTheme } from "./manaburn/src/theme.mjs";
import { syncThemeChrome } from "./theme-icons.js";
import { $, icon, btn, ib, modal, popup, get, save, toast, person, canShare } from "./ui.js";
import { unlock, cue, setSound, setVolume, setPulse, setHaptics, resetCombo } from "./feel.js";
import {
  home,
  entry as showEntry,
  lobby,
  how,
  openSettings,
  openTrailer,
  invite,
  boardLabel,
  rulesForm,
  refreshOptions,
} from "./menu.js";

const main = $("main"),
  header = $("header");
const theme = createTheme();
function tint() {
  syncThemeChrome(theme);
}
theme.subscribe(tint);
tint();
let r = null,
  key = "",
  offset = 0,
  activeSession = 0,
  pollTimer,
  polling = false,
  previous = "";
const savedVol = Number(get("volume", "75"));
let enabled = get("sound", "on") === "on",
  volume = Number.isFinite(savedVol) ? Math.max(0, Math.min(100, Math.round(savedVol))) : 75,
  lastVolume = volume > 0 ? volume : 75,
  pulseOn = get("pulse", "on") !== "off",
  vibrate = get("haptics", "on") === "on";
setVolume(volume);
setPulse(pulseOn);
if (!enabled || volume === 0) {
  enabled = false;
  setSound(false);
}
setHaptics(vibrate);
for (const event of ["pointerdown", "keydown"])
  document.addEventListener(event, unlock, { passive: true });
// Draw the cover and enable joining before loading the word list.
let rules, match, recap, loading;
function load() {
  return (loading ??= Promise.all([
    import("./round.js"),
    import("./play.js"),
    import("./results.js"),
  ])
    .then(([a, b, c]) => {
      rules = a;
      match = b;
      recap = c;
    })
    .catch((err) => {
      loading = null;
      throw err;
    }));
}
const soundIcon = () => (enabled ? "sound" : "mute");
const soundLabel = () => (enabled ? "Mute sound" : "Enable sound");
function chrome() {
  const playing = r?.phase === "playing";
  document.body.className = r ? r.phase : "front";
  header.innerHTML =
    (r
      ? ib("home", "back", "Leave game") +
        '<span class="brand-lockup"><img class="brand-mark" src="/copycat-mark.webp" width="38" height="38" alt="" aria-hidden="true"><img class="brand" src="/wordmark.webp" alt="Frantic"></span>'
      : "") +
    "<nav>" +
    (!r
      ? btn("games", icon("history", 20) + "My games", "text my-games", 'aria-haspopup="dialog"')
      : "") +
    (!playing
      ? btn(
          "help",
          icon("help") + "<span>How to play</span>",
          "text help",
          'aria-label="How to play"',
        )
      : "") +
    ib("sound", soundIcon(), soundLabel()) +
    ib("prefs", "settings", "Settings") +
    "</nav>";
  $('[data-action="sound"]', header)?.setAttribute("aria-pressed", String(!enabled));
}
function quit() {
  activeSession++;
  clearTimeout(pollTimer);
  polling = false;
  match?.stopPlay();
  recap?.stopResults();
  resetCombo();
  r = null;
  offset = 0;
  previous = "";
  key = "";
  modal.close();
  $("#sync").textContent = "";
  history.replaceState(null, "", "/");
  chrome();
  main.innerHTML = home();
  window.scrollTo(0, 0);
}
let holdLock;
async function wake() {
  if (r?.phase === "playing" && document.visibilityState === "visible") {
    try {
      if (!holdLock || holdLock.released) holdLock = await navigator.wakeLock?.request("screen");
    } catch {}
  } else {
    holdLock?.release().catch(() => {});
    holdLock = null;
  }
}
const now = () => Date.now() + offset;
function render() {
  const phase = r.phase + "-" + r.roundId;
  const change = phase !== previous;
  const finished = previous.startsWith("playing");
  if (change) {
    match.stopPlay();
    recap.stopResults();
    modal.close();
    chrome();
    window.scrollTo(0, 0);
    wake();
    const mode = r.kind === "daily" || r.kind === "solo" ? r.kind : "party";
    const details = { mode, size: r.settings.size };
    if (r.phase === "playing") track("round_started", details);
    if (r.phase === "reveal") track("results_viewed", details);
    previous = phase;
  }
  if (r.phase === "lobby") lobby(r);
  if (r.phase === "playing") match.play(r, now(), playWord);
  if (r.phase === "reveal") {
    const counts = recap.results(r, change && finished);
    if (change) remember(r, counts);
  }
}
function receive(room, start) {
  $("#sync").textContent = "";
  if (r && r.code === room.code && r.version >= room.version) return;
  if (r?.phase === "lobby" && room.players.length > r.players.length) cue("join");
  const drift = room.now - (Date.now() + start) / 2;
  if (!r || Date.now() - start < 550) offset = drift;
  r = room;
  render();
}
function message(e) {
  return e instanceof TypeError || e.name === "TimeoutError" || e instanceof SyntaxError
    ? "Connection lost. Please try again."
    : e.message;
}
async function command(type, extra = {}) {
  const generation = activeSession,
    start = Date.now();
  const room =
    r.kind === "daily"
      ? await request(type, { day: r.day, ...extra }, key)
      : await post({ type, key, code: r.code, roundId: r.roundId, ...extra });
  if (generation !== activeSession) return;
  if (room) receive(room, start);
  return room;
}
function remote() {
  return r?.code || (r?.kind === "daily" && r.phase === "playing");
}
function schedule(delay) {
  clearTimeout(pollTimer);
  if (!remote()) return;
  const time = now(),
    wait =
      r.phase === "playing"
        ? Math.min(
            r.kind === "daily" ? 6000 : r.settings.mode === "dibs" ? 570 : 1230,
            ...[r.starts, r.ends, r.quakeAt]
              .filter(Boolean)
              .filter((t) => t > time)
              .map((t) => t - time + 25),
          )
        : 1400;
  pollTimer = setTimeout(sync, delay ?? (document.hidden ? 6500 : wait));
}
async function sync() {
  if (!remote() || polling) return;
  polling = true;
  const gen = activeSession;
  try {
    await command("sync");
  } catch (e) {
    if (gen !== activeSession) return;
    if (e.denied) {
      quit();
      toast(e.message);
      return;
    }
    $("#sync").textContent = "Reconnecting…";
  } finally {
    if (gen === activeSession) {
      polling = false;
      schedule();
    }
  }
}
document.addEventListener("visibilitychange", () => {
  wake();
  if (!document.hidden) sync();
});
window.addEventListener("online", sync);
function entry(kind, code = "") {
  showEntry(kind, code);
  const form = $("#entry");
  form.picker = chooseCat(form, (code) =>
    post({ type: "cats", code, key: get("seat." + code) || crypto.randomUUID() }),
  );
}
async function enter(type, name, code = "", savedKey, choice = {}) {
  const session = ++activeSession;
  const id = savedKey || (type === "join" && get("seat." + code)) || crypto.randomUUID();
  await load();
  if (session !== activeSession) return;
  const t = Date.now();
  const room = await post({ type, key: id, name, code, ...choice });
  if (session !== activeSession) return;
  key = id;
  save("seat." + room.code, key);
  save("name", person(room, room.me).name);
  history.replaceState(null, "", "/?room=" + room.code);
  modal.close();
  cue("join");
  receive(room, t);
  schedule();
}
let tour, tourStyles;
async function openTour(id, button) {
  if (id === "tour-link" && r?.phase === "reveal") quit();
  if (tour && !r) return tour.action(id, button, quit);
  const session = activeSession;
  tourStyles ??= new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "/tour.css";
    css.onload = resolve;
    css.onerror = () => {
      tourStyles = null;
      css.remove();
      reject(new Error("Couldn’t load Tour. Try again."));
    };
    document.head.append(css);
  });
  const [module] = await Promise.all([import("./tour.js"), tourStyles]);
  if (session !== activeSession || r) return;
  tour = module;
  return tour.action(id, button, quit);
}
function tourSetup(resume) {
  const sizes = [4, 5, 6].map(
    (n) =>
      `<label class="opt"><input type="radio" name="tour-size" value="${n}" ${n === 4 ? "checked" : ""}>${boardLabel(n)}</label>`,
  );
  return `<details class="tour-setup">
    <summary>${icon("settings", 19)}${resume ? "New tour" : "Tour setup"}<span>4×4 · Plain</span>${icon("chevron", 16)}</summary>
    <div class="board-sizes" role="radiogroup" aria-label="Board size">${sizes.join("")}</div>
    <label class="toggle"><span><b>Remix</b><small>Start with special tiles and higher targets.</small></span>
      <input type="checkbox" name="tour-remix"></label>
    ${btn("tour-configured", resume ? "Start new tour" : "Start tour", "btn primary")}
  </details>`;
}
function soloMenu() {
  const resume = !!get("tour.active");
  popup(
    "Play solo",
    btn(
      "classic",
      avatar(4) + "<span><b>Classic</b>Beat the clock.</span>" + icon("arrow"),
      "solo-choice",
    ) +
      btn(
        "tour-start",
        avatar(0) +
          "<span><b>Tour</b>" +
          (resume ? "Resume your tour." : "Build your band. No clock.") +
          "</span>" +
          icon("arrow"),
        "solo-choice road",
      ) +
      tourSetup(resume) +
      btn("tour-code", icon("join", 18) + "Enter tour code", "btn secondary tour-code"),
    "solo-menu",
  );
}
let draft;
function settings(s, solo) {
  draft = structuredClone(s);
  popup(
    solo ? "Play solo" : "Game settings",
    '<div class="rule-options">' +
      rulesForm(draft, solo) +
      "</div>" +
      btn(
        solo ? "practice" : "saveRules",
        solo ? "Start practice" : "Save settings",
        "btn primary",
      ),
    "rulebook",
  );
  refreshOptions(draft);
  const options = $(".rule-options");
  $(".extras").addEventListener("toggle", (event) => {
    options.scrollTop = event.target.open ? event.target.offsetTop : 0;
    cue("tap");
  });
}
async function enterDaily(day, start = false) {
  const gen = ++activeSession;
  const id = accountKey();
  await load();
  if (gen !== activeSession) return;
  const at = Date.now();
  const room = await request(start ? "start" : "sync", { day }, id);
  if (gen !== activeSession) return;
  key = id;
  history.replaceState(null, "", "/?daily=" + room.day);
  modal.close();
  receive(room, at);
  schedule();
}
function practice(opts) {
  const data = rules.deal({ ...opts, mode: "classic", rounds: 1 });
  r = {
    ...data,
    roundId: Date.now(),
    me: 0,
    host: 0,
    kind: "solo",
    practiceId: crypto.randomUUID(),
    players: [{ seat: 0, name: "You", points: 0, count: 0, total: 0, playing: true }],
  };
  save("practice", JSON.stringify(data.settings));
  modal.close();
  render();
}
async function playWord(path, word) {
  if (r.phase !== "playing") return;
  if (remote()) {
    const player = r.me;
    if (r.words.some((w) => w.word === word && w.seat === player)) throw new Error("Already found.");
    try {
      const room = await command("word", { path, quaked: r.quaked });
      return room?.words.find((w) => w.word === word && w.seat === player);
    } catch (e) {
      throw new Error(message(e));
    }
  }
  const m = person(r, r.me);
  const w = rules.submit(r, m.seat, path, now());
  m.count++;
  m.points += w.points;
  m.total = m.points;
  render();
  return w;
}
let refreshAt = 0;
setInterval(() => {
  if (!r || r.phase !== "playing") return;
  const t = now();
  if (!remote()) rules.advance(r, t);
  else if (
    t > refreshAt &&
    (t >= r.ends ||
      (t >= r.starts && !r.board.length) ||
      (r.quakeAt && t >= r.quakeAt && !r.quaked))
  ) {
    refreshAt = t + 320;
    sync();
  }
  render();
}, 90);
function preferences(full = true) {
  openSettings(theme.preference, enabled, volume, pulseOn, vibrate, full);
}
async function action(id, button) {
  if (id === "sheet-back") return button.goBack();
  if (id === "close") {
    if (!r) activeSession++;
    modal.close();
    return;
  }
  if (id === "daily" || id === "games" || id.startsWith("daily-") || id.startsWith("mb-"))
    return dailyAction(id, button, r, enterDaily, preferences);
  if (id === "help") return how();
  if (id === "trailer") return openTrailer(enabled);
  if (id === "prefs")
    return preferences(
      !document.body.classList.contains("on-tour") && (!r || !!button.closest(".player-sheet")),
    );
  if (id === "sound") {
    sound(!enabled);
    return;
  }
  if (id === "host" || id === "join") return entry(id);
  if (id === "solo" && !r) return soloMenu();
  if (id.startsWith("tour-")) return openTour(id, button);
  if (id === "classic" || id === "solo") {
    const gen = activeSession;
    await load();
    if (gen !== activeSession || r?.code) return;
    let opts = rules.defaults;
    try {
      opts = rules.settingsFor(JSON.parse(get("practice", "{}")));
    } catch {}
    settings({ ...opts, rounds: 1, mode: "classic" }, true);
    return;
  }
  if (id === "opt") {
    const { field, value } = button.dataset;
    if (field === "theme") theme.set(value);
    else {
      draft[field] = Number(value);
      refreshOptions(draft);
    }
    for (const e of button.parentElement.children)
      e.setAttribute("aria-pressed", String(e === button));
    return;
  }
  if (id === "practice") return practice(draft);
  if (!r) return;
  if (id === "home") {
    if (r.phase === "playing" || r.phase === "lobby")
      return popup(
        "Leave game?",
        "<p>" +
          (r.kind === "daily"
            ? "The clock keeps running. Open Daily puzzle to resume."
            : r.code
              ? "The others can keep playing."
              : "This ends the current game.") +
          "</p>" +
          btn("quit", "Leave game", "btn primary") +
          btn("close", "Stay", "btn secondary"),
      );
    id = "quit";
  }
  if (id === "quit") {
    if (r.code) {
      try {
        await command("leave");
      } catch (e) {
        if (!e.denied) throw e;
      }
    }
    quit();
    wake();
    return;
  }
  if (id === "edit") return settings(r.settings, false);
  if (id === "saveRules") {
    await command("settings", { settings: draft });
    modal.close();
    return;
  }
  if (id === "again") return practice(r.settings);
  if (id === "finish")
    return popup(
      "Finish early?",
      (r.kind === "daily" ? "<p>This locks in your only score for this puzzle.</p>" : "") +
        btn("end", "See results", "btn primary") +
        btn("close", "Keep playing", "btn secondary"),
    );
  if (id === "end") {
    if (remote()) await command("finish");
    else {
      rules.settle(r);
      render();
    }
    return;
  }
  if (["next", "start", "rematch"].includes(id)) {
    await command(id);
    schedule();
    return;
  }
  if (id.startsWith("remove-")) {
    const seat = Number(id.slice(7));
    return popup(
      "Remove " + person(r, seat).name + "?",
      btn("boot-" + seat, "Remove player", "btn primary") + btn("close", "Cancel", "btn secondary"),
    );
  }
  if (id.startsWith("boot-")) {
    await command("remove", { seat: Number(id.slice(5)) });
    modal.close();
    return;
  }
  if (id === "share" || id === "copy") {
    const url = invite(r.code);
    const message = { title: "Frantic", text: "Race me in Frantic! Room " + r.code, url };
    if (id === "share" && canShare(message)) {
      await navigator.share(message);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast("Invite link copied");
    } catch {
      popup("Invite link", '<input readonly value="' + url + '">');
      $("input", modal).select();
    }
    return;
  }
  if (r.phase === "playing") match.controls(id);
  if (r.phase === "reveal") recap.resultAction(r, id);
}
function syncSoundControls() {
  // Keep the dialog opener mounted so closing Settings restores keyboard focus.
  const speaker = $('[data-action="sound"]', header);
  if (speaker) {
    speaker.innerHTML = icon(soundIcon());
    speaker.setAttribute("aria-label", soundLabel());
    speaker.setAttribute("aria-pressed", String(!enabled));
    speaker.title = soundLabel();
  }
  const box = $('[name="sound"]', modal);
  if (box) box.checked = enabled;
  const slider = $('[name="volume"]', modal);
  if (slider) {
    const shown = enabled ? volume : 0;
    slider.value = String(shown);
    slider.style.setProperty("--vol", shown + "%");
    slider.setAttribute("aria-valuetext", enabled ? volume + "%" : "Muted");
    const row = slider.closest(".volume-row");
    row?.classList.toggle("muted", !enabled);
    const out = row?.querySelector(".volume-val");
    if (out) out.textContent = enabled ? volume + "%" : "Muted";
  }
  const pulseInput = $('[name="pulse"]', modal);
  if (pulseInput) {
    pulseInput.disabled = !enabled;
  }
}
function sound(on, { silent = false } = {}) {
  enabled = !!on;
  if (enabled && volume <= 0) {
    volume = lastVolume || 75;
    setVolume(volume);
    save("volume", String(volume));
  }
  setSound(enabled);
  if (enabled && volume > 0) unlock();
  save("sound", enabled ? "on" : "off");
  syncSoundControls();
  if (enabled && !silent) cue("join");
}
function adjustVolume(raw, { commit = false } = {}) {
  const next = Math.max(0, Math.min(100, Math.round(Number(raw) || 0)));
  if (next > 0) lastVolume = next;
  volume = next;
  setVolume(next);
  save("volume", String(next));
  if (next === 0 && enabled) {
    enabled = false;
    setSound(false);
    save("sound", "off");
  } else if (next > 0 && !enabled) {
    enabled = true;
    setSound(true);
    save("sound", "on");
  }
  if (enabled && volume > 0) unlock();
  syncSoundControls();
  if (commit && enabled) cue("tap");
}
document.addEventListener("input", (e) => {
  if (e.target?.name === "volume") {
    unlock();
    adjustVolume(e.target.value, { commit: false });
  }
});
document.addEventListener("change", (e) => {
  const { name, checked } = e.target;
  if (name === "volume") {
    unlock();
    adjustVolume(e.target.value, { commit: true });
    return;
  }
  if (name === "tour-size" || name === "tour-remix") {
    const size = $("[name=tour-size]:checked").value,
      mode = $("[name=tour-remix]").checked ? "Remix" : "Plain";
    $(".tour-setup summary span").textContent = `${size}×${size} · ${mode}`;
    cue("tap");
    return;
  }
  if (e.target.matches(".rule-options select")) {
    draft[name] = name === "mode" ? e.target.value : Number(e.target.value);
    if (draft.seconds <= 45) draft.quake = false;
    refreshOptions(draft);
    cue("tap");
    return;
  }
  if (e.target.type !== "checkbox") return;
  if (name === "sound") sound(checked);
  else if (name === "pulse") {
    pulseOn = checked;
    setPulse(checked);
    save("pulse", checked ? "on" : "off");
    cue("tap");
  } else if (name === "haptic") {
    vibrate = checked;
    setHaptics(checked);
    save("haptics", checked ? "on" : "off");
    cue("tap");
  } else {
    draft[name] = checked;
    refreshOptions(draft);
    cue("tap");
  }
});
document.addEventListener("click", async (e) => {
  const button = e.target.closest("[data-action]");
  if (!button || button.dataset.busy) return;
  const id = button.dataset.action;
  if (!["sound", "clear", "submit", "inspect", "rotate"].includes(id)) cue("tap");
  button.dataset.busy = "1";
  try {
    await action(id, button);
  } catch (err) {
    if (err.name !== "AbortError") toast(message(err));
  } finally {
    delete button.dataset.busy;
  }
});
modal.addEventListener("click", (e) => {
  if (e.target !== modal) return;
  const b = modal.getBoundingClientRect();
  if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) {
    if (!r) activeSession++;
    modal.close();
  }
});
modal.addEventListener("cancel", () => {
  activeSession += r ? 0 : 1;
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target,
    button = $("button:not([type=button])", form);
  if (!button || button.disabled) return;
  button.disabled = true;
  const old = button.innerHTML;
  button.textContent = "One moment…";
  try {
    const data = new FormData(form);
    const name = String(data.get("name")).trim();
    if (!name) throw new Error("Enter a name.");
    const code = String(data.get("code") || "")
      .trim()
      .toUpperCase();
    const refused = code && (await form.picker.refusal(code));
    if (refused) throw refused;
    await enter(
      form.dataset.kind === "host" ? "create" : "join",
      name,
      code,
      undefined,
      form.picker.choice(),
    );
  } catch (err) {
    $(".error", form).textContent = message(err);
    if (err.message === noRoom)
      form.picker.refuse($(".code-input", form).value.trim().toUpperCase(), err);
    else if (form.isConnected && err.denied) form.picker?.refresh();
  } finally {
    button.disabled = false;
    button.innerHTML = old;
  }
});
// Drop stale history and results when a shared browser switches accounts in another tab.
window.addEventListener("storage", ({ key }) => {
  if (!key || key === "frantic.member" || key === "frantic.account") {
    if (!r || r.kind === "daily") quit();
  }
});
const params = new URL(location.href).searchParams;
const code = (params.get("room") || "").toUpperCase();
const puzzle = params.get("daily");
chrome();
main.innerHTML = home();
if (code && /^[A-Z0-9]{4}$/.test(code)) {
  const stored = get("seat." + code);
  if (stored) {
    main.innerHTML =
      '<section class="count">' + avatar(12, null, true) + "<p>Returning to " + code + "…</p></section>";
    enter("sync", "", code, stored).catch((err) => {
      main.innerHTML = home();
      entry("join", code);
      if (!err.denied) $(".error").textContent = message(err);
    });
  } else entry("join", code);
} else if (params.has("signed-in") || params.has("sign-in-error")) {
  arrive(params, () => account(null)).catch((err) => toast(message(err)));
} else if ($('meta[name="frantic-score"]')) {
  const ticket = $('meta[name="frantic-score"]');
  preview({
    day: ticket.dataset.day,
    points: Number(ticket.content),
    score: location.pathname.split("/")[2],
  });
} else if (location.pathname.startsWith("/i/")) {
  invitation(location.pathname.split("/")[2]);
} else if (/^\d{4}-\d{2}-\d{2}$/.test(params.get("friends")) && get("member")) {
  leaders(params.get("friends"), true);
} else if (puzzle !== null) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(puzzle)) {
    popup("Daily puzzle", "<p>Loading your run…</p>");
    enterDaily(puzzle).catch(() => {
      if (modal.open && !r) preview();
    });
  } else preview();
} else if (params.has("tour") || location.pathname.startsWith("/tour/")) {
  openTour(params.get("tour") === "resume" ? "tour-resume" : "tour-link").catch((err) =>
    toast(message(err)),
  );
}
load().catch(() => {});
