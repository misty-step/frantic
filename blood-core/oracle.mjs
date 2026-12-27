// Node 24. Intercept only the audit driver, in memory. Engine imports are untouched.
// Record the path and score immediately after every play.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
const flag = process.argv.indexOf('--offset');
const offset = flag < 0 ? 0 : Number(process.argv[flag + 1]);
if (!Number.isSafeInteger(offset) || offset < 0) throw Error('Bad seed offset');
const scout = process.argv.includes('--scout');
registerHooks({
  load(url, context, next) {
    if (!url.endsWith('/scripts/tour-audit.mjs')) return next(url, context);
    let source = readFileSync(new URL(url), 'utf8');
    for (const [needle, replacement] of [
      ['hash("set" + i)', 'hash("set" + (i + ' + offset + '))'],
      ...(scout ? [[
        'const options = (s) => moves(s).filter((r) => VOCAB === "all" || common(r.word));',
        'import { scout as options } from "../blood-core/scout.mjs";',
      ]] : []),
      ['const result = play(s, best.path);', '$&\n    (line.plays ??= []).push([result.word,best.path,result.total]);'],
      ['gig(s, line);', '$&\n    line.cash = s.cash;'],
      ['runs.push(r);', 'gigLog.at(-1).actions = s.log;\n  $&'],
    ]) {
      if (source.split(needle).length !== 2) throw Error('Audit driver changed at ' + needle);
      source = source.replace(needle, replacement);
    }
    return { format: 'module', source, shortCircuit: true };
  },
});
await import('../scripts/tour-audit.mjs');
