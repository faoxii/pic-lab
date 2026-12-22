import test from 'node:test'; import assert from 'node:assert/strict';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
const { useStore, engine } = await import('../src/state.js'); const st = () => useStore.getState();
const text = k => st().out[k].map(l => l.t).join('\n');
const frames = n => { for (let i = 0; i < n && st().state === 'run'; i++) { engine.sim.runCycles(20000); st().afterFrame(); } };
test('projet du TP : New Project, New File, Debug, arrêt, pas à pas, fin', async () => {
  st().loadLesson('libre'); const id = st().newProject('TP1', 'pk4', true); st().addFile(id, 'prog.c', '#include <xc.h>\nint n = 0;\nvoid main(void) {\n  TRISD = 0;\n  while (1) {\n    n++;\n    PORTD = n;\n  }\n}');
  assert.equal(st().main, id); assert.equal(st().cur.f, 'prog.c'); st().toggleBp(7); await st().ideGo('debug'); assert.match(text('build'), /BUILD SUCCESSFUL/); assert.match(text('tool'), /Programming\/Verify complete/); assert.ok(st().dbg);
  frames(5); assert.equal(st().state, 'pause'); assert.equal(st().curLine, 7); st().dbgStep('over'); assert.equal(st().curLine, 5); assert.equal(engine.sim.pic.lat[3], 1);
  st().dbgContinue(); frames(5); assert.equal(st().curLine, 7); st().toggleBp(7); st().dbgReset(); assert.equal(st().curLine, 4); st().dbgCursor(6); assert.equal(st().curLine, 6);
  st().dbgContinue(); frames(3); assert.equal(st().state, 'run'); st().dbgPause(); assert.equal(st().state, 'pause'); st().dbgFinish(); assert.equal(engine.sim, null); assert.equal(st().dbg, false);
});
test('deux main() : erreur, puis Remove From Project', async () => { const id = st().main; st().addFile(id, 'deux.c', 'void main(void) { while (1); }'); await st().ideGo('build'); assert.match(text('build'), /BUILD FAILED/); assert.match(text('build'), /Remove From Project/); st().setOut(id, 'deux.c', true); await st().ideGo('build'); assert.match(text('build'), /BUILD SUCCESSFUL/); });
test('erreur dans le bon fichier, et code gardé', async () => { const id = st().main; st().setCode('#include <xc.h>\nvoid main(void) {\n  PORTD = truc;\n}'); await st().ideGo('run'); const e = st().out.build.find(l => l.c === 'err'); assert.equal(e.f, 'prog.c'); assert.equal(e.n, 3); assert.equal(st().errLine, 3); st().loadLesson('pwm'); assert.equal(st().main, 'L'); assert.equal(st().cur.f, 'main.c'); st().loadLesson('libre'); assert.equal(st().main, id); assert.match(st().code, /truc/); });
test('Simulator : la maquette ne bouge pas ; No Tool : demande l\'outil', async () => { st().setCode('#include <xc.h>\nvoid main(void) { TRISD = 0; PORTD = 5; while (1); }'); st().setTool(st().main, 'sim'); await st().ideGo('run'); assert.notEqual(engine.sim.bench, engine.bench); st().setTool(st().main, 'none'); await st().ideGo('run'); assert.equal(st().dlg.k, 'tool'); });
