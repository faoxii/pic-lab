import test from 'node:test'; import assert from 'node:assert/strict';
// données laissées par l'ancienne version du site, avec une leçon et un module qui n'existent plus
const mem = new Map([['piclab3d.lesson', '"spi"'], ['piclab3d.done', '{"spi":true}'], ['piclab3d.bench.libre', JSON.stringify({ wiring: { dac: { cs: 3 }, lcd: { rs: 38 } }, ribbons: {}, active: ['dac', 'scope', 'lcd'], scopeSrc: { ch1: 'dacA' } })]]);
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
const { useStore, engine } = await import('../src/state.js'); const { LESSONS } = await import('../src/engine/lessons.js');
test('une ancienne sauvegarde ne bloque pas l\'ouverture', () => {
  const st = () => useStore.getState(); assert.ok(LESSONS.some(l => l.id === st().lessonId)); st().loadLesson(st().lessonId); assert.deepEqual([...engine.bench.active], ['lcd']); assert.equal(engine.bench.scopeSrc.ch1, 'pin'); for (const l of LESSONS) { st().loadLesson(l.id); assert.equal(st().lessonId, l.id); }
});
