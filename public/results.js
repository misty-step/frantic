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
import { cue } from "./feel.js";
import { solve, rarity } from "./rules.js";
import { definition } from "./definitions.js";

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
    const caught = finds.filter((w) => w.word === duplicate.word).map(p);
    const names =
      caught.length > 3
        ? caught.slice(0, 2).join(" + ") + " and " + (caught.length - 2) + " others"
        : caught.join(" + ");
    entries.push({
      title: "Clash!",
      text: duplicate.word,
      sub: names + " · 0 points",
      word: duplicate,
    });
  }
  const prize = best(unique, (w) => w.word.length);
  if (prize)
    entries.push({
      title: "Galaxy Brain",
      text: prize.word,
      sub: p(prize) + " · Longest scoring word",
      word: prize,
    });
  const collisions = (m) => finds.filter((w) => w.seat === m.seat && w.clash).length;
  if (duplicates.length) {
    const a = best(players, collisions);
    entries.push({
      title: "Hive Mind",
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
      text: rare.word,
      sub: p(rare) + " · Rarest scoring word",
      word: rare,
    });
  const speed = best(players, (m) => m.count);
  if (speed?.count && players.length > 1)
    entries.push({
      title: "Speed Demon",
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
  const clash = a.title === "Clash!";
  holder.innerHTML =
    '<div class="spot ' +
    (clash ? "clash" : "") +
    '"><div class="label">' +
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
}
function words(r) {
  const tabs = [
    ["all", "Found"],
    ...(r.players.length > 1 ? [["mine", "Yours"]] : []),
    ["missed", "Missed"],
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
      .map(([v, k]) => btn("filter-" + v, k, "opt", 'aria-pressed="' + (tab === v) + '"'))
      .join("") +
    "</div><small>" +
    (results.length ? "Tap a word for its path and meaning." : "No words here yet.") +
    "</small>" +
    results.join("");
}
export function results(r, show) {
  const solo = r.kind === "solo",
    final = r.round === r.settings.rounds;
  if (shown !== r.roundId) {
    stopResults();
    shown = r.roundId;
    tab = "all";
    const players = r.players.filter((a) => a.playing).sort((a, b) => b.total - a.total);
    const winners = players.filter((p) => p.total === players[0]?.total);
    const title = solo
      ? players[0].total + (players[0].total === 1 ? " point" : " points")
      : final
        ? winners.length === 1
          ? esc(winners[0].name) + " wins!"
          : "It’s a tie!"
        : "Round " + r.round + " results";
    $("main").innerHTML =
      '<section class="panel results"><div id="spot"></div><div class="label">' +
      (solo
        ? "Practice"
        : final
          ? "Final scores"
          : "Standings · Round " + r.round + "/" + r.settings.rounds) +
      "</div><h1>" +
      title +
      "</h1>" +
      '<ul class="scores">' +
      players
        .map(
          (p) =>
            "<li>" +
            nameTag(p) +
            "<small>" +
            p.count +
            " word" +
            (p.count === 1 ? "" : "s") +
            "</small>" +
            (solo ? "" : "<span>+" + p.points + "</span><b>" + p.total + "</b>") +
            "</li>",
        )
        .join("") +
      "</ul>" +
      '<div id="again"></div><div id="bonus"></div><div id="archive"></div><div id="awards"></div></section>';
    group(r);
    words(r);
    if (r.bountyWord)
      $("#bonus").innerHTML = btn(
        "inspect-" + wordSet.findIndex((w) => w.word === r.bountyWord),
        icon("bolt") + " Bounty · " + r.bountyWord,
        "text",
      );
    entries = highlights(r);
    $("#awards").innerHTML = entries.length
      ? '<div class="label">Highlights</div>' +
        entries
          .map(
            (a) =>
              "<div><strong>" +
              a.title +
              "</strong><b>" +
              esc(a.text) +
              "</b><small>" +
              esc(a.sub) +
              "</small></div>",
          )
          .join("")
      : "";
    if (show && entries.length && !reduce.matches && !solo) {
      elapsed = 0;
      spotlight(r);
    } else $("#spot").remove();
    if (show) cue("bell");
  }
  update(
    $("#again"),
    (solo
      ? btn("again", "Play again", "btn primary") + btn("solo", "Change settings", "text")
      : r.host === r.me
        ? btn(final ? "rematch" : "next", final ? "Back to lobby" : "Next round", "btn primary")
        : "<p>Waiting for the host…</p>") + btn("home", "Leave game", "text"),
  );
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
