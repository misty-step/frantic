import { parseCode } from "../public/tour-code.js";
import { solve, score, rarity, pathWord, common } from "../public/rules.js";
import { deal, shake, letters, run, play, preview, headliner, target, use, move, discard, buy, next, sell, reroll } from "../public/tour-engine.js";
import assert from "node:assert/strict";

const seed = "SXYVNV";
const plain = [..."CATSSANDBOOKQUIZ"];
const cat = [0,1,2], cats = [...cat,3], sand = [4,5,6,7], book = [8,9,10,11];
for (const code of ["SXYVNV-4C","sxyvnv","IO2345","234567-6","AAAAAA-7R","AAAAAA-5r",
                    "ABCDEF-4R!", "ABCDEF-6R","ABCDEF","123456","ABCDEF-5C","ABCDEF-5R"]) {
  console.log(code, Boolean(parseCode(code)));
}
for (const word of ["A","AT","CAT","CATS","QUICK","QUARTZ","EPSILON","BOOKCASE","BOOKCASES",
                    "ZYZZYVA","ZZZZZ","cat","ABCDEFGHIJKLMNOPQRSTUVWXYZ"]) {
  console.log(word, score(word), rarity(word), common(word));
}
for (const path of [[],[0],[0,5,2],[0,1,0],[3,4],[0,16],[0,15],[0,1,2,3]]) {
  console.log(String(path) || "-", pathWord(plain,path) || "-");
}
for (const city of [1,2,4,8,9,16,17,100]) {
  for (const gig of [1,2,3]) console.log(city, gig, headliner(seed,city), target(city,gig,{size:5,remix:true}));
}
for (let id=0; id<5; id++) {
  const s = run(seed);
  s.pocket = [id];
  assert(use(s,0,id===0 || id===2 ? [0,1] : [0]));
  console.log(id, s.bag.length, ...s.board.map(t => t.id+t.letter+(t.mod??"")));
}

// Use identical synthetic tile arrangements. No expected score is an input.
for (let id=0; id<14; id++) {
  const s = run(seed);
  s.board.forEach((t,i) => t.letter = plain[i]);
  if (id===1) s.boss = 0;
  if (id===2) s.marks = ["CAT"];
  if (id===3) s.board[0].cover = true;
  if (id===4) s.board[0].burn = true;
  if (id===5) s.board[0].mod = "wild";
  if (id===6) s.board[0].mod = s.board[1].mod = "wild";
  if (id===7) s.board[0].letter = "QU";
  if (id===8) s.board[0].letter = "ING";
  if (id===9) s.board[0].letter = "TH";
  if (id===10) s.board[0].letter = "CH";
  if (id===11) s.boss = 5;
  if (id===12) s.boss = 6;
  if (id===13) s.boss = 7;
  if (s.boss >= 0 || id===2) s.goal = target(({1:8,2:6,11:2,12:4,13:5})[id],3);
  const results = [];
  for (const path of [[],[0],[0,1],[0,1,0],[0,1,15],[0,16],cat,cat,cats,sand,book,[12,13,14,15],cat]) {
    const p = preview(s,path);
    const r = play(s,path);
    assert.deepEqual([p?.word,p?.total],[r?.word,r?.total]);
    results.push(r ? r.word+"="+r.total : "-");
  }
  console.log(id, ...results, s.score, s.cash, s.phase);
}
for (let id=0; id<12; id++) {
  const s = run(seed);
  s.board.forEach((t,i) => t.letter = plain[i]);
  s.board[0].mod = "foil";
  s.board[1].mod = "mosh";
  s.board[2].mod = "hot";
  s.board[8].mod = "glass";
  s.board[9].mod = "hot";
  s.board[14].mod = "lead";
  s.board[15].mod = "lead";
  s.board[15].cover = true;
  if (id===7 || id===8) s.hunt = {i:8,length:4};
  s.shakes = 0;
  s.band = (id===8 ? [8,7] : [id]).map(id => ({id,power:8}));
  const scores = [cat,cats,book].map(path => preview(s,path).total);
  s.levels.fill(99);
  console.log(id, ...scores, preview(s,book).total);
}

// One real opening hand, then a sequence of legal and rejected shop actions.
{
  const s = run(seed);
  const path = [8,9,4,5,10,7,11];
  const r = play(s,path);
  console.log(seed, r.word, r.total, s.score, s.total, s.cash, s.phase);
  console.log(buy(s,0), buy(s,0), buy(s,1), move(s,1,-1), move(s,0,0),
    ...s.band.map(c => c.id), s.cash);
  console.log(sell(s,0), sell(s,0), sell(s,0), buy(s,4), discard(s,0),
    discard(s,0), reroll(s), s.cash);
  console.log(next(s), next(s), s.score, s.total, s.cash, s.phase);
}

// The Heckler must leave a scoring path even on the fifth turn of a rescue.
for (const late of [false,true]) {
  const s = run("K7PQ2M");
  s.city = 6;
  s.gig = 3;
  for (const tile of s.bag) tile.letter = "X";
  deal(s);
  if (late) {
    s.words = ["BAND","SONG","STAR","SHOW"];
    for (const tile of s.board) tile.letter = "X";
    s.overlays = {};
    assert(shake(s));
  }
  assert.equal(s.swept, s.words.length);
  const hits = [...solve(letters(s))].filter(([w]) => common(w)).map(([,path]) => preview(s,path)).filter(Boolean);
  assert(hits.some(p => p.total > 0));
  console.log(s.seed, s.swept, letters(s).join(""), s.marks.join(","), ...hits.map(p => p.word+"="+p.total));
}

// Same gesture, different ink. The middle pair changes spelling.
for (const [size, path] of [[4,[8,9,4,5,10,7,11]], [5,[0,5,1,2,8,3,9]], [6,[6,1,7,13,20,27,22]]]) {
  for (const remix of [false,true]) {
    const s = run(seed,{size,remix});
    const p = preview(s,path);
    const r = play(s,path);
    assert.deepEqual([p.word,p.total],[r.word,r.total]);
    console.log(size, remix, path.join(","), r.word, r.total, s.goal, s.cash, s.phase);
  }
}
