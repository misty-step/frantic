import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { initialize, records } from "../records.js";
import { common, solve, paths, quake } from "../public/rules.js";
import { tourCode } from "../public/tour-code.js";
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
  playable,
  use,
  next,
  headliner,
  hecklerWords,
  bosses,
  quakeFactors,
  target,
  estimateTier,
  maxTourReplayActions,
  verifyTourReplay,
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
  assert.equal(s.board.length, (s.size ?? 4) ** 2);
  assert.equal(new Set(ids).size, s.bag.length);
  assert.deepEqual(ids.sort(), s.bag.map((t) => t.id).sort());
}
test("Tour seeds replay each draw, pinned shake, offer and next gig after JSON resume", () => {
  const a = run("FRANTC"),
    b = run("FRANTC");
  assert.throws(() => run("bad"));
  assert.deepEqual(a, b);
  assert.equal(a.bag.length, 32);
  assert.deepEqual(a.band, []);
  assert.equal(a.goal, 400);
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
});
test("All board sizes deal half the bag and keep seeded Remix finishes through shakes and saves", () => {
  assert.throws(() => run("FRANTC", { size: 7 }));
  assert.throws(() => run("FRANTC", { remix: "off" }));
  for (const size of [4, 5, 6]) {
    const plain = run("FRANTC", { size });
    assert(!plain.bag.some((t) => t.mod));
    const s = run("FRANTC", { size, remix: true });
    assert.deepEqual(s, run("FRANTC", { size, remix: true }));
    assert.equal(s.bag.length, size * size * 2);
    assert.equal(s.next, s.bag.length);
    assert.equal(s.reserve.length, size * size);
    assert.equal(s.board.filter((t) => t.mod).length, size);
    assert.equal(s.bag.filter((t) => t.mod).length, size * 2);
    assert.deepEqual(
      s.board.map((t) => t.id),
      plain.board.map((t) => t.id),
    );
    assert(s.goal > plain.goal);
    assert.equal(s.goal, target(1, 1, s));
    for (const setup of [s, plain]) {
      let previous = 0;
      for (let city = 1; city <= 12; city++)
        for (const gig of [1, 2, 3]) {
          const goal = target(city, gig, setup);
          assert(goal > previous);
          previous = goal;
        }
    }
    const last = s.board.at(-1);
    s.pins = [s.board.length - 1];
    assert(shake(s));
    assert.equal(s.board.at(-1), last);
    for (const t of s.board) assert.equal(t.mod, s.bag[t.id].mod);
    conserved(s);
    const copy = JSON.parse(JSON.stringify(s));
    deal(copy);
    deal(s);
    assert.deepEqual(copy, s);
    conserved(copy);
  }
  const legacy = stage(1);
  delete legacy.size;
  delete legacy.remix;
  assert.equal(preview(legacy, red).total, 100);
  deal(legacy);
  assert.deepEqual([legacy.size, legacy.remix], [4, false]);
  conserved(legacy);
});
test("Large boards use actual rows and edges for Alley, the Censor, Photocopy and the bag floor", () => {
  for (const size of [5, 6]) {
    const s = run("CATCAT", { size });
    const path = [size + 1, size + 2, size + 3];
    path.forEach((i, j) => (s.board[i].letter = "RED"[j]));
    s.band = [{ id: 1, power: 0 }];
    assert.equal(preview(s, path).total, 25);
    s.pocket = [2, 4];
    assert(!use(s, 0, [size - 1, size]));
    assert(use(s, 0, [size - 1, 2 * size - 1]));
    s.boss = 1;
    s.board[2 * size + 1].cover = true;
    play(s, path);
    assert(!s.board[2 * size + 1].cover);
    s.bag = s.bag.filter((t) => !s.reserve.includes(t.id));
    s.reserve = [];
    assert(!use(s, 0, [0]));
    conserved(s);
  }
});
test("Eight distinct seeded headliners rotate without repeats at Encore boundaries", () => {
  assert.equal(bosses.length, 8);
  const firsts = new Set();
  for (const letter of "ABCDEFGHJKLMNPQRSTUVWXYZ") {
    const seed = "FRANT" + letter;
    firsts.add(headliner(seed, 1));
    let last;
    for (let cycle = 0; cycle < 10; cycle++) {
      const lineup = bosses.map((_, i) => headliner(seed, cycle * bosses.length + i + 1));
      assert.notEqual(lineup[0], last);
      assert.equal(new Set(lineup).size, bosses.length);
      assert(lineup.every((id) => bosses[id]));
      last = lineup.at(-1);
    }
  }
  assert(firsts.size > 1);
});
test("The Heckler names the actual blocked words before the gig, after a purchase and after shakes", () => {
  const s = run("FRANTC", { size: 5, remix: true });
  s.city = bosses.findIndex((_, i) => headliner(s.seed, i + 1) === 4) + 1;
  s.gig = 2;
  deal(s);
  s.goal = 1;
  play(s, solve(letters(s)).values().next().value);
  assert.equal(s.phase, "shop");
  const before = structuredClone(s);
  const initial = hecklerWords(s);
  assert(initial.length);
  if (s.city > 1) {
    const lastStop = { ...s, city: s.city - 1, gig: 3 };
    assert.deepEqual(hecklerWords(lastStop), initial);
  }
  assert.deepEqual(s, before);
  assert(buy(s, 5, 0));
  const blocked = hecklerWords(s);
  next(s);
  assert.equal(s.boss, 4);
  assert.deepEqual(s.marks, blocked);
  do {
    const found = solve(letters(s));
    assert.deepEqual(hecklerWords(s), s.marks);
    assert(s.marks.length > 0 && s.marks.length <= 8);
    for (const word of s.marks) assert.equal(preview(s, found.get(word)).cancel, "The Heckler");
  } while (shake(s));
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
test("Minimalist and its copy add to an upgraded Riff without multiplying other bonuses", () => {
  const s = stage(1, 8, 2);
  s.levels[0] = 5;
  s.board[1].mod = "hot";
  const score = preview(s, red);
  assert.deepEqual(
    score.steps.slice(-3).map((step) => step.m),
    [14, 17, 20],
  );
  assert.equal(play(s, red).total, score.total);
});

test("Moving a cat across several slots preserves band order and accumulated power", () => {
  const s = stage(9, 8, 2, 6, 1);
  s.band[0].power = 4;
  const before = structuredClone(s.band);
  assert(move(s, 0, 4));
  assert.deepEqual(
    s.band.map((cat) => cat.id),
    [8, 2, 6, 1, 9],
  );
  assert.equal(s.band[4].power, 4);
  assert(!move(s, 4, 1));
  assert(!move(s, 4, 0));
  assert(move(s, 4, -4));
  assert.deepEqual(s.band, before);
});

test("All twelve bandmates, including positional Copycat, stack and trigger on the right words", () => {
  const points = (...ids) => preview(stage(...ids), red).total;
  assert.equal(points(), 25);
  assert.equal(points(0), 36);
  assert.equal(points(1), 100);
  assert.equal(points(2), 100);
  assert.equal(preview(stage(2), loop).total, 117);
  assert.equal(points(1, 2), 175);
  assert.equal(points(2, 1), 175);
  assert.equal(points(8, 2), 175);
  assert.equal(points(8, 1), 175);
  assert.equal(points(1, 8), 100);
  const longer = stage(3);
  longer.board[0].letter = "B";
  longer.board[1].letter = "E";
  longer.board[2].letter = "AT";
  longer.board[3].letter = "S";
  assert.equal(preview(longer, [0, 1, 2, 3]).total, 350);
  longer.band[0].id = 2;
  assert.equal(preview(longer, [0, 1, 2, 3]).total, 180);
  const chain = stage(4);
  chain.words = ["STAR"];
  play(chain, red);
  assert.equal(chain.chain, 1);
  assert.equal(preview(stage(5), [12, 13, 14, 15]).total, 222);
  assert.equal(preview(stage(6), loop).total, 290);
  const hunt = stage(7);
  hunt.hunt = { length: 3, i: 1 };
  play(hunt, red);
  assert.equal(hunt.cash, 10);
  assert(hunt.claimed);
  const fire = stage(9);
  const end = fire.board[2].id;
  play(fire, red);
  assert.equal(fire.band[0].power, 1);
  assert.notEqual(fire.board[2].id, end);
  fire.band[0].power = 42;
  assert.equal(play(fire, loop).total, 390);
  assert.equal(fire.band[0].power, 8);
  const vowels = stage(10);
  vowels.goal = 1;
  play(vowels, red);
  assert.equal(vowels.loot.bonus, 5);
  const q = stage(11);
  assert.deepEqual(quakeFactors, [1, 1.2, 1.4, 1.6]);
  for (let i = 0; i <= 3; i++) {
    q.shakes = 3 - i;
    assert.equal(preview(q, red).total, 25 + 5 * i);
  }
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
  assert(fire.board[0].burn && fire.board[2].burn);
  assert(!fire.board[1].burn);
  assert(!preview(fire, red));
  conserved(fire);
  const h = stage();
  h.boss = 4;
  h.marks = ["RED"];
  assert.equal(play(h, red).cancel, "The Heckler");
  assert.equal(h.score, 0);
  assert.equal(h.words.length, 1);
});
test("The Metronome, Stage Fright and The Blackout check length, start and end independently", () => {
  const s = stage();
  s.boss = 5;
  s.words = ["CAT"];
  const half = preview(s, red);
  assert.equal(half.total, 13);
  assert.equal(half.steps.at(-1).boss, 5);
  assert.equal(preview(s, loop).total, 78);
  s.boss = 6;
  assert.equal(preview(s, red).total, 13);
  s.board[5].letter = "R";
  assert.equal(preview(s, [5, 1, 2]).total, 25);
  const b = stage();
  b.boss = 7;
  play(b, red);
  assert.equal(letters(b)[2], "#");
  play(b, loop);
  assert.equal(letters(b)[2], "D");
  assert.equal(letters(b)[7], "#");
  shake(b);
  assert.equal(letters(b)[7], "#");
  conserved(b);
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
test("Wild tiles open every spelling to the path finder without changing the shared solver", () => {
  const board = [..."CAT*XXXXXXXXXXXX"];
  assert(!solve(board).has("CATS"));
  const found = paths(board).filter(([w]) => w.startsWith("CAT"));
  assert(found.some(([w, p]) => w === "CATS" && p.join() === "0,1,2,3"));
  assert(found.some(([w]) => w === "CATE"));
});
test("A dead board never strands a gig: shakes deal words, and the stage crew sweeps ash for free", () => {
  const dead = (s) => s.board.forEach((t, i) => (t.letter = i < 3 ? "CAT"[i] : "X"));
  const s = stage();
  s.boss = 3;
  s.shakes = 0;
  dead(s);
  assert(playable(s));
  const r = play(s, red);
  assert.equal(r.word, "CAT");
  assert(r.swept);
  assert.equal(s.phase, "play");
  assert.equal(s.swept, 1);
  assert(!s.board.some((t) => t.burn));
  assert(playable(s));
  conserved(s);
  // Saving shakes never earns a weaker redeal: the crew sweeps the whole board either way.
  const t = stage();
  t.boss = 3;
  dead(t);
  assert(play(t, red).swept);
  assert(t.swept === 1 && t.shakes === 3 && playable(t) && !t.board.some((x) => x.burn));
  conserved(t);
  const u = run("FRANTC");
  u.goal = Infinity;
  for (let k = 0; k < 3; k++) assert(shake(u) && playable(u));
  assert.deepEqual(
    u,
    (() => {
      const v = run("FRANTC");
      v.goal = Infinity;
      for (let k = 0; k < 3; k++) shake(v);
      return v;
    })(),
  );
});
test("The headless CLI plays a seeded tour through the shop with exact previews", async () => {
  const { command, moves } = await import("../scripts/tour-cli.mjs");
  const s = run("M3WJ5X");
  const best = moves(s)[0];
  assert.equal(best.total, preview(s, best.path).total);
  assert.match(command(s, ["words", "3"]), new RegExp(best.word));
  assert.match(command(s, ["bill", "2"]), /City 1 Seattle gig 3: The Quake/);
  s.goal = 1;
  assert.match(command(s, ["play", best.word]), /Merch Table/);
  assert.equal(s.phase, "shop");
  assert.match(command(s, ["buy", "99"]), /^Refused/);
  assert.match(command(s, ["next"]), /Gig 2\/3/);
});
test("Balatro scoring steps report per-beat deltas and estimateTier tracks upgrades and bandmates", () => {
  const s = stage(3, 7, 9);
  s.levels[2] = 2; // Verse Lv 3: 35 + 44 = 79 pts, 3 + 4 = 7 mult
  s.board[0].mod = "foil";
  s.board[1].mod = "hot";
  s.board[2].mod = "glass";
  s.hunt = { length: 5, i: 1 };
  s.board[0].letter = "S";
  s.board[1].letter = "T";
  s.board[2].letter = "A";
  s.board[3].letter = "R";
  s.board[7].letter = "S";
  const r = preview(s, [0, 1, 2, 3, 7]);
  assert.equal(r.steps[0].kind, "base");
  assert.equal(r.steps[0].level, 3);
  const foilStep = r.steps.find((st) => st.i === 0);
  assert.equal(foilStep.dp, 29);
  const hotStep = r.steps.find((st) => st.i === 1);
  assert.equal(hotStep.dm, 5);
  const glassStep = r.steps.find((st) => st.i === 2);
  assert.equal(glassStep.xm, 2);
  const anthemStep = r.steps.find((st) => st.label === "Anthem Cat");
  assert.equal(anthemStep.dp, 10);
  assert.equal(anthemStep.dm, 2);
  const bountyStep = r.steps.find((st) => st.label === "Bounty Cat");
  assert.equal(bountyStep.xm, 3.5);
  assert.equal(bountyStep.dc, 4);
  const pyroStep = r.steps.find((st) => st.label === "Pyro Cat");
  assert.equal(pyroStep.dm, 1);

  const plain5 = estimateTier(s, 5, "");
  assert.equal(plain5.level, 3);
  assert.equal(plain5.p, 79);
  assert.equal(plain5.m, 7);
  assert.equal(plain5.estP, 79 + 25 + 10);
  assert.equal(plain5.estM, 7 + 2 + 1);
  assert.equal(plain5.estTotal, 114 * 10);
  assert.equal(
    plain5.chipTerms.reduce((sum, term) => sum + term.value, 0),
    plain5.estP,
  );
  assert.equal(plain5.chipFormula, "79 base + ~25 tiles + 10 Anthem = 114");
  assert.equal(plain5.multFormula, "7 base + 2 Anthem + 1 Pyro = 10 mult");

  const foil5 = estimateTier(s, 5, "foil");
  assert.equal(foil5.estP, 79 + 25 + 25 + 10);
  assert.equal(
    foil5.chipTerms.reduce((sum, term) => sum + term.value, 0),
    foil5.estP,
  );
  assert.equal(foil5.chipFormula, "79 base + ~25 tiles + 25 Foil + 10 Anthem = 139");

  const glass5 = estimateTier(s, 5, "glass");
  assert.equal(glass5.estM, 7 * 2 + 2 + 1);
  assert.equal(glass5.chipFormula, "79 base + ~25 tiles + 10 Anthem = 114");
  assert.equal(glass5.multFormula, "7 base × 2 Glass + 2 Anthem + 1 Pyro = 17 mult");
  assert(glass5.estTotal > plain5.estTotal);

  // Verify Echo Cat + Foil / Glass and parenthesized × after +
  const echoStage = stage(0, 4, 9);
  echoStage.chain = 2; // Chain Cat ×2
  const echoFoil = estimateTier(echoStage, 5, "foil");
  assert.equal(echoFoil.chipFormula, "35 base + ~25 tiles + 25 Foil + 10 Echo = 95");
  assert.equal(
    echoFoil.chipTerms.reduce((sum, term) => sum + term.value, 0),
    echoFoil.estP,
  );
  const echoHot = estimateTier(echoStage, 5, "hot");
  assert.equal(echoHot.estM, (3 + 5) * 2 + 1);
  assert.equal(echoHot.multFormula, "(3 base + 5 Hot) × 2 Chain + 1 Pyro = 17 mult");
});
test("Merch Table rerolls exclude currently shown shop cats while staying deterministic", () => {
  const seeds = ["FRANTC", "M3WJ5X", "CATCAT", "B2K9PQ", "Z7X4MN", "H8R2TV", "J5W9DL", "P6N3GY"];
  for (const seed of seeds) {
    const s = run(seed);
    s.band = [0, 1, 2, 3, 4].map((id) => ({ id, power: 0 }));
    s.goal = 1;
    s.cash = 100;
    play(s, solve(letters(s)).values().next().value);
    assert.equal(s.phase, "shop");
    for (let r = 0; r < 6; r++) {
      const beforeCats = s.shop.items.filter((x) => x.type === "cat").map((x) => x.id);
      assert.equal(beforeCats.length, 2);
      const copy = structuredClone(s);
      assert(reroll(s));
      assert(reroll(copy));
      assert.deepEqual(s.shop, copy.shop);
      const afterCats = s.shop.items.filter((x) => x.type === "cat").map((x) => x.id);
      assert.equal(afterCats.length, 2);
      for (const id of afterCats) {
        assert(!beforeCats.includes(id), `seed ${seed} roll ${r} repeated shop cat ${id}`);
        assert(!s.band.some((b) => b.id === id), `seed ${seed} roll ${r} offered owned cat ${id}`);
      }
    }
  }
  // Buying one of the two shop cats before rerolling still excludes the remaining shown cat.
  const s = run("FRANTC");
  s.goal = 1;
  s.cash = 50;
  play(s, solve(letters(s)).values().next().value);
  const [firstId, secondId] = s.shop.items.filter((x) => x.type === "cat").map((x) => x.id);
  assert(buy(s, 0));
  assert(reroll(s));
  const nextIds = s.shop.items.filter((x) => x.type === "cat").map((x) => x.id);
  assert(!nextIds.includes(firstId));
  assert(!nextIds.includes(secondId));
});
test("Chain Cat keeps accumulated stacks when a word breaks the chain and resets next gig", () => {
  const s = stage(4);
  s.words = ["STAR"];
  const r1 = play(s, red); // RED starts with R -> chain 1 (x1.5)
  assert.equal(s.chain, 1);
  assert.equal(r1.steps.find((st) => st.label === "Chain Cat").xm, 1.5);
  const r2 = play(s, loop); // LOOP starts with L != D -> chain broken, keeps stacks (chain stays 1, still x1.5)
  assert.equal(s.chain, 1);
  assert.equal(r2.steps.find((st) => st.label === "Chain Cat").xm, 1.5);
  s.goal = 1;
  s.score = 1;
  s.phase = "shop";
  next(s);
  assert.equal(s.chain, 0);
});

test("Copycat boosts the marked word without copying Bounty Cat’s cash or repeating the claim", () => {
  const s = stage(8, 7);
  s.hunt = { length: 4, i: 5 };
  const base = preview(stage(), loop).total;
  const r = play(s, loop);
  assert.equal(r.total, Math.round(base * 3.5 * 1.5));
  assert.deepEqual(r.steps.slice(-2).map((step) => [step.xm, step.dc]), [
    [1.5, undefined],
    [3.5, 4],
  ]);
  assert.equal(s.cash, 10);
  assert(s.claimed && !s.hunt);
  assert.equal(play(s, [8, 9, 10, 11]).cash, 0);
});

test("The M3WJ5X Memphis INSERT stack clears the gig but cannot pay millions", () => {
  // Recreate the position in docs/tour-balance-evidence/frontier-m3wj5x-replay.txt.
  const s = stage(0, 9, 8, 7, 11);
  s.seed = "M3WJ5X";
  s.city = 5;
  s.gig = 2;
  s.goal = target(s.city, s.gig);
  s.levels = [0, 3, 7, 10, 4];
  s.shakes = 0;
  s.band[1].power = 8;
  s.hunt = { length: 6, i: 12 };
  const tiles = "N U W A O L R G N TH H P I S ER T".split(" ");
  s.board.forEach((t, i) => (t.letter = tiles[i]));
  s.board[2].mod = "lead";
  for (const i of [8, 9, 14, 15]) s.board[i].mod = "glass";
  const path = [12, 8, 13, 14, 15];
  const r = preview(s, path);
  assert.equal(r.word, "INSERT");
  assert(r.bounty && r.cash === 4);
  assert.equal(r.total, 96000);
  assert.equal(r.steps.at(-1).kind, "limit");
  assert.equal(preview({ ...s, goal: 400 }, path).total, 10000);
  assert.equal(play(s, path).total, r.total);
  assert.equal(s.best, r.total);
  assert.equal(s.total, r.total);
  assert.equal(s.phase, "shop");
});

test("Scorched Earth saves the last turn even with Quake Cat, zero shakes and a barren bag", () => {
  const s = stage(11);
  s.boss = 3;
  s.shakes = 0;
  s.words = ["BAND", "SONG", "STAR"];
  s.bag.forEach((t) => (t.letter = "X"));
  s.board.forEach((t, i) => {
    t.letter = "SHOWXXXXXXXXAAHX"[i];
    t.burn = i >= 4 && (i < 12 || i === 15);
  });
  const stranded = structuredClone(s);
  stranded.board[0].burn = stranded.board[3].burn = true;
  assert(playable(stranded)); // AAH is legal but obscure.
  assert(!playable(stranded, true));
  const resumed = JSON.parse(JSON.stringify(s));
  for (const state of [s, resumed]) {
    const r = play(state, [0, 1, 2, 3]);
    assert(r.swept);
    assert.equal(state.phase, "play");
    assert.equal(state.shakes, 0);
    assert.equal(state.words.length, 4);
    assert(!state.board.some((t) => t.burn));
    assert(playable(state, true));
    assert(state.bag.every((t) => t.letter === "X"));
    conserved(state);
    const last = play(state, [0, 1, 2, 3]);
    assert.equal(last.word, "CATS");
    assert.equal(last.steps.at(-1).xm, 1.6);
    assert.equal(state.phase, "over");
  }
  assert.deepEqual(s, resumed);
});

test("Glass multiplies ×2 once per tile per word even when repeated by Echo Cat and Double-Take", () => {
  const s = stage(0, 6); // Echo Cat + Double-Take
  s.board[loop[0]].mod = "glass"; // First tile of LOOP -> played 3 times (base + Echo + Double-Take)
  s.board[loop[1]].mod = "hot"; // Second tile of LOOP -> played twice by Double-Take
  const r = preview(s, loop);
  const glassMultSteps = r.steps.filter((st) => st.i === loop[0] && st.xm === 2);
  const glassRepeatSteps = r.steps.filter((st) => st.i === loop[0] && st.repeat);
  const hotSteps = r.steps.filter((st) => st.i === loop[1] && st.dm === 5);
  assert.equal(glassMultSteps.length, 1, "Glass should double multiplier only on first trigger");
  assert.equal(glassRepeatSteps.length, 2, "Echo + Double-Take still repeat Glass tile points");
  assert.equal(hotSteps.length, 2, "Double-Take still repeats Hot Ink +5 mult");
  const s2 = stage(8, 7, 1); // Copycat -> Bounty Cat + Alley Cat
  s2.hunt = { length: 5, i: 0 };
  const est = estimateTier(s2, 5, "");
  assert(est.hints.some((h) => /Bounty Cat × Copycat: ×5\.25/.test(h)));
  assert(est.hints.some((h) => /Alley Cat/.test(h)));
});

test("Stage Crew rescuing a barren board under The Heckler (K7PQ2M) leaves at least one scoring word", () => {
  const hecklerCity = bosses.findIndex((_, i) => headliner("K7PQ2M", i + 1) === 4) + 1;
  assert.equal(hecklerCity, 6);

  // Normal non-rescued Heckler board on K7PQ2M still claims the full 8 words.
  const normal = run("K7PQ2M");
  normal.city = hecklerCity;
  normal.gig = 3;
  deal(normal);
  assert.equal(normal.boss, 4);
  assert.equal(normal.swept, -1);
  assert.equal(normal.marks.length, 8);

  // Barren bag under The Heckler forces Stage Crew to reprint "BAND" onto row 0.
  const s = run("K7PQ2M");
  s.city = hecklerCity;
  s.gig = 3;
  s.bag.forEach((t) => {
    t.letter = "X";
    delete t.mod;
  });
  deal(s);
  assert.equal(s.boss, 4);
  assert.equal(s.swept, 0);
  assert.equal(letters(s).slice(0, 4).join(""), "BAND");
  const found = [...solve(letters(s))].filter(([w]) => common(w) && !s.words.includes(w));
  assert(found.length > 0 && found.length < 8);
  assert.equal(s.marks.length, found.length - 1);
  assert.deepEqual(hecklerWords(s), s.marks);
  const scoring = found.filter(([, p]) => (preview(s, p)?.total || 0) > 0);
  assert(scoring.length >= 1, "Rescued Heckler board must leave at least one scoring word");
  const copy = JSON.parse(JSON.stringify(s));
  const res = play(s, scoring[0][1]);
  const resCopy = play(copy, scoring[0][1]);
  assert(res && !res.cancel && res.total > 0);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), copy);
  assert.deepEqual(res, resCopy);

  // Late-turn rescue (only CATS left among fallback words) still spares a scoring word.
  const late = run("K7PQ2M");
  late.city = hecklerCity;
  late.gig = 3;
  late.bag.forEach((t) => {
    t.letter = "X";
    delete t.mod;
  });
  deal(late);
  late.words = ["BAND", "SONG", "STAR", "SHOW"];
  late.board.forEach((t) => {
    t.letter = "X";
  });
  late.overlays = {};
  assert(shake(late));
  assert.equal(late.swept, 4);
  assert.equal(letters(late).slice(0, 4).join(""), "CATS");
  const lateFound = [...solve(letters(late))].filter(([w]) => common(w) && !late.words.includes(w));
  assert(lateFound.length >= 1);
  assert.equal(late.marks.length, lateFound.length - 1);
  const lateScoring = lateFound.filter(([, p]) => (preview(late, p)?.total || 0) > 0);
  assert(lateScoring.length >= 1, "Late rescued Heckler board must still score > 0");
});

test("verifyTourReplay accepts legitimate long Tour runs past 800 actions (ABCDEF) end-to-end", () => {
  assert(maxTourReplayActions >= 2500);
  const s = run("ABCDEF");
  const bestPick = (st) =>
    [...solve(letters(st))]
      .filter(([w]) => !st.words.includes(w))
      .map(([w, p]) => ({ w, p, sc: preview(st, p)?.total || 0 }))
      .filter((x) => x.sc > 0)
      .sort((a, b) => b.sc - a.sc)[0];

  // Clear Opening Gig and hire two bandmates so band reordering is legal.
  while (s.phase === "play") {
    const pick = bestPick(s);
    assert(pick && play(s, pick.p));
  }
  assert.equal(s.phase, "shop");
  for (let i = 0; i < s.shop.items.length && s.band.length < 2; i++) {
    const it = s.shop.items[i];
    if (it.type === "cat" && !it.sold && it.cost <= s.cash) assert(buy(s, i));
  }
  assert(s.band.length >= 2);

  // Exceed the old 800-action ceiling cleanly (805 actions) and advance into Gig 2.
  while (s.log.length < 805) {
    assert(move(s, 0, 1));
    if (s.log.length < 805) assert(move(s, 1, -1));
  }
  assert(next(s));
  const gig2 = bestPick(s);
  assert(gig2 && play(s, gig2.p));
  assert(s.log.length > 805);

  const verified = verifyTourReplay("ABCDEF", s.log);
  assert(verified, "Legitimate >800-action run must verify cleanly");
  assert.equal(verified.total, s.total);
  assert.equal(verified.best, s.best);
  assert.equal(verified.count, s.count);
  assert.equal(verified.city, s.city);
  assert.equal(verified.gig, s.gig);
  assert.deepEqual(
    verified.band.map((c) => c.id),
    s.band.map((c) => c.id),
  );

  // Verify end-to-end Tour share ticket minting accepts >800 actions and ignores spoofed fields.
  const db = new DatabaseSync(":memory:");
  const sql = {
    exec(q, ...args) {
      return q.includes("CREATE TABLE") ? db.exec(q) : db.prepare(q).all(...args);
    },
  };
  initialize(sql);
  const ticket = records(
    sql,
    "acct-abcdef",
    {
      type: "share",
      kind: "tour",
      token: "11111111-1111-4111-8111-111111111111",
      seed: "ABCDEF",
      log: s.log,
      points: 999999999,
      won: true,
    },
    1766700000000,
  );
  assert.match(ticket.id, /^[0-9a-f]{32}$/);
  assert.equal(ticket.card.points, s.total);
  assert.equal(ticket.card.city, s.city);
  assert.equal(ticket.card.gig, s.gig);
  assert.equal(ticket.card.won, false);

  // Also verify exact boundary at maxTourReplayActions (2,500) succeeds.
  while (s.log.length < maxTourReplayActions) {
    assert(move(s, 0, 1));
    if (s.log.length < maxTourReplayActions) assert(move(s, 1, -1));
  }
  assert.equal(s.log.length, maxTourReplayActions);
  const atCap = verifyTourReplay("ABCDEF", s.log);
  assert(atCap && atCap.total === s.total);
});

test("verifyTourReplay rejects DoS action floods past the cap and malformed log tuples", () => {
  const s = run("ABCDEF");
  const pick = [...solve(letters(s))]
    .map(([w, p]) => ({ w, p, sc: preview(s, p)?.total || 0 }))
    .filter((x) => x.sc > 0)
    .sort((a, b) => b.sc - a.sc)[0];
  assert(play(s, pick.p));
  assert.equal(s.phase, "shop");
  for (let i = 0; i < s.shop.items.length && s.band.length < 2; i++) {
    const it = s.shop.items[i];
    if (it.type === "cat" && !it.sold && it.cost <= s.cash) assert(buy(s, i));
  }
  while (s.log.length <= maxTourReplayActions) {
    assert(move(s, 0, 1));
    if (s.log.length <= maxTourReplayActions) assert(move(s, 1, -1));
  }
  assert.equal(s.log.length, maxTourReplayActions + 1);
  assert.equal(verifyTourReplay("ABCDEF", s.log), null);

  // Malformed / oversized tuple shapes must be rejected before applying actions.
  const validPlay = s.log[0];
  assert.equal(verifyTourReplay("ABCDEF", [[...validPlay, "extra"]]), null);
  assert.equal(verifyTourReplay("ABCDEF", [validPlay, ["n", 1]]), null);
  assert.equal(verifyTourReplay("ABCDEF", [validPlay, ["r", 0]]), null);
  assert.equal(verifyTourReplay("ABCDEF", [["u", 0, [0, 1, 2]]]), null);
  assert.equal(verifyTourReplay("ABCDEF", [[]]), null);
});

test("Deterministic multi-seed Tour runs keep 100% SHA-256 verifyTourReplay parity across headliners", () => {
  const digest = (st) =>
    createHash("sha256")
      .update(
        JSON.stringify({
          seed: st.seed,
          size: st.size,
          remix: st.remix,
          city: st.city,
          gig: st.gig,
          phase: st.phase,
          score: st.score,
          total: st.total,
          best: st.best,
          word: st.word,
          count: st.count,
          cash: st.cash,
          marks: st.marks,
          band: st.band,
          board: st.board.map((t) => [t.id, t.letter, t.mod || null, !!t.cover, !!t.burn]),
        }),
      )
      .digest("hex");

  const setups = [
    ["K7PQ2M", { size: 4, remix: false }],
    ["ABCDEF", { size: 4, remix: false }],
    ["FRANTC", { size: 4, remix: true }],
    ["M3WJ5X", { size: 5, remix: false }],
    ["M8TDFV", { size: 5, remix: true }],
    ["Z7X4MN", { size: 4, remix: false }],
  ];
  for (const [seed, opts] of setups) {
    const s = run(seed, opts);
    let guard = 0;
    while (s.phase !== "over" && s.city <= 3 && guard++ < 60) {
      if (s.phase === "play") {
        if (s.boss === 4 && s.swept === -1) assert.equal(s.marks.length, 8);
        if (s.boss === 4 && s.shakes === 3) assert(shake(s));
        const candidates = [...solve(letters(s))]
          .filter(([w]) => !s.words.includes(w))
          .sort((a, b) => b[0].length - a[0].length)
          .slice(0, 10);
        let best = null;
        for (const [, p] of candidates) {
          const r = preview(s, p);
          if (r && (!best || r.total > best.total)) best = { p, total: r.total };
        }
        if (!best) break;
        assert(play(s, best.p));
      } else if (s.phase === "milestone") {
        assert(next(s));
      } else if (s.phase === "shop") {
        const idx = s.shop.items.findIndex(
          (it) => it.type === "cat" && !it.sold && it.cost <= s.cash && s.band.length < 5,
        );
        if (idx >= 0) assert(buy(s, idx));
        else if (s.cash >= 4 && s.shop.rolls === 0) assert(reroll(s));
        assert(next(s));
      }
    }
    const replayed = verifyTourReplay(tourCode(s), s.log);
    assert(replayed, `Replay failed for ${tourCode(s)}`);
    assert.equal(digest(replayed), digest(s), `Digest desync for ${tourCode(s)}`);
  }
});
