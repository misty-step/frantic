// Physical lines, including comments and whitespace. Keep whole function bodies,
// even where production also builds presentation steps or updates statistics.
import { readFileSync } from "node:fs";

const source = path => readFileSync(path, "utf8").trimEnd().split("\n");
const ranges = {
  "../public/rules.js": [[1,190]],
  "../public/tour-code.js": [[1,2],[4,22]],
  "../public/tour-engine.js": [
    [7,62], [68,87], [152,203], [211,255], [261,339],
    [343,615], [731,952],
  ],
  "../daily-replay.js": [[15,19]], // seeded LCG
};
const modules = ["rules","deal","search","turn","stage","play","score","shop"];
export function count() {
  const js = Object.entries(ranges).flatMap(([path, spans]) => {
    const lines = source(path);
    return spans.flatMap(([a,b]) => lines.slice(a-1,b));
  });
  const blood = modules.flatMap(name => source("src/"+name+".blood"));
  return { js: js.length, blood: blood.length };
}
if (import.meta.main) console.log(count());
