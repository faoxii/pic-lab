// Écran du RTB2004 : sonde ×1/×10, écrêtage, et tous les menus cliqués un par un
import test from 'node:test'; import assert from 'node:assert/strict';
import { run } from './helpers.js'; import { LESSONS } from '../src/engine/lessons.js'; import { defaultScope, acquire, measure, wave, showM } from '../src/scope.js';
import { act, turn, parseNum, draw } from '../src/faces/rtb.js'; import { rows } from '../src/faces/rtb-menus.js'; import { Pen } from '../src/faces/kit.js';
import { LINK } from '../src/layout.js';
const L = id => LESSONS.find(l => l.id === id), pwm = (S, t = 0.3) => run(L('pwm').solution, { modules: ['bnc'], wiring: { bnc: { ch1: 'RC2' } }, t, step: (s, b) => acquire(S, b, s) });
const bad = [], ctx = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? s => ({ width: String(s).length * 8 }) : /^create/.test(String(k)) ? () => ({ addColorStop() { } }) : (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) bad.push(String(k)); if (k === 'fillText' && /undefined|NaN/.test(a[0])) bad.push('texte ' + a[0]); }, set: (o, k, v) => { o[k] = v; return true; } });
const store = S => ({ scope: S, sv: 0, msg: [], say(m) { this.msg.push(m); }, bumpScope() { this.sv++; } }), hots = st => { const p = new Pen(ctx(), null); draw(p, st); return p.hots.map(h => h.id); };
test('sonde ×1 avec 10:1 réglé : tensions ×10 et signal écrêté', () => { const S = defaultScope(); S.tdiv = 5e-4; pwm(S); const a = measure(S, 'mean', 0); S.sw[0] = 1; const W = wave(S, 0); assert.ok(W.cl & 2); assert.equal(measure(S, 'vpp', 0), 'c+'); assert.equal(showM('vpp', 'c+'), 'clipping+'); S.ch[0].vdiv = 20; assert.ok(Math.abs(measure(S, 'mean', 0) - a * 10) < 0.5); });
test('la moyenne réduit le bruit, le couplage AC enlève la composante continue', () => { const S = defaultScope(); S.tdiv = 5e-4; pwm(S); const w = () => { const W = wave(S, 0); let m = 0; for (let i = 0; i < W.n; i++) m += Math.min(1, W.hi[i] - W.lo[i]); return m; }, a = w(); S.mode = 'avg'; S.navg = 64; assert.ok(w() < a); S.mode = 'sample'; S.ch[0].coup = 'AC'; assert.ok(Math.abs(measure(S, 'mean', 0)) < 0.1); });
test('clavier : préfixes d\'unité', () => { assert.equal(parseNum('20µ'), 2e-5); assert.equal(parseNum('-1.5'), -1.5); assert.equal(parseNum('2e-5'), 2e-5); assert.equal(parseNum('4B', true), 0x4B); assert.ok(Number.isNaN(parseNum('-'))); });
test('Revenir annule le dernier réglage', () => { const S = defaultScope(), st = store(S); act(st, 's_m:trig'); act(st, 's_p:0:1'); assert.equal(S.trig.mode, 'norm'); act(st, 's_tb:undo'); assert.equal(S.trig.mode, 'auto'); });
test('tous les menus, listes et boutons répondent sans erreur', () => {
  const T = pwm(defaultScope()); assert.ok(T); let n = 0; const base = defaultScope(); pwm(base);
  for (const m of ['vert', 'ch', 'probe', 'thr', 'trig', 'hor', 'acq', 'meas', 'reflev', 'cur', 'bus', 'busdisp', 'bustab', 'disp', 'int']) {
    const mk = () => { const S = defaultScope(); S.acq = base.acq; S.menu = m; return store(S); }; const N = rows(mk().scope).r.length;
    for (let i = 0; i < N; i++) for (const k of ['', ':0', ':1']) { const st = mk(), r = rows(st.scope).r[i]; if ((r.k === 'seg') !== (k !== '')) continue; act(st, `s_p:${i}${k}`); const h = hots(st).filter(x => x.startsWith('s_pop:') && x !== 's_pop:'); for (const id of h) { const q = mk(); act(q, `s_p:${i}${k}`); act(q, id); hots(q); n++; } st.scope.row = i; turn(st, 'nav', 1); turn(st, 'nav', -1); hots(st); n++; }
  }
  for (const id of new Set(hots(store(Object.assign(defaultScope(), { acq: base.acq }))))) { const S = Object.assign(defaultScope(), { acq: base.acq }), st = store(S); if (['lcd', 'camera', 'autoset', 'preset'].includes(id)) continue; act(st, id); hots(st); n++; }
  assert.ok(n > 150, String(n)); assert.deepEqual([...new Set(bad)], []);
});
test('Module BNC : câble ×1, donc 10:1 affiche dix fois trop, 1:1 affiche juste', () => { LINK[0] = 'bnc'; try { const S = defaultScope(); S.tdiv = 5e-4; pwm(S); S.ch[0].vdiv = 20; const b = measure(S, 'mean', 0), f = measure(S, 'f', 0); S.ch[0].att = 1; S.ch[0].vdiv = 2; assert.ok(Math.abs(b / measure(S, 'mean', 0) - 10) < 0.5); assert.ok(Math.abs(f - 500) < 2); } finally { LINK[0] = 'probe'; } });
test('Logic : pas de sonde logique, un message le dit', () => { const st = store(defaultScope()); act(st, 'logic'); act(st, 's_m:logic'); assert.equal(st.msg.length, 2); assert.match(st.msg[0], /BNC/); });
