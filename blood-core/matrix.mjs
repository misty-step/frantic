import { blood } from "../public/blood.js";
import { seeds } from "./seeds.mjs";
import { run } from "../public/tour-engine.js";
import { tourCode, parseCode } from "../public/tour-code.js";
import { makeBoard, quake } from "../public/rules.js";

const stamp = t => t.id + t.letter + (t.mod ?? "") + ",";
for (const [seed, , state] of seeds) {
  for (const size of [4,5,6]) for (const remix of [false,true]) {
    const code = tourCode({ seed, size, remix });
    const s = run(seed, parseCode(code));
    console.log(code, s.goal, s.board.map(stamp).join(""), s.reserve.join(","), s.bag.map(stamp).join(""));
  }
  for (const size of [4,5,6]) for (const min of [3,4,5,6]) {
    let x = state;
    const b = blood?.round(size, min, state).board ?? makeBoard(size, min, () => ((x = (Math.imul(x,1664525) + 1013904223) >>> 0) / 2**32));
    console.log(seed, b.join(","), quake(b).join(","));
  }
}
