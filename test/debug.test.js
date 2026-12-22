import test from 'node:test'; import assert from 'node:assert/strict';
import CC from '../src/engine/compiler.js'; import PICM from '../src/engine/machine.js';
import { assemble, hasMain, locate, global_, configOf, configSource, SFR_ADDR, CONFIG } from '../src/engine/project.js';
import { LESSONS } from '../src/engine/lessons.js';
const load = (code, bps = []) => { const c = CC.compile(code, PICM.SFR, { debug: true }), b = new PICM.Bench(), s = new PICM.Sim(b, () => { }); s.load(c, 4e6); s.start(); s.debug(new Set(bps)); return { c, s, go(k, l) { if (k) s.arm(k, l); for (let i = 0; i < 4000 && s.state === 'run'; i++) { s.runCycles(1000); if (s.pic.brk) return s.pic.S.L; } return 0; } }; };
const P = `#include <xc.h>
int total = 0;
int carre(int x) {
  int r = x * x;
  return r;
}
void main(void) {
  TRISD = 0;
  for (int i = 1; i < 4; i++) {
    total += carre(i);
  }
  PORTD = total;
  while (1);
}`;
test('point d\'arrêt : variables, locales et pile d\'appels', () => { const d = load(P, [5]); assert.equal(d.go(), 5); const F = d.s.pic.S.F; assert.deepEqual(F.map(f => f.n), ['main', 'carre']); assert.equal(F[1].l, 10); assert.equal(F[1].v.get('r')[1](), 1); assert.equal(d.go(), 5); assert.equal(F[1].v.get('x')[1](), 2); assert.equal(d.s.prog.watch()[0][1], 1); });
test('pas à pas : over, into, out, curseur', () => { const d = load(P); assert.equal(d.go('any'), 8); assert.equal(d.go('over'), 9); assert.equal(d.go('over'), 10); assert.equal(d.go('over'), 9); assert.equal(d.go('over'), 10); assert.equal(d.go('into'), 4); assert.equal(d.go('out'), 9); assert.equal(d.go('cursor', 12), 12); assert.equal(d.s.prog.watch()[0][1], 14); assert.equal(d.go('over'), 13); assert.equal(d.s.pic.lat[3], 14); assert.equal(d.go('over'), 13); });
test('un point d\'arrêt sur une ligne ne s\'arrête qu\'une fois par passage', () => { const d = load(P, [9]); assert.equal(d.go(), 9); assert.equal(d.go('cursor', 12), 12); });
test('modifier une variable en pause', () => { const d = load(P, [12]); d.go(); assert.ok(d.s.prog.poke(0, 300)); assert.equal(d.s.prog.watch()[0][1], 300); d.s.prog.poke(0, 65535); assert.equal(d.s.prog.watch()[0][1], -1); });
test('step over ne rentre pas dans une interruption', () => { const d = load(`#include <xc.h>
volatile int n = 0;
void __interrupt() isr(void) {
  n++; TMR0IF = 0; TMR0 = 65000;
}
void main(void) {
  T0CON = 0x88; TMR0 = 65000; TMR0IE = 1; GIE = 1;
  __delay_ms(20);
  n = 0;
  while (1);
}`.replace('#include <xc.h>', '#include <xc.h>\n#define _XTAL_FREQ 4000000').replace(/^/, '')); d.go('cursor', 9); assert.equal(d.go('over'), 10); assert.ok(d.s.prog.watch()[0][1] > 10); });
test('toutes les leçons compilent aussi en mode Debug, avec le même temps', () => { for (const L of LESSONS) for (const src of [L.code, L.solution].filter(s => s && hasMain(s))) { const run = debug => { const b = new PICM.Bench(), s = new PICM.Sim(b, () => { }); s.load(CC.compile(src, PICM.SFR, { debug }), 4e6); s.start(); if (debug) s.debug(new Set()); for (let i = 0; i < 20; i++) s.runCycles(5000); return [s.state, s.pic.S.C, [...s.pic.lat], s.pic.S.L]; }; const a = run(false), z = run(true); assert.deepEqual(z.slice(0, 3), a.slice(0, 3), L.id); } });
test('projet à plusieurs fichiers : les lignes gardent leur fichier', () => { const A = assemble([{ name: 'main.c', text: '#include <xc.h>\n#include "a.h"\nvoid main(void){\n  f();\n}' }, { name: 'a.h', text: '#ifndef A_H\n#define A_H\nvoid f(void);\n#endif' }, { name: 'a.c', text: '#include "a.h"\nvoid f(void){ PORTD = 3; }' }, { name: 'vieux.c', text: 'void main(void){}', out: true }]); assert.equal(A.mains, 1); CC.compile(A.src, PICM.SFR); assert.deepEqual(locate(A, global_(A, 'a.c', 2)), { f: 'a.c', n: 2 }); assert.deepEqual(locate(A, global_(A, 'main.c', 4)), { f: 'main.c', n: 4 }); });
test('bits de configuration et adresses', () => { const v = configOf('#pragma config OSC = XT, WDT=OFF\n// #pragma config LVP = OFF'); assert.equal(v.OSC, 'XT'); assert.equal(v.WDT, 'OFF'); assert.equal(v.LVP, 'ON'); CC.compile(configSource(v) + '\nvoid main(void){}', PICM.SFR); assert.equal(CONFIG.every(c => c[2] in c[3]), true); for (const [n, a] of Object.entries({ PORTA: 0xF80, PORTD: 0xF83, LATA: 0xF89, TRISA: 0xF92, PIE1: 0xF9D, EECON1: 0xFA6, RCSTA: 0xFAB, T3CON: 0xFB1, CCP2CON: 0xFBA, ADCON1: 0xFC1, ADRESL: 0xFC3, T0CON: 0xFD5, STATUS: 0xFD8, WREG: 0xFE8, INTCON: 0xFF2 })) assert.equal(SFR_ADDR[n], a, n); });
