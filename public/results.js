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

export function dailyHighlights(r) {
  const finds = r.words || [];
  const best = (values, weight) => values.slice().sort((a, b) => weight(b) - weight(a))[0];
  const card = (title, kind, w) => ({
    title,
    kind,
    seats: [w.seat],
    text: w.word,
    sub: `${w.word.length} letters · +${w.points} ${w.points === 1 ? "pt" : "pts"}`,
    word: w,
  });
  const longest = best(finds, (w) => w.word.length * 1000 + (w.points || 0));
  if (!longest) return [];
  const rare = best(
    finds.filter((w) => w !== longest),
    (w) => rarity(w.word),
  );
  return [
    card("Longest word", "galaxy", longest),
    ...(rare && rarity(rare.word) > 50 ? [card("Rarest word", "goblin", rare)] : []),
  ];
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
  // A tied award names everyone who tied, or isn't given. Three names fit a card.
  const tied = (values, weight) => {
    const top = Math.max(...values.map(weight));
    return values.filter((v) => weight(v) === top);
  };
  // One word per tied player, preferring one not already printed above.
  const share = (words, shown = []) => {
    const bySeat = new Map();
    for (const w of words)
      if (!bySeat.has(w.seat) || shown.includes(bySeat.get(w.seat).word)) bySeat.set(w.seat, w);
    return [...bySeat.values()];
  };
  const list = (values) => values.join(" + ");
  const wordAward = (title, kind, group, note) =>
    entries.push({
      title,
      kind,
      seats: group.map((w) => w.seat),
      text: list(group.map((w) => w.word)),
      sub: list(group.map(p)) + " · " + note,
      word: group[0],
    });
  const longest = unique.length ? share(tied(unique, (w) => w.word.length)) : [];
  if (longest.length && longest.length <= 3)
    wordAward(
      "Longest word",
      "galaxy",
      longest,
      longest[0].word.length + " letters" + (longest.length > 1 ? " each" : ""),
    );
  const playerAward = (title, kind, group, note) =>
    entries.push({
      title,
      kind,
      seats: group.map((m) => m.seat),
      text: list(group.map((m) => m.name)),
      sub: note + (group.length > 1 ? " each" : ""),
    });
  const collisions = (m) => finds.filter((w) => w.seat === m.seat && w.clash).length;
  if (duplicates.length) {
    const group = tied(players, collisions);
    const n = collisions(group[0]);
    if (group.length <= 3)
      playerAward("Most clashes", "hive", group, n + " shared word" + (n === 1 ? "" : "s"));
  }
  const rarest = unique.length ? tied(unique, (w) => rarity(w.word)) : [];
  const shown = longest.map((w) => w.word);
  if (rarest.some((w) => !shown.includes(w.word)) && rarity(rarest[0].word) > 50) {
    const group = share(rarest, shown);
    if (group.length <= 3)
      wordAward(
        "Rarest word",
        "goblin",
        group,
        "Nobody else found " + (group.length > 1 ? "them" : "it"),
      );
  }
  const most = players.length > 1 ? tied(players, (m) => m.count) : [];
  if (most[0]?.count && most.length <= 3) {
    const rate = Number(((most[0].count * 60) / r.settings.seconds).toFixed(1));
    playerAward(
      "Most words",
      "speed",
      most,
      rate + (rate === 1 ? " word" : " words") + " per minute",
    );
  }
  return entries;
}
// A name is one word to its owner: shrink its line until it fits instead of
// splitting it. One still too long at 12px wraps mid-word.
function fit(root) {
  const run = () => {
    for (const e of root.querySelectorAll("h1, h2, .scores strong, .award b, .award small, .spot p")) {
      e.style.fontSize = "";
      const width = () => parseFloat(getComputedStyle(e).width);
      const room = width();
      // At min-content, with no mid-word breaks, the box is its longest word.
      e.style.overflowWrap = "normal";
      e.style.width = "min-content";
      let size = parseFloat(getComputedStyle(e).fontSize);
      while (width() > room && size > 12) e.style.fontSize = --size + "px";
      e.style.overflowWrap = e.style.width = "";
    }
  };
  run();
  // Measuring can start a font download; measure again with the real letters.
  document.fonts.ready.then(run);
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
  fit(holder);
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
  // The best misses score most; among equals, prefer words people know.
  const top = missed
    .slice()
    .sort(
      ([a], [b]) => b.length - a.length || rarity(a) - rarity(b) || a.localeCompare(b),
    )
    .slice(0, 5)
    .map(([word]) => word);
  wordSet = [
    ...r.words,
    ...missed.map(([word, path]) => ({
      word,
      path,
      miss: true,
      quaked: path.map((i) => r.originalBoard[i]).join("") !== word,
    })),
  ];
  return { found: found.size, missed: missed.length, top };
}
const chip = (w, index) =>
  btn(
    "inspect-" + index,
    "<b>" + w.word + "</b>" + (w.clash ? " ×" : w.miss ? "" : " +" + w.points),
    "chip " + (w.clash ? "crossed" : ""),
  );
// Missed words by letter count, longest first.
function lengthGroups(entries) {
  const groups = new Map();
  for (const [w, index] of entries) {
    if (!groups.has(w.word.length)) groups.set(w.word.length, []);
    groups.get(w.word.length).push(chip(w, index));
  }
  return [...groups]
    .map(
      ([length, chips]) =>
        '<details class="word-group" open><summary>' +
        length +
        " letters<span>" +
        chips.length +
        (chips.length === 1 ? " word" : " words") +
        "</span>" +
        icon("chevron", 16) +
        '</summary><div class="chips">' +
        chips.join("") +
        "</div></details>",
    )
    .join("");
}
function missedWords(solo, top) {
  const entries = wordSet.map((w, index) => [w, index]).filter(([w]) => w.miss);
  if (!entries.length) return "";
  const best = top.map((word) => entries.find(([w]) => w.word === word));
  const rest = entries.filter(([w]) => !top.includes(w.word));
  return (
    '<h2 class="label">' +
    (solo ? "Best words you missed" : "Best words nobody found") +
    '</h2><div class="chips">' +
    best.map(([w, index]) => chip(w, index)).join("") +
    "</div><small>Tap a word for its path and meaning.</small>" +
    (rest.length
      ? '<details class="more-missed"><summary>' +
        rest.length +
        " more missed " +
        (rest.length === 1 ? "word" : "words") +
        icon("chevron", 16) +
        "</summary>" +
        lengthGroups(rest) +
        "</details>"
      : "")
  );
}
function words(r) {
  const tabs = [
    ["all", "Found", "check"],
    ...(r.players.length > 1 ? [["mine", "Yours", "solo"]] : []),
  ];
  const seen = new Set(),
    chips = [];
  for (const [index, w] of wordSet.entries()) {
    if (w.miss || (tab === "mine" && w.seat !== r.me) || seen.has(w.word)) continue;
    seen.add(w.word);
    chips.push(chip(w, index));
  }
  $("#archive").innerHTML =
    (tabs.length > 1
      ? '<div class="segments">' +
        tabs
          .map(([v, k, symbol]) =>
            btn("filter-" + v, icon(symbol, 16) + k, "opt", 'aria-pressed="' + (tab === v) + '"'),
          )
          .join("") +
        "</div>"
      : '<h2 class="label">Your words</h2>') +
    (chips.length
      ? '<div class="chips">' + chips.join("") + "</div>"
      : "<small>No words here yet.</small>");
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
    const { found, missed, top } = group(r);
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
        '<div class="word-tally"><span><strong>' +
        found +
        " of " +
        totalPossible +
        "</strong> words found</span></div></div>" +
        '<div class="daily-tally-bar" aria-hidden="true"><span style="width:' +
        fillPct +
        '%"></span></div>' +
        '<div id="daily-metrics"></div>' +
        "</div>" +
        '<div id="awards" class="daily-highlights"></div>' +
        '<div id="again"></div><div id="bonus"></div><div id="archive"></div><div id="missed"></div></section>';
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
        (solo ? "" : "This\u00a0round\u00a0· ") +
        "<span><strong>" +
        found +
        " of " +
        (found + missed) +
        "</strong> words found</span></div></div></div>" +
        '<ul class="scores">' +
        players
          .map(
            (p) =>
              (winners.includes(p) && !solo && winners.length === 1
                ? '<li class="leader">'
                : "<li>") +
              avatar(p.cat ?? p.seat, p.look) +
              '<div class="who"><strong>' +
              esc(p.name) +
              "</strong>" +
              (solo ? "" : "<small>" + p.count + " word" + (p.count === 1 ? "" : "s") + "</small>") +
              "</div>" +
              (solo ? "" : "<span>+" + p.points + "</span><b>" + p.total + "</b>") +
              "</li>",
          )
          .join("") +
        "</ul>" +
        '<div id="again"></div><div id="bonus"></div><div id="archive"></div><div id="missed"></div><div id="awards"></div></section>';
    }
    words(r);
    $("#missed").innerHTML = missedWords(solo, top);
    if (r.bountyWord)
      $("#bonus").innerHTML = btn(
        "inspect-" + wordSet.findIndex((w) => w.word === r.bountyWord),
        icon("bolt") + " Bounty · " + r.bountyWord,
        "text",
      );
    entries = daily ? dailyHighlights(r) : highlights(r);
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
      fit($(".results"));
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
