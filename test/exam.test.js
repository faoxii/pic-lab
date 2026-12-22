import test from 'node:test'; import assert from 'node:assert/strict';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
const { useStore, engine, lessonWiring } = await import('../src/state.js'); const { drawExam, gradePart, correction, LESSON_OF, drawCalc, TRAME, NEW } = await import('../src/engine/exam.js'); const { LESSONS } = await import('../src/engine/lessons.js'); const { lastFrame, trameCode, drawTask } = await import('../src/engine/ctp.js'); const { Rig } = await import('../src/engine/exos.js');
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647, st = () => useStore.getState(), L = k => LESSONS.find(l => l.id === LESSON_OF[k]);
const wire = k => { const w = {}; for (const m of L(k).modules) w[m] = {}; for (const it of lessonWiring(L(k))) if (it.kind === 'wire') w[it.mod][it.sig] = it.pin; else engine.bench.constructor && (st().loadLesson(L(k).id), st().autoWire(), w[it.mod] = JSON.parse(JSON.stringify(engine.bench.wiring[it.mod]))); return w; };
const answers = p => { const c = p.task.calc; if (p.kind === 'timer') return { ct: String(c.t) }; if (p.kind === 'pwm') return { cT: String(c.T), cTh: String(c.Th).replace('.', ',') }; if (p.kind !== 'trame') return {};
  const R = new Rig(trameCode(p.task), TRAME, ['i2c', 'bnc'], 4e6); R.go(260); const f = lastFrame(R.b); return { addr: p.task.a.toString(16), rw: p.task.rw, ack: f.ackA ? 1 : 0, data: f.bytes.slice(1).map(b => b.v.toString(16)).join(' '), fscl: String(1000 / (p.task.add + 1)), dur: String(f.t1 - f.t0) }; };
test('CTP blanc : 20 points, copie juste = 20, copie vide = 0', () => {
  for (let i = 1; i < 41; i++) { const nb = 1 + i % 2, E = drawExam(nb, rnd(i * 991)); assert.equal(E.length, 3 + nb); assert.equal(E.reduce((s, p) => s + p.pts, 0), 20); assert.equal(E[0].pts + E[1].pts, 7);
    for (const p of E) { const g = gradePart(p, { src: correction(p), wiring: wire(p.kind), ans: answers(p) }, L(p.kind).modules); assert.equal(g.pts, p.pts, JSON.stringify([p, g.res])); assert.equal(gradePart(p, undefined, L(p.kind).modules).pts, 0, p.kind); } }
});
test('calculs : valeurs entières et registres sur 8 bits', () => { for (let i = 1; i < 80; i++) { const a = drawCalc('timer', rnd(i * 37)), b = drawCalc('pwm', rnd(i * 53)); assert.ok(a.tmr > 0 && a.tmr < 65536); assert.ok(b.l < 256 && Number.isInteger(b.Th * 4) && b.Th < b.T, JSON.stringify(b)); } });
test('déroulement : l\'entraînement reste intact, aides coupées, note gardée', async () => {
  st().loadLesson('ctp1'); st().setCode('// mon code'); const task = JSON.stringify(st().ctp.timer);
  st().examStart({ min: 120, nb: 1 }); assert.equal(st().lessonId, 'ctp1'); assert.notEqual(st().code, '// mon code'); useStore.setState({ ctpAns: { ct: String(st().exam.parts[0].task.calc.t) } }); st().setCode('#include <xc.h>\nvoid main(void) { PORTD = truc; }');
  await st().ideGo('build'); assert.ok(!st().out.build.some(l => /PIC Lab/.test(l.t))); assert.ok(st().logs.every(l => !/déclaré/.test(l.m)));
  st().examGo(2); assert.equal(st().lessonId, 'ctp3'); st().examGo(0); assert.match(st().code, /truc/); assert.ok(st().ctpAns.ct);
  await st().examFinish(); assert.equal(st().exam, null); assert.equal(st().examRes.note, 0.8); assert.equal(st().examHist.length, 1); assert.equal(st().code, '// mon code'); assert.equal(JSON.stringify(st().ctp.timer), task);
});
test('exercices de fin : nouveaux, différents, et un programme vide ne rapporte rien', () => {
  const vus = new Set(); for (let i = 1; i < 200; i++) { const l = drawExam(2, rnd(i * 7919)).slice(3).map(p => p.kind); assert.notEqual(l[0], l[1]); l.forEach(k => { assert.ok(NEW.includes(k)); vus.add(k); }); } assert.equal(vus.size, NEW.length);
  for (const k of NEW) { const p = { kind: k, pts: 4, task: drawTask(k, rnd(4242)) }, g = gradePart(p, { src: L(k).code, wiring: wire(k), ans: {} }, L(k).modules); assert.equal(g.pts, 0, k + JSON.stringify(g.res)); }
});
