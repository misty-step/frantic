import { test } from "node:test";
import assert from "node:assert/strict";
import { move, newRoom, availability } from "../game.js";
import { advance, deal, defaults, settle, submit } from "../public/round.js";
import { pathWord, quake, score, solve } from "../public/rules.js";

const open = (settings = {}) => {
  const room = newRoom("RACE", 1000);
  const command = (player, type, data = {}, time = 1000) =>
    move(room, "private-key-" + player, { type, roundId: room.roundId, ...data }, time);
  const a = (type, data, time) => command(1, type, data, time);
  const b = (type, data, time) => command(2, type, data, time);
  a("create", { name: "Ace", settings });
  return { room, a, b, command };
};

test("Parlor seats, host permissions, capacity and recovery", () => {
  const { room, a, b, command } = open();
  assert.deepEqual(a("sync").settings, defaults);
  assert.throws(() => b("sync"), /Join/);
  assert.throws(() => b("join", { name: "  ACE" }), /already|that name/);
  assert.throws(() => b("join", { name: "   " }), /name/);
  const joined = b("join", { name: "  Bea  " });
  assert.equal(joined.me, 1);
  assert.equal(joined.players[1].name, "Bea");
  assert.equal(b("join", { name: "New" }).players.length, 2);
  assert.throws(() => b("settings", { settings: { size: 5 } }), /host/);
  assert.throws(() => b("start"), /host/);
  assert.throws(() => a("settings", { settings: { seconds: 0 } }), /settings/);
  assert.throws(() => a("settings", { settings: { fog: "true" } }), /settings/);
  for (let i = 3; i <= 24; i++) command(i, "join", { name: String(i) });
  assert.throws(() => command(25, "join", { name: "Extra" }), /full/);
  a("remove", { seat: 2 });
  assert.equal(command(25, "join", { name: "Extra" }).me, 2);
  assert.equal(b("sync", {}, 31_001).host, 1);
  assert.equal(a("sync", {}, 31_002).host, 1);
  assert.throws(() => a("sync", {}, room.expires), /closed/);
});

test("the host can set 6×6 and six letters, and the room enforces both", () => {
  const { a, b } = open();
  b("join", { name: "Bea" });
  for (const settings of [{ size: 3 }, { size: 7 }, { min: 2 }, { min: 7 }, { min: "6" }]) {
    assert.throws(() => a("settings", { settings }), /settings/);
  }
  a("settings", { settings: { size: 6, min: 6 } });
  assert.deepEqual(b("sync").settings, { ...defaults, size: 6, min: 6 });
  a("start");
  const { board } = b("sync", {}, 4000);
  assert.equal(board.length, 36);
  const [[word, path]] = solve(board, 6);
  assert.throws(() => b("word", { path: path.slice(0, 3) }, 4100), /at least 6 letters/);
  const accepted = b("word", { path }, 4200);
  assert.equal(accepted.words[0].word, word);
  assert.equal(accepted.words[0].points, score(word));
});

test("synchronized clock, frozen players, private words, clashes and cumulative scores", () => {
  const { room, a, b, command } = open({ seconds: 30 });
  b("join", { name: "Bea" });
  const countdown = a("start");
  assert.deepEqual(countdown.board, []);
  assert.deepEqual(countdown.originalBoard, []);
  assert.equal(countdown.starts, 4000);
  const game = a("sync", {}, 4000);
  assert.deepEqual(b("sync", {}, 4000).board, game.board);
  assert.equal(game.ends, 34000);
  assert.ok(game.version > countdown.version);
  assert.ok(!JSON.stringify(game).includes("private-key"));
  const [[word, path], [unique, anotherPath]] = solve(game.board, 3);
  assert.throws(() => a("word", { path }, 3999), /start/);
  assert.throws(() => a("word", { path: [0, 1, 0] }, 4001));
  assert.throws(() => a("word", { path: ["0", 1, 2] }, 4001));
  assert.throws(() => a("word", { path: [0, 15, 1] }, 4001));
  assert.throws(() => a("word", { path, roundId: 0 }, 4001));
  const accepted = a("word", { path, word: "BAD", points: 999 }, 4100);
  assert.equal(accepted.words[0].word, word);
  assert.equal(accepted.words[0].points, score(word));
  assert.throws(() => a("word", { path }, 4200), /Already/);
  const other = b("sync", {}, 4300);
  assert.deepEqual(other.words, []);
  assert.equal(other.players[0].points, 0);
  const late = command(3, "join", { name: "Cal" }, 4400);
  assert.equal(late.players[2].playing, false);
  assert.throws(() => command(3, "word", { path }, 4500), /next round/);
  assert.throws(() => a("finish", {}, 4501), /solo/);
  a("word", { path: anotherPath }, 4600);
  const shared = b("word", { path }, 4700);
  assert.equal(shared.words.length, 1);
  assert.equal(shared.words[0].clash, false);
  assert.equal(a("join", { name: "Ace" }, 33999).words.length, 2);
  assert.throws(() => b("word", { path: anotherPath }, room.ends), /Time/);
  const reveal = a("sync", {}, room.ends);
  assert.equal(reveal.phase, "reveal");
  assert.equal(reveal.words.filter((w) => w.clash && w.points === 0).length, 2);
  assert.deepEqual(
    reveal.players.map((p) => p.total),
    [score(unique), 0, 0],
  );
  assert.deepEqual(
    b("sync", {}, room.ends + 1).players.map((p) => p.total),
    [score(unique), 0, 0],
  );
  command(3, "sync", {}, room.ends + 2);
  const next = a("next", {}, room.ends + 3);
  assert.equal(next.round, 2);
  assert.equal(next.players[0].total, score(unique));
  assert.ok(next.players.every((p) => p.playing));
  assert.deepEqual(next.words, []);
  const again = a("rematch", {}, room.ends);
  assert.equal(again.phase, "lobby");
  assert.equal(again.round, 0);
  assert.ok(again.players.every((p) => p.total === 0));
});

test("First Dibs locks immediately and a departure cannot erase a find", () => {
  const { a, b } = open({ mode: "dibs" });
  b("join", { name: "Bea" });
  a("start");
  const [[word, path]] = solve(a("sync", {}, 4000).board, 3);
  a("word", { path }, 4200);
  assert.throws(() => b("word", { path }, 4200), /claimed/);
  assert.equal(b("sync", {}, 4201).words[0].word, word);
  a("leave", {}, 4202);
  const result = b("sync", {}, 4203);
  assert.equal(result.host, 1);
  assert.equal(result.players[0].active, false);
  assert.equal(result.words[0].word, word);
});

test("bounty is secret, server scores path bonuses, solo can finish early", () => {
  const { room, a } = open({ bounty: true, golden: true, rounds: 1 });
  a("start");
  const game = a("sync", {}, 4000);
  assert.ok(game.bountyLength >= 3);
  assert.equal(game.bountyWord, "");
  assert.deepEqual(game.bountyPath, []);
  assert.equal(pathWord(room.board, room.bountyPath), room.bountyWord);
  const result = a("word", { path: room.bountyPath }, 4100);
  const entry = result.words[0];
  assert.equal(entry.points, score(entry.word) * (entry.path.includes(room.gold) ? 2 : 1) + 10);
  assert.ok(entry.bounty);
  const reveal = a("finish", {}, 4300);
  assert.equal(reveal.bountyWord, entry.word);
  assert.deepEqual(reveal.bountyPath, entry.path);
  assert.throws(() => a("next", {}, 4400));
});

test("practice and multiplayer share a single quake, gold and deadline rule", () => {
  const options = { size: 5, golden: true, quake: true, fog: true, min: 4 };
  const first = deal(options, 1, 1000);
  assert.equal(first.quakeAt, 0);
  assert.equal(first.gold, -1);
  const s = deal(options, 2, 1000);
  assert.ok(s.gold >= 0 && s.gold < 25);
  assert.equal(s.quakeAt, 49000);
  const [[word, path]] = solve(s.board, 4);
  s.gold = path[0];
  const gold = submit(s, 0, path, 48999);
  assert.equal(gold.points, score(word) * 2);
  assert.equal(gold.quaked, false);
  advance(s, 49000);
  advance(s, 49001);
  assert.deepEqual(s.board, quake(s.originalBoard));
  assert.equal(pathWord(s.originalBoard, gold.path), word);
  advance(s, s.ends);
  assert.equal(s.phase, "reveal");
  settle(s);
  assert.equal(s.words[0].points, gold.points);
});

test("leaving and rejoining mid-round recovers exactly one seat and all its finds", () => {
  const { room, a, b, command } = open();
  b("join", { name: "Bea" });
  a("start");
  const [[word, path]] = solve(room.board);
  a("word", { path }, 4100);
  a("leave", {}, 4200);
  assert.throws(() => a("sync", {}, 4250), /Join/);
  const late = command(3, "join", { name: "Cal" }, 4300);
  assert.equal(late.me, 2);
  assert.equal(late.players[2].playing, false);
  assert.equal(late.host, 1);
  const back = a("join", { name: "Ace" }, 4500);
  assert.equal(back.me, 0);
  assert.equal(back.host, 1);
  assert.equal(back.players.length, 3);
  assert.equal(back.players[0].playing, true);
  assert.equal(back.words[0].word, word);
  assert.throws(() => a("word", { path }, 4600), /Already/);
  b("sync", {}, room.ends - 1);
  assert.throws(() => a("next", {}, room.ends), /host/);
  const result = b("sync", {}, room.ends);
  assert.equal(result.players[0].total, score(word));
});

test("disconnected host yields to present player, then rejoins the frozen match", () => {
  const { room, a, b, command } = open();
  b("join", { name: "Bea" });
  a("start");
  const [[word, path]] = solve(room.board);
  a("word", { path }, 4100);
  command(3, "join", { name: "Cal" }, 15000);
  b("sync", {}, 20000);
  const late = command(3, "sync", {}, 34101);
  assert.equal(late.host, 1);
  const restored = a("sync", {}, 35100);
  assert.equal(restored.me, 0);
  assert.equal(restored.host, 1);
  assert.equal(restored.words[0].word, word);
  assert.equal(restored.phase, "playing");
  assert.throws(() => a("join", { name: "Ace" }, room.expires + 1), /closed/);
});

test("cat claims are exclusive, persist on recovery and are released on removal", () => {
  const { room, a, b, command } = open();
  const host = a("sync").players[0].cat;
  const pick = (host + 1) % 24;
  assert.equal(b("join", { name: "Bee", cat: pick }).players[1].cat, pick);
  assert.equal(b("join", { name: "Bee", cat: host }).players[1].cat, pick);
  for (const cat of [pick, host, -1, 24, "1", 1.2, null])
    assert.throws(() => command(3, "join", { name: "Sky", cat }), /cat/);
  assert.equal(room.members.length, 2);
  const third = command(3, "join", { name: "Sky", cat: pick, automatic: true });
  assert.equal(new Set(third.players.map((p) => p.cat)).size, 3);
  a("remove", { seat: 1 });
  assert.equal(command(4, "join", { name: "Sun", cat: pick }).players.at(-1).cat, pick);
});

test("legacy seats keep their cats and availability exposes only portrait numbers", () => {
  const { room, b } = open();
  delete room.members[0].cat;
  assert.deepEqual(availability(room, "private-key-1"), { taken: [0], mine: 0 });
  assert.deepEqual(availability(room, "stranger"), { taken: [0], mine: null });
  assert.throws(() => b("join", { name: "Bee", cat: 0 }), /claimed/);
});
