import CC from '../src/engine/compiler.js';
import PICM from '../src/engine/machine.js';
import { DEFAULT_WIRING } from '../src/engine/lessons.js';
export { PICM };
export const main = body => `#include <xc.h>\n#pragma config OSC = XT\n${body}`;
// Compile, câble comme la leçon et exécute pendant `t` secondes
export function run(code, { modules = [], wiring = {}, t = 0.5, prep, step } = {}) {
  const c = CC.compile(code, PICM.SFR), b = new PICM.Bench(), logs = []; b.active = new Set(modules);
  for (const m in b.wiring) for (const s in b.wiring[m]) b.wiring[m][s] = null;
  for (const m of modules) { const d = { ...DEFAULT_WIRING[m], ...(wiring[m] || {}) }; for (const s in d) if (d[s]) b.wiring[m][s] = PICM.pinIdx(d[s]); }
  b.rebuild(); prep?.(b); const s = new PICM.Sim(b, (k, m) => logs.push([k, m])); s.load(c, 4e6); s.start();
  for (let C = 0; C < t * 1e6; C += 5000) { s.runCycles(5000); step?.(s, b); }
  return { sim: s, pic: s.pic, bench: b, logs, bad: logs.filter(l => l[0] === 'error' || l[0] === 'warn') };
}
