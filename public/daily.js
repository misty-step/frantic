import { track } from "./metrics.js";
import { invitePanel, connect } from "./invites.js";
import { showFriends } from "./friends.js";
import { reminders } from "./reminder.js";
import { editProfile } from "./profile.js";
import { share, copy } from "./scorecard.js";
import { authenticate, supported } from "./passkeys.js";
import { $, btn, clock, esc, icon, modal, nameTag, playerPanel, popup, save, toast } from "./ui.js";
import { avatar } from "./avatars.js";
import { request, accountKey, flush, isMember } from "./account.js";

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
async function sheet(title, get, render, retry, back) {
  const loading = '<p class="loading-sheet" role="status">Loading…</p>';
  if (title === "My games") playerPanel("games", loading);
  else popup(title, loading, "daily-sheet", back);
  const marker = $(".loading-sheet", modal);
  try {
    const data = await get();
    if (modal.open && marker.isConnected) render(data);
  } catch (error) {
    if (modal.open && marker.isConnected && error.signIn) return account(null, true, retry);
    if (modal.open && marker.isConnected)
      marker.textContent =
        error instanceof TypeError || error.name === "TimeoutError"
          ? "Can’t connect. Check your connection and try again."
          : error.message;
  }
}

function wireInvitation(who, person, fields, reopen) {
  const setup = !isMember()
    ? () =>
        account(
          who,
          false,
          async () => {
            const data = await request("today", fields);
            if (!modal.open || !$(".auth-status", modal)) return;
            if (data.inviter?.state === "open" && !data.who.handle)
              return editProfile(data.who, reopen);
            return reopen();
          },
          reopen,
        )
    : !who.handle && person.state === "open"
      ? () => editProfile(who, reopen)
      : null;
  connect(person, fields, setup, friendList, reopen);
}

export function invitation(token) {
  const reopen = () => invitation(token);
  return sheet(
    "Friend invite",
    () => request("today", { link: token }),
    ({ who, inviter }) => {
      if (!inviter)
        return popup(
          "Invite unavailable",
          "<p>Ask your friend for a fresh link or scan their new QR code.</p>" +
            btn("daily", "Play Daily", "btn primary"),
          "daily-sheet",
        );
      const hint = {
        open: !isMember()
          ? "Sign in or create an account to send a request."
          : !who.handle
            ? "Choose a handle to send a request."
            : "Once they accept, compare your Daily scores on the Friends leaderboard.",
        incoming: "This player already sent you a request.",
        outgoing: "You’ll see each other’s Daily scores once they accept.",
        friend: "You’re already friends. See how your Daily scores stack up.",
        self: "This is your link. Share it with a friend.",
      };
      popup(
        "Friend invite",
        invitePanel(inviter) +
          "<p>" +
          hint[inviter.state] +
          "</p>" +
          link("daily", "calendar", "Play Daily"),
        "daily-sheet invite-sheet",
      );
      wireInvitation(who, inviter, { link: token }, reopen);
    },
    reopen,
  );
}

let previewChallenge;
export function preview(challenge) {
  return sheet(
    "Daily puzzle",
    () => request("today", challenge ? { score: challenge.score } : {}),
    ({ day, state, who, streak, ends, now, resetsAt, settings, inviter }) => {
      currentProfile = who;
      previewChallenge = challenge;
      const fresh = state === "fresh",
        done = state === "done";
      const target =
        challenge &&
        (challenge.day === day
          ? (fresh ? "Can you beat " : "Score to beat · ") +
            qty(challenge.points, "point") +
            (fresh ? "?" : "")
          : stamp(challenge.day, { month: "short", day: "numeric" }) +
            " · " +
            qty(challenge.points, "point") +
            " · New board today");
      const sender = inviter && inviter.state !== "self" ? inviter : null;
      track("daily_preview", { mode: "daily", size: settings.size });
      const big = settings.size === 5;
      const intro = fresh
        ? big
          ? "Nine extra tiles. Same two minutes. You get one shot and the clock keeps running."
          : "Same board for everyone. Once you start, the clock keeps running."
        : done
          ? "You’ve played this board. Your score is saved."
          : "Your clock is running. Pick up where you left off.";
      popup(
        "Daily puzzle",
        '<div class="day-poster"><div><span>' +
          (big ? "5×5 " : "") +
          stamp(day, { weekday: "long" }) +
          "</span><strong>" +
          stamp(day, { month: "short", day: "numeric" }) +
          "</strong></div>" +
          avatar(who.cat, who.look) +
          "<b>" +
          (big ? "Big board!" : fresh ? "One shot" : done ? "Played" : "In play") +
          "</b></div>" +
          stats(
            stat(settings.size + "×" + settings.size, "Board"),
            stat(clock(settings.seconds), "Time"),
            stat(settings.min + "+", "Letters"),
          ) +
          (target
            ? '<div class="daily-caption challenge">' + icon("bolt", 18) + target + "</div>"
            : "") +
          (sender ? invitePanel(sender, true) : "<p>" + intro + "</p>") +
          (isMember()
            ? btn(
                "daily-edit",
                icon("pencil", 16) +
                  esc(who.name) +
                  (who.handle ? " · @" + esc(who.handle) : " · Edit profile"),
                "text edit-public",
                'data-back="preview"',
              )
            : "<small>Scores appear as <b>" + esc(who.name) + "</b> on the leaderboard.</small>") +
          btn(
            fresh ? "daily-start" : "daily-open",
            (done ? "View results" : fresh ? "Start puzzle" : "Resume puzzle") + icon("arrow"),
            "btn primary",
            dayCode(day),
          ) +
          pair(rankButton(day), historyButton()) +
          '<small class="reset">' +
          (streak > 1 ? qty(streak, "day") + " in a row · " : "") +
          '<span id="rollover"></span>' +
          (big ? "" : " · 5×5 on Saturdays") +
          "</small>",
        "daily-sheet",
      );
      if (sender) wireInvitation(who, sender, { score: challenge.score }, () => preview(challenge));
      const ticker = $("#rollover"),
        offset = now - Date.now();
      const reset = resetsAt;
      function tick() {
        if (!modal.open || !ticker.isConnected) return;
        const instant = Date.now() + offset;
        const left = (fresh || done ? reset : ends) - instant;
        if (left <= 0 || instant >= reset) return preview(challenge);
        const seconds = Math.ceil(left / 1000);
        ticker.textContent =
          (!fresh && !done ? "Time left " : "Next puzzle at midnight · ") +
          (seconds >= 3600
            ? Math.floor(seconds / 3600) + "h " + Math.floor((seconds % 3600) / 60) + "m"
            : clock(seconds));
        setTimeout(tick, 1000);
      }
      tick();
    },
    () => preview(challenge),
  );
}

function friendList() {
  return sheet(
    "Friends",
    () => request("friends"),
    (data) => {
      currentProfile = data.who;
      showFriends(data, (who) => editProfile(who, friendList));
      $('[data-action="close"]', modal).focus({ preventScroll: true });
    },
  );
}
export function leaders(day, circle = false) {
  return sheet(
    "Leaderboard",
    () => request("leaders", { day, scope: circle ? "friends" : "everyone" }),
    ({ leaders, total }) => {
      const list = leaders
        .map(
          (p) =>
            "<li" +
            (p.me ? ' class="my-rank"' : "") +
            "><b>#" +
            p.place +
            "</b>" +
            avatar(p.cat, p.look) +
            "<div><strong>" +
            esc(p.name) +
            (p.me ? " · You" : "") +
            "</strong><small>" +
            (p.handle ? "@" + esc(p.handle) + " · " : "") +
            qty(p.count, "word") +
            "</small></div><b>" +
            p.points +
            "</b></li>",
        )
        .join("");
      popup(
        "Leaderboard",
        (isMember()
          ? '<div class="rank-switch" role="group" aria-label="Show scores">' +
            btn(
              "daily-leaders",
              icon("trophy", 17) + "Everyone",
              "",
              dayCode(day) + ' aria-pressed="' + !circle + '"',
            ) +
            btn(
              "daily-circle",
              icon("group", 18) + "Friends",
              "",
              dayCode(day) + ' aria-pressed="' + circle + '"',
            ) +
            "</div>"
          : "") +
          '<div class="daily-caption">' +
          stamp(day) +
          " · " +
          qty(total, "player") +
          "</div>" +
          (total
            ? '<ol class="standings">' + list + "</ol>"
            : circle
              ? "<p>No scores yet. You and your friends will appear here as you finish this puzzle.</p>"
              : "<p>No scores yet. Be the first to finish!</p>") +
          (circle
            ? link("daily-friends", "group", "Add or manage friends")
            : "<small>Daily points · Tied scores share a place.</small>") +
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
  const mode =
    g.kind === "tour"
      ? "Tour · City " + g.city
      : daily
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
  if (g.kind === "tour") {
    const { size = 4, remix = false } = g;
    return `<details class="past-game"><summary class="game-row">${icon("bolt")}${title}${score}${icon("chevron", 16)}</summary>
    <small>${g.won ? "Tour complete · " : ""}Gig ${g.gig} · ${size}×${size} · ${remix ? "Remix" : "Plain"}<br>
    Best word ${esc(g.word || "—")} · ${g.best} pts</small>
    ${btn("tour-link", "Replay " + esc(g.seed), "text", `data-seed="${esc(g.seed)}"`)}</details>`;
  }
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
    ({ who, items, active, streak, games, words, best, farthest, saved, requests }) => {
      currentProfile = who;
      playerPanel(
        "games",
        '<div class="profile">' +
          (isMember()
            ? btn(
                "daily-edit",
                avatar(who.cat, who.look) +
                  "<span><strong>" +
                  esc(who.name) +
                  "</strong><small>" +
                  (who.handle ? "@" + esc(who.handle) : "Edit profile") +
                  "</small></span>" +
                  icon("pencil", 16),
                "edit-identity",
                'aria-label="Edit profile"',
              )
            : nameTag(who)) +
          (isMember()
            ? btn(
                "daily-friends",
                icon("group", 19) +
                  "Friends" +
                  (requests
                    ? '<b aria-label="' + qty(requests, "request") + '">' + requests + "</b>"
                    : ""),
                "friends-entry",
              )
            : '<small class="guest-label">Guest</small>') +
          "</div>" +
          (!isMember()
            ? btn(
                "daily-key",
                icon("key", 18) + "Create account or sign in" + icon("arrow", 18),
                "save-games",
              )
            : "") +
          stats(
            stat(games, games === 1 ? "Round" : "Rounds"),
            stat(words, words === 1 ? "Word" : "Words"),
            stat(streak, "Day streak"),
          ) +
          '<div class="daily-caption">Daily best · ' +
          best +
          " pts" +
          (farthest ? "<br>Tour best · City " + farthest : "") +
          "</div>" +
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
          link("daily", "calendar", "Today’s puzzle"),
      );
    },
  );
}

let currentProfile;

function account(who, expired = false, after = games, back = after) {
  const member = isMember() && !expired;
  const actions = supported()
    ? (expired
        ? ""
        : btn(
            "daily-register",
            icon("key") + (member ? "Add a passkey" : "Create account"),
            "btn primary",
          )) +
      (member
        ? ""
        : btn(
            "daily-login",
            "Sign in with a passkey" + icon("arrow", 18),
            expired ? "btn primary" : "text login",
          ))
    : "<p>To use a passkey, open Frantic in a browser that supports passkeys.</p>";
  const info = expired
    ? "Sign in with your passkey to get back to your games."
    : member
      ? "Your games and streak are saved. You can add a passkey for another device."
      : "Keep your games and streak with a passkey. Sign in with your face, fingerprint or device PIN.";
  const badge = who
    ? '<div class="pass">' +
      avatar(who.cat, who.look) +
      "<div><small>" +
      (member ? "Signed in" : "Guest") +
      "</small><strong>" +
      esc(who.name) +
      "</strong></div>" +
      icon(member ? "check" : "bolt", 30) +
      "</div>"
    : "";
  popup(
    "Account",
    badge +
      "<p>" +
      info +
      "</p>" +
      (!member && !expired
        ? "<small>A new account replaces your guest key. Signing in to an existing account keeps guest games separate.</small>"
        : "") +
      actions +
      '<small class="auth-status" role="status"></small>' +
      (member || expired
        ? btn("daily-logout", expired ? "Continue as guest" : "Sign out", "text login")
        : '<details class="key-box"><summary>Show guest recovery key</summary><p>Anyone with this key can use your account. Keep it private.</p>' +
          '<input readonly aria-label="Recovery key">' +
          link("daily-copy-key", "copy", "Copy key") +
          "</details>" +
          '<details class="key-box"><summary>Restore a guest profile</summary>' +
          "<p>Save your current guest key first. The two histories stay separate.</p>" +
          '<input id="restore-key" type="password" autocomplete="off" aria-label="Enter recovery key" placeholder="Paste recovery key">' +
          btn("daily-restore", "Restore guest", "btn primary") +
          "</details>"),
    "daily-sheet account-sheet",
    expired ? null : back,
  );
  $(".auth-status", modal).after = after;
  const box = $(".key-box", modal);
  if (!box) return;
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
  await $(".auth-status", modal).after();
  toast("Restored " + who.name);
}

export function dailyAction(id, button, r, enter, preferences) {
  if (id === "daily") return preview();
  if (id === "games") return games();
  if (id.startsWith("daily-page-")) return games(Number(id.slice(11)));
  if (id === "daily-start" || id === "daily-open")
    return enter(button.dataset.day, id === "daily-start");
  if (id === "daily-circle" && isMember()) return leaders(button.dataset.day, true);
  if (id === "daily-friends" && isMember()) return friendList();
  if (id === "daily-copy-handle" && currentProfile?.handle)
    return copy("@" + currentProfile.handle, "Handle copied");
  if (id === "daily-leaders") return leaders(button.dataset.day);
  if (button.closest(".preferences") && (id === "daily-edit" || id === "daily-key")) {
    const edit = id === "daily-edit" && isMember();
    return sheet(
      edit ? "Daily profile" : "Account",
      () => request("today"),
      ({ who }) => (edit ? editProfile(who, preferences) : account(who, false, preferences)),
      preferences,
      preferences,
    );
  }
  if (id === "daily-edit" && isMember())
    return editProfile(
      currentProfile,
      button.dataset.back === "preview" ? () => preview(previewChallenge) : games,
    );
  if (id === "daily-reminder" && isMember())
    return reminders(button.closest(".friends") ? friendList : preferences);
  if (id === "daily-key") return account(currentProfile);
  if (["daily-login", "daily-register", "daily-logout"].includes(id))
    return authenticate(id.slice(6), button, $(".auth-status", modal).after);
  if (id === "daily-copy-key") return copy(accountKey(), "Key copied");
  if (id === "daily-restore") return restore();
  if (id === "daily-share") return share(r);
}
