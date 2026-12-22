// Acquisition, déclenchement et mesures de l'oscilloscope. Aucune donnée « idéale » : tout vient de l'enregistrement affiché.
import { idxAt, decodeI2C } from './engine/i2c.js';

import { LINK } from './layout.js';
export const CH = ['ch1', 'ch2', 'ch3', 'ch4'], COL = ['#ffe51f', '#3dff3d', '#ff9d2e', '#5fb4ff'];
const trim = (v, d) => { let s = v.toPrecision(d); if (s.includes('e')) s = String(+s); return s.includes('.') ? s.replace(/\.?0+$/, '') : s; };
export const eng = (v, u, d = 4) => { if (v == null || !isFinite(v)) return '---'; const a = Math.abs(v); if (a < 1e-12) return '0 ' + u; const [k, p] = a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'k'] : a >= 0.99999 ? [1, ''] : a >= 0.99999e-3 ? [1e-3, 'm'] : a >= 0.99999e-6 ? [1e-6, 'µ'] : [1e-9, 'n']; return trim(v / k, d) + ' ' + p + u; };
export const STEPS = []; for (let e = -8; e <= 1; e++) for (const m of [1, 2, 5]) STEPS.push(+(m * 10 ** e).toPrecision(1));
export const step125 = (v, n, lo, hi) => { let i = STEPS.findIndex(x => x >= v * 0.999); i = Math.max(0, Math.min(STEPS.length - 1, i + n)); return Math.max(lo, Math.min(hi, STEPS[i])); };

// symbole affiché, unité, nom dans le menu
export const MEAS = {
  vpp: ['Vpp', 'V', 'Crête à crête'], T: ['T', 's', 'Période'], f: ['f', 'Hz', 'Fréquence'], tr: ['tr', 's', 'Temps de montée'], tf: ['tf', 's', 'Temps de descente'], mcyc: ['MeanCyc', 'V', 'Moyenne cycle'], rcyc: ['RMS-Cyc', 'V', 'RMS cycle'],
  dty: ['Dty+', '%', 'Rapport cycl. +'], dtn: ['Dty-', '%', 'Rapport cycl. −'], pwp: ['PW+', 's', 'Larg. impuls. +'], pwn: ['PW-', 's', 'Larg. impuls. −'],
  vamp: ['VAmp', 'V', 'Amplitude'], vtop: ['Vtop', 'V', 'Niveau haut'], vbase: ['Vbase', 'V', 'Niveau bas'], vmax: ['Vp+', 'V', 'Crête +'], vmin: ['Vp-', 'V', 'Crête −'], mean: ['Mean', 'V', 'Valeur moyenne'], rms: ['RMS', 'V', 'Valeur RMS'],
  cpp: ['CntP+', '', 'Impulsions +'], cpn: ['CntP-', '', 'Impulsions −'], csp: ['CntS+', '', 'Fronts +'], csn: ['CntS-', '', 'Fronts −'],
};
export const MTABS = [['Base', ['vpp', 'T', 'f', 'tr', 'tf', 'mcyc', 'rcyc']], ['Vertical', ['vamp', 'vtop', 'vbase', 'vpp', 'vmax', 'vmin', 'mean', 'rms', 'mcyc', 'rcyc']], ['Horizontal', ['f', 'T', 'dty', 'dtn', 'tr', 'tf', 'pwp', 'pwn']], ['Comptage', ['cpp', 'cpn', 'csp', 'csn']]];
export const defaultScope = () => ({
  on: true, sel: 0, ch: [0, 1, 2, 3].map(i => ({ on: i === 0, vdiv: 2, pos: [0, -3, -4, 3][i], off: 0, zero: 0, coup: 'DC', bw: false, gnd: false, inv: false, att: 10 })), tdiv: 5e-3, hpos: 0, ref: 6, knob: 'pos',
  sw: [10, 10, 10, 10], // interrupteur ×1 / ×10 de chaque sonde (un câble BNC vaut toujours ×1)
  trig: { type: 'edge', i2c: 'start', src: 0, slope: 'up', level: 2.5, mode: 'auto', coup: 'DC', hf: false, nr: false, hold: false, holdT: 1e-3, pol: 1, cmp: 'gt', w: 1e-3, addr: 0x4B },
  run: true, single: false, acq: null, armC: 0, lastT: 0, lastNow: 0, trigd: false, mode: 'sample', navg: 16, interp: 'sin', roll: false,
  quick: false, meas: ['f', 'T', 'pwp', 'vpp', 'pwn', 'dty', 'vmax', 'vmin'].map((t, i) => ({ t, src: 0, on: i < 3, st: false })), mp: 0, rl: 10,
  cur: { on: false, type: 't', src: 0, a: -2, b: 2, c: 2, d: -2, line: 0, cpl: false },
  bus: { on: false, sda: 0, scl: 1, fmt: 'hex', table: false, bits: false }, persist: 'off', pt: 0.5, grid: 'lines', iw: 80, ig: 50,
  menu: null, row: 0, scr: 0, mscr: 0, pop: null, del: false, lock: false, k: {},
});

const DC0 = { kind: 'dc', v: 0 };
export const at = (s, C) => s.kind === 'dc' ? s.v : s.kind === 'per' ? s.at(C) : (h => { const i = idxAt(h, C); return h.length ? h[Math.max(0, i)][1] * 5 : 0; })(s.h);
// plage de tension entre deux instants (une colonne de l'écran)
export function range(s, a, b) {
  if (s.kind === 'dc') return [s.v, s.v];
  if (s.kind === 'per') {
    if (b - a >= s.per) return [s.min, s.max]; let lo = Infinity, hi = -Infinity; const n = s.smooth ? 6 : 1;
    for (let i = 0; i <= n; i++) { const v = s.at(a + (b - a) * i / n); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (!s.smooth && lo === hi && edges(s, (s.min + s.max) / 2, a, b, 2).length) return [s.min, s.max];
    return [lo, hi];
  }
  const h = s.h; if (!h.length) return [0, 0]; let i = Math.max(0, idxAt(h, a)), lo = h[i][1], hi = lo; for (i++; i < h.length && h[i][0] <= b && lo === hi; i++) { lo = Math.min(lo, h[i][1]); hi = Math.max(hi, h[i][1]); } return [lo * 5, hi * 5];
}
// fronts [instant, +1 / -1] dans ]a, b], dans l'ordre
export function edges(s, thr, a, b, max = 4000) {
  const out = []; if (s.kind === 'dc') return out;
  if (s.kind === 'per') { const e = s.edges(thr); if (!Array.isArray(e) || thr >= s.max || thr <= s.min) return out; for (let k = Math.floor((a - s.t0) / s.per) - 1; out.length < max; k++) { const u = s.t0 + (k + e[0]) * s.per, d = s.t0 + (k + e[1]) * s.per; if (u > b && d > b) break; if (u > a && u <= b) out.push([u, 1]); if (d > a && d <= b) out.push([d, -1]); } return out.sort((x, y) => x[0] - y[0]).slice(0, max); }
  if (thr <= 0 || thr >= 5) return out; const h = s.h; for (let i = Math.max(1, idxAt(h, a) + 1); i < h.length && h[i][0] <= b && out.length < max; i++) if (h[i][0] > a && h[i][1] !== h[i - 1][1]) out.push([h[i][0], h[i][1] ? 1 : -1]); return out;
}
const snap = (s, a, b) => { if (!s) return DC0; if (s.kind !== 'hist') return s; const h = s.h, j = idxAt(h, b); return { ...s, h: h.slice(Math.max(0, idxAt(h, a), j - 30000), j + 1) }; };

// Temps présent de l'oscillo : celui du PIC, ou l'horloge du PC si seul le GBF est branché en direct
export const clock = pic => pic || { fcy: 1e6, S: { C: performance.now() * 1e3 }, off: true };
export function acquire(S, B, sim) {
  if (!S.on) return; const pic = sim ? sim.pic : null, k = clock(pic), now = k.S.C, fcy = k.fcy;
  if (now < S.lastNow || S.src !== pic) { S.armC = pic ? -1 : now; S.lastT = 0; S.src = pic; if (S.run && !S.single) S.acq = null; } S.lastNow = now;
  if (!S.run) return;
  const W = 12 * S.tdiv * fcy, post = ((12 - S.ref) * S.tdiv + S.hpos) * fcy, sig = CH.map(c => B.active.has('bnc') ? B.probe(c, pic) : null), lim = now - Math.max(0, post);
  const take = (t, free) => { const a = t - Math.max(0, W - post) - 10 * W; S.acq = { t, fcy, free, to: now, sig: sig.map(s => snap(s, a, now)), vd: S.ch.map(c => c.vdiv), id: (S.acq?.id || 0) + 1 }; };
  if (S.force) { S.force = false; take(now - post, true); S.armC = now; if (S.single) { S.run = false; } return; }
  let t = null; const T = S.trig, s = sig[T.src];
  if (T.type === 'i2c') { const c = sig[S.bus.scl], d = sig[S.bus.sda]; if (c?.kind === 'hist' && d?.kind === 'hist') t = i2cTrig(T, decodeI2C(c.h, d.h, Math.max(0, S.armC - fcy * 0.02), now), S.armC); }
  else if (s && T.type === 'width') { const e = edges(s, thr(S, T.src), Math.max(0, S.armC - 2 * fcy), now); for (let i = 1; i < e.length && t === null; i++) if (e[i][1] === -T.pol && e[i][0] > S.armC) { const w = (e[i][0] - e[i - 1][0]) / fcy; if (T.cmp === 'gt' ? w > T.w : w < T.w) t = e[i][0]; } }
  else if (s) t = edges(s, thr(S, T.src), S.armC, now, T.slope === 'both' ? 1 : 4).find(e => T.slope === 'both' || e[1] === (T.slope === 'up' ? 1 : -1))?.[0] ?? null;
  if (t !== null && t <= lim) { take(t, false); S.lastT = now; S.trigd = true; S.armC = Math.max(now, t + post, T.hold ? t + T.holdT * fcy : 0); if (S.single) S.run = false; return; }
  if (t !== null && S.tdiv >= 0.05) { take(t, false); S.trigd = true; return; } // base de temps lente : la trace se dessine au fur et à mesure
  if (t === null) S.armC = Math.max(S.armC, T.type === 'i2c' ? now - fcy * 0.02 : now);
  if (now - S.lastT > Math.max(3 * W, 0.1 * fcy)) { S.trigd = false; if (T.mode === 'auto' && !S.single) take(now - Math.max(post, 0), true); }
}
function i2cTrig({ i2c: type, addr }, F, from) {
  let best = null; const c = t => { if (t !== null && t > from && (best === null || t < best)) best = t; };
  F.forEach((f, i) => { if (type === 'start' && !(i && F[i - 1].restart)) c(f.t0); if (type === 'restart' && i && F[i - 1].restart) c(f.t0); if (type === 'stop' && f.stop) c(f.t1); if (type === 'addr' && f.bytes.length && f.addr === addr) c(f.bytes[0].t1); if (type === 'nack') for (const b of f.bytes) if (!b.ack) c(b.tAck); });
  return best;
}
export const view = (S, a = S.acq) => a && { a: a.t + (S.hpos - S.ref * S.tdiv) * a.fcy, b: Math.min(a.to, a.t + (S.hpos + (12 - S.ref) * S.tdiv) * a.fcy), k: S.tdiv * a.fcy };

// ---------- Du signal logique à ce que l'oscilloscope affiche ----------
// Gain d'affichage : atténuation réglée sur l'appareil / atténuation réelle de la sonde ou du câble
export const real = (S, i) => LINK[i] === 'bnc' ? 1 : S.sw[i];
export const gain = (S, i) => S.ch[i].att / real(S, i);
const thr = (S, i) => (S.trig.level / gain(S, i)) * (S.ch[i].inv ? -1 : 1);
const hash = (a, b) => { let x = Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 77, 0xc2b2ae35); x = Math.imul(x ^ x >>> 15, 0x2c1b3c6d); return ((x ^ x >>> 13) >>> 0) / 4294967296; };
// Niveaux et temps relevés sur les photos du TP : bas à 0,15 V, montée lente des lignes I2C (résistance de rappel), dépassement à la descente,
// et petits pics sur une ligne quand l'autre change (couplage entre les fils).
const OD = { lo: 0.15, hi: 5, tr: 0.25e-6, tf: 0.02e-6, un: 0.45, ov: 0 }, PP = { lo: 0.08, hi: 4.95, tr: 0.02e-6, tf: 0.02e-6, un: 0.35, ov: 0.3 }, XT = 0.22, TS = 0.1e-6, SAG = 0.03;
export const COLS = 1000;
// Pour chaque colonne de l'écran : tension basse et haute, en volts affichés. clip : bit 0 = écrêté en bas, bit 1 = en haut.
export function wave(S, i) {
  const A = S.acq, w = view(S), c = S.ch[i]; if (!A || !w || w.b <= w.a) return null;
  const key = [A.id, S.run, S.tdiv, S.hpos, S.ref, S.mode, S.navg, real(S, i), JSON.stringify(c)].join(); A.wv ??= []; if (A.wv[i]?.key === key) return A.wv[i];
  const s = A.sig[i], F = A.fcy, dc = 12 * w.k / COLS, n = Math.max(1, Math.min(COLS, Math.ceil((w.b - w.a) / dc))), lo = new Float32Array(n), hi = new Float32Array(n), clip = new Uint8Array(n);
  const sq = s.kind === 'hist' || s.kind === 'per' && !s.smooth, P = s.kind === 'hist' ? s.od ? OD : PP : { ...PP, lo: s.min, hi: s.max, un: 0.1, ov: 0.1 };
  const pk = 1 / Math.sqrt(S.mode === 'avg' ? S.navg : 1) * (c.bw ? 0.5 : 1) * (S.mode === 'hres' ? 0.4 : 1);
  if (sq) {
    const E = edges(s, s.kind === 'hist' ? 2.5 : (s.min + s.max) / 2, w.a - 20 * P.tr * F - dc, w.b, 6000), X = s.od && s.mate >= 0 && A.sig[s.mate].kind === 'hist' ? edges(A.sig[s.mate], 2.5, w.a - dc, w.b, 6000) : [];
    let k = 0, x = 0, lv = at(s, w.a - 20 * P.tr * F - dc) > (s.kind === 'hist' ? 2.5 : (s.min + s.max) / 2) ? P.hi : P.lo, v0 = lv, te = -Infinity, up = true;
    const val = t => { const d = Math.max(0, (t - te) / F), r = lv + (v0 - lv) * Math.exp(-d / (up ? P.tr : P.tf)); return r + pk * (up ? P.ov : -P.un) * (d < 1e-6 ? Math.exp(-d / TS) * (1 - Math.exp(-d / P.tf)) * 1.6 : 0) - (up ? 0 : pk * SAG * Math.exp(-d / 2.5e-6)); };
    const go = e => { v0 = val(e[0]); te = e[0]; up = e[1] > 0; lv = up ? P.hi : P.lo; };
    while (k < E.length && E[k][0] <= w.a) go(E[k++]);
    while (x < X.length && X[x][0] <= w.a) x++;
    for (let q = 0; q < n; q++) {
      const b = w.a + (q + 1) * dc; let l = val(b - dc), h = l; const see = v => { if (v < l) l = v; if (v > h) h = v; };
      let m = 0; while (k < E.length && E[k][0] <= b) { if (m++ < 5) { see(val(E[k][0])); go(E[k]); see(val(Math.min(b, te + 0.05e-6 * F))); } else go(E[k]); k++; }
      if (m > 4) { see(P.lo - P.un * pk * 0.6); see(P.hi + P.ov * pk * 0.6); }
      while (x < X.length && X[x][0] <= b) { const v = val(X[x][0]); see(v + (X[x][1] > 0 ? XT : -XT * 0.7) * pk * (0.8 + 0.4 * hash(A.id, x))); x++; }
      see(val(b)); lo[q] = l; hi[q] = h;
    }
  } else for (let q = 0; q < n; q++) { const [l, h] = range(s, w.a + q * dc, w.a + (q + 1) * dc); lo[q] = l; hi[q] = h; }
  let m = 0; if (c.coup === 'AC') { const N = 1500; for (let q = 0; q < N; q++) m += at(s, w.a + (w.b - w.a) * (q + 0.5) / N) / N; }
  const g = gain(S, i), nz = c.vdiv * (S.mode === 'hres' ? 0.25 : 1) * pk, lim = 5 * (S.run ? c.vdiv : A.vd?.[i] ?? c.vdiv), /* à l'arrêt, l'écrêtage reste celui de l'acquisition */ z = c.off + c.zero; let cl = 0;
  for (let q = 0; q < n; q++) {
    let l = (lo[q] - m) * g, h = (hi[q] - m) * g; if (c.inv) [l, h] = [-h, -l]; if (c.gnd) l = h = 0; l -= z + nz * (0.03 + 0.055 * hash(A.id * 7 + i, q)); h += nz * (0.03 + 0.055 * hash(A.id * 7 + i, q + 5000)) - z;
    if (h > lim) { clip[q] |= 2; h = lim; if (l > lim) l = lim; } if (l < -lim) { clip[q] |= 1; l = -lim; if (h < -lim) h = -lim; } cl |= clip[q]; lo[q] = l; hi[q] = h;
  }
  return A.wv[i] = { key, n, lo, hi, clip, cl, z, P: sq ? P : null, sq, g, m };
}
// Mesures automatiques sur la partie visible (seuil à 50 % de l'amplitude), comme sur l'appareil.
// null : pas mesurable (« ? » à l'écran), 'na' : voie éteinte, 'c+' / 'c-' : signal écrêté.
export function measure(S, type, ch) {
  const A = S.acq, w = view(S); if (S.ch[ch] && !S.ch[ch].on) return 'na'; if (!A || w.b <= w.a) return null; const s = A.sig[ch], W = wave(S, ch), c = S.ch[ch], g = W.g * (c.inv ? -1 : 1), u = MEAS[type][1];
  if (u === 'V') {
    if (W.cl & 2 && !['vmin', 'vbase'].includes(type)) return 'c+'; if (W.cl & 1 && !['vmax', 'vtop'].includes(type)) return 'c-';
    let a = Infinity, b = -Infinity; for (let i = 0; i < W.n; i++) { a = Math.min(a, W.lo[i]); b = Math.max(b, W.hi[i]); } a += W.z; b += W.z;
    if (type === 'vmax') return b; if (type === 'vmin') return a; if (type === 'vpp') return b - a;
    const L = W.sq ? [W.P.lo, W.P.hi].map(v => (v - W.m) * g).sort((p, q) => p - q) : [a, b]; if (['vtop', 'vbase', 'vamp'].includes(type)) return b - a < 0.05 ? null : type === 'vtop' ? L[1] : type === 'vbase' ? L[0] : L[1] - L[0];
    let x = w.a, y = w.b; if (type === 'mcyc' || type === 'rcyc') { const [l, h] = range(s, w.a, w.b), e = edges(s, (l + h) / 2, w.a, w.b).filter(q => q[1] > 0); if (e.length < 2) return null; x = e[0][0]; y = e[1][0]; }
    let q = 0; const n = 4000, r = type === 'rms' || type === 'rcyc'; for (let i = 0; i < n; i++) { let v = at(s, x + (y - x) * (i + 0.5) / n); if (c.gnd) v = 0; v = (v - W.m) * g; q += r ? v * v : v; } return r ? Math.sqrt(q / n) : q / n;
  }
  const [lo, hi] = range(s, w.a, w.b), none = hi - lo < 0.05 || c.gnd, e = none ? [] : edges(s, (lo + hi) / 2, w.a, w.b), R = c.inv ? -1 : 1, r = e.filter(x => x[1] === R), f = e.filter(x => x[1] === -R);
  if (type === 'csp') return r.length; if (type === 'csn') return f.length; if (none) return u === '' ? 0 : null;
  const pw = (p, q) => { for (const x of p) { const y = q.find(z => z[0] > x[0]); if (y) return y[0] - x[0]; } return null; };
  if (type === 'cpp') return r.filter(x => f.some(y => y[0] > x[0])).length; if (type === 'cpn') return f.filter(x => r.some(y => y[0] > x[0])).length;
  const jit = (hash(A.id, type.charCodeAt(0) * 31 + type.length + type.charCodeAt(1)) - 0.5) * S.tdiv * 4e-4; // dernière décimale qui bouge, comme sur le vrai
  if (type === 'tr' || type === 'tf') {
    if (!(type === 'tr' ? r : f).length) return null; const p = S.rl / 100, up = (type === 'tr') === (R > 0); if (W.sq) return Math.max(12 * S.tdiv / 12000, Math.log((1 - p) / p) * (up ? W.P.tr : W.P.tf)) + jit * 0.2;
    const l = lo + (hi - lo) * p, h = hi - (hi - lo) * p, E1 = edges(s, up ? l : h, w.a, w.b).filter(x => x[1] === (up ? 1 : -1)), E2 = edges(s, up ? h : l, w.a, w.b).filter(x => x[1] === (up ? 1 : -1)); for (const x of E1) { const y = E2.find(z => z[0] > x[0]); if (y) return (y[0] - x[0]) / A.fcy; } return null;
  }
  const T = r.length > 1 ? r[1][0] - r[0][0] : f.length > 1 ? f[1][0] - f[0][0] : null, ts = v => v / A.fcy + jit;
  if (type === 'T') return T && ts(T); if (type === 'f') return T && 1 / ts(T); const p = type === 'pwp' || type === 'dty' ? pw(r, f) : pw(f, r); if (p === null) return null;
  return type === 'pwp' || type === 'pwn' ? ts(p) : T && p / T * 100;
}
// Statistiques d'une mesure : une valeur par acquisition
export function stats(S, m) { const id = S.acq?.id, v = measure(S, m.t, m.src), k = m.t + m.src; if (m.s?.k !== k) m.s = { k, n: 0, sum: 0, sq: 0, min: Infinity, max: -Infinity, id: null }; const q = m.s; if (typeof v === 'number' && id !== q.id) { q.id = id; q.n++; q.sum += v; q.sq += v * v; q.min = Math.min(q.min, v); q.max = Math.max(q.max, v); } return { v, n: q.n, min: q.n ? q.min : null, max: q.n ? q.max : null, mean: q.n ? q.sum / q.n : null, sd: q.n ? Math.sqrt(Math.max(0, q.sq / q.n - (q.sum / q.n) ** 2)) : null }; }
export const showM = (type, v) => { const u = MEAS[type][1]; return v === 'na' ? 'n/a' : v === 'c+' ? 'clipping+' : v === 'c-' ? 'clipping-' : v == null ? '?' : u === '%' ? trim(v, 4) + ' %' : u === '' ? String(v) : eng(v, u, u === 'V' ? 4 : 6); };
export function decoded(S) { const A = S.acq; if (!A) return []; const k = S.bus.scl + '/' + S.bus.sda; if (A.dk !== k) { A.dk = k; const c = A.sig[S.bus.scl], d = A.sig[S.bus.sda]; A.dec = c.kind === 'hist' && d.kind === 'hist' ? decodeI2C(c.h, d.h) : []; } return A.dec; }

export function autoset(S, B, sim) {
  const pic = sim ? sim.pic : null, k = clock(pic), now = k.S.C; let best = null;
  CH.forEach((c, i) => { const s = B.active.has('bnc') ? B.probe(c, pic) : null; if (!s || s.kind === 'dc' && !s.v) return; S.ch[i].on = true; });
  S.ch.forEach(c => Object.assign(c, { coup: 'DC', gnd: false, inv: false, off: 0 })); S.ref = 6;
  const on = S.ch.map((c, i) => c.on ? i : -1).filter(i => i >= 0), n = on.length;
  on.forEach((i, j) => {
    const s = B.probe(CH[i], pic), g = gain(S, i), [lo, hi] = s ? range(s, now - 2 * k.fcy, now).map(v => v * g) : [0, 0], h = 8 / n; S.ch[i].vdiv = step125(Math.max(0.05, (hi - Math.min(0, lo)) / h * 1.05), 0, 0.01, 50); S.ch[i].pos = +(4 - (j + 1) * h + h * 0.12 - Math.min(0, lo) / S.ch[i].vdiv).toFixed(2);
    if (!s || hi - lo < 0.1) return; let e = edges(s, (lo + hi) / 2 / g, now - 2 * k.fcy, now, 60000).slice(-400).filter(x => x[1] > 0), d = []; for (let q = 1; q < e.length; q++) d.push(e[q][0] - e[q - 1][0]); if (d.length) { d.sort((a, b) => a - b); const T = d[d.length >> 1]; if (!best) best = { i, T, lv: (lo + hi) / 2 }; }
  });
  S.hpos = 0; S.trig.type = 'edge'; S.trig.mode = 'auto'; S.run = true; S.single = false; if (best) { S.tdiv = step125(best.T / k.fcy * 4 / 12, 0, 1e-7, 10); S.trig.src = best.i; S.trig.level = +best.lv.toFixed(2); S.trig.slope = 'up'; }
}
