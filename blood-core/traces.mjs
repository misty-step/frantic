import assert from "node:assert/strict";

export function traces(rows, seeds, suffix = "") {
  let index = -1, stage = 24, plays = 0, wins = 0, clears = 0;
  const text = rows.map(r => {
    if (stage === 24) {
      index++;
      stage = 0;
    }
    assert.equal(r.seed, seeds[index][0]);
    assert.equal((r.city-1)*3+r.gig, ++stage);
    assert.ok(!r.softlock && r.words > 0 && r.words <= 5 && (r.won || r.words === 5));
    assert.equal(r.plays.length, r.words);
    assert.equal(r.plays.reduce((sum, p) => sum+p[2], 0), r.score);
    assert.equal(r.score >= r.goal, r.won);
    plays += r.words;
    wins += Number(r.won);
    if (!r.won) stage = 24;
    else if (stage === 24) clears++;
    const moves = r.plays.map(([word,path,total]) => word+":"+path+":"+total);
    return [r.seed+suffix,r.city+"."+r.gig,r.boss,r.goal,"["+r.band+"]",...moves,
      "=",r.score,r.cash,r.won,r.shakes,r.swept,r.rescues,"["+r.offered+"]"].join(" ")+"\n";
  }).join("");
  assert.equal(stage,24);
  assert.equal(index+1,seeds.length);
  return {text, gigs: rows.length, plays, wins, clears};
}
