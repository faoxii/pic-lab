// État global (zustand) + pilotage du moteur de simulation
import { create } from 'zustand';
import CC from './engine/compiler.js';
import PICM from './engine/machine.js';
import { LESSONS, DEFAULT_WIRING } from './engine/lessons.js';
import { MODS, LINK } from './layout.js';
import { defaultScope } from './scope.js';
import { drawTask, trameCode, verify } from './engine/ctp.js';
import { EXO, grade } from './engine/exos.js';
import { examSlice } from './exam.js';
import { locate } from './engine/project.js';
import { mplabSlice, isLessonMain } from './mplab.js';
import { DEV } from './engine/i2c.js';

const { Bench, Sim, SFR, pinIdx, pinName, MODULES } = PICM;
export { LESSONS, PICM, SFR, pinName, pinIdx };

const ls = {
  get(k, d) { try { const v = localStorage.getItem('piclab3d.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('piclab3d.' + k, JSON.stringify(v)); } catch (e) { } },
};

// ---------- moteur (hors React) ----------
export const engine = { bench: new Bench(), sim: null, compiled: null, asm: null, lastErr: null, okSince: null };
const bench = engine.bench;
for (const m in bench.wiring) for (const s in bench.wiring[m]) bench.wiring[m][s] = null;

// Câblage attendu d'une leçon : nappes + fils
export function lessonWiring(lesson) {
  const items = [];
  for (const m of lesson.modules) {
    const def = { ...DEFAULT_WIRING[m], ...((lesson.wiring || {})[m] || {}) }; const covered = new Set();
    for (const [g, r] of Object.entries(MODS[m].ribbons)) {
      if (r.sigs.some(s => !def[s])) continue;
      const pins = r.sigs.map(s => pinIdx(def[s]));
      if (pins.every((p, i) => p === pins[0] + i) && (pins[0] & 7) === 0) { items.push({ kind: 'ribbon', mod: m, group: g, port: pins[0] >> 3 }); r.sigs.forEach(s => covered.add(s)); }
    }
    for (const s of MODULES[m].sigs) if (!covered.has(s) && def[s]) items.push({ kind: 'wire', mod: m, sig: s, pin: pinIdx(def[s]) });
  }
  return items;
}
export function itemDone(it, wiring, ribbons) {
  if (it.kind === 'ribbon') return ribbons[it.mod + '.' + it.group] === it.port;
  return wiring[it.mod][it.sig] === it.pin;
}

let logId = 0;
const blankBench = () => { const b = new Bench(); for (const m in b.wiring) for (const s in b.wiring[m]) b.wiring[m][s] = null; b.active = new Set(); b.rebuild(); return b; };
export const useStore = create((set, get) => ({
  ...mplabSlice(set, get, { ls, engine, LESSONS, blankBench }), ...examSlice(set, get, { ls, bench, LESSONS }),
  // une leçon retirée depuis (ex. « spi ») peut être restée dans le navigateur : on repart de la première
  lessonId: (LESSONS.find(l => l.id === ls.get('lesson', null)) || LESSONS[0]).id,
  done: ls.get('done', {}),
  code: '',
  state: 'idle', simTime: 0, effSpeed: 1,
  speed: ls.get('speed', 1), fosc: ls.get('fosc4', 4e6), scope: defaultScope(), sv: 0, help: false,
  gbf: bench.gbf, gui: { menu: 'wave', param: 'freq', digit: 0, entry: '', power: true, dial: 0 }, inst: 'bnc', zoom: null,
  ctp: { ...ls.get('ctp', {}), ...Object.fromEntries((ls.get('exam', null)?.parts || []).map(p => [p.kind, p.task])) }, ctpRes: null, ctpAns: {},
  logs: [], errLine: 0, curLine: 0, warnLines: [],
  active: [], wiring: {}, ribbons: {}, wv: 0,
  pending: null, hover: null, selected: null, labels: true, sound: ls.get('sound', true), modal: null, addOpen: false,
  tab: 'apercu', toast: null,
  cam: 0, // compteur pour actions caméra
  camCmd: null,

  say(m) { set({ toast: m }); clearTimeout(get()._t); set({ _t: setTimeout(() => set({ toast: null }), 3500) }); },
  bumpScope() { set({ sv: get().sv + 1 }); },
  setGbf(p) { Object.assign(bench.gbf, p); set({ gbf: { ...bench.gbf } }); engine.sim?.pic.inputsChanged(); },
  setGui(p) { set({ gui: { ...get().gui, ...p } }); },
  // ----- entraînement CTP -----
  ctpDraw(kind) { const t = drawTask(kind), ctp = { ...get().ctp, [kind]: t }; ls.set('ctp', ctp); if (engine.sim) get().halt(); if (t.dip !== undefined) get().setDip('temp', t.dip); get().scope.lock = kind === 'trame'; set({ ctp, ctpRes: null, ctpAns: {} }); },
  ctpFrame() { const t = get().ctp.trame; if (t) { get().scope.lock = !get().ctpRes; return get().compileRun(trameCode(t)); } },
  ctpCheck(kind) {
    const L = LESSONS.find(l => l.ctp === kind), a = { addr: '', rw: '', ack: '', data: '', fscl: '', dur: '', ...get().ctpAns }, res = EXO[kind] ? grade(get().ctp[kind], { code: get().source().src, wiring: bench.wiring, modules: L.modules, fosc: get().fosc }) : verify(get().ctp[kind], { pic: engine.sim?.pic, bench, ans: a });
    if (kind === 'trame' && res.length > 1) get().scope.lock = false; set({ ctpRes: res });
    if (res.length > 1 && res.every(x => x.ok)) { const done = { ...get().done, [L.id]: true }; ls.set('done', done); set({ done }); get().say('Exercice réussi ✓'); }
  },
  // liaison d'une voie : sonde ou Module BNC
  setLink(i, v) { LINK[i] = v; if (get().pending) set({ pending: null }); get().bumpScope(); set({ wv: get().wv + 1 }); },
  setSwitch(i) { const S = get().scope; S.sw[i] = S.sw[i] === 1 ? 10 : 1; get().bumpScope(); set({ wv: get().wv + 1 }); },
  // atténuation réglée sur l'oscilloscope ; le niveau de déclenchement suit pour rester au même endroit du signal
  setAtt(i, a) { const S = get().scope, c = S.ch[i]; if (S.trig.src === i) S.trig.level = +(S.trig.level * a / c.att).toPrecision(4); c.att = a; get().bumpScope(); },
  setBattery(v) { bench.i2c.battery = v; set({ wv: get().wv + 1 }); },
  setDip(k, v) { bench.i2c.dip[k] = v; set({ wv: get().wv + 1 }); },

  log(k, m, l) {
    if (get().exam && (k === 'warn' || k === 'xc8')) return; // épreuve : pas d'aide en français
    const logs = get().logs.slice(-250), at = l ? locate(engine.asm, l) : null, w = at && `${at.f}:${at.n}`;
    logs.push({ k, m, l: at?.n, f: at && engine.asm ? at.f : null, id: ++logId });
    const warnLines = (k === 'warn' && w && !get().warnLines.includes(w)) ? [...get().warnLines, w] : get().warnLines;
    set({ logs, warnLines });
  },
  clearLogs() { set({ logs: [], warnLines: [], errLine: 0 }); },
  setCode(code) {
    const id = get().lessonId, L = LESSONS.find(l => l.id === id);
    set({ code }); get().markDirty();
    if (!isLessonMain(get().cur)) return get().writeCur(code);
    // on ne garde que le code modifié, lié à la version d'origine de la leçon
    if (!L || code === L.code) ls.set('code2.' + get().slot(id), null);
    else ls.set('code2.' + get().slot(id), { code, orig: L.code });
  },
  savedCode(L) { const sv = ls.get('code2.' + get().slot(L.id), null); return sv && sv.orig === L.code && typeof sv.code === 'string' ? sv.code : L.code; },
  syncWiring() {
    bench.rebuild();
    const wiring = JSON.parse(JSON.stringify(bench.wiring));
    set({ wiring, wv: get().wv + 1 });
    ls.set('bench.' + get().slot(get().lessonId), { wiring: bench.wiring, ribbons: get().ribbons, active: [...bench.active], scopeSrc: bench.scopeSrc });
    if (engine.sim) { engine.sim.pic.pinsChanged(); engine.sim.pic.inputsChanged(); }
  },
  // ----- câblage -----
  connect(mod, sig, pin) {
    const ribbons = { ...get().ribbons };
    for (const [g, r] of Object.entries(MODS[mod].ribbons)) if (r.sigs.includes(sig) && ribbons[mod + '.' + g] !== undefined) { delete ribbons[mod + '.' + g]; r.sigs.forEach(s => bench.wiring[mod][s] = null); }
    bench.wiring[mod][sig] = pin;
    if (mod === 'bnc' && bench.scopeSrc[sig] === 'gbf') bench.scopeSrc[sig] = 'pin';
    set({ ribbons }); get().syncWiring();
  },
  disconnect(mod, sig) { bench.wiring[mod][sig] = null; get().syncWiring(); },
  // fil direct GBF → entrée de l'oscilloscope (sans passer par le PIC)
  connectDirect(ch) { LINK[+ch[2] - 1] = 'bnc'; bench.wiring.bnc[ch] = null; bench.scopeSrc[ch] = 'gbf'; get().syncWiring(); },
  disconnectDirect(ch) { if (bench.scopeSrc[ch] === 'gbf') bench.scopeSrc[ch] = 'pin'; get().syncWiring(); },
  connectRibbon(mod, group, port) {
    const r = MODS[mod].ribbons[group];
    r.sigs.forEach((s, i) => bench.wiring[mod][s] = port * 8 + i);
    set({ ribbons: { ...get().ribbons, [mod + '.' + group]: port } }); get().syncWiring();
  },
  disconnectRibbon(mod, group) {
    const r = MODS[mod].ribbons[group]; r.sigs.forEach(s => bench.wiring[mod][s] = null);
    const ribbons = { ...get().ribbons }; delete ribbons[mod + '.' + group];
    set({ ribbons }); get().syncWiring();
  },
  unplugAll() { for (const m in bench.wiring) for (const s in bench.wiring[m]) bench.wiring[m][s] = null; for (const c in bench.scopeSrc) if (bench.scopeSrc[c] === 'gbf') bench.scopeSrc[c] = 'pin'; set({ ribbons: {} }); get().syncWiring(); },
  autoWire() {
    const L = LESSONS.find(l => l.id === get().lessonId);
    get().unplugAll();
    const ribbons = {};
    for (const it of lessonWiring(L)) {
      if (it.kind === 'ribbon') { MODS[it.mod].ribbons[it.group].sigs.forEach((s, i) => bench.wiring[it.mod][s] = it.port * 8 + i); ribbons[it.mod + '.' + it.group] = it.port; }
      else bench.wiring[it.mod][it.sig] = it.pin;
    }
    set({ ribbons }); get().syncWiring();
  },
  setActive(active) { bench.active = new Set(active); set({ active }); get().syncWiring(); },
  // ----- leçons -----
  loadLesson(id, keepCode) {
    get().stop(true);
    const L = LESSONS.find(l => l.id === id) || LESSONS[0];
    const saved = ls.get('bench.' + get().slot(L.id), null);
    for (const m in bench.wiring) for (const s in bench.wiring[m]) bench.wiring[m][s] = null;
    engine.sim = null; let ribbons = {}, active = L.modules;
    if (saved) { try { for (const m in saved.wiring) for (const s in saved.wiring[m]) if (bench.wiring[m] && s in bench.wiring[m]) bench.wiring[m][s] = saved.wiring[m][s]; ribbons = saved.ribbons || {}; active = (saved.active || L.modules).filter(m => MODS[m]); } catch (e) { } }
    bench.active = new Set(active);
    bench.scopeSrc = { ch1: 'pin', ch2: 'pin', ch3: 'pin', ch4: 'pin', ...((saved && saved.scopeSrc) || {}) };
    for (const c in bench.scopeSrc) if (!['pin', 'gbf'].includes(bench.scopeSrc[c])) bench.scopeSrc[c] = 'pin'; // anciennes sauvegardes (CNA)
    // au TP I2C on avait des sondes, aux autres TP le Module BNC
    [0, 1, 2, 3].forEach(i => { LINK[i] = bench.scopeSrc['ch' + (i + 1)] === 'gbf' ? 'bnc' : L.free ? i < 2 ? 'probe' : 'bnc' : L.modules.includes('i2c') ? 'probe' : 'bnc'; get().scope.sw[i] = 10; get().scope.ch[i].att = LINK[i] === 'bnc' ? 1 : 10; });
    const sc = get().scope; sc.lock = L.ctp === 'trame'; sc.acq = null; sc.run = true; sc.single = false;
    if (LESSONS.find(l => l.id === get().lessonId)?.ctp === 'i2cx') bench.i2c.dip.temp = DEV.temp.dip; // l'exercice avait changé l'adresse
    if (L.ctp && !get().ctp[L.ctp]) get().ctpDraw(L.ctp);
    if (L.ctp === 'i2cx') bench.i2c.dip.temp = get().ctp.i2cx.dip;
    const code = keepCode ? get().code : get().savedCode(L);
    set({ cur: { p: 'L', f: 'main.c' }, lessonId: L.id, code, active, ribbons, pending: null, selected: null, errLine: 0, curLine: 0, warnLines: [], logs: [], ctpRes: null, ctpAns: get().exam?.work[get().exam.i]?.ans || {} });
    ls.set('lesson', L.id); engine.asm = null; get().lessonOpened();
    get().syncWiring();
    if (saved && Object.values(bench.wiring).some(w => Object.values(w).some(v => v !== null))) get().log('info', 'Câblage retrouvé : c\'est celui que tu avais laissé sur cette leçon (sauvegardé dans ton navigateur). Onglet Câblage → « Tout débrancher » pour repartir de zéro.');
    get().log('info', L.free ? 'Banc libre : choisis tes modules, câble comme tu veux et lance ▶.' : `« ${L.title} » : branche les câbles (onglet Câblage) puis lance le programme ▶.`);
  },
  resetCode() { const L = LESSONS.find(l => l.id === get().lessonId); get().setCode(L.code); },
  loadSolution() { const L = LESSONS.find(l => l.id === get().lessonId); if (L.solution) { get().setCode(L.solution); get().log('info', 'Exemple de solution chargé. Le menu PIC Lab de MPLAB X permet de remettre le squelette.'); } set({ modal: null }); },
  // ----- simulation -----
  // compile sans lancer ; renvoie le programme, ou false après avoir montré l'erreur
  compileOnly({ hidden = null, debug = false } = {}) {
    set({ logs: [], warnLines: [], errLine: 0, curLine: 0 });
    engine.asm = hidden ? null : get().source(); let c;
    try { c = CC.compile(hidden || engine.asm.src, SFR, { debug }); }
    catch (e) {
      const at = locate(engine.asm, e.line || 1); engine.lastErr = { f: at.f, n: at.n, msg: e.message, xc8: e.xc8, all: (e.all || [e]).slice(0, 20).map(x => { const p = locate(engine.asm, x.line || 1); return { f: p.f, n: p.n, msg: x.message, xc8: x.xc8 }; }) }; set({ state: 'error' });
      if (e instanceof CC.CErr) { get().showLine('errLine', e.line || 0); (e.all || [e]).slice(0, 20).forEach(x => get().log('error', get().exam ? 'error: ' + (x.xc8 || x.message) : 'Erreur de compilation : ' + x.message, x.line)); if (e.xc8) get().log('xc8', `Sur MPLAB X, XC8 afficherait à peu près : ${at.f}:${at.n}: ${e.xc8}`, e.line); }
      else { console.error(e); get().log('error', 'Erreur interne du compilateur : ' + e.message); }
      return false;
    }
    engine.compiled = c; if (get().state === 'error') set({ state: 'idle' });
    if (!hidden) c.warnings.forEach(w => get().log('warn', w.msg, w.line || null));
    return c;
  },
  compileRun(hidden) {
    hidden = typeof hidden === 'string' ? hidden : null;
    if (!hidden && LESSONS.find(l => l.id === get().lessonId)?.ctp === 'trame') return get().ctpFrame();
    const st = get(); st.stop(true);
    const c = get().compileOnly({ hidden });
    return c ? get().start(c, { hidden }) : false;
  },
  // charge le programme dans le PIC et le lance
  start(c, { hidden = null, debug = false, bench: B = null } = {}) {
    const st = get(), bn = B || bench;
    const fosc = c.xtal || st.fosc;
    const osc = (c.pragmas || []).join(' ');
    if (!c.xtal && /OSC\s*=\s*HS/i.test(osc) && fosc <= 4e6) get().log('info', `#pragma OSC = HS mais quartz réglé à ${fosc / 1e6} MHz (HS sert au-dessus de 4 MHz, XT jusqu'à 4 MHz).`);
    const sim = new Sim(bn, (k, m, l) => get().log(k, m, l));
    try { sim.load(c, fosc); } catch (e) { console.error(e); get().log('error', 'Erreur interne : ' + e.message); return false; }
    bench.opts.lcdStrict = false;
    sim.start(); if (debug) sim.debug(get().bpLines()); engine.sim = sim; engine.okSince = 0;
    const L = LESSONS.find(l => l.id === st.lessonId);
    const missing = L.free ? [] : lessonWiring(L).filter(it => !itemDone(it, bench.wiring, get().ribbons));
    get().log('ok', `${hidden ? 'Trame mystère lancée' : 'Compilation réussie'} — PIC à ${fosc / 1e6} MHz.${missing.length && !get().exam ? ` ⚠ ${missing.length} branchement(s) du TP manquant(s) : voir l'onglet Câblage.` : ''}`);
    set({ state: 'run', simTime: 0, curLine: 0, errLine: 0, dbg: debug, held: false });
    return true;
  },
  stop(silent) { if (engine.sim && !silent && get().state !== 'idle') get().log('info', 'Simulation arrêtée.'); set({ state: 'idle', curLine: 0, dbg: false, held: false }); },
  halt() { get().stop(); engine.sim = null; set({ wv: get().wv + 1 }); },
  togglePause() {
    const s = get().state; if (!engine.sim) return;
    if (get().dbg) return s === 'run' ? get().dbgPause() : get().dbgContinue(); if (get().held) return get().hold();
    if (s === 'run') { const L = engine.sim.pic.S.L; set({ state: 'pause' }); get().showLine('curLine', L); get().log('info', `Pause — ligne ${locate(engine.asm, L).n} en cours.`, L); }
    else if (s === 'pause') set({ state: 'run', curLine: 0 });
  },
  step() { const sim = engine.sim; if (!sim || get().state !== 'pause') return; sim.runCycles(sim.pic.fcy / 1000); get().showLine('curLine', sim.pic.S.L); set({ simTime: sim.pic.S.C / sim.pic.fcy }); },
  afterFrame() {
    const sim = engine.sim; if (!sim) return;
    const t = sim.pic.S.C / sim.pic.fcy;
    if (sim.state === 'error' || sim.state === 'done') {
      set({ state: sim.state, simTime: t }); get().showLine('curLine', sim.pic.S.L); get().showLine('errLine', sim.state === 'error' ? sim.pic.S.L : 0);
      return;
    }
    if (sim.pic.brk) return get().halted();
    // validation de la leçon : 2 s sans erreur avec le câblage du TP
    const st = get();
    if (!st.done[st.lessonId] && t > 2) {
      const L = LESSONS.find(l => l.id === st.lessonId);
      if (sim.bench !== bench || engine.asm?.src === L.code) return;   // le squelette seul ne valide pas la leçon
      const items = lessonWiring(L);
      if (L.ctp || (L.check && !L.check({ pic: sim.pic, bench, sim }).every(x => x[1]))) return; // vérifié sur ce que le montage fait vraiment
      if (L.id !== 'libre' && items.every(it => itemDone(it, bench.wiring, st.ribbons))) {
        const done = { ...st.done, [L.id]: true }; ls.set('done', done);
        set({ done, toast: `Leçon « ${L.title} » validée ✓` });
        setTimeout(() => set({ toast: null }), 3500);
      }
    }
  },
  set(k, v) { set({ [k]: v }); if (k === 'speed') ls.set(k, v); if (k === 'fosc') ls.set('fosc4', v); },
}));
