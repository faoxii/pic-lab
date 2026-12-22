// CTP blanc : tirage de l'épreuve, calculs à la main, notation. Sujets inventés, barème choisi pour s'entraîner (pas officiel).
import { drawTask, statement, verify, trameCode, us } from './ctp.js';
import { EXO, H, Rig, T0, grade } from './exos.js';
import CC from './compiler.js';
const pick = (l, r) => l[Math.floor(r() * l.length)];
export const LESSON_OF = { timer: 'ctp1', pwm: 'ctp2', trame: 'ctp3', adc: 'ctp4', freq: 'ctp5', moteur: 'ctp6', chrono: 'ctp7', piano: 'ctp8', i2cx: 'ctp9', synthese: 'ctp10', alarme: 'ctp11', radar: 'ctp12', vumetre: 'ctp13', servo: 'ctp14', minuteur: 'ctp15', tours: 'ctp16', memoire: 'ctp17', reveil: 'ctp18' };
export const NAME = { timer: 'Timer', pwm: 'PWM', trame: 'Trame I2C', adc: 'Mesure analogique', freq: 'Fréquence ou période', moteur: 'PWM et potentiomètre', chrono: 'Compteur et boutons', piano: 'Clavier et buzzer', i2cx: 'Thermomètre I2C', synthese: 'Ventilateur', alarme: 'Alarme de température', radar: 'Radar de recul', vumetre: 'Vumètre à LED', servo: 'Servomoteur', minuteur: 'Minuteur', tours: 'Compte-tours', memoire: 'Boîte noire', reveil: 'Réveil' };
const hex = v => '0x' + v.toString(16).toUpperCase().padStart(2, '0'), bin = v => '0b' + v.toString(2).padStart(8, '0');

// Calculs à la main : on donne les registres, il faut trouver le temps
export function drawCalc(kind, r) {
  if (kind === 'timer') { const k = 1 + Math.floor(r() * 6), d = 2 ** k, n = pick([1000, 2500, 5000, 6250, 10000, 12500, 25000, 50000], r); return { con: 0x80 | (k - 1), d, tmr: 65536 - n, t: n * d }; }
  const pre = pick([1, 4, 16], r), n = pick([100, 125, 200, 250], r), x = 4 * n * pick([10, 15, 20, 25, 30, 35, 40, 45, 55, 60, 65, 70, 75, 80, 85, 90], r) / 100; return { pre, pr2: n - 1, t2: 4 | (pre === 1 ? 0 : pre === 4 ? 1 : 2), l: x >> 2, con: (x & 3) << 4 | 12, T: n * pre, Th: x * pre / 4 };
}
export const calcText = (kind, c) => kind === 'timer' ? `Quartz 4 MHz. On écrit T0CON = ${bin(c.con)} et on recharge TMR0 = ${c.tmr} à chaque interruption. Quel temps sépare deux interruptions ?` : `Quartz 4 MHz. On écrit PR2 = ${c.pr2}, T2CON = ${bin(c.t2)}, CCPR1L = ${hex(c.l)} et CCP1CON = ${bin(c.con)}. Que valent T et Th ?`;
const N = s => parseFloat(String(s ?? '').replace(',', '.').replace(/\s/g, '')), ok = (v, ref) => Math.abs(v - ref) <= ref * 0.005 + 1e-9;
export function calcCheck(kind, c, ans) {
  if (kind === 'timer') return [{ ok: ok(N(ans.ct), c.t), l: 'Calcul : temps entre deux interruptions', d: `(65536 − ${c.tmr}) × ${c.d} × 1 µs = ${us(c.t)}` }];
  const x = c.l * 4 + (c.con >> 4); return [{ ok: ok(N(ans.cT), c.T), l: 'Calcul : T', d: `(PR2 + 1) × prédiviseur × 1 µs = ${c.pr2 + 1} × ${c.pre} = ${us(c.T)}` }, { ok: ok(N(ans.cTh), c.Th), l: 'Calcul : Th', d: `CCPR1L suivi de DC1B = ${x} ; ${x} × ${c.pre} × 0,25 µs = ${us(c.Th)}` }];
}
// exercices de fin d'épreuve : seulement ceux qui n'ont pas été faits en TP
export const NEW = ['synthese', 'alarme', 'radar', 'vumetre', 'servo', 'minuteur', 'tours', 'memoire', 'reveil'];
// Une épreuve : timer, PWM, trame, puis 1 ou 2 exercices qui mélangent. Sur 20 points.
export function drawExam(nb = 2, r = Math.random) {
  const l = [...NEW], mix = Array.from({ length: nb }, () => l.splice(Math.floor(r() * l.length), 1)[0]);
  const P = (kind, pts, min) => ({ kind, pts, min, task: { ...drawTask(kind, r), ...(kind === 'timer' || kind === 'pwm' ? { calc: drawCalc(kind, r) } : {}) } });
  return [P('timer', 3, 15), P('pwm', 4, 20), P('trame', 5, 20), ...mix.map(k => P(k, 8 / nb, 60 / nb))];
}
export const TRAME = { i2c: { scl: 19, sda: 20 }, bnc: { ch1: 20, ch2: 19 } };
const COUNT = { timer: 3, pwm: 3, trame: 6 };
// work : { src, wiring, fosc, ans } au moment où la partie a été quittée. Renvoie { res, pts }
export function gradePart({ kind, pts, task }, work, modules) {
  let res; const { src = '', wiring = {}, fosc = 4e6, ans = {} } = work || {};
  if (EXO[kind]) res = grade(task, { code: src, wiring, modules, fosc });
  else try {
    const trame = kind === 'trame', R = new Rig(trame ? trameCode(task) : src, trame ? TRAME : wiring, modules, trame ? 4e6 : fosc);
    R.go(trame ? 260 : kind === 'timer' ? Math.max(200, task.t * 26 / 1000) : 300);
    res = R.err ? [{ ok: false, l: 'Le programme s\'est arrêté', d: R.err }] : verify(task, { pic: R.pic, bench: R.b, ans: { addr: '', rw: '', ack: '', data: '', fscl: '', dur: '', ...ans } });
  } catch (e) { if (!(e instanceof CC.CErr)) throw e; res = [{ ok: false, l: 'Le programme ne compile pas', d: `ligne ${e.line || '?'} : ${e.message}` }]; }
  if (kind === 'trame' && ['addr', 'rw', 'ack', 'data', 'fscl', 'dur'].every(k => (ans[k] ?? '') === '')) res = res.map(x => ({ ...x, ok: false }));
  const calc = task.calc ? calcCheck(kind, task.calc, ans) : [], total = Math.max(res.length > 1 ? res.length : 0, COUNT[kind] || 1) + calc.length; res = [...res, ...calc];
  return { res, pts: Math.round(pts * res.filter(x => x.ok).length / total * 10) / 10 };
}
// Correction à lire
export function correction({ kind, task }) {
  if (EXO[kind]) return EXO[kind].fix(task);
  if (kind === 'timer' && task.t <= 10000) {
    let k = 1, q = 1, n = 0; for (const [a, b] of [1, 4, 16].flatMap(a => Array.from({ length: 16 }, (_, i) => [a, i + 1]))) { const v = task.t / a / b; if (Number.isInteger(v) && v <= 256) { k = a; q = b; n = v; break; } }
    return `${H}
// Timer 2 : il se recharge tout seul, donc aucun retard, même pour un temps court
// (PR2 + 1) x prédiviseur x postdiviseur x 1 us = ${n} x ${k} x ${q} = ${task.t} us
void __interrupt(high_priority) myHighint(void)
{
    if (PIR1bits.TMR2IF)
    {
        PIR1bits.TMR2IF = 0;
        LATCbits.LATC0 = !LATCbits.LATC0;
    }
}

void main(void)
{
    TRISCbits.TRISC0 = 0;
    PR2 = ${n - 1};
    T2CON = ${bin((q - 1) << 3 | 4 | (k === 1 ? 0 : k === 4 ? 1 : 2))};        // postdiviseur 1:${q}, en marche, prédiviseur 1:${k}
    PIE1bits.TMR2IE = 1;
    INTCONbits.PEIE = 1;
    INTCONbits.GIE = 1;
    while (1);
}
`; }
  if (kind === 'timer') { const T = T0(task.t); return `${H}
void __interrupt(high_priority) myHighint(void)
{
    if (INTCONbits.TMR0IF)
    {
        INTCONbits.TMR0IF = 0;
        ${T.load}
        LATCbits.LATC0 = !LATCbits.LATC0;
    }
}

void main(void)
{
    TRISCbits.TRISC0 = 0;
    ${T.init}
    while (1);
}
`; }
  if (kind === 'pwm') { const k = [1, 4, 16].find(k => task.T / k <= 256 && Number.isInteger(task.T / k)), n = task.T / k, x = Math.round(task.Th * 4 / k); return `${H}
// T  = (PR2 + 1) x ${k} us = ${n} x ${k} = ${task.T} us
// Th = ${x} x ${k} x 0,25 us = ${x * k / 4} us, avec ${x} = CCPR1L x 4 + DC1B
void main(void)
{
    TRISCbits.TRISC2 = 0;
    PR2 = ${n - 1};
    CCPR1L = ${x >> 2};
    CCP1CON = ${bin((x & 3) << 4 | 12)};      // DC1B = ${x & 3}, mode PWM
    T2CON = ${bin(4 | (k === 1 ? 0 : k === 4 ? 1 : 2))};        // Timer2 en marche, prédiviseur 1:${k}
    while (1);
}
`; }
  return '';
}
export { statement };
