import { avatar } from "./avatars.js";
import {
  $,
  esc,
  btn,
  ib,
  clock,
  pop,
  update,
  person,
  wordOf,
  tileGrid,
  trace,
  icon,
  reduce,
} from "./ui.js";
import { cue, setComboHeat, resetCombo } from "./feel.js";
import { classifyWordLanding, triggerImpactFrame } from "./juice.js";
import { wireBoard } from "./board.js";
import { valid } from "./rules.js";

let handler,
  path = [],
  pending = new Set(),
  orientation = 0,
  seen = 0,
  sayTimer,
  lastTime,
  lastKey = "",
  lastClaim,
  comboCount = 0,
  lastHitAt = 0;
export function stopPlay() {
  clearTimeout(sayTimer);
  handler?.destroy();
  handler = null;
  lastTime = null;
  lastKey = "";
  pending = new Set();
  orientation = 0;
  seen = 0;
  path = [];
  comboCount = 0;
  lastHitAt = 0;
  resetCombo();
}
function say(text, kind, word = "") {
  const el = $("#phrase");
  if (!el || path.length || el.classList.contains("missed")) return;
  clearTimeout(sayTimer);
  el.innerHTML = (word ? "<b>" + esc(word) + "</b> " : "") + esc(text);
  el.className = kind;
  pop(el, 0.9);
  sayTimer = setTimeout(() => {
    if (!path.length && el.isConnected) el.textContent = "";
  }, 1550);
}
function celebrate(r, w) {
  if (!w || r.phase !== "playing") return;
  const now = performance.now();
  comboCount = now - lastHitAt <= 6000 ? Math.min(8, comboCount + 1) : 1;
  lastHitAt = now;
  setComboHeat(comboCount);
  const impact = classifyWordLanding({
    total: w.points,
    length: w.word.length,
    bounty: w.bounty,
    golden: w.golden,
    combo: comboCount,
    reducedMotion: reduce.matches,
  });
  if (impact.tier >= 2) cue("impact", impact.tier);
  else cue(w.bounty || w.golden ? "bonus" : "success", w.word.length);
  const badge =
    w.bounty ? "Bounty! " : w.golden ? "Gold ×2! " : comboCount >= 3 ? `Combo ×${comboCount} · ` : "";
  say(badge + "+" + w.points, "hit", w.word);
  pop($("#points"));
  const board = $(".live");
  if (reduce.matches || !board) return;
  if (impact.tier >= 1) triggerImpactFrame($(".tray"), impact, { reducedMotion: false });
  if (path.length) return;
  const last = board.querySelector('[data-i="' + w.path.at(-1) + '"]')?.getBoundingClientRect();
  if (!last) return;
  const reward = document.createElement("div");
  reward.className = "float" + (impact.tier >= 2 ? " big" : "");
  reward.textContent = impact.callout ? `+${w.points} · ${impact.callout}` : "+" + w.points;
  reward.style.left = last.left + last.width / 2 + "px";
  // It rises 55px; start low enough that it never covers the line above the board.
  reward.style.top = Math.max(last.top, board.getBoundingClientRect().top + 60) + "px";
  document.body.append(reward);
  reward.animate(
    [
      { opacity: 0, transform: "translate(-50%,0) scale(.65)" },
      { opacity: 1, offset: 0.25, transform: `translate(-50%,-19px) scale(${impact.tier >= 2 ? 1.2 : 1.1})` },
      { opacity: 1, offset: 0.72, transform: "translate(-50%,-41px) scale(1)" },
      { opacity: 0, transform: "translate(-50%,-55px) scale(.93)" },
    ],
    { duration: impact.tier >= 2 ? 740 : 610, delay: impact.hitstopMs },
  ).onfinish = () => reward.remove();
  w.path.forEach((v, i) => {
    const tile = board.querySelector('[data-i="' + v + '"]');
    tile?.querySelector("span").animate(
      [
        { color: "#5242e8", transform: "translateY(-8%)" },
        { color: "#11110f", transform: "translateY(0)" },
      ],
      { duration: 260, delay: impact.hitstopMs + i * 16 },
    );
  });
}
export function play(r, now, submit) {
  const me = person(r, r.me);
  const spectate = !me?.playing;
  const daily = r.kind === "daily";
  const bigDaily = daily && r.settings.size === 5;
  const solo = daily || r.kind === "solo";
  let n = Math.max(0, Math.ceil((r.ends - now) / 1000));
  const until = Math.max(0, Math.ceil((r.starts - now) / 1000));
  const stage = until || !r.board.length ? "count" : "live";
  const key = [stage, r.roundId, r.quaked, r.me, me?.playing].join("/");
  const fresh = key !== lastKey;
  if (fresh) {
    const shaking = !!lastKey && r.quaked && !!handler;
    stopPlay();
    lastKey = key;
    if (shaking) cue("quake");
    const main = $("main");
    if (stage === "count") {
      main.innerHTML =
        '<section class="count">' +
        avatar(me.cat ?? me.seat, me.look) +
        '<div class="label">' +
        (bigDaily
          ? "5×5 Saturday"
          : daily
            ? "Daily puzzle"
            : "Round " + r.round + " of " + r.settings.rounds) +
        '</div><h1 id="countdown"></h1><p>' +
        (r.settings.mode === "dibs"
          ? "First Dibs · Claim words before anyone else."
          : solo
            ? "Race the clock."
            : "Only unique words score.") +
        "</p></section>";
    } else {
      const fog =
        r.settings.fog && (r.round > 1 || r.settings.rounds === 1)
          ? [1, r.settings.size * 2, r.board.length - 2]
          : [];
      const meta = daily
        ? bigDaily
          ? "Daily 5×5"
          : "Daily"
        : solo
          ? "Solo"
          : spectate
            ? "Watching"
            : "Round " + r.round + "/" + r.settings.rounds;
      main.innerHTML =
        '<section class="game"><div class="stats"><div class="player-stat">' +
        "<div><small>" +
        meta +
        '</small><b id="found"></b></div></div><div id="clock"></div><div><small>' +
        (r.settings.mode === "classic" && !solo ? "In play" : "Points") +
        '</small><b id="points"></b></div></div>' +
        '<div class="meter" aria-hidden="true"><i>' +
        avatar(me.cat ?? me.seat, me.look) +
        '</i></div><div class="status"><div id="phrase" aria-live="polite"></div></div>' +
        '<div class="tray">' +
        tileGrid(r.board, true, r.gold) +
        '</div><div id="perks"' +
        (r.settings.bounty || r.settings.golden || r.settings.quake ? "" : " hidden") +
        "></div>" +
        '<div class="tools"><div class="empty" id="hint"></div>' +
        ib("rotate", "rotate", "Rotate board") +
        "</div>" +
        '<div class="finds"><div id="list"></div></div><div id="field"></div><div id="finish"></div></section>';
      if (shaking) {
        say("Board quake!", "bad");
        if (!reduce.matches)
          $(".tray").animate(
            [
              { transform: "translateX(-6px)" },
              { transform: "translateX(5px)" },
              { transform: "translateX(-2px)" },
              { transform: "none" },
            ],
            350,
          );
      } else cue("start");
      const grid = $(".live");
      function change(next) {
        const prev = path;
        path = next;
        if (next.length) {
          clearTimeout(sayTimer);
          $("#phrase").className = "drawing";
          $("#phrase").textContent = wordOf(r.board, path);
          $("#phrase").classList.toggle("long", path.length > 12);
          cue(next.length > prev.length ? "tile" : "back", path.length - 1);
          if (next.length > prev.length)
            pop(grid.querySelector('[data-i="' + path.at(-1) + '"] span'), 1.25);
        } else if ($("#phrase").matches(".drawing, .missed")) {
          $("#phrase").className = "";
          $("#phrase").textContent = "";
        }
        trace(grid, path, fog);
      }
      trace(grid, [], fog);
      seen = r.words.length;
      if (!spectate)
        handler = wireBoard(grid, {
          hidden: (i, prefix) =>
            fog.includes(i) &&
            !prefix.some(
              (j) =>
                Math.abs((i % r.settings.size) - (j % r.settings.size)) <= 1 &&
                Math.abs(Math.floor(i / r.settings.size) - Math.floor(j / r.settings.size)) <= 1,
            ),
          onChange: change,
          onCancel: () => cue("back"),
          onMiss: (text, rejected) => {
            const el = $("#phrase");
            clearTimeout(sayTimer);
            el.className = "";
            cue("miss");
            if (rejected) {
              comboCount = 0;
              lastHitAt = 0;
              path = [];
              say("Not on the board.", "bad", text);
              return;
            }
            el.className = "bad missed";
            el.innerHTML = "<b>" + esc(text) + "</b> Not on the board.";
            if (!reduce.matches)
              el.animate(
                [{ translate: "-5px 0" }, { translate: "4px 0" }, { translate: "0 0" }],
                180,
              );
          },
          onSubmit: async (p) => {
            path = [];
            const word = wordOf(r.board, p);
            function reject(reason, dup = false) {
              if (!grid.isConnected) return;
              if (!dup) {
                comboCount = 0;
                lastHitAt = 0;
              }
              say(reason, "bad", word);
              cue(dup ? "duplicate" : "miss");
              if (!reduce.matches) {
                $("#phrase").animate(
                  [
                    { translate: "-5px 0" },
                    { translate: "4px 0" },
                    { translate: "-2px 0" },
                    { translate: "0 0" },
                  ],
                  180,
                );
                for (const idx of p) {
                  const tile = grid.querySelector('[data-i="' + idx + '"]');
                  tile?.animate(
                    [
                      { transform: "translateX(0)" },
                      { transform: "translateX(-4px)", offset: 0.22 },
                      { transform: "translateX(4px)", offset: 0.48 },
                      { transform: "translateX(-2px)", offset: 0.74 },
                      { transform: "none" },
                    ],
                    { duration: 220, easing: "cubic-bezier(.2,.8,.3,1)" },
                  );
                }
              }
            }
            if (word.length < r.settings.min) return reject("Min. " + r.settings.min + " letters");
            if (!valid(word)) return reject("Not in dictionary");
            const queue = pending;
            if (queue.has(word)) return reject("Already sent", true);
            queue.add(word);
            say("…", "sending", word);
            try {
              const result = await submit(p, word);
              if (grid.isConnected) celebrate(r, result);
            } catch (err) {
              reject(err.message, /already/i.test(err.message));
            } finally {
              queue.delete(word);
            }
          },
        });
    }
  }
  if (stage === "count") {
    if (lastTime !== until) {
      const e = $("#countdown");
      e.textContent = until || "Go!";
      pop(e, 0.4);
      if (until) cue("countdown", 3 - until);
      lastTime = until;
    }
    return;
  }
  if (lastTime !== n) {
    $("#clock").textContent = clock(n);
    $("#clock").classList.toggle("low", n <= 10);
    if (n <= 5 && n > 0) {
      cue("tick", n);
      pop($("#clock"), 1.1);
    }
    if (n === 0) {
      handler?.destroy();
      handler = null;
      path = [];
      $("#phrase").className = "";
      say("Time’s up!", "bad");
    }
    lastTime = n;
  }
  $(".meter").style.setProperty(
    "--elapsed",
    Math.min(1, Math.max(0, (now - r.starts) / (r.ends - r.starts))),
  );
  const active = r.players.filter((p) => p.playing);
  update($("#found"), me.count + " word" + (me.count === 1 ? "" : "s"));
  update($("#points"), String(me.points));
  update(
    $("#perks"),
    [
      r.bountyLength
        ? r.words.some((w) => w.bounty)
          ? "Bounty found"
          : "Bounty +10  " + "_ ".repeat(r.bountyLength)
        : "",
      r.gold !== -1 ? "Gold ×2" : "",
      r.quakeAt && !r.quaked
        ? "Quake in " + Math.max(0, Math.ceil((r.quakeAt - now) / 1000)) + "s"
        : "",
    ]
      .filter(Boolean)
      .map((t) => "<b>" + t + "</b>")
      .join(""),
  );
  if (r.settings.mode === "dibs" && r.words.length > seen) {
    const w = r.words.at(-1);
    if (w.seat !== r.me) say(escName(r, w) + " claimed", "bad", w.word);
  }
  seen = r.words.length;
  const hint = path.length
    ? btn("clear", icon("close", 18) + "Clear", "text") +
      btn("submit", "Submit " + icon("check", 18), "text")
    : spectate
      ? "You’re in next round."
      : r.words.length
        ? r.settings.mode === "dibs"
          ? "Claimed words"
          : "Your words"
        : (matchMedia("(hover: hover) and (pointer: fine)").matches
            ? "Type, swipe or tap · "
            : "Swipe or tap · ") +
          r.settings.min +
          "+ letters";
  update($("#hint"), hint);
  const listKey = [r.roundId, r.me, r.words.length, r.words.at(-1)?.word].join(":");
  if (fresh || lastClaim !== listKey) {
    lastClaim = listKey;
    update(
      $("#list"),
      r.words
        .slice()
        .reverse()
        .map(
          (w) =>
            '<span class="find ' +
            (w.seat !== r.me ? "other" : "") +
            '">' +
            w.word +
            (w.seat !== r.me ? " · " + esc(escName(r, w)) : "") +
            "</span>",
        )
        .join(""),
    );
  }
  update(
    $("#field"),
    active
      .filter((p) => p.seat !== r.me)
      .map(
        (p) =>
          "<small>" +
          avatar(p.cat ?? p.seat, p.look) +
          esc(p.name) +
          " <b>" +
          p.count +
          "</b></small>",
      )
      .join(""),
  );
  update(
    $("#finish"),
    solo || (active.length === 1 && r.me === r.host) ? btn("finish", "Finish round", "text") : "",
  );
}
function escName(r, w) {
  return person(r, w.seat)?.name || "Player";
}
export function controls(action) {
  if (action === "submit") handler?.submit();
  if (action === "clear") handler?.reset();
  if (action === "rotate") {
    handler?.reset();
    orientation = (orientation + 90) % 360;
    if (!reduce.matches) $(".tray").animate([{ scale: 0.97 }, { scale: 1 }], { duration: 160 });
    $(".tray").style.setProperty("--turn", orientation + "deg");
  }
}
