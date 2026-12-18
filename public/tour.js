import { $, btn, ib, icon, modal, popup, get, save, toast, esc, reduce } from "./ui.js";
import { avatar } from "./avatars.js";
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
  seedPattern,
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
const cat = (i) => avatar([8, 1, 2, 3, 4, 5, 6, 7, 0, 9, 10, 11][i]);
const actionBtn = (a, label, cls = "", value = "", disabled = false) =>
  btn("tour-" + a, label, cls, `data-value="${value}" ${disabled ? "disabled" : ""}`);
const codeButton = (s) => actionBtn("copy", icon("copy", 16) + s.seed, "tour-copy", s.seed);
const link = (s) =>
  "/tour/" +
  [s.seed, s.city, s.best, s.band.map((c) => String.fromCharCode(97 + c.id)).join("") || "x"].join(
    "-",
  );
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
    if (last && seedPattern.test(last.seed) && last.version === 1) return last;
  } catch {}
}
function persist() {
  save("tour.active", s.phase === "over" ? "" : JSON.stringify(s));
  if (s.phase !== "over" && !get("tour.active"))
    toast("Device storage unavailable. Keep this tab open.");
}
function record() {
  const { token, seed, city, gig, word, best, count, total } = s;
  enqueue({
    kind: "tour",
    token,
    ended: Date.now(),
    seed,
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
  const [code, stop, best, ids] = location.pathname.split("/")[2]?.split("-") || [];
  const seed = button?.dataset.seed || code || new URL(location.href).searchParams.get("tour");
  if (!seedPattern.test(seed)) return enterCode();
  const other =
    !button &&
    code &&
    /^[a-l]{1,5}$|^x$/.test(ids) &&
    /^[1-9]\d{0,5}$/.test(stop) &&
    /^\d{1,12}$/.test(best);
  popup(
    "Tour challenge",
    (other
      ? tourPoster({
          seed,
          city: +stop,
          best: +best,
          band: ids === "x" ? [] : [...ids].map((x) => ({ id: x.charCodeAt(0) - 97 })),
        })
      : "") +
      `<p>Start in Seattle with the same bag, shops and headliners. Your choices change the show.</p>${codeButton({ seed })}` +
      actionBtn("new", "Play this tour", "btn primary", seed),
    "tour-sheet",
  );
}
function enterCode() {
  popup(
    "Tour code",
    `<form id="tour-form"><label>Six characters<input required maxlength="6" placeholder="M8TDFV" autocomplete="off" autocapitalize="characters"></label><p role="alert"></p><button class="btn primary">Play this tour</button></form>`,
    "tour-sheet",
  );
  $("#tour-form").onsubmit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const seed = $("#tour-form input").value.trim().toUpperCase();
    if (!seedPattern.test(seed))
      $("#tour-form p").textContent = "Use six letters or numbers, excluding I, O, 0 and 1.";
    else start(seed);
  };
}
function start(seed, replace = false) {
  if (!replace && saved())
    return popup(
      "Replace saved tour?",
      `<p>This will end your unfinished tour in ${esc(place(saved()))}.</p>` +
        actionBtn("replace", "Start over", "btn primary", seed) +
        btn("close", "Cancel", "text"),
      "tour-sheet",
    );
  if (replace) {
    s = saved();
    if (s) record();
  }
  mount({ ...run(seed || undefined), token: crypto.randomUUID(), version: 1 });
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
function route() {
  return `<div class="route" aria-label="Tour stops">${cities.map((name, i) => `<span class="${s.city === i + 1 ? "here" : s.city > i + 1 ? "played" : ""}">${s.city > i + 1 ? "✓" : "0" + (i + 1)} ${name}</span>`).join("")}</div>`;
}
function menu() {
  popup(
    "On tour",
    `<p>${city(s)} · ${place(s)} · ${gigs[s.gig - 1]}</p>${route()}${codeButton(s)}` +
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
 <p><b>Build your band.</b> Longer words start stronger. Add tile points, then trigger cats from left to right. Tap a portrait to move or sell it. Tap the score to skip the count.</p>
 ${tiersTable()}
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
    `<h3>On stage · 16</h3>${group(s.board)}
 <h3>Waiting · ${s.reserve.length}</h3>${group(s.bag.filter((t) => !shown.includes(t.id)))}
 ${Object.entries(finishes)
   .map(
     ([id, [name, desc, symbol]]) => `<p><b class="ink-${id}">${symbol} ${name}</b> · ${desc}</p>`,
   )
   .join("")}
 <p>Glass loses its finish at 16 tiles. Each linked tile counts all its letters.</p>` +
      codeButton(s),
    "tour-sheet",
  );
}
function bandButton(c, i) {
  return btn(
    "tour-cat",
    cat(c.id),
    "band-cat",
    `data-value="${i}" aria-label="${bands[c.id].name}"`,
  );
}
function band() {
  return `<div class="lineup">${s.band.map(bandButton).join("")}${'<i aria-hidden="true">+</i>'.repeat(5 - s.band.length)}
 ${actionBtn("bag", icon("book", 20) + "Bag", "bag-key")}</div>`;
}
function catInfo(i) {
  const c = s.band[i],
    b = bands[c.id];
  popup(
    b.name,
    `<div class="band-feature">${cat(c.id)}<p>${b.desc}${c.power ? " Now +" + c.power + " mult." : ""}</p></div>
 <p>Band plays left to right.</p><div class="row">` +
      actionBtn("left", icon("back", 16) + "Left", "btn", i, i === 0) +
      actionBtn("right", "Right" + icon("arrow", 16), "btn", i, i === s.band.length - 1) +
      "</div>" +
      actionBtn("sell", "Sell for $" + Math.floor(b.cost / 2), "text", i),
    "tour-sheet",
  );
}
function tools() {
  return s.pocket
    .map((id, i) => actionBtn("cut", icon("bolt", 16) + cutouts[id].name, "use-cut", i))
    .join("");
}
function wordCounter() {
  return actionBtn(
    "list",
    `<b>${5 - s.words.length} ${s.words.length === 4 ? "word" : "words"}</b> <i>${"●".repeat(5 - s.words.length)}${"○".repeat(s.words.length)}</i>`,
    "word-counter",
  );
}
function gig() {
  const boss = bosses[s.boss];
  return `<div class="tour-gig">
 <div class="tour-desk">
 <div class="venue"><div><small>${city(s)} · ${gigs[s.gig - 1]}</small><h1>${place(s)}</h1></div>
 <div class="eq" aria-hidden="true">${"<i></i>".repeat(7)}</div>
 <div class="gig-total"><b>${num(s.score)}</b><small>of ${num(s.goal)} pts</small></div>
 <div class="gig-meter"><i style="width:${Math.min(100, (100 * s.score) / s.goal)}%"></i></div></div>
 ${boss ? `<div class="gig-boss">${icon("bolt", 16)}<span><b>${boss.name}</b> · ${boss.desc}</span></div>` : ""}
 <div class="band-desk"><div class="tour-label">Your band ${icon("arrow", 16)} <b>$${s.cash}</b></div>${band()}</div>
 <div class="tour-wide"><h2>Set list</h2>${s.words.map((w, i) => `<b>${i + 1} &nbsp; ${w}</b>`).join("") || "<p>Five words. Three shakes. No clock.</p>"}
 ${route()}${codeButton(s)}</div></div>
 <div class="tour-amp">
 <div class="gig-row">${wordCounter()}
 ${s.hunt ? `<small>◎ ${s.hunt.length} letters</small>` : ""}
 ${actionBtn("speed", speed + "×", "speed")}</div>
 <div class="gig-board">${s.board
   .map(
     (
       t,
       i,
     ) => `<button data-i="${i}" class="gig-tile ${glyph(t).length > 1 ? "long" : ""} ink-${t.mod || "plain"} ${t.cover ? "censor" : ""}" ${t.burn || t.cover ? "disabled" : ""} aria-label="${t.burn ? "Burnt" : t.cover ? "Hidden" : glyph(t) + " " + (finish(t)?.[0] || "")}">
 <span>${t.burn ? "" : t.cover ? "▰" : glyph(t)}</span>${!t.cover && !t.burn ? `<sup>${finish(t)?.[2] || ""}</sup>${s.hunt?.i === i ? "<i>◎</i>" : ""}` : ""}</button>`,
   )
   .join("")}
 <svg aria-hidden="true" viewBox="0 0 400 400"><polyline/></svg></div>
 <div class="console" aria-live="polite"></div>
 <div class="tour-controls"></div>
 ${s.pocket.length ? `<div class="gig-row cuts">${tools()}</div>` : ""}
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
  if (mode === "pin") return status("Pin up to 4", s.pins.length + " / 4");
  if (mode === "cut")
    return status(cutouts[s.pocket[cutIndex]].name, "Pick tile " + (slots.length + 1));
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
    path.map((i) => [(i % 4) * 100 + 50, Math.floor(i / 4) * 100 + 50].join(",")).join(" "),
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
          toast("Choose different tiles.");
        }
      }
      riff("pin");
      marks([]);
      prompt();
    };
    return;
  }
  let n = 0;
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
      if (!n) return prompt();
      const r = preview(s, path),
        raw = path.map((i) => letters(s)[i]).join("");
      status(r?.word || raw, r ? num(r.total) + " pts" : s.words.includes(raw) ? "Played" : "");
    },
    onSubmit(path) {
      const r = play(s, path);
      if (!r) {
        cue("miss");
        toast("Try a different word.");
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
  function advance() {
    if (sequence !== frame) return;
    const step = steps.shift();
    if (step) {
      meter(beat);
      status(step.label, num(step.p) + " × " + step.m);
      const source =
        step.cat !== undefined
          ? document.querySelectorAll(".band-cat")[step.cat]
          : old.querySelector('[data-i="' + step.i + '"]');
      pop(
        source,
        [
          { transform: "scale(.93)" },
          { transform: "scale(1.1)", background: "#d0fb37", offset: 0.38 },
          { transform: "scale(1)" },
        ],
        220 / Math.sqrt(speed),
      );
      pop(box.lastChild, [{ transform: "translateY(6px)" }, { transform: "translateY(0)" }], 100);
      riff(step.voice ?? (step.repeat ? "repeat" : "note"), beat++, speed);
      frame.pending = setTimeout(
        advance,
        (step.cat !== undefined ? 200 : step.repeat ? 75 : 123) / speed,
      );
    } else {
      old.remove();
      status(r.cancel || r.word, r.total ? "+" + num(r.total) : "0 pts");
      if (!r.total) cue("clash");
      else riff(done && s.phase !== "over" ? "win" : "land");
      if (done && s.phase !== "over") {
        live.insertAdjacentHTML("beforeend", `<strong class="gig-stamp">Gig cleared!</strong>`);
        confetti(live);
      }
      if (r.quake) {
        cue("quake");
        bounce();
      }
      const score = $(".gig-total b");
      score.textContent = num(s.score);
      $(".gig-meter i").style.width = Math.min(100, (100 * s.score) / s.goal) + "%";
      pop(score, [{ transform: "scale(1.35)" }, { transform: "scale(1)" }], 340);
      pop(box, [{ transform: "scale(1.08)" }, { transform: "scale(1)" }]);
      frame.pending = setTimeout(
        stopShow,
        reduce.matches ? 130 : (done ? 780 : 480) / Math.sqrt(speed),
      );
    }
  }
  const before = s.score - r.total;
  $(".gig-total b").textContent = num(before);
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
        160 + ((i % 4) + Math.floor(i / 4)) * 28,
      ),
    );
}
function renderPlay() {
  main.innerHTML = gig();
  wire();
}
function shop() {
  const { base, interest, spare, bonus } = s.loot;
  const foe = bosses[headliner(s.seed, s.city)];
  const title = s.gig === 3 ? place({ city: s.city + 1 }) : gigs[s.gig];
  return `<div class="merch">
 <div class="merch-info">
 <div class="tour-ticket"><small>${place(s)} · ${gigs[s.gig - 1]} ✓</small>
 <h1>Merch Table</h1><b>$${s.cash}</b></div>
 <details class="payout"><summary>Gig payout +$${base + interest + spare + bonus} · ${num(s.score)} pts</summary>
 Base $${base} · Interest $${interest} · Spare words $${spare} · Band $${bonus}</details>
 <div class="band-desk"><div class="tour-label">Your band · Tap to edit</div>${band()}</div>
 ${s.pocket.length ? `<div class="gig-row cuts">${tools()}</div>` : ""}
 ${s.gig < 3 ? `<div class="gig-boss">${icon("bolt", 17)}<span>Headliner · <b>${foe.name}</b><br>${foe.desc}</span></div>` : ""}
 </div>
 <div class="market">
 <div class="shelf">${s.shop.items
   .map(({ type, id, sold, cost }, j) => {
     const item = type === "cat" ? bands[id] : type === "cut" ? cutouts[id] : null;
     const name = item?.name || (type === "pack" ? "Type Pack" : "Zine · " + tier(s, id).name);
     const fine =
       type === "zine"
         ? id + (id === 7 ? "+" : "") + " letters · Lv " + (tier(s, id).level + 1)
         : type === "pack"
           ? "Pick 1 of 3"
           : type === "cut"
             ? "Cutout"
             : "Bandmate";
     return actionBtn(
       "offer",
       `${type === "cat" ? cat(id) : icon(type === "pack" ? "golden" : type === "cut" ? "bolt" : "book", 23)}<span><b>${name}</b><small>${fine}</small></span><em>${sold ? "✓" : "$" + cost}</em>`,
       "offer " + type,
       j,
       sold,
     );
   })
   .join("")}</div>
 <div class="trade">${actionBtn("reroll", icon("shuffle", 17) + "Reroll $" + (4 + s.shop.rolls), "text", "", s.cash < 4 + s.shop.rolls)}
 ${actionBtn("next", title + icon("arrow", 18), "btn primary")}</div>
 </div></div>`;
}
function offer(j) {
  const { id, type, cost, choices } = s.shop.items[j];
  const pack = type === "pack";
  const item = type === "cat" ? bands[id] : type === "cut" ? cutouts[id] : null;
  const t = type === "zine" ? tier(s, id) : null;
  const full = (type === "cat" && s.band.length === 5) || (type === "cut" && s.pocket.length === 2);
  const why = full
    ? type === "cat"
      ? "Sell a cat to make room"
      : "Two Cutouts already packed"
    : cost > s.cash
      ? "Need $" + (cost - s.cash) + " more"
      : "";
  popup(
    item?.name || (pack ? "Type Pack" : "Zine · " + t.name),
    pack
      ? `<p>Pick one tile for your Print Bag · $${cost}</p>` +
          choices
            .map((x, i) =>
              actionBtn(
                "buy",
                `<b class="ink-${x.mod}">${glyph(x)}</b><span>${finish(x)?.join(" · ") || "Linked letters"}</span>`,
                "pick-type",
                j + "-" + i,
                !!why,
              ),
            )
            .join("") +
          why
      : `<div class="band-feature">${type === "cat" ? cat(id) : icon(t ? "book" : "bolt", 48)}<p>${item?.desc || `Level up all ${id}${id === 7 ? "+" : ""}-letter words.<br>${t.p} × ${t.m} → ${t.p + t.dp} × ${t.m + t.dm}`}</p></div>` +
          actionBtn("buy", why || "Buy · $" + cost, "btn primary", j, !!why),
    "tour-sheet",
  );
}
function finalScreen() {
  const win = s.phase === "milestone";
  return `<div class="tour-final"><small>${city(s)} · ${place(s)} · ${gigs[s.gig - 1]}</small><h1>${win ? (s.city === 8 ? "Sold out!" : "Halfway there!") : s.city > 8 ? "What an encore!" : "Last call!"}</h1>
 ${tourPoster(s)}
 <p>${num(s.total)} points · ${s.count} words${s.word ? " · Best " + s.word : ""}</p>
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
  if (a === "start" || a === "resume") {
    const last = saved();
    if (last) return mount(last);
    if (a === "resume") return home();
    return start();
  }
  if (a === "new" || a === "replace") return start(v, a === "replace");
  if (!s) return;
  const wasDone = sequence?.done;
  if (sequence) stopShow();
  if (a === "skip" || (wasDone && a !== "menu")) return;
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
      `<p>${c.desc}</p>` +
        (s.phase === "play"
          ? actionBtn("use", "Pick a tile", "btn primary", i)
          : "<p>Use during a gig.</p>") +
        actionBtn("discard", "Discard", "text", i),
      "tour-sheet",
    );
  }
  if (a === "discard") s.pocket.splice(i, 1);
  if (a === "submit") return board.submit();
  if (a === "clear") return board.reset();
  if (a === "pin" || a === "use") {
    modal.close();
    board.destroy();
    board = null;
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
