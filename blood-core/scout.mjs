// A second player sees the first eight paths in traversal order. Fall back
// to the complete search before shaking or declaring a lockout.
import { paths, common } from "../public/rules.js";
import { preview, letters } from "../public/tour-engine.js";
import { moves } from "../scripts/tour-cli.mjs";

export function scout(s) {
  let left = 8;
  const candidates = paths(letters(s), 3, () => !--left)
    .map(([, path]) => ({ ...preview(s, path), path }))
    .filter(r => common(r.word))
    .sort((a,b) => b.total - a.total || a.word.localeCompare(b.word));
  return candidates.length ? candidates : moves(s).filter(r => common(r.word));
}
