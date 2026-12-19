import { $, btn, ib, icon, modal, popup, get, save, toast, esc, reduce } from "./ui.js";
import { art } from "./tour-art.js";
import { skyline, cityInk } from "./tour-cities.js";
import { badge } from "./tour-badges.js";
import { portrait, card, feature, cutCard, packChoice } from "./tour-cards.js";
import { tourCode, parseCode, tourPath as link, parseTourPath } from "./tour-code.js";
import { wireBand } from "./tour-band.js";
import { wireBoard } from "./board.js";
import { cue } from "./feel.js";
import { enqueue } from "./account.js";
import { riff } from "./tour-music.js";
import {
  cities,
  gigs,
  bands,
  bosses,
  headliner,
  tier,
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
  buy,
  reroll,
  sell,
  move,
  next,
} from "./tour-engine.js";

const main = $("main"),
  header = $("header");
const num = (n) => n.toLocaleString("en-US");
const place = (s) => cities[s.city - 1] || "Encore " + (s.city - 8);
const city = (s) => "City " + s.city;
const actionBtn = (a, label, cls = "", value = "", disabled = false) =>
  btn("tour-" + a, label, cls, `data-value="${value}" ${disabled ? "disabled" : ""}`);
const codeButton = (s) =>
  actionBtn("copy", icon("copy", 16) + tourCode(s), "tour-copy", tourCode(s));
const format = (s) => `${s.size}×${s.size}${s.remix ? " · Remix" : ""}`;
const tourPoster = (s) =>
  `<img class="tour-poster" src="${link(s)}.png" width="1200" height="630" alt="Frantic Tour · ${city(s)} · ${num(s.best)} points for one word">`;
let s,
  board,
  mode = "",
  slots = [],
  cutIndex,
  sequence,
  quit,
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
  const { token, city, gig, word, best, count, total } = s;
  enqueue({
    kind: "tour",
    token,
    ended: Date.now(),
    seed: tourCode(s),
    city,
    gig,
    word,
    best,
    count,
    points: total,
    won: city > 8 || (city === 8 && gig === 3 && s.score >= s.goal),
  });
}
function invite(button) {
  const other = !button && parseTourPath(location.pathname);
  const setup =
    other || parseCode(button?.dataset.seed || new URL(location.href).searchParams.get("tour"));
  if (!setup) return enterCode();
  popup(
    "Tour challenge",
    (other ? tourPoster(other) : "") +
      `<p><b>Seattle · ${format(setup)}</b><br>Same bag, shops and headliners. Your choices change the show.</p>${codeButton(setup)}` +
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
        btn("close", "Cancel", "text"),
      "tour-sheet",
    );
  if (replace) {
    s = saved();
    if (s) record();
  }
  mount({ ...run(setup.seed, setup), token: crypto.randomUUID(), version: 1 });
}
function mount(state) {
  s = state;
  mode = "";
  modal.close();
  history.replaceState(null, "", "/?tour=resume");
  document.body.className = "on-tour";
  const speaker = $("[data-action=sound]", header),
    prefs = $("[data-action=prefs]", header);
  header.innerHTML =
    ib("tour-menu", "back", "Tour menu") +
    '<img class="brand" src="/wordmark.webp" alt="Frantic"><nav>' +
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
  popup(
    "On tour",
    `<p>${place(s)} · ${gigs[s.gig - 1]} · ${format(s)}</p>${route()}${codeButton(s)}` +
      actionBtn("leave", "Save & leave", "btn primary") +
      actionBtn("share", icon("share") + "Share tour", "btn") +
      actionBtn("end", "End tour", "text"),
    "tour-sheet",
  );
}
function help() {
  popup(
    "Tour guide",
    `<p>Swipe a word or tap letters and hit Play. Beat the target in five different words. Take all the time you need.</p>
 <p><b>Keyboard</b> · Move with the arrows, pick a tile with Space and play with Enter. Backspace retraces a step.</p>
 <p><b>Pin & shake</b> keeps up to four tiles and draws a new board. Three shakes per gig. Tap Bag to see what’s waiting.</p>
 <p><b>Build your band.</b> Longer words start stronger. Add tile points, then trigger cats from left to right. Drag cats into order, or tap a portrait to move or sell it. Tap the score to skip the count.</p>
 ${tiersTable()}
 <p><b>Headliners</b> · Gig 3 in each city has a special rule. Each of the eight headliners gets one show before anyone repeats. Watch for the gold ticket.</p>
 <p>Unused words pay $1 each. Save $5 to earn $1 interest, up to $5. Buy upgrades between gigs. Clear three gigs in each city to reach Brooklyn and unlock Encore.</p>
 ${route()}` + btn("close", "Back to the show", "btn primary"),
    "tour-sheet",
  );
}
function tiersTable() {
  return [3, 4, 5, 6, 7]
    .map((n) => {
      const t = tier(s, n);
      return `<div class="row"><span>${n}${n === 7 ? "+" : ""} · ${t.name}</span><b>${t.p} × ${t.m}</b></div>`;
    })
    .join("");
}
const finish = (t) => finishes[t.mod];
const glyph = (t) => (t.mod === "wild" ? "★" : t.letter);
function bag() {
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
  return `<div class="lineup">${s.band.map(bandButton).join("")}${'<i aria-hidden="true">+</i>'.repeat(5 - s.band.length)}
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
function catInfo(i) {
  const c = s.band[i],
    b = bands[c.id];
  riff(c.id);
  popup(
    b.name,
    card(s, c.id, i) +
      `<div class="slot-caption">Slot ${i + 1} · ${s.band.length > 1 ? "Drag cats to reorder" : "Plays left to right"}</div><div class="row">` +
      actionBtn("left", icon("back", 16) + "Left", "btn", i, i === 0) +
      actionBtn("right", "Right" + icon("arrow", 16), "btn", i, i === s.band.length - 1) +
      "</div>" +
      actionBtn("sell", "Sell for $" + Math.floor(b.cost / 2), "text", i),
    "tour-sheet",
  );
}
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
function wordCounter() {
  return actionBtn(
    "list",
    `<b><span>${5 - s.words.length}</span> ${s.words.length === 4 ? "word" : "words"}</b> <i>${"●".repeat(5 - s.words.length)}${"○".repeat(s.words.length)}</i>`,
    "word-counter",
  );
}
function gig() {
  const boss = bosses[s.boss];
  return `<div class="tour-gig">
 <div class="tour-desk">
 <div class="venue" style="--city:${cityInk(s.city)}"><div><small>${city(s)} · Gig ${s.gig}/3</small><h1>${place(s)}</h1></div>
 ${cityScene()}
 <div class="gig-total"><b>${num(s.score)}</b><small>of ${num(s.goal)} pts</small></div>
 <div class="gig-meter"><i style="width:${Math.min(100, (100 * s.score) / s.goal)}%"></i></div></div>
 ${boss ? liveTicket(boss) : ""}
 <div class="band-desk"><div class="tour-label">Your band ${icon("arrow", 16)} <div class="eq" aria-hidden="true">${"<i></i>".repeat(7)}</div> <b>$${s.cash}</b></div>${band()}</div>
 <div class="tour-wide"><h2>Set list</h2><div class="played-words">${s.words.map((w, i) => `<b>${i + 1} &nbsp; ${w}</b>`).join("") || "<p>Five words. Three shakes. No clock.</p>"}</div>
 ${route()}${codeButton(s)}</div></div>
 <div class="tour-amp">
 <div class="gig-row gig-tools">${wordCounter()}
 ${s.hunt ? `<small aria-label="Bounty · ${s.hunt.length} letters">◎ ${s.hunt.length}<span> letters</span></small>` : ""}
 ${s.pocket.length ? `<div class="cuts">${tools()}</div>` : ""}
 ${actionBtn("speed", speed + "×", "speed")}</div>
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
 <div class="console" aria-live="polite"></div>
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
function status(text, detail = "") {
  const box = $(".console");
  box.innerHTML = `<b>${text}</b><span>${detail}</span>`;
}
function prompt() {
  $(".console").classList.remove("missed");
  if (mode === "pin") return status("Pin up to 4", s.pins.length + " / 4");
  if (mode === "cut")
    return status(cutouts[s.pocket[cutIndex]].name, "Pick tile " + (slots.length + 1));
  if (s.swept === s.words.length)
    return status("Stage crew", "No words were left, so they swept the board. No shake spent.");
  if (s.last && !s.lastScore && bosses[s.boss])
    return status("<del>" + s.last + "</del>", bosses[s.boss].name + " · 0 pts");
  status(s.last || "Trace a word", s.last ? "+ " + num(s.lastScore) : "3+ letters");
}
function controls(path = []) {
  const buttons = $(".tour-controls");
  if (mode)
    buttons.innerHTML =
      actionBtn("cancel", "Cancel", "btn") +
      (mode === "pin"
        ? actionBtn("shake", icon("shuffle") + "Shake · " + s.shakes, "btn primary")
        : "");
  else
    buttons.innerHTML = path.length
      ? actionBtn("clear", icon("undo") + "Clear", "btn") +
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
        if (s.pins.includes(i)) s.pins.splice(s.pins.indexOf(i), 1);
        else if (s.pins.length < 4) s.pins.push(i);
        else return toast("Pin up to four tiles.");
        persist();
      } else {
        slots.push(i);
        if (slots.length === cutouts[s.pocket[cutIndex]].targets) {
          if (use(s, cutIndex, slots)) {
            mode = "";
            slots = [];
            riff("shop");
            render();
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
    onChange(path) {
      if (sequence) stopShow();
      if (path.length > n) {
        cue("tile", path.length - 1);
        meter(path.length);
      } else if (path.length) cue("back");
      n = path.length;
      marks(path);
      controls(path);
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
          [-4, 4, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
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
  if (!done) {
    $(".gig-total b").textContent = num(s.score);
    $(".gig-meter i").style.width = Math.min(100, (100 * s.score) / s.goal) + "%";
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
function show(r) {
  // Commit before the first beat. A quick swipe skips the visuals, never the result.
  board.destroy();
  board = null;
  const done = s.phase !== "play";
  const old = $(".gig-board").cloneNode(true);
  renderPlay();
  const live = $(".gig-board"),
    box = $(".console");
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
    $(".tour-controls").innerHTML = actionBtn("skip", "Skip count", "btn");
  }
  const steps = reduce.matches || r.cancel ? [] : r.steps.slice();
  let beat = 0;
  const score = $(".gig-total b");
  const before = s.score - r.total;
  // Reveal the door money on the receipt, after the last note.
  if (s.loot)
    $(".band-desk .tour-label b").textContent =
      "$" + (s.cash - Object.values(s.loot).reduce((sum, v) => sum + v, 0));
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
      const subtotal = steps.length ? Math.round(step.p * step.m) : r.total;
      box.innerHTML = `<div class="beat"><b>${step.label}</b><span>${num(step.p)} × ${num(step.m)}</span></div><strong>${num(subtotal)} <small>pts</small></strong>`;
      const source =
        step.cat !== undefined
          ? document.querySelectorAll(".band-cat")[step.cat]
          : old.querySelector('[data-i="' + step.i + '"]');
      if (step.i !== undefined && step.cat === undefined && !reduce.matches && source) {
        const value = step.p - (frame.points ?? step.p);
        if (value > 0) {
          const tag = document.createElement("strong");
          tag.className = "tile-credit";
          tag.textContent = "+" + num(value);
          source.append(tag);
          tag.onanimationend = () => tag.remove();
        }
      }
      frame.points = step.p;
      if (source && step.i !== undefined) {
        source.style.transformOrigin =
          step.i % s.size === s.size - 1 ? "right" : step.i % s.size === 0 ? "left" : "center";
      }
      pop(
        source,
        [
          { transform: "scale(.93)" },
          { transform: "scale(1.055)", background: "#d0fb37", color: "#11110f", offset: 0.38 },
          { transform: "scale(1)" },
        ],
        220 / Math.sqrt(speed),
      );
      pop(box.lastChild, [{ transform: "translateY(6px)" }, { transform: "translateY(0)" }], 100);
      riff(step.voice ?? (step.repeat ? "repeat" : "note"), beat++, speed);
      frame.pending = setTimeout(
        advance,
        (step.cat !== undefined || step.boss !== undefined
          ? 380
          : beat === 1
            ? 295
            : step.repeat
              ? 130
              : 192) / speed,
      );
    } else {
      old.remove();
      if (r.cancel) status("<del>" + r.word + "</del>", r.cancel + " · 0 pts");
      else status(r.word, "+" + num(r.total));
      if (!r.total) cue("clash");
      else riff(done && s.phase !== "over" ? "win" : "land");
      if (done && s.phase !== "over") {
        live.insertAdjacentHTML("beforeend", `<strong class="gig-stamp">Gig cleared!</strong>`);
        confetti(live);
      }
      if (r.quake || r.swept) {
        cue("quake");
        bounce();
      }
      if (reduce.matches || !r.total) score.textContent = num(s.score);
      else countUp(performance.now());
      $(".gig-meter i").style.width = Math.min(100, (100 * s.score) / s.goal) + "%";
      pop(score, [{ transform: "scale(1.35)" }, { transform: "scale(1)" }], 340);
      pop(box, [{ transform: "scale(.94)" }, { transform: "scale(1)" }]);
      frame.pending = setTimeout(
        stopShow,
        reduce.matches ? 320 : (done ? 1120 : 680) / Math.sqrt(speed),
      );
    }
  }
  score.textContent = num(before);
  $(".gig-meter i").style.width = Math.min(100, (100 * before) / s.goal) + "%";
  advance();
}
function bounce() {
  document
    .querySelectorAll(".gig-tile")
    .forEach((t, i) =>
      pop(
        t,
        [
          { transform: "translateY(-7px) scale(.72)", opacity: 0.3 },
          { transform: "translateY(2px) scale(1.03)", offset: 0.75 },
          { transform: "none" },
        ],
        160 + ((i % s.size) + Math.floor(i / s.size)) * 28,
      ),
    );
}
function renderPlay() {
  main.innerHTML = gig();
  arrangeBand();
  wire();
}
function liveTicket(boss) {
  const label = s.boss === 4 ? `See ${s.marks.length} claims` : "Headliner";
  return actionBtn(
    "boss",
    badge(s.boss) +
      `<span><span class="billing"><b>${boss.name}</b><small>${label} ${icon("chevron", 12)}</small></span>${boss.hint}</span>`,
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
  const cue = "Gig " + gig + " of 3";
  return `<div class="merch">
    <div class="merch-info">
    <div class="tour-ticket" style="--city:${cityInk(s.city)}"><div><small>${place(s)} · ${gigs[s.gig - 1]} ✓</small>
    <h1>Merch Table</h1></div>${cityScene()}<b><small>Cash</small>$${s.cash}</b></div>
    ${payout()}
    <div class="band-desk"><div class="tour-label">Your band ${icon("arrow", 15)}<small>${s.band.length > 1 ? "Drag to move" : "Tap to edit"}</small></div>${band()}</div>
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
          `${type === "cat" ? portrait(id) : art(type, id, 76)}<span class="bill"><b>${name}</b>${fine ? `<small>${fine}</small>` : ""}</span><em>${sold ? "Sold" : "$" + cost}</em>`,
          "offer " + type,
          j,
          sold,
        );
      })
      .join("")}</div>
    <div class="trade">${actionBtn("reroll", icon("shuffle", 17) + "Reroll $" + (4 + s.shop.rolls), "text", "", s.cash < 4 + s.shop.rolls)}
    ${actionBtn("next", `<span><small>Next · ${cue} · ${num(target(nextCity, gig, s))} pts</small>Play ${title}</span>` + icon("arrow", 20), "btn primary")}</div>
    </div></div>`;
}
function offer(j) {
  const { id, type, cost, choices } = s.shop.items[j];
  const pack = type === "pack";
  const name =
    type === "cat"
      ? bands[id].name
      : type === "cut"
        ? cutouts[id].name
        : pack
          ? "Type Pack"
          : tier(s, id).name + " zine";
  const why =
    type === "cat" && s.band.length === 5
      ? "Sell a cat to make room"
      : type === "cut" && s.pocket.length === 2
        ? "Two Cutouts already packed"
        : cost > s.cash
          ? "Need $" + (cost - s.cash) + " more"
          : "";
  if (type === "cat") riff(id);
  popup(
    name,
    feature(s, type, id) +
      `<div class="slot-caption">${pack ? "$" + cost + " per pack · " : ""}$${s.cash} in cash</div>` +
      (pack
        ? choices
            .map((x, i) => actionBtn("buy", packChoice(x), "pick-type", j + "-" + i, !!why))
            .join("") + (why ? `<strong>${why}</strong>` : "")
        : actionBtn(
            "buy",
            why || (type === "cat" ? "Hire" : "Buy") + " · $" + cost,
            "btn primary",
            j,
            !!why,
          )),
    "tour-sheet",
  );
}
function finalScreen() {
  const win = s.phase === "milestone";
  return `<div class="tour-final"><small>${city(s)} · ${place(s)} · ${gigs[s.gig - 1]}</small><h1>${win ? (s.city === 8 ? "Sold out!" : "Halfway there!") : s.city > 8 ? "What an encore!" : "Last call!"}</h1>
 ${tourPoster(s)}
 <div class="tour-stats"><span><small>Total points</small>${num(s.total)}</span><span><small>Words</small>${s.count}</span>${s.word ? `<span><small>Best word</small>${s.word}</span>` : ""}</div>
 ${actionBtn(win ? "next" : "new", win ? (s.city === 8 ? "Play Encore" : "Keep touring") : "New tour", "btn primary")}
 <div class="row">${actionBtn("share", icon("share", 19) + "Share poster", "text")}${codeButton(s)}</div>
 ${win && s.city === 8 ? actionBtn("bow", "Take a bow", "text") : win ? actionBtn("leave", "Save & leave", "text") : actionBtn("leave", "Back home", "text")}</div>`;
}
function render() {
  board?.destroy();
  board = null;
  mode = s.pins.length ? "pin" : "";
  slots = [];
  persist();
  if (s.phase === "play") renderPlay();
  else if (s.phase === "shop") {
    main.innerHTML = shop();
    arrangeBand();
  } else {
    main.innerHTML = finalScreen();
    if (s.phase === "milestone") confetti($(".tour-final"));
    riff(s.phase === "milestone" ? "win" : "loss");
  }
  window.scrollTo(0, 0);
}
function leave() {
  board?.destroy();
  board = null;
  s = null;
  quit();
}
async function share() {
  const url = new URL(link(s), location.origin).href;
  if (navigator.share) return navigator.share({ url });
  await navigator.clipboard.writeText(url);
  toast("Tour link copied");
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
  if (a === "leave") return leave();
  if (a === "share") return share();
  if (a === "end")
    return popup(
      "End this tour?",
      `<p>Save this result to My games and retire the band.</p>` +
        actionBtn("bow", "End tour", "btn primary") +
        btn("close", "Keep playing", "text"),
      "tour-sheet",
    );
  if (a === "bow") {
    s.phase = "over";
    modal.close();
    record();
    return render();
  }

  if (a === "list")
    return popup(
      "Set list",
      "<p>" +
        (s.words.join(" · ") || "No words played yet.") +
        "</p>" +
        tiersTable() +
        route() +
        codeButton(s),
      "tour-sheet",
    );
  if (a === "boss") {
    const foe = bosses[s.boss];
    return popup(
      foe.name,
      `<div class="gig-boss">${badge(s.boss)}<div>${foe.desc}</div></div>` +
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
    button.textContent = speed + "×";
    return;
  }
  if (a === "cat") return catInfo(i);
  if (a === "left" || a === "right") {
    move(s, i, a === "left" ? -1 : 1);
    riff("pin");
  }
  if (a === "sell") sell(s, i);
  if (a === "offer") return offer(i);
  if (a === "buy") {
    const [j, pick] = v.split("-").map(Number);
    if (!buy(s, j, pick)) return;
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
        actionBtn("discard", "Discard", "text", i),
      "tour-sheet cut-sheet",
    );
  }
  if (a === "discard") s.pocket.splice(i, 1);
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
  if (a === "shake") {
    if (!shake(s)) return toast("Unpin a tile first.");
    riff("shake");
  }
  modal.close();
  render();
  if (a === "shake" || a === "next") bounce();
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
  if (a === "buy" || a === "left" || a === "right") {
    const target =
      a === "buy"
        ? $(".tour-ticket>b")
        : document.querySelectorAll(".band-cat")[i + (a === "left" ? -1 : 1)];
    pop(
      target,
      [
        { transform: "scale(.75)" },
        { transform: "scale(1.14)", offset: 0.68 },
        { transform: "scale(1)" },
      ],
      260,
    );
  }
}
