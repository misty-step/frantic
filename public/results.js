import {
  $,
  esc,
  pop,
  btn,
  ib,
  nameTag,
  popup,
  modal,
  tileGrid,
  trace,
  person,
  reduce,
  update,
  icon,
} from "./ui.js";
import { dailyMetrics, dailyResult } from "./daily.js";
import { avatar } from "./avatars.js";
import { cue } from "./feel.js";
import { solve, rarity } from "./rules.js";
import { definition } from "./definitions.js";

// Single-ink cuts for the headline, the on-stage awards and their printed recap.
const cuts = {
  trophy:
    "M9 4h22v4h7v5q0 10-11 11l-5 3v4h7v5H11v-5h7v-4l-5-3Q2 23 2 13V8h7ZM9 12H6q0 6 5 7Zm22 0-2 7q5-1 5-7ZM20 7l-2 5-5 .2 4 3.5-1.4 5 4.4-3 4.6 3-1.6-5 4-3.5-5-.2Z",
  clash:
    "M2 9l11 4L12 2l8 9L30 1l-2 12 11-4-6 11 6 8-12-1 2 11-9-8-9 9 2-12-12 3 6-10Zm16 4-3 9 5-1-1 7 8-11-5 1 3-6Z",
  galaxy:
    "M20 4a16 16 0 0 1 16 16 16 16 0 0 1-16 16 16 16 0 0 1-16-16A16 16 0 0 1 20 4Zm-1 5-2 9-8 4 9 1 4 9 1-10 8-4-9-1Z",
  hive: "M19 1l9 5v10l-9 5-9-5V6ZM10 18l9 5v10l-9 5-9-5V23Zm20 0 9 5v10l-9 5-9-5V23ZM11 23l4 3v5l-4 2-5-2v-5Z",
  goblin:
    "M1 7l13 6 6-4 6 4 13-6-6 19-13 10L7 26Zm7 10 3 6 7 1-3-5Zm24 0-7 2-3 5 7-1Zm-17 9 2 4 2-4zm6 0 2 4 2-4Z",
  speed: "M23 2h13L24 15h11L11 39l6-17H9Zm-18 6h11l-2 4H4Zm-4 8h10l-2 4H0Zm3 9h9l-2 4H3Z",
};
function seal(kind) {
  return `<span class="seal seal-${kind}" aria-hidden="true"><svg viewBox="0 0 40 40" width="40" height="40"><path fill="currentColor" fill-rule="evenodd" d="${cuts[kind]}"/></svg></span>`;
}
function stageCats(r, a) {
  const cats = a.seats.map((seat) => {
    const p = person(r, seat);
    return avatar(p.cat ?? p.seat, p.look);
  });
  return (
    '<div class="stage-cats" aria-hidden="true">' +
    cats[0] +
    seal(a.kind) +
    (cats[1] || "") +
    "</div>"
  );
}

export function dailyHighlights(r, counts) {
  const finds = r.words || [];
  if (!finds.length) return [];
  const best = (values, weight) => values.slice().sort((a, b) => weight(b) - weight(a))[0];
  const entries = [];

  // Highlight 1: Standout word (longest, breaking ties by highest points)
  const prize = best(finds, (w) => w.word.length * 1000 + (w.points || 0));
  if (prize) {
    entries.push({
      title: "Galaxy Brain",
      kind: "galaxy",
      seats: [prize.seat],
      text: prize.word,
      sub: `${prize.word.length} letters · +${prize.points} ${prize.points === 1 ? "pt" : "pts"}`,
      word: prize,
    });
  }

  // Highlight 2: Rarest distinct word if earned, otherwise signature Daily persona title
  const rare = best(
    finds.filter((w) => w !== prize),
    (w) => rarity(w.word),
  );
  if (rare && rarity(rare.word) > 50) {
    entries.push({
      title: "Lexicon Goblin",
      kind: "goblin",
      seats: [rare.seat],
      text: rare.word,
      sub: `Rarest find · +${rare.points} ${rare.points === 1 ? "pt" : "pts"}`,
      word: rare,
    });
  } else {
    const found = counts?.found ?? finds.length;
    const total = counts?.possible ?? found;
    const pct = total > 0 ? Math.round((found * 100) / total) : 0;
    const seconds = Math.max(1, r.settings?.seconds || 120);
    const wpm = ((found * 60) / seconds).toFixed(1).replace(/\.0$/, "");
    let persona = "Word Hunter";
    let sub = `${found} of ${total} words (${pct}%)`;
    if (pct >= 35) {
      persona = "Board Sweeper";
      sub = `${pct}% of all board words`;
    } else if (prize && prize.word.length >= 7) {
      persona = "Word Architect";
      sub = `${prize.word.length}-letter centerpiece`;
    } else if (found >= 15) {
      persona = "Speed Scribe";
      sub = `${wpm} words per minute`;
    } else if (pct >= 12) {
      persona = "Sharp Eye";
      sub = `${pct}% of ${total} possible words`;
    }
    entries.push({
      title: "Daily Persona",
      kind: "speed",
      seats: [0],
      text: persona,
      sub,
    });
  }
  return entries.slice(0, 2);
}

export function highlights(r) {
  const finds = r.words,
    unique = finds.filter((w) => !w.clash);
  const best = (values, weight) => values.slice().sort((a, b) => weight(b) - weight(a))[0];
  const p = (w) => person(r, w.seat).name;
  const entries = [];
  const players = r.players.filter((a) => a.playing);
  const count = (w) => finds.filter((q) => q.word === w.word).length;
  const duplicates = [...new Map(finds.filter((w) => w.clash).map((w) => [w.word, w])).values()];
  duplicates.sort((a, b) => b.word.length - a.word.length || count(b) - count(a));
  for (const duplicate of duplicates.slice(0, 3)) {
    const shared = finds.filter((w) => w.word === duplicate.word);
    const caught = shared.map(p);
    const names =
      caught.length > 3
        ? caught.slice(0, 2).join(" + ") + " and " + (caught.length - 2) + " others"
        : caught.join(" + ");
    entries.push({
      title: "Clash!",
      kind: "clash",
      seats: shared.slice(0, 2).map((w) => w.seat),
      text: duplicate.word,
      sub: names + " · 0 points",
      word: duplicate,
    });
  }
  const prize = best(unique, (w) => w.word.length);
  if (prize)
    entries.push({
      title: "Galaxy Brain",
      kind: "galaxy",
      seats: [prize.seat],
      text: prize.word,
      sub: p(prize) + " · Longest scoring word",
      word: prize,
    });
  const collisions = (m) => finds.filter((w) => w.seat === m.seat && w.clash).length;
  if (duplicates.length) {
    const a = best(players, collisions);
    entries.push({
      title: "Hive Mind",
      kind: "hive",
      seats: [a.seat],
      text: a.name,
      sub: collisions(a) + " shared word" + (collisions(a) > 1 ? "s" : ""),
    });
  }
  const rare = best(
    unique.filter((w) => w !== prize),
    (w) => rarity(w.word),
  );
  if (rare && rare !== prize && rarity(rare.word) > 50)
    entries.push({
      title: "Lexicon Goblin",
      kind: "goblin",
      seats: [rare.seat],
      text: rare.word,
      sub: p(rare) + " · Rarest scoring word",
      word: rare,
    });
  const speed = best(players, (m) => m.count);
  if (speed?.count && players.length > 1)
    entries.push({
      title: "Speed Demon",
      kind: "speed",
      seats: [speed.seat],
      text: speed.name,
      sub:
        ((speed.count * 60) / r.settings.seconds).toFixed(1).replace(/\.0$/, "") +
        " words per minute",
    });
  return entries;
}
let entries = [],
  timer,
  shown,
  elapsed,
  tab = "all",
  wordSet = [];
function review(r, entry) {
  const { path, word, quaked } = entry;
  const board = quaked ? r.board : r.originalBoard;
  const names = r.words.filter((w) => w.word === word).map((w) => esc(person(r, w.seat).name));
  popup(
    word,
    '<p class="center">' +
      (names.length
        ? names.join(" + ") + (entry.clash ? " · Clash!" : " · +" + entry.points)
        : "Nobody found this") +
      "</p>" +
      tileGrid(board, false, r.gold) +
      '<div class="center">' +
      btn("replay", icon("rotate", 17) + " Replay path", "text") +
      '</div><p id="def">Looking up the definition…</p>',
    "review",
  );
  const grid = $(".review .mini");
  const node = $("#def");
  definition(word).then((text) => {
    node.textContent = text || "Valid word. No short definition available.";
  });
  let step;
  function replay() {
    clearTimeout(step);
    let i = reduce.matches ? path.length : 1;
    function frame() {
      if (!grid.isConnected || !modal.open) return;
      trace(grid, path.slice(0, i));
      if (!reduce.matches) cue("tile", i - 1);
      if (i++ < path.length) step = setTimeout(frame, 160);
    }
    frame();
  }
  $("[data-action=replay]").onclick = replay;
  replay();
}
export function stopResults() {
  clearTimeout(timer);
  shown = null;
}
function spotlight(r) {
  const a = entries[elapsed];
  const holder = $("#spot");
  if (!holder || shown !== r.roundId) return;
  if (!a) {
    holder.remove();
    if (r.round === r.settings.rounds) cue("victory");
    return;
  }
  const clash = a.kind === "clash";
  holder.innerHTML =
    '<div class="spot ' +
    (clash ? "clash" : "") +
    '">' +
    stageCats(r, a) +
    '<div class="label">' +
    a.title +
    "</div><h2>" +
    esc(a.text) +
    "</h2><p>" +
    esc(a.sub) +
    "</p></div>" +
    '<div class="row"><small>' +
    (elapsed + 1) +
    " of " +
    entries.length +
    "</small>" +
    btn("skip", "Skip highlights " + icon("arrow", 16), "text") +
    "</div>";
  pop($(".spot"), 0.67);
  cue(clash ? "clash" : "award");
  timer = setTimeout(
    () => {
      elapsed++;
      spotlight(r);
    },
    clash ? 2350 : 1900,
  );
}
function group(r) {
  const found = new Set(r.words.map((w) => w.word));
  const combos = solve(r.originalBoard, r.settings.min);
  if (r.quaked)
    for (const [w, p] of solve(r.board, r.settings.min)) if (!combos.has(w)) combos.set(w, p);
  const missed = [...combos]
    .filter(([w]) => !found.has(w))
    .sort(([a], [b]) => b.length - a.length || a.localeCompare(b));
  wordSet = [
    ...r.words,
    ...missed.map(([word, path]) => ({
      word,
      path,
      miss: true,
      quaked: path.map((i) => r.originalBoard[i]).join("") !== word,
    })),
  ];
  return { found: found.size, missed: missed.length };
}
function words(r) {
  const tabs = [
    ["all", "Found", "check"],
    ...(r.players.length > 1 ? [["mine", "Yours", "solo"]] : []),
    ["missed", "Missed", "book"],
  ];
  const seen = new Set(),
    groups = new Map();
  for (const [index, w] of wordSet.entries()) {
    if (tab === "missed" ? !w.miss : w.miss || (tab === "mine" && w.seat !== r.me)) continue;
    if (seen.has(w.word)) continue;
    seen.add(w.word);
    const key = w.miss ? w.word.length : 0;
    if (!groups.has(key)) groups.set(key, []);
    groups
      .get(key)
      .push(
        btn(
          "inspect-" + index,
          "<b>" + w.word + "</b>" + (w.clash ? " ×" : w.miss ? "" : " +" + w.points),
          "chip " + (w.clash ? "crossed" : ""),
        ),
      );
  }
  const results = [...groups].map(([length, chips]) => {
    const body = '<div class="chips">' + chips.join("") + "</div>";
    if (!length) return body;
    return (
      '<details class="word-group" open><summary>' +
      length +
      " letters<span>" +
      chips.length +
      (chips.length === 1 ? " word" : " words") +
      "</span>" +
      icon("chevron", 16) +
      "</summary>" +
      body +
      "</details>"
    );
  });
  $("#archive").innerHTML =
    '<div class="segments">' +
    tabs
      .map(([v, k, symbol]) =>
        btn("filter-" + v, icon(symbol, 16) + k, "opt", 'aria-pressed="' + (tab === v) + '"'),
      )
      .join("") +
    "</div><small>" +
    (results.length ? "Tap a word for its path and meaning." : "No words here yet.") +
    "</small>" +
    results.join("");
}
let lastCounts = null;
export function results(r, show) {
  const daily = r.kind === "daily",
    solo = daily || r.kind === "solo",
    final = r.round === r.settings.rounds;
  if (shown !== r.roundId) {
    stopResults();
    shown = r.roundId;
    tab = "all";
    const { found, missed } = group(r);
    lastCounts = { found, missed, possible: found + missed };
    const players = r.players.filter((a) => a.playing).sort((a, b) => b.total - a.total);
    const winners = players.filter((p) => p.total === players[0]?.total);
    const title = solo
      ? players[0].total + (players[0].total === 1 ? " point" : " points")
      : final
        ? winners.length === 1
          ? esc(winners[0].name) + " wins!"
          : "It’s a tie!"
        : "Round " + r.round + " results";
    if (daily) {
      const totalPossible = found + missed;
      const pct = totalPossible > 0 ? Math.round((found * 100) / totalPossible) : 0;
      const fillPct = found > 0 ? Math.max(3, pct) : 0;
      $("main").innerHTML =
        '<section class="panel results results-daily"><div id="spot"></div>' +
        '<div class="score-title daily-score-title">' +
        seal("trophy") +
        '<div><div class="label">' +
        (r.settings.size === 5 ? "5×5 Daily · " : "Daily · ") +
        r.day +
        "</div><h1>" +
        title +
        '</h1><div class="daily-player-chip">' +
        nameTag(players[0]) +
        "</div></div></div>" +
        '<div class="daily-summary">' +
        '<div class="daily-tally-row">' +
        '<div class="word-tally"><strong>' +
        found +
        " found</strong> · " +
        missed +
        " missed</div>" +
        '<span class="daily-tally-pct">' +
        pct +
        "% of " +
        totalPossible +
        "</span></div>" +
        '<div class="daily-tally-bar" aria-hidden="true"><span style="width:' +
        fillPct +
        '%"></span></div>' +
        '<div id="daily-metrics"></div>' +
        "</div>" +
        '<div id="awards" class="daily-highlights"></div>' +
        '<div id="again"></div><div id="bonus"></div><div id="archive"></div></section>';
    } else {
      $("main").innerHTML =
        '<section class="panel results"><div id="spot"></div><div class="score-title">' +
        seal("trophy") +
        '<div><div class="label">' +
        (solo
          ? "Practice"
          : final
            ? "Final scores"
            : "Standings · Round " + r.round + "/" + r.settings.rounds) +
        "</div><h1>" +
        title +
        '</h1><div class="word-tally">' +
        (solo ? "" : "This round · ") +
        "<strong>" +
        found +
        " found</strong> · " +
        missed +
        " missed</div></div></div>" +
        '<ul class="scores">' +
        players
          .map(
            (p) =>
              (winners.includes(p) && !solo && winners.length === 1
                ? '<li class="leader">'
                : "<li>") +
              nameTag(p) +
              (solo ? "" : "<small>" + p.count + " word" + (p.count === 1 ? "" : "s") + "</small>") +
              (solo ? "" : "<span>+" + p.points + "</span><b>" + p.total + "</b>") +
              "</li>",
          )
          .join("") +
        "</ul>" +
        '<div id="again"></div><div id="bonus"></div><div id="archive"></div><div id="awards"></div></section>';
    }
    words(r);
    if (r.bountyWord)
      $("#bonus").innerHTML = btn(
        "inspect-" + wordSet.findIndex((w) => w.word === r.bountyWord),
        icon("bolt") + " Bounty · " + r.bountyWord,
        "text",
      );
    entries = daily ? dailyHighlights(r, lastCounts) : highlights(r);
    if (daily) {
      $("#awards").innerHTML = entries.length
        ? '<div class="daily-hi-grid">' +
          entries
            .map((a) => {
              const wordIdx = a.word ? wordSet.findIndex((w) => w.word === a.word.word) : -1;
              const inner =
                seal(a.kind) +
                '<span class="daily-hi-copy">' +
                '<strong class="daily-hi-title">' +
                esc(a.title) +
                "</strong>" +
                "<b>" +
                esc(a.text) +
                "</b>" +
                "<small>" +
                esc(a.sub) +
                "</small></span>";
              return wordIdx >= 0
                ? `<button type="button" class="daily-hi-card is-word" data-action="inspect-${wordIdx}">${inner}</button>`
                : `<div class="daily-hi-card">${inner}</div>`;
            })
            .join("") +
          "</div>"
        : "";
    } else {
      $("#awards").innerHTML = entries.length
        ? '<div class="label">' +
          icon("bolt", 17) +
          "Highlights</div>" +
          entries
            .map(
              (a) =>
                '<div class="award">' +
                seal(a.kind) +
                "<strong>" +
                a.title +
                "</strong><b>" +
                esc(a.text) +
                "</b><small>" +
                esc(a.sub) +
                "</small></div>",
            )
            .join("")
        : "";
    }
    if (show && entries.length && !reduce.matches && !solo) {
      elapsed = 0;
      spotlight(r);
    } else $("#spot").remove();
    if (show) cue("bell");
  }
  if (daily) {
    update($("#daily-metrics"), dailyMetrics(r));
    update($("#again"), dailyResult(r));
    return lastCounts;
  }
  update(
    $("#again"),
    (solo
      ? btn("again", icon("rotate") + " Play again", "btn primary") +
        '<div class="results-actions">' +
        btn("solo", icon("settings", 17) + " Change settings", "btn secondary") +
        btn("home", icon("back", 17) + " Go home", "btn secondary") +
        "</div>"
      : (r.host === r.me
          ? btn(
              final ? "rematch" : "next",
              final ? icon("group") + " Back to lobby" : "Next round " + icon("arrow"),
              "btn primary",
            )
          : "<p>Waiting for the host…</p>") +
        '<div class="results-actions">' +
        btn("home", icon("back", 17) + " Leave game", "btn secondary") +
        "</div>"),
  );
  return lastCounts;
}
export function resultAction(r, id) {
  if (id === "skip") {
    clearTimeout(timer);
    $("#spot")?.remove();
  }
  if (id.startsWith("filter-")) {
    tab = id.slice(7);
    words(r);
  }
  if (id.startsWith("inspect-")) review(r, wordSet[+id.slice(8)]);
}
