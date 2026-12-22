// Entraînement CTP : tirage d'un sujet et vérification sur ce que le montage produit vraiment.
// Les sujets sont inventés à partir du cours et des TP : ce ne sont pas des sujets officiels.
import { decodeI2C, DEV } from './i2c.js';
import { I2C_LIB, TEMPO } from './lessons.js';
import { EXO } from './exos.js';
const h2 = v => v.toString(16).toUpperCase().padStart(2, '0'), pick = (l, r) => l[Math.floor(r() * l.length)];
export const us = v => v >= 1000 ? `${String(+(v / 1000).toPrecision(5)).replace('.', ',')} ms` : `${String(+v.toPrecision(5)).replace('.', ',')} µs`;

export function drawTask(kind, r = Math.random) {
  if (EXO[kind]) return { kind, ...EXO[kind].draw(r) };
  if (kind === 'timer') return { kind, t: pick([500, 1000, 2000, 2500, 4000, 5000, 8000, 10000, 20000, 25000, 40000, 50000, 80000, 100000, 200000, 250000], r) };
  if (kind === 'pwm') { const T = pick([100, 200, 250, 400, 500, 800, 1000, 1600, 2000, 3200, 4000], r); return { kind, T, Th: T * pick([10, 20, 25, 30, 40, 60, 70, 75, 80, 90], r) / 100 }; }
  const b = () => Math.floor(r() * 256), dev = pick(['temp', 'temp', 'rtc', 'ee1', 'ee2', 'es1', 'es2', 'none'], r), add = pick([9, 9, 19, 24, 39], r);
  let a = dev === 'none' ? pick([0x22, 0x4A, 0x3B, 0x57, 0x6C], r) : DEV[dev].base | (DEV[dev].dip ?? 0), rw = 0, d;
  if (dev === 'temp') d = pick([[0xAC, pick([0x03, 0x0F, 0x02, 0x0B], r)], [0xA1, 20 + b() % 20, pick([0, 0x80], r)], [0xA2, 10 + b() % 10, pick([0, 0x80], r)]], r);
  else if (dev === 'rtc') d = [b() % 3, (b() % 6) << 4 | b() % 10]; else if (dev === 'ee1' || dev === 'ee2') d = [b() & 0x7F, b(), b()]; else if (dev === 'es1') d = [0x09, b()];
  else if (dev === 'es2') { rw = r() < 0.5 ? 1 : 0; d = [b()]; if (rw) d = [0xFF]; } else d = [b()];
  return { kind, dev, a, rw, d, add };
}
export function statement(p) {
  if (EXO[p.kind]) return EXO[p.kind].text(p);
  if (p.kind === 'timer') return `Programme une interruption de timer toutes les ${us(p.t)} qui inverse RC0. Vérifie à l'oscilloscope (voie 1 sur RC0).`;
  if (p.kind === 'pwm') return `Sors sur RC2 un signal PWM de période T = ${us(p.T)} avec un niveau haut Th = ${us(p.Th)}. Vérifie à l'oscilloscope (voie 1 sur RC2).`;
  return 'Le PIC envoie une trame inconnue toutes les 0,1 s. Capture-la à l\'oscilloscope (voie 1 = SDA, voie 2 = SCL) et lis-la.';
}
// Programme caché qui envoie la trame du sujet
export function trameCode(p) {
  return `#include <xc.h>\n#pragma config OSC = XT\n${TEMPO}${I2C_LIB.replace('SSPADD = 9;', `SSPADD = ${p.add};`)}
void main(void) { unsigned char x; i2c_init(); while (1) { tempo_ms(100); i2c_start(); i2c_write(${(p.a << 1) | p.rw}); ${p.rw ? 'x = i2c_read(1);' : p.dev === 'none' ? '' : p.d.map(v => `i2c_write(${v});`).join(' ')} i2c_stop(); } }`;
}
export const lastFrame = B => { const F = decodeI2C(B.bus.scl, B.bus.sda).filter(f => f.stop); return F[F.length - 1] || null; };
const near = (v, ref, tol) => v !== null && isFinite(v) && Math.abs(v - ref) <= ref * tol;

// Renvoie [{ ok, l, d }] : ce qui est demandé, juste ou non, et l'explication
export function verify(p, { pic, bench: B, ans }) {
  if (!pic) return [{ ok: false, l: 'Lance d\'abord le programme', d: '' }];
  const u = 1e6 / pic.fcy, r = pic.reg;
  if (p.kind === 'timer') {
    if (B.pin('bnc', 'ch1') !== 16) return [{ ok: false, l: 'Voie 1 de l\'oscilloscope sur RC0', d: 'relie la voie 1 (Ch 1) à RC0' }];
    const h = (B.hist[16] || []).slice(-22), now = pic.S.C, d = h.slice(1).map((x, i) => (x[0] - h[i][0]) * u), live = h.length > 2 && (now - h[h.length - 1][0]) * u < 3 * p.t + 1000, mid = d.length ? [...d].sort((a, b) => a - b)[d.length >> 1] : null, irq = (r.INTCON & 0xA0) === 0xA0 || ((r.INTCON & 0xC0) === 0xC0 && (r.PIE1 & 3)) || pic.inH;
    return [{ ok: !!live, l: 'RC0 bascule', d: live ? '' : 'aucun changement récent sur RC0 (TRISC0 = 0 ? timer lancé ?) — laisse tourner assez longtemps' }, { ok: !!irq, l: 'une interruption de timer est autorisée', d: irq ? '' : 'TMR0IE et GIE à 1 (ou TMR1IE/TMR2IE + PEIE + GIE)' },
      { ok: !!live && near(mid, p.t, 0.02), l: `une interruption toutes les ${us(p.t)}`, d: mid === null ? '' : `mesuré : ${us(mid)}, donc une période de ${us(2 * mid)} à l'oscilloscope${live && near(mid, p.t / 2, 0.02) ? ' — la période vaut 2 interruptions' : ''}` }];
  }
  if (p.kind === 'pwm') {
    const on = pic.pwmActive() && !(pic.tris[2] & 4), w = pic.pwm(), T = w.T * u, Th = w.Th * u;
    return [{ ok: !!on, l: 'le PWM sort sur RC2', d: on ? '' : 'TRISC2 = 0, CCP1M = 1100 et TMR2ON = 1' }, { ok: !!on && near(T, p.T, 0.01), l: `T = ${us(p.T)}`, d: on ? `mesuré : ${us(T)}` : '' }, { ok: !!on && Math.abs(Th - p.Th) <= Math.max(p.Th * 0.02, u / 4), l: `Th = ${us(p.Th)}`, d: on ? `mesuré : ${Th ? us(Th) : '0'} (${(Th / T * 100).toFixed(1)} %)` : '' }];
  }
  const f = lastFrame(B); if (!f) return [{ ok: false, l: 'Aucune trame envoyée pour l\'instant', d: 'lance la trame et attends un instant' }];
  const hx = s => String(s || '').trim().replace(/^0x|h$/gi, ''), H = s => /^[0-9a-f]+$/i.test(hx(s)) ? parseInt(hx(s), 16) : null, N = s => parseFloat(String(s || '').replace(',', '.')), data = f.bytes.slice(1).map(b => b.v), given = String(ans.data || '').trim().split(/[\s,;]+/).filter(Boolean).map(H);
  const a = H(ans.addr), dur = (f.t1 - f.t0) * u, fs = 1e3 / ((pic.reg.SSPADD + 1) * u), last = f.bytes[f.bytes.length - 1];
  return [{ ok: a === f.addr, l: 'Adresse', d: a === f.addr ? '' : a === f.bytes[0].v ? `0x${h2(a)} est l'octet entier : enlève le bit R/W (décale d'un cran) → 0x${h2(f.addr)}` : `c'était ${f.addr.toString(2).padStart(7, '0')} = 0x${h2(f.addr)}` },
    { ok: ans.rw !== '' && +ans.rw === f.rw, l: 'Lecture ou écriture', d: `8e bit = ${f.rw}` }, { ok: ans.ack !== '' && +ans.ack === (f.ackA ? 1 : 0), l: 'Réponse à l\'adresse', d: `SDA = ${f.ackA ? 0 : 1} au 9e coup d'horloge` },
    { ok: given.length === data.length && given.every((v, i) => v === data[i]), l: 'Données', d: data.length ? 'c\'était ' + data.map(h2).join(' ') + (f.rw && !last.ack ? ' (le PIC finit par un NACK : c\'est normal en lecture)' : '') : 'aucune : personne n\'a répondu, la case reste vide' },
    { ok: near(N(ans.fscl), fs, 0.05), l: 'Fréquence de SCL', d: `1 période = ${us(1e3 / fs)} → ${+fs.toFixed(1)} kHz` }, { ok: near(N(ans.dur), dur, 0.05), l: 'Durée START → STOP', d: `mesuré : ${us(dur)}` }];
}
