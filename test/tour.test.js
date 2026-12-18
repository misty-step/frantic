import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { initialize, records } from "../records.js";
import { solve, quake } from "../public/rules.js";
import {
  run,
  deal,
  play,
  preview,
  shake,
  buy,
  reroll,
  sell,
  move,
  letters,
  use,
  next,
  headliner,
  target,
} from "../public/tour-engine.js";

const red = [0, 1, 2],
  loop = [4, 5, 6, 7];
function stage(...ids) {
  const s = run("CATCAT");
  s.band = ids.map((id) => ({ id, power: 0 }));
  s.board.forEach((t, i) => (t.letter = "REDALOOPCATSZEAL"[i]));
  s.goal = 100000;
  return s;
}
function conserved(s) {
  const ids = [...s.board.map((t) => t.id), ...s.reserve];
  assert.equal(s.board.length, 16);
  assert.equal(new Set(ids).size, s.bag.length);
  assert.deepEqual(ids.sort(), s.bag.map((t) => t.id).sort());
}
test("Tour seeds replay each draw, pinned shake, offer and next gig after JSON resume", () => {
  const a = run("FRANTC"),
    b = run("FRANTC");
  assert.throws(() => run("bad"));
  assert.deepEqual(a, b);
  assert.equal(a.bag.length, 32);
  for (const s of [a, b]) {
    const initial = s.board.map((t) => t.id);
    s.pins = [0, 6, 10, 15];
    assert(shake(s));
    for (const i of [0, 6, 10, 15]) assert.equal(s.board[i].id, initial[i]);
    assert(!initial.includes(s.board[1].id));
    assert(shake(s));
    assert(shake(s));
    assert(!shake(s));
    conserved(s);
    s.goal = 1;
    play(s, solve(letters(s)).values().next().value);
    assert.equal(s.phase, "shop");
  }
  const copy = JSON.parse(JSON.stringify(a));
  next(copy);
  next(b);
  assert.deepEqual(copy, b);
  assert.equal(new Set([1, 2, 3, 4, 5].map((city) => headliner("FRANTC", city))).size, 5);
});
test("Wilds score their best valid substitution. Linked letters count and cannot bypass adjacency or repeat", () => {
  const s = stage();
  s.board[0].mod = "wild";
  s.board[0].letter = "B";
  s.board[1].letter = "AT";
  const best = preview(s, [0, 1]);
  assert.equal(
    best.total,
    Math.max(
      ...[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((l) => {
        const alt = stage();
        alt.board[0].letter = l;
        alt.board[1].letter = "AT";
        return preview(alt, [0, 1])?.total || 0;
      }),
    ),
  );
  s.board[0].mod = null;
  s.board[0].letter = "CH";
  assert.equal(play(s, [0, 1]).word, "CHAT");
  assert(!play(s, [0, 1]));
  assert(!play(s, [1, 0, 1]));
  assert(!play(s, [0, 15]));
  assert.equal(s.words.length, 1);
});
test("Every finish resolves in order, glass shatters permanently but respects the floor", () => {
  const s = stage();
  s.board[0].mod = "foil";
  s.board[1].mod = "hot";
  s.board[2].mod = "glass";
  s.board[5].mod = "lead";
  assert.equal(play(s, red).total, 50 * 6 * 2 * 1.5);
  const m = stage();
  m.board[0].mod = "mosh";
  const first = m.reserve[0];
  assert.equal(play(m, red).total, 40);
  assert.equal(m.board[0].id, first);
  conserved(m);
  for (const floor of [false, true]) {
    let broken = false;
    for (let i = 1; i <= 100 && !broken; i++) {
      const x = stage();
      x.city = i;
      const id = x.board[1].id;
      if (floor) {
        x.bag = x.bag.filter((t) => !x.reserve.includes(t.id));
        x.reserve = [];
      }
      x.board[1].mod = x.bag.find((t) => t.id === id).mod = "glass";
      broken = play(x, red).steps.some((st) => st.label === "Shatter");
      conserved(x);
      if (broken) assert.equal(x.bag.length, floor ? 16 : 31);
    }
    assert(broken);
  }
});
test("All twelve bandmates, including positional Copycat, stack and trigger on the right words", () => {
  const points = (...ids) => preview(stage(...ids), red).total;
  assert.equal(points(), 25);
  assert.equal(points(0), 36);
  assert.equal(points(1), 175);
  assert.equal(points(2), 88);
  assert.equal(points(1, 2), 613);
  assert.equal(points(2, 1), 238);
  assert.equal(points(8, 1), 325);
  assert.equal(points(1, 8), 175);
  const longer = stage(3);
  longer.board[0].letter = "B";
  longer.board[1].letter = "E";
  longer.board[2].letter = "AT";
  longer.board[3].letter = "S";
  assert(preview(longer, [0, 1, 2, 3]).total > 400);
  longer.band[0].id = 2;
  assert.equal(preview(longer, [0, 1, 2, 3]).total, 0);
  const chain = stage(4);
  chain.words = ["STAR"];
  play(chain, red);
  assert.equal(chain.chain, 1);
  assert.equal(preview(stage(5), [12, 13, 14, 15]).total, 222);
  assert.equal(preview(stage(6), loop).total, 116);
  const hunt = stage(7);
  hunt.hunt = { length: 3, i: 1 };
  play(hunt, red);
  assert.equal(hunt.cash, 12);
  assert(hunt.claimed);
  const fire = stage(9);
  const end = fire.board[2].id;
  play(fire, red);
  assert.equal(fire.band[0].power, 2);
  assert.notEqual(fire.board[2].id, end);
  const vowels = stage(10);
  vowels.goal = 1;
  play(vowels, red);
  assert.equal(vowels.loot.bonus, 10);
  const q = stage(11);
  q.shakes = 1;
  assert.equal(preview(q, red).total, 55);
});
test("Scissors, Wite-Out, Photocopy, Ink Wash and Razor preserve physical tile identities", () => {
  const s = stage();
  s.pocket = [0, 1, 2, 3, 4];
  assert(use(s, 0, [1, 0]));
  assert.equal(s.board[1].letter, "R");
  assert(use(s, 0, [2]));
  assert.equal(s.board[2].mod, "wild");
  assert(!use(s, 0, [1, 15]));
  assert(use(s, 0, [1, 2]));
  assert.equal(s.board[2].letter, "R");
  assert(use(s, 0, [3]));
  assert(s.bag.find((t) => t.id === s.board[3].id).mod);
  assert(use(s, 0, [4]));
  assert.equal(s.bag.length, 31);
  conserved(s);
});
test("Headliners silence, reveal, quake once, burn and cancel exactly one word per play", () => {
  const s = stage();
  s.boss = 0;
  assert.equal(play(s, red).total, 0);
  s.boss = 1;
  s.board[8].cover = true;
  assert(!preview(s, [8, 9, 10]));
  play(s, loop);
  assert(!s.board[8].cover);
  const q = stage();
  q.boss = 2;
  const shifted = quake(q.board);
  play(q, red);
  play(q, loop);
  assert.deepEqual(q.board, shifted);
  const fire = stage();
  fire.boss = 3;
  play(fire, red);
  shake(fire);
  assert(fire.board[1].burn);
  assert(!preview(fire, red));
  conserved(fire);
  const h = stage();
  h.boss = 4;
  h.marks = ["RED"];
  assert.equal(play(h, red).cancel, "The Heckler");
  assert.equal(h.score, 0);
  assert.equal(h.words.length, 1);
});
test("Payout, shop, sale, bag, milestones, increasing Encore and run loss", () => {
  const s = stage(0);
  s.goal = 1;
  s.cash = 26;
  play(s, red);
  assert.equal(s.cash, 39);
  assert(buy(s, 0));
  assert(!buy(s, 0));
  assert(move(s, 1, -1));
  assert(sell(s, 0));
  assert(buy(s, 2));
  assert(buy(s, 4));
  assert(!buy(s, 5));
  assert(buy(s, 5, 2));
  conserved(s);
  assert.equal(s.bag.length, 33);
  const cash = s.cash;
  assert(reroll(s));
  assert.equal(s.cash, cash - 4);
  assert.equal(s.shop.rolls, 1);
  for (const city of [4, 8]) {
    const m = stage();
    m.city = city;
    m.gig = 3;
    m.goal = 1;
    play(m, red);
    assert.equal(m.phase, "milestone");
    next(m);
    next(m);
    assert.equal(m.city, city + 1);
  }
  assert(target(9, 1) > target(8, 3));
  const l = stage();
  l.words = ["CAT", "SIT", "ALSO", "BACK"];
  play(l, red);
  assert.equal(l.phase, "over");
});
test("Private Tour entries survive replays of a pending save, stay out of Daily and reject malformed data", () => {
  const db = new DatabaseSync(":memory:");
  const sql = {
    exec(q, ...args) {
      return q.includes("CREATE TABLE") ? db.exec(q) : db.prepare(q).all(...args);
    },
  };
  initialize(sql);
  const call = (cmd, owner = "abcdef1234") => records(sql, owner, cmd, Date.now());
  const entry = {
    type: "record",
    kind: "tour",
    city: 8,
    gig: 3,
    best: 30000,
    count: 63,
    points: 3000000,
    seed: "FRANTC",
    token: crypto.randomUUID(),
    word: "CLEVER",
    won: true,
  };
  call(entry);
  call(entry);
  const h = call({ type: "history" });
  assert.equal(h.games, 1);
  assert.equal(h.farthest, 8);
  assert.equal(h.items[0].seed, entry.seed);
  assert.equal(h.items[0].word, "CLEVER");
  assert.equal(h.best, 0);
  assert.equal(call({ type: "history" }, "1234abcdef").games, 0);
  assert.equal(call({ type: "today" }).state, "fresh");
  for (const patch of [
    { seed: "<img>" },
    { best: -1 },
    { count: 5000 },
    { word: "&" },
    { city: 0 },
  ])
    assert.throws(() => call({ ...entry, ...patch }));
});
