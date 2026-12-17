import { $, btn, clock, esc, icon, modal, nameTag, popup, save, toast } from "./ui.js";
import { avatar } from "./avatars.js";
import { request, accountKey, flush } from "./account.js";

const stamp = (day, options = { month: "short", day: "numeric", year: "numeric" }) =>
  new Date(day).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
const qty = (n, word) => n + " " + word + (n === 1 ? "" : "s");
const link = (action, symbol, label) => btn(action, icon(symbol, 18) + label, "text");
const stat = (n, label) => "<div><b>" + n + "</b><small>" + label + "</small></div>";
const stats = (...items) => '<div class="numbers">' + items.join("") + "</div>";
const pair = (a, b) => '<div class="daily-links">' + a + b + "</div>";
const dayCode = (day) => 'data-day="' + day + '"';
const rankButton = (day) =>
  btn("daily-leaders", icon("trophy", 18) + "Leaderboard", "text", dayCode(day));
const historyButton = () => link("games", "history", "My games");

// Ignore a slow response after the player has dismissed or replaced a sheet.
async function sheet(title, get, render) {
  popup(title, '<p class="loading-sheet" role="status">Loading…</p>', "daily-sheet");
  const marker = $(".loading-sheet", modal);
  try {
    const data = await get();
    if (modal.open && marker.isConnected) render(data);
  } catch (error) {
    if (modal.open && marker.isConnected)
      marker.textContent =
        error instanceof TypeError || error.name === "TimeoutError"
          ? "Can’t connect. Check your connection and try again."
          : error.message;
  }
}

export function preview() {
  return sheet(
    "Daily puzzle",
    () => request("today"),
    ({ day, state, who, streak, ends, now, settings }) => {
      const fresh = state === "fresh",
        done = state === "done";
      const intro = fresh
        ? "Same board for everyone. Once you start, the clock keeps running."
        : done
          ? "You’ve played this board. Your score is saved."
          : "Your clock is running. Pick up where you left off.";
      popup(
        "Daily puzzle",
        '<div class="day-poster"><div><span>' +
          stamp(day, { weekday: "long" }) +
          "</span><strong>" +
          stamp(day, { month: "short", day: "numeric" }) +
          "</strong></div>" +
          avatar(who.cat) +
          "<b>" +
          (fresh ? "One shot" : done ? "Played" : "In play") +
          "</b></div>" +
          stats(
            stat(settings.size + "×" + settings.size, "Board"),
            stat(clock(settings.seconds), "Time"),
            stat(settings.min + "+", "Letters"),
          ) +
          "<p>" +
          intro +
          "</p><small>Scores appear as <b>" +
          esc(who.name) +
          "</b> on the leaderboard.</small>" +
          btn(
            fresh ? "daily-start" : "daily-open",
            (done ? "View results" : fresh ? "Start puzzle" : "Resume puzzle") + icon("arrow"),
            "btn primary",
            dayCode(day),
          ) +
          pair(rankButton(day), historyButton()) +
          '<small class="reset">' +
          (streak > 1 ? qty(streak, "day") + " in a row · " : "") +
          '<span id="rollover"></span></small>',
        "daily-sheet",
      );
      const ticker = $("#rollover"),
        offset = now - Date.now();
      const reset = Date.parse(day) + 86400000;
      function tick() {
        if (!modal.open || !ticker.isConnected) return;
        const left = (fresh || done ? reset : ends) - Date.now() - offset;
        if (left <= 0) return preview();
        const seconds = Math.ceil(left / 1000);
        ticker.textContent =
          (!fresh && !done ? "Time left " : "Next puzzle in ") +
          (seconds >= 3600
            ? Math.floor(seconds / 3600) + "h " + Math.floor((seconds % 3600) / 60) + "m"
            : clock(seconds));
        setTimeout(tick, 1000);
      }
      tick();
    },
  );
}

function leaders(day) {
  return sheet(
    "Leaderboard",
    () => request("leaders", { day }),
    ({ leaders, total }) => {
      const list = leaders
        .map(
          (p) =>
            "<li" +
            (p.me ? ' class="my-rank"' : "") +
            "><b>#" +
            p.place +
            "</b>" +
            avatar(p.cat) +
            "<div><strong>" +
            esc(p.name) +
            (p.me ? " · You" : "") +
            "</strong><small>" +
            qty(p.count, "word") +
            "</small></div><b>" +
            p.points +
            "</b></li>",
        )
        .join("");
      popup(
        "Leaderboard",
        '<div class="daily-caption">' +
          stamp(day) +
          " · " +
          qty(total, "player") +
          "</div>" +
          (total
            ? '<ol class="standings">' + list + "</ol>"
            : "<p>No scores yet. Be the first to finish!</p>") +
          "<small>Daily points · Tied scores share a place.</small>" +
          ($(".home")
            ? pair(link("daily", "calendar", "Daily puzzle"), historyButton())
            : link("close", "back", "Your results")),
        "daily-sheet",
      );
    },
  );
}

export function dailyResult(r) {
  return (
    stats(
      stat("#" + r.place, "Of " + r.participants),
      stat(Math.max(0, ...r.words.map((w) => w.word.length)), "Longest"),
      stat(r.streak, "Day streak"),
    ) +
    btn("daily-share", icon("share") + "Share score", "btn primary") +
    pair(rankButton(r.day), link("home", "back", "Home"))
  );
}

function gameRow(g) {
  const daily = g.kind === "daily";
  const mode = daily
    ? "Daily puzzle"
    : g.kind === "party"
      ? "Party · " + g.place + "/" + g.players
      : "Practice";
  const day = daily
    ? stamp(g.day)
    : new Date(g.ends).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
  const title =
    "<span><strong>" +
    mode +
    "</strong><small>" +
    day +
    (g.rounds > 1 ? " · Rd " + g.round + "/" + g.rounds : "") +
    "</small></span>";
  const score =
    "<span><b>" + g.points + " pts</b><small>" + qty(g.count, "word") + "</small></span>";
  if (daily)
    return btn(
      "daily-open",
      icon("calendar") + title + score + icon("chevron", 16),
      "game-row",
      dayCode(g.day),
    );
  const settings =
    (g.mode === "dibs" ? "First Dibs" : "Classic") +
    " · " +
    g.size +
    "×" +
    g.size +
    " · " +
    g.min +
    "+ letters · " +
    clock(g.seconds);
  return (
    '<details class="past-game"><summary class="game-row">' +
    icon(g.kind === "party" ? "group" : "solo") +
    title +
    score +
    icon("chevron", 16) +
    "</summary><small>" +
    settings +
    "<br>Longest word · " +
    qty(g.longest, "letter") +
    (g.kind === "party" ? " · Match total · " + g.total + " pts" : "") +
    "</small></details>"
  );
}

export function games(page = 0) {
  return sheet(
    "My games",
    async () => {
      const saved = await flush();
      return { ...(await request("history", { page })), saved };
    },
    ({ who, items, active, streak, games, words, best, saved }) => {
      popup(
        "My games",
        '<div class="profile">' +
          nameTag(who) +
          link("daily-key", "key", "Account") +
          "</div>" +
          stats(stat(games, "Rounds"), stat(words, "Words"), stat(streak, "Day streak")) +
          '<div class="daily-caption">Daily best · ' +
          best +
          " pts</div>" +
          (!saved ? "<p>Some rounds are waiting to sync.</p>" : "") +
          active
            .map(({ day }) =>
              btn("daily-open", icon("clock", 18) + "Resume · " + stamp(day), "text", dayCode(day)),
            )
            .join("") +
          (items.length
            ? items.map(gameRow).join("")
            : "<p>Your daily, practice and party results will appear here.</p>") +
          (games > 15
            ? pair(
                page ? link("daily-page-" + (page - 1), "back", "Newer") : "",
                games > (page + 1) * 15 ? link("daily-page-" + (page + 1), "arrow", "Older") : "",
              )
            : "") +
          link("daily", "calendar", "Daily puzzle"),
        "daily-sheet",
      );
    },
  );
}

function backup() {
  popup(
    "Account",
    "<p>Your games sync to this private account. Save your key before clearing browser data or changing devices.</p>" +
      '<details class="key-box"><summary>Show recovery key</summary><p>Anyone with this key can use your account. Keep it private.</p>' +
      '<input readonly aria-label="Recovery key">' +
      link("daily-copy-key", "copy", "Copy key") +
      "</details>" +
      '<details class="key-box"><summary>Use an existing account</summary>' +
      "<p>Save your current key first. Switching accounts keeps the two histories separate.</p>" +
      '<input id="restore-key" type="password" autocomplete="off" aria-label="Enter recovery key" placeholder="Paste recovery key">' +
      btn("daily-restore", "Restore account", "btn primary") +
      "</details>" +
      historyButton(),
    "daily-sheet",
  );
  const box = $(".key-box", modal);
  box.ontoggle = () => {
    $("input", box).value = box.open ? accountKey() : "";
  };
  modal.addEventListener(
    "close",
    () => {
      if (box.isConnected) modal.replaceChildren();
    },
    { once: true },
  );
}

async function restore() {
  const field = $("#restore-key");
  const key = field.value.trim().toLowerCase();
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(key))
    throw new Error("Paste your full recovery key.");
  const who = await request("restore", {}, key);
  if (!field.isConnected || !modal.open) return;
  save("account", key);
  if (accountKey() !== key) throw new Error("Allow site storage to switch accounts.");
  await games();
  toast("Restored " + who.name);
}

async function copy(text, success) {
  try {
    await navigator.clipboard.writeText(text);
    toast(success);
  } catch {
    const field = document.createElement("textarea");
    field.readOnly = true;
    field.value = text;
    field.setAttribute("aria-label", "Select and copy");
    modal.append(field);
    field.select();
  }
}

function share(r) {
  const p = r.players[0];
  const longest = Math.max(0, ...r.words.map((w) => w.word.length));
  const title = "Frantic Daily · " + stamp(r.day);
  const text =
    title +
    "\n" +
    qty(p.points, "point") +
    " · " +
    qty(p.count, "word") +
    (longest ? " · Longest " + longest + " letters" : "") +
    "\n" +
    (r.streak > 1 ? qty(r.streak, "day") + " in a row · " : "") +
    "Can you beat it?";
  const url = location.origin + "/?daily=1";
  popup(
    "Share score",
    '<div id="card"></div><small>Bars show finds every five seconds. No spoilers.</small>' +
      (navigator.share ? btn("daily-send", icon("share") + "Share", "btn primary") : "") +
      pair(
        link("daily-copy", "copy", "Copy result"),
        '<a id="download" download="frantic-' + r.day + '.png" hidden>Save card</a>',
      ),
    "daily-sheet score-sheet",
  );
  const card = $("#card"),
    download = $("#download");
  let file;
  const payload = { title, text, url };
  $("[data-action=daily-copy]").onclick = () => copy(text + "\n" + url, "Result copied");
  const send = $("[data-action=daily-send]");
  if (send)
    send.onclick = async () => {
      try {
        if (file && navigator.canShare?.({ ...payload, files: [file] }))
          await navigator.share({ ...payload, files: [file] });
        else await navigator.share(payload);
      } catch (e) {
        if (e.name !== "AbortError") await copy(text + "\n" + url, "Result copied");
      }
    };
  card.textContent = text;
  import("./scorecard.js")
    .then(async ({ draw }) => {
      const canvas = await draw(r, stamp(r.day));
      if (!card.isConnected) return;
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", text);
      card.replaceChildren(canvas);
      canvas.toBlob((blob) => {
        if (!blob || !card.isConnected) return;
        file = new File([blob], download.download, { type: "image/png" });
        download.href = URL.createObjectURL(file);
        download.hidden = false;
        modal.addEventListener("close", () => URL.revokeObjectURL(download.href), { once: true });
      });
    })
    .catch(() => {
      /* The text result works even if the artwork is unavailable. */
    });
}

export function dailyAction(id, button, r, enter) {
  if (id === "daily") return preview();
  if (id === "games") return games();
  if (id.startsWith("daily-page-")) return games(Number(id.slice(11)));
  if (id === "daily-start" || id === "daily-open")
    return enter(button.dataset.day, id === "daily-start");
  if (id === "daily-leaders") return leaders(button.dataset.day);
  if (id === "daily-key") return backup();
  if (id === "daily-copy-key") return copy(accountKey(), "Key copied");
  if (id === "daily-restore") return restore();
  if (id === "daily-share") return share(r);
}
