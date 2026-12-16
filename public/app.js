import { chooseCat } from "./picker.js";
import { MAX_SEATS } from "./capacity.js";
import { avatar } from "./avatars.js";
import { createTheme } from "./manaburn/src/theme.mjs";
import { $, icon, esc, btn, ib, modal, popup, get, save, toast, person } from "./ui.js";
import { unlock, cue, setSound, setHaptics } from "./feel.js";
import {
  home,
  entry as showEntry,
  lobby,
  how,
  openSettings,
  invite,
  rulesForm,
  refreshOptions,
} from "./menu.js";

const main = $("main"),
  header = $("header");
const theme = createTheme();
function tint() {
  document.documentElement.classList.toggle("night", theme.resolved === "dark");
  $('meta[name="theme-color"]').content = theme.resolved === "light" ? "#d0fb37" : "#19181b";
}
theme.subscribe(tint);
tint();
let r = null,
  key = "",
  offset = 0,
  activeSession = 0,
  pollTimer,
  polling = false,
  previous = "",
  turnTimer;
let enabled = get("sound", "on") === "on",
  vibrate = get("haptics", "on") === "on";
if (!enabled) setSound(false);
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
function chrome() {
  const playing = r?.phase === "playing";
  document.body.className = r ? r.phase : "front";
  header.innerHTML =
    (r
      ? ib("home", "back", "Leave game") + '<img class="brand" src="/wordmark.webp" alt="Frantic">'
      : "") +
    "<nav>" +
    (!playing
      ? btn(
          "help",
          icon("help") + "<span>How to play</span>",
          "text help",
          'aria-label="How to play"',
        )
      : "") +
    ib("sound", enabled ? "sound" : "mute", enabled ? "Mute sound" : "Enable sound") +
    ib("prefs", "settings", "Settings") +
    "</nav>";
}
function quit() {
  activeSession++;
  clearTimeout(pollTimer);
  clearTimeout(turnTimer);
  polling = false;
  match?.stopPlay();
  recap?.stopResults();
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
    previous = phase;
  }
  if (r.phase === "lobby") lobby(r);
  if (r.phase === "playing") match.play(r, now(), playWord);
  if (r.phase === "reveal") recap.results(r, change && finished);
}
function receive(room, start) {
  if (r?.code === room.code && r.version >= room.version) return;
  if (r?.phase === "lobby" && room.players.length > r.players.length) cue("join");
  const drift = room.now - (Date.now() + start) / 2;
  if (!r || Date.now() - start < 550) offset = drift;
  r = room;
  $("#sync").textContent = "";
  render();
}
async function post(data) {
  const response = await fetch("/api/table", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(8500),
  });
  const body = await response.json();
  if (!response.ok) {
    const err = new Error(body.error || "Please try again.");
    err.denied = response.status === 409;
    throw err;
  }
  return body.room;
}
function message(e) {
  return e instanceof TypeError || e.name === "TimeoutError" || e instanceof SyntaxError
    ? "Connection lost. Please try again."
    : e.message;
}
async function command(type, extra = {}) {
  const generation = activeSession,
    start = Date.now();
  const room = await post({ type, key, code: r.code, roundId: r.roundId, ...extra });
  if (generation !== activeSession) return;
  if (room) receive(room, start);
  return room;
}
function schedule(delay) {
  clearTimeout(pollTimer);
  if (!r?.code) return;
  const time = now(),
    wait =
      r.phase === "playing"
        ? Math.min(
            r.settings.mode === "dibs" ? 570 : 1230,
            ...[r.starts, r.ends, r.quakeAt]
              .filter(Boolean)
              .filter((t) => t > time)
              .map((t) => t - time + 25),
          )
        : 1400;
  pollTimer = setTimeout(sync, delay ?? (document.hidden ? 6500 : wait));
}
async function sync() {
  if (!r?.code || polling) return;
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
function practice(opts) {
  const data = rules.deal({ ...opts, mode: "classic", rounds: 1 });
  r = {
    ...data,
    roundId: Date.now(),
    me: 0,
    host: 0,
    kind: "solo",
    players: [{ seat: 0, name: "You", points: 0, count: 0, total: 0, playing: true }],
  };
  save("practice", JSON.stringify(data.settings));
  modal.close();
  render();
}
function passForm() {
  popup(
    "Pass & play",
    "<p>One phone, up to " +
      MAX_SEATS +
      ' players. Find one unused word in eight seconds. Pass the phone when it rings. Run out of time and you’re out.</p><form id="names"><div id="people"></div><div class="row">' +
      btn("fewer", icon("minus") + "Remove", "text") +
      btn("more", icon("plus") + "Add player", "text") +
      '</div><div class="error" role="alert"></div><button class="btn primary">Start game</button></form>',
  );
  addPerson(false);
  addPerson(false);
  $("#people input").focus();
}
function playerLimits() {
  const count = $("#people").childElementCount;
  $('[data-action="fewer"]').disabled = count <= 2;
  $('[data-action="more"]').disabled = count >= MAX_SEATS;
}
function addPerson(focus = true) {
  const index = $("#people").childElementCount + 1;
  if (index <= MAX_SEATS)
    $("#people").insertAdjacentHTML(
      "beforeend",
      '<label class="pass-player">' +
        avatar(index - 1) +
        '<input aria-label="Player ' +
        index +
        '" maxlength="16" placeholder="Player ' +
        index +
        '"></label>',
    );
  playerLimits();
  if (focus) $("#people label:last-child input").focus();
}
function passStart(players) {
  const names = players.map((name, seat) => ({ name, seat, count: 0, points: 0, playing: true }));
  r = {
    ...rules.deal({ rounds: 1, mode: "dibs" }),
    roundId: 1,
    me: 0,
    kind: "pass",
    players: names,
    ends: Date.now() + 11000,
  };
  modal.close();
  render();
}
function handoff(out) {
  if (r.waiting) return;
  const m = person(r, r.me);
  r.waiting = true;
  match.stopPlay();
  if (out) {
    m.playing = false;
    cue("bell");
  } else cue("bonus");
  const active = r.players.filter((p) => p.playing);
  if (active.length === 1) {
    r.phase = "winner";
    wake();
    chrome();
    main.innerHTML =
      '<section class="panel center champion">' +
      avatar(active[0].seat) +
      '<div class="label">Last player standing</div><h1>' +
      esc(active[0].name) +
      " wins!</h1><p>" +
      esc(m.name) +
      " ran out of time.</p>" +
      btn("passAgain", "Play again", "btn primary") +
      btn("home", "Home", "text") +
      "</section>";
    cue("victory");
    return;
  }
  const next = active.find((p) => p.seat > m.seat) || active[0];
  main.innerHTML =
    '<section class="count"><p>' +
    (out ? esc(m.name) + " is out!" : r.words.at(-1).word + " · Nice!") +
    "</p>" +
    avatar(next.seat) +
    '<div class="label">Pass to</div><h1>' +
    esc(next.name) +
    "</h1></section>";
  r.me = next.seat;
  turnTimer = setTimeout(() => {
    if (r.words.length >= 20) {
      Object.assign(r, rules.deal({ rounds: 1, mode: "dibs" }));
      toast("Fresh board!");
    }
    r.roundId++;
    r.starts = Date.now();
    r.ends = r.starts + 8000;
    r.waiting = false;
    render();
  }, 1800);
}
async function playWord(path, word) {
  if (r.waiting || r.phase !== "playing") return;
  if (r.code) {
    const player = r.me;
    if (r.words.some((w) => w.word === word && w.seat === player)) throw new Error("Already found");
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
  if (r.kind === "pass") handoff(false);
  else render();
  return w;
}
let refreshAt = 0;
setInterval(() => {
  if (!r || r.phase !== "playing" || r.waiting) return;
  const t = now();
  if (r.kind === "pass" && t >= r.ends) {
    handoff(true);
    return;
  }
  if (!r.code) rules.advance(r, t);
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
async function action(id, button) {
  if (id === "close") {
    if (!r) activeSession++;
    modal.close();
    return;
  }
  if (id === "help") return how();
  if (id === "prefs") return openSettings(theme.preference, enabled, vibrate);
  if (id === "sound") {
    sound(!enabled);
    return;
  }
  if (id === "host" || id === "join") return entry(id);
  if (id === "pass") return passForm();
  if (id === "more") return addPerson();
  if (id === "fewer" && $("#people").childElementCount > 2) {
    $("#people").lastChild.remove();
    return playerLimits();
  }
  if (id === "solo") {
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
          (r.code ? "The others can keep playing." : "This ends the current game.") +
          "</p>" +
          btn("quit", "Leave game", "btn primary") +
          btn("close", "Stay", "text"),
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
  if (id === "passAgain") return passStart(r.players.map((p) => p.name));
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
      btn("end", "See results", "btn primary") + btn("close", "Keep playing", "text"),
    );
  if (id === "end") {
    if (r.code) await command("finish");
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
      btn("boot-" + seat, "Remove player", "btn primary") + btn("close", "Cancel", "text"),
    );
  }
  if (id.startsWith("boot-")) {
    await command("remove", { seat: Number(id.slice(5)) });
    modal.close();
    return;
  }
  if (id === "share" || id === "copy") {
    const url = invite(r.code);
    if (id === "share" && navigator.share) {
      await navigator.share({ title: "Frantic", text: "Race me in Frantic! Room " + r.code, url });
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
function sound(on) {
  enabled = on;
  setSound(on);
  save("sound", on ? "on" : "off");
  chrome();
  if (on) cue("join");
}
document.addEventListener("change", (e) => {
  const { name, checked } = e.target;
  if (e.target.matches(".rule-options select")) {
    draft[name] = name === "mode" ? e.target.value : Number(e.target.value);
    if (draft.seconds <= 45) draft.quake = false;
    refreshOptions(draft);
    cue("tap");
    return;
  }
  if (e.target.type !== "checkbox") return;
  if (name === "sound") sound(checked);
  else if (name === "haptic") {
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
    if (form.id === "names") {
      const names = [...form.querySelectorAll("input")].map(
        (el) => el.value.trim() || el.placeholder,
      );
      if (new Set(names.map((v) => v.toLowerCase())).size !== names.length)
        throw new Error("Choose different names.");
      await load();
      if (form.isConnected && modal.open) passStart(names);
    } else {
      const data = new FormData(form);
      const name = String(data.get("name")).trim();
      if (!name) throw new Error("Enter a name.");
      await enter(
        form.dataset.kind === "host" ? "create" : "join",
        name,
        String(data.get("code") || "")
          .trim()
          .toUpperCase(),
        undefined,
        form.picker.choice(),
      );
    }
  } catch (err) {
    $(".error", form).textContent = message(err);
    if (form.isConnected && err.denied) form.picker?.refresh();
  } finally {
    button.disabled = false;
    button.innerHTML = old;
  }
});
const code = (new URL(location.href).searchParams.get("room") || "").toUpperCase();
chrome();
main.innerHTML = home();
if (code && /^[A-Z0-9]{4}$/.test(code)) {
  const stored = get("seat." + code);
  if (stored) {
    main.innerHTML =
      '<section class="count"><img class="start-cat" src="/cats/12.webp" alt=""><p>Returning to ' +
      code +
      "…</p></section>";
    enter("sync", "", code, stored).catch((err) => {
      main.innerHTML = home();
      entry("join", code);
      if (!err.denied) $(".error").textContent = message(err);
    });
  } else entry("join", code);
}
load().catch(() => {});
