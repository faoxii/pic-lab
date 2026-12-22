import test from 'node:test'; import assert from 'node:assert/strict';
import { PICM, run, main } from './helpers.js'; import { LESSONS, DEFAULT_WIRING, I2C_LIB } from '../src/engine/lessons.js'; import { EXO, grade } from '../src/engine/exos.js'; import { drawTask, statement } from '../src/engine/ctp.js'; import { decodeI2C } from '../src/engine/i2c.js';
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647, all = r => r.length > 1 && r.every(x => x.ok);
const wire = L => { const w = {}; for (const m of L.modules) { w[m] = {}; const d = { ...DEFAULT_WIRING[m], ...(L.wiring[m] || {}) }; for (const s in d) w[m][s] = d[s] ? PICM.pinIdx(d[s]) : null; } return w; };
for (const L of LESSONS.filter(l => EXO[l.ctp])) test('exercice ' + L.id + ' : correction acceptée, squelette et mauvais réglage refusés', () => {
  const o = { wiring: wire(L), modules: L.modules }; let prev = null;
  for (let i = 1; i < 9; i++) { const p = drawTask(L.ctp, rnd(i * 977)), res = grade(p, { ...o, code: EXO[L.ctp].fix(p) }); assert.ok(statement(p).length > 40); assert.ok(all(res), JSON.stringify([p, res]));
    if (prev && JSON.stringify(prev) !== JSON.stringify(p)) assert.ok(!all(grade(p, { ...o, code: EXO[L.ctp].fix(prev) })), 'la correction d\'un autre tirage doit être refusée : ' + JSON.stringify([prev, p])); prev = p; }
  assert.ok(!all(grade(prev, { ...o, code: L.code }))); assert.equal(grade(prev, { ...o, code: 'void main(void){ x = ; }' }).length, 1); assert.match(grade(prev, { wiring: {}, modules: L.modules, code: L.code })[0].l, /Branche/);
});
test('scan du bus comme au TP, et DS1307 muet sans sa pile', () => {
  const scan = bat => { const b = run(main(I2C_LIB + 'unsigned char adr; void main(void){ i2c_init(); for(adr = 0; adr < 0xFE; adr = adr + 2){ i2c_start(); i2c_write(adr); i2c_stop(); } while(1); }'), { modules: ['i2c'], t: 0.1, prep: x => { x.i2c.battery = bat; } }).bench; return decodeI2C(b.bus.scl, b.bus.sda).filter(f => f.ackA).map(f => f.addr * 2); };
  assert.deepEqual(scan(true), [0x40, 0x70, 0x96, 0xA6, 0xA8, 0xD0]); assert.deepEqual(scan(false), [0x40, 0x70, 0x96, 0xA6, 0xA8]);
});
test('le premier appui après le lancement est vu (front descendant)', () => { const r = run(main('void main(void){ TRISB = 3; TRISD = 0; PORTD = 0; INTCON2bits.INTEDG1 = 0; while(1){ if (INTCON3bits.INT1IF) { INTCON3bits.INT1IF = 0; PORTD++; } } }'), { modules: ['buttons'], t: 0.1, step: (s, b) => { if (s.pic.S.C >= 50000 && !b.bp[1]) { b.bp[1] = 1; s.pic.inputsChanged(); } } }); assert.equal(r.pic.lat[3], 1); });
