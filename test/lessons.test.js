import test from 'node:test'; import assert from 'node:assert/strict';
import { run } from './helpers.js'; import { LESSONS } from '../src/engine/lessons.js';
for (const L of LESSONS) test('leçon ' + L.id, () => {
  const o = { modules: L.modules, wiring: L.wiring || {}, t: 2.5 }; if (L.ctp !== 'trame') assert.deepEqual(run(L.code, { ...o, t: 0.5 }).logs.filter(l => l[0] === 'error'), []);
  if (!L.solution) return; const r = run(L.solution, o); assert.deepEqual(r.bad, []); if (L.check) for (const [l, ok] of L.check({ pic: r.pic, bench: r.bench, sim: r.sim })) assert.ok(ok, l);
  if (L.check) { const s = run(L.code, o); assert.ok(L.check({ pic: s.pic, bench: s.bench, sim: s.sim }).some(x => !x[1]), 'le squelette seul ne doit pas valider'); }
});
