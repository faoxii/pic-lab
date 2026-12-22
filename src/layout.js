// Géométrie du banc : positions des cartes, des broches et des connecteurs (unités ≈ cm)
import PICM from './engine/machine.js';
const { PORTS, PMASK } = PICM;

export const P = 0.6;            // pas des broches (agrandi pour être cliquable)
export const BOARD_Y = 0.45;     // dessus des entretoises
export const BOARD_T = 0.16;     // épaisseur PCB
export const TOP = BOARD_Y + BOARD_T;
export const HDR_H = 0.5;        // hauteur des barrettes femelles
export const PIN_TOP = TOP + HDR_H;

// ---- Carte processeur ----
export const PIC = { w: 18, d: 12.5 };
export const PIC_PORTS = {
  // header : rangée de broches ; conn : connecteur nappe (blanc)
  C: { x0: -6.6, z: -3.2, conn: { x: -4.5, z: -4.85 } },
  E: { x0: -0.9, z: -3.2, conn: { x: -0.3, z: -4.85 } },
  A: { x0: 1.6, z: -3.2, conn: { x: 3.1, z: -4.85 } },
  D: { x0: -6.6, z: 3.2, conn: { x: -4.5, z: 4.85 } },
  B: { x0: 0.6, z: 3.2, conn: { x: 2.7, z: 4.85 } },
};
export const picPinLocal = p => { const P_ = PORTS[p >> 3], b = p & 7; const h = PIC_PORTS[P_]; return [h.x0 + b * P, h.z]; };
export const picConnLocal = portIdx => { const c = PIC_PORTS[PORTS[portIdx]].conn; return [c.x, c.z]; };
export const portWidth = i => { let n = 0; for (let b = 0; b < 8; b++) if (PMASK[i] >> b & 1) n++; return n; };

// ---- Modules ----
const row = (sigs, x0, z, step = P) => Object.fromEntries(sigs.map((s, i) => [s, [x0 + i * step, z]]));
export const MODS = {
  seg7: {
    title: 'Module 7 segments', w: 11.5, d: 9,
    pins: { ...row(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'], -5.0, -2.55), ...row(['dis0', 'dis1', 'dis2', 'dis3'], 2.0, -3.6, 0.9) },
    ribbons: { seg: { sigs: ['dp', 'g', 'f', 'e', 'd', 'c', 'b', 'a'], x: -2.9, z: -3.75, label: 'segments DP…a' } },
    desc: '4 afficheurs 7 segments à anode commune. Chaque afficheur est alimenté par un transistor PNP (2N2905) piloté par Dis0…Dis3 : actif à 0. Les segments a…dp sont reliés aux cathodes via 270 Ω : actifs à 0.',
  },
  lcd: {
    title: 'Module LCD 16×2', w: 13.5, d: 12, two: 'z',
    pins: { ...row(['rs', 'rw', 'e'], -5.0, 3.8), ...row(['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'], -1.9, 3.2) },
    ribbons: { data: { sigs: ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'], x: -6.1, z: -2.6, r: Math.PI / 2, label: 'données D0→D7' } },
    desc: 'Afficheur HD44780 16 caractères × 2 lignes. RS : 0 = commande, 1 = caractère. RW : 0 = écriture. E : la donnée est lue sur le front descendant. Mode 8 bits (D0…D7) ou 4 bits (D4…D7 seulement).',
  },
  keypad: {
    title: 'Module clavier 16 touches', w: 10.8, d: 14.6,
    pins: { ...row(['c1', 'c2', 'c3', 'c4'], -0.1, 4.3), ...Object.fromEntries(['r1', 'r2', 'r3', 'r4'].map((s, i) => [s, [-3.9, -3 + i * P]])) },
    ribbons: { all: { sigs: ['c1', 'c2', 'c3', 'c4', 'r1', 'r2', 'r3', 'r4'], x: 1.75, z: 5.95, label: 'COL1-4 · ROW1-4' } },
    desc: 'Clavier matriciel 4×4. Colonnes C1…C4 (en bas) et lignes ROW1…ROW4 (à gauche) ont des résistances de 10 kΩ vers la masse : on met une ligne à 1 et on lit les colonnes (une touche appuyée relie sa ligne et sa colonne).',
  },
  buttons: {
    title: 'Module boutons poussoirs', w: 9.5, d: 6,
    pins: row(['bp0', 'bp1', 'bp2', 'bp3'], -2.7, -2.2, 1.8), ribbons: {},
    desc: 'Quatre boutons poussoirs avec résistance de rappel et condensateur anti-rebond. Au repos la sortie vaut 1, appuyé elle vaut 0.',
  },
  switches: {
    title: 'Module interrupteurs', w: 9.5, d: 6,
    pins: row(['i0', 'i1', 'i2', 'i3'], -2.7, -2.2, 1.8), ribbons: {},
    desc: 'Quatre interrupteurs à levier : position haute = 1 (5 V), basse = 0.',
  },
  pots: {
    title: 'Module potentiomètres', w: 9.5, d: 6,
    pins: row(['pot0', 'pot1', 'pot2', 'pot3'], -2.7, -2.2, 1.8), ribbons: {},
    desc: 'Quatre potentiomètres 1 kΩ entre 0 et 5 V. À relier à une entrée analogique (AN0…AN7 : RA0, RA1, RA2, RA3, RA5, RE0, RE1, RE2).',
  },
};
// Instruments : façades à l'échelle (mm), KF = unités 3D par mm
export const KF = 0.056;
const face = (fw, fh, d) => ({ fw, fh, w: fw * KF, h: fh * KF, d });
export const FACE = { bnc: face(390, 217, 6), gbf: face(261, 104, 7) };
MODS.gbf = {
  title: 'GBF 33220A', w: FACE.gbf.w, d: 3, pins: { out: [243, 85] }, ribbons: {},
  desc: 'Générateur Agilent 33220A. Pour le PIC : carré, 5 Vpp, offset 2,5 V (signal de 0 à 5 V). Clique sur la façade pour l\'ouvrir en grand. Les masses du GBF et de la carte sont reliées.',
};
// Liaison de chaque voie : 'probe' = sonde posée sur la broche (TP I2C), 'bnc' = fil + Module BNC + câble BNC (TP buzzer)
export const LINK = ['probe', 'probe', 'probe', 'probe'];
MODS.bncm = {
  title: 'Module BNC', w: 9.5, d: 7.5, pins: { ch1: [-3.6, 1.1], ch2: [-1.2, 1.1], ch3: [1.2, 1.1], ch4: [3.6, 1.1] }, jacks: { ch1: [-3.4, -2.3], ch2: [-1.1, -2.3], ch3: [1.2, -2.3], ch4: [3.5, -2.3] }, ribbons: {},
  desc: 'Il sert de pont entre le PIC et l\'oscilloscope : un fil va de la broche du PIC à CHANNEL n, puis un câble BNC va de la prise n à Ch n. Un câble BNC transmet le signal tel quel (×1) : règle l\'atténuation de la voie sur 1:1, sinon les tensions affichées sont 10 fois trop grandes. Les temps, eux, restent justes.',
};
MODS.bnc = {
  title: 'Oscilloscope RTB2004', w: FACE.bnc.w, d: 3, pins: Object.fromEntries([0, 1, 2, 3].map(i => ['ch' + (i + 1), [263.5 + i * 32.2, 197]])), ribbons: {},
  desc: 'Rohde & Schwarz RTB2004, 4 voies. On y relie le montage avec une sonde, ou avec un fil, le Module BNC et un câble BNC (choix dans INSTRUMENTS). Mesurer ne perturbe pas le montage : tu peux te brancher sur une broche déjà utilisée. Clique sur la façade pour l\'ouvrir en grand.',
};
MODS.buzzer = {
  title: 'Module buzzer', w: 7, d: 5.5, pins: { buz: [0, -1.9] }, ribbons: {},
  desc: 'Buzzer piézo : il vibre à la fréquence du signal carré reçu. Avec la sortie PWM CCP1 (RC2) on règle la note par PR2. Active le son avec le bouton « Son ».',
};
MODS.i2c = {
  title: 'Module I2C', w: 16, d: 12, pins: { scl: [-1.2, 4.7], sda: [0, 4.7], tout: [-7.1, -0.2], sqw: [-3.3, -4.9] }, ribbons: {},
  desc: 'DS1631 (température), DS1307 (horloge), deux mémoires 24LC256, MCP23008 (E/S.1, 8 LED) et PCF8574A (E/S.2) sur le même bus. Les micro-switchs rouges fixent les adresses : clique dessus pour les changer. Température et état des puces : onglet INSTRUMENTS → MODULE I2C. Le LCD Grove et l\'écran OLED de la carte ne sont pas simulés.',
};
export const MOD_ORDER = ['seg7', 'lcd', 'keypad', 'buttons', 'switches', 'pots', 'buzzer', 'i2c', 'gbf', 'bnc'];
const INSTR = ['gbf', 'bnc'];

// emplacements autour de la carte PIC (toutes les cartes à l'endroit, texte lisible)
const SLOTS = [
  { x: -8.6, z: 14.4, r: 0 }, { x: 8.6, z: 14.4, r: 0 },
  { x: -22.5, z: 0, r: 0 }, { x: 22.5, z: 0, r: 0 },
  { x: -8.6, z: -14.8, r: 0 }, { x: 8.6, z: -14.8, r: 0 },
  { x: -22.5, z: 13, r: 0 }, { x: 22.5, z: 13, r: 0 },
];
export function placements(active) {
  const res = {}; let i = 0;
  // les grosses cartes devant, les petites sur les côtés
  const sorted = MOD_ORDER.filter(m => active.includes(m) && !INSTR.includes(m));
  if (sorted.length === 1) res[sorted[0]] = { x: 0, z: 14.4, r: 0 };
  else for (const m of sorted) res[m] = SLOTS[i++];
  if (res.i2c && res.i2c.x > 20) res.i2c = { ...res.i2c, x: 26 }; // grande carte : ne pas chevaucher le LCD
  const n = sorted.length;
  if (active.includes('bnc') && LINK.includes('bnc')) res.bncm = n < 3 ? { x: -16, z: -1, r: 0 } : n === 3 ? SLOTS[3] : n < 7 ? SLOTS[6] : n === 7 ? SLOTS[7] : { x: -34, z: 6, r: 0 };
  // instruments debout derrière la carte, légèrement inclinés
  const z = n > 4 ? -22 : -9.5, both = active.includes('bnc') && active.includes('gbf'), lean = 0.38;
  for (const m of INSTR) if (active.includes(m)) { const F = FACE[m]; res[m] = { x: !both ? 0 : m === 'bnc' ? -8 : 11.6, y: F.h / 2 * Math.cos(lean) + 0.3, z: z - F.h / 2 * Math.sin(lean), r: 0, lean }; }
  return res;
}
export function facePin(sl, m, s) { // extrémité de la prise BNC
  const F = FACE[m], [px, py] = MODS[m].pins[s], x = (px - F.fw / 2) * KF, y = (F.fh / 2 - py) * KF, d = 0.9, c = Math.cos(sl.lean), q = Math.sin(sl.lean);
  return [sl.x + x, sl.y + y * c + d * q, sl.z - y * q + d * c];
}
export function toWorld(slot, [x, z]) {
  if (!slot) return [x, z];
  const c = Math.cos(slot.r), s = Math.sin(slot.r);
  return [slot.x + x * c + z * s, slot.z - x * s + z * c];
}
export const SIG_LABEL = s => s.startsWith('dis') ? 'Dis' + s[3] : s.startsWith('pot') ? 'POT' + s[3] : s.startsWith('bp') ? 'BP' + s[2] : /^r\d$/.test(s) ? 'ROW' + s[1] : /^ch\d$/.test(s) ? 'CHANNEL ' + s[2] : s.toUpperCase();
export const modName = m => m === 'bnc' ? LINK.includes('bnc') ? 'Module BNC' : 'oscilloscope' : MODS[m].title.replace('Module ', '');
export const WIRE_COLORS = ['#e2552e', '#2a6fdb', '#f2c230', '#21a35b', '#8e44ad', '#ef7d1a', '#1fb5a8', '#d6336c', '#555'];
export const RIBBON_COLORS = ['#7a4a2a', '#d23a2a', '#f08a24', '#f2d230', '#2e9e4f', '#2a6fdb', '#7d4bb5', '#8a8a8a'];

export function calloutSpots(active) {
  const pl = placements(active);
  const out = [{ id: 'pic', title: 'Carte PIC 18F452', pos: [0, 2.2, -7.4] }];
  for (const m of MOD_ORDER) if (FACE[m]) { if (pl[m]) out.push({ id: m, title: MODS[m].title, pos: [pl[m].x, FACE[m].h - 0.1, pl[m].z - FACE[m].h * 0.2] }); } else if (pl[m]) { const [x, z] = toWorld(pl[m], [0, MODS[m].d / 2 + 0.9]); out.push({ id: m, title: MODS[m].title.replace('Module ', ''), pos: [x, 1.6, z] }); }
  if (pl.bncm) { const [x, z] = toWorld(pl.bncm, [0, MODS.bncm.d / 2 + 0.9]); out.push({ id: 'bncm', title: 'Module BNC', pos: [x, 1.6, z] }); }
  return out;
}
export const calloutDom = {};

// coins de tout ce qui est posé sur la table (pour cadrer la vue d'origine)
export function scenePoints(active) {
  const pl = placements(active), out = [], add = (x, y, z, w, h, d) => { for (const a of [-1, 1]) for (const b of [0, h]) for (const c of [-1, 1]) out.push([x + a * w / 2, y + b, z + c * d / 2]); };
  add(0, 0, 0, PIC.w, 2, PIC.d);
  for (const m in pl) { const M = MODS[m], q = pl[m], F = FACE[m]; if (F) add(q.x, 0, q.z, F.w, F.h + 1.6, 3); else add(q.x, 0, q.z + 0.6, M.w, 1.4, M.d + 1.8); }
  return out;
}
