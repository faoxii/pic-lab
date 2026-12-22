import test from 'node:test'; import assert from 'node:assert/strict';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
const { useStore } = await import('../src/state.js'); const st = () => useStore.getState();
const text = k => st().out[k].map(l => l.t).join('\n');
const build = async c => { st().setCode(c); await st().ideGo('build'); return text('build'); };
test('erreurs au format XC8 : fichier:ligne:colonne, ligne fautive, ^, total', async () => {
  st().loadLesson('libre'); const id = st().newProject('X', 'pk4', true); st().addFile(id, 'a.c', '');
  const t = await build('#include <xc.h>\nvoid main(void) {\n  int k = truc;\n  k = 2;\n  PORTD = machin;\n  while (1);\n}');
  assert.match(t, /a\.c:3:11: error: use of undeclared identifier 'truc'\n {2}int k = truc;\n {10}\^\n/); assert.match(t, /a\.c:5:11: error: use of undeclared identifier 'machin'/); assert.match(t, /\n2 errors generated\.\n\(908\) exit status = 1\n/); assert.doesNotMatch(t, /identifier 'k'/);
  assert.match(await build('#include <xc.h>\nvoid main(void) {\n  PORTD = 1 // oubli\n  while (1);\n}'), /a\.c:3:12: error: expected ';' after expression/);
  assert.match(await build('int a;'), /\(1091\) main function "_main" not defined/);
  assert.match(await build('#include <xc.h>\nvoid main(void) { foo(); while (1); }'), /warning: implicit declaration of function 'foo'[\s\S]*\(499\) undefined symbol:\n\t_foo/);
  assert.match(await build('#include <xc.h>\nvoid main(void) { unsigned char c = 300; PORTD = c; while (1); }'), /warning: implicit conversion from 'int' to 'unsigned char' changes value from 300 to 44/); assert.match(text('build'), /BUILD SUCCESSFUL/);
});
test('un point d\'arrêt sur « void main(void) » arrête sur la première instruction', async () => {
  st().setCode('#include <xc.h>\n\nvoid main(void)\n{\n  TRISD = 0;\n  while (1);\n}'); st().toggleBp(3); await st().ideGo('debug'); const { engine } = await import('../src/state.js');
  for (let i = 0; i < 5 && st().state === 'run'; i++) { engine.sim.runCycles(20000); st().afterFrame(); }
  assert.equal(st().state, 'pause'); assert.equal(st().curLine, 5); st().dbgFinish();
});
test('exemple guidé : se lance, s\'arrête ligne 18, puis rend le projet', async () => {
  const before = st().main; st().guideStart(); assert.equal(st().cur.f, 'exemple.c'); assert.match(st().code.split('\n')[17], /PORTD = carre\(n\);/); st().guideEnd(); assert.equal(st().main, before); assert.ok(!st().mpx.projects.some(p => p.name === 'Exemple_Debug'));
});
