import test from 'node:test'; import assert from 'node:assert/strict';
import { run, main } from './helpers.js'; import { drawTask, verify, trameCode, lastFrame, statement } from '../src/engine/ctp.js';
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647, all = r => r.length > 1 && r.every(x => x.ok), h = v => v.toString(16);
test('timer : juste accepté, période double refusée', () => {
  const p = { kind: 'timer', t: 5000 }, code = n => main(`void __interrupt() it(void){ if (TMR0IF) { TMR0IF = 0; TMR0 = ${65536 - n}; LATCbits.LATC0 = !LATCbits.LATC0; } } void main(void){ TRISCbits.TRISC0 = 0; T0CON = 0x88; TMR0 = ${65536 - n}; INTCONbits.TMR0IE = 1; INTCONbits.GIE = 1; while(1); }`), o = { modules: ['bnc'], wiring: { bnc: { ch1: 'RC0' } }, t: 0.3 };
  assert.ok(all(verify(p, run(code(5000), o)))); const bad = verify(p, run(code(2500), o)); assert.equal(bad[2].ok, false); assert.match(bad[2].d, /2 interruptions/);
});
test('pwm : tous les tirages sont faisables à 4 MHz', () => { for (let i = 1; i < 60; i++) { const p = drawTask('pwm', rnd(i * 77)); assert.ok([1, 4, 16].some(k => { const n = p.T / k; return n <= 256 && Number.isInteger(n) && Math.abs(Math.round(p.Th * 4 / k) * k / 4 - p.Th) <= Math.max(p.Th * 0.02, 0.25); }), JSON.stringify(p)); } });
test('timer : tous les tirages tiennent sur 16 bits', () => { for (let i = 1; i < 60; i++) { const p = drawTask('timer', rnd(i * 91)); assert.ok([1, 2, 4, 8].some(k => p.t / k <= 65536 && Number.isInteger(p.t / k))); } });
test('trame : la bonne lecture est acceptée, l\'octet entier refusé', () => {
  for (let i = 1; i < 40; i++) {
    const p = drawTask('trame', rnd(i * 131)), r = run(trameCode(p), { modules: ['i2c', 'bnc'], wiring: { bnc: { ch1: 'RC4', ch2: 'RC3' } }, t: 0.25 }), f = lastFrame(r.bench); assert.ok(f, statement(p)); assert.equal(f.addr, p.a);
    const ans = { addr: '0x' + h(p.a), rw: p.rw, ack: p.dev === 'none' ? 0 : 1, data: p.dev === 'none' ? '' : p.d.map(h).join(' '), fscl: String(1000 / (p.add + 1)), dur: String(f.t1 - f.t0) }, res = verify(p, { ...r, ans });
    assert.ok(all(res), JSON.stringify([p, res])); assert.equal(verify(p, { ...r, ans: { ...ans, addr: h(p.a * 2 + p.rw) } })[0].ok, false); assert.ok(!all(verify(p, { ...r, ans: { addr: '', rw: '', ack: '', data: '', fscl: '', dur: '' } })));
  }
});
