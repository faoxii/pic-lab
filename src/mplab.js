// État de la fenêtre MPLAB X : projets, fichiers, compilation, session Debug
import { assemble, locate, global_, isC } from './engine/project.js';
import { report, xc8Warning } from './engine/xc8.js';

export const TOOLS = { pk4: 'PICkit 4', sim: 'Simulator', none: 'No Tool' };
export const EXEMPLE = `#include <xc.h>
#pragma config OSC = XT, WDT = OFF, LVP = OFF

int n = 0;

int carre(int x)
{
    int r = x * x;
    return r;
}

void main(void)
{
    TRISD = 0;
    while (1)
    {
        n++;
        PORTD = carre(n);
    }
}
`;
const wait = ms => new Promise(r => setTimeout(r, ms));
export const isLessonMain = c => c.p === 'L' && c.f === 'main.c';

export function mplabSlice(set, get, { ls, engine, LESSONS, blankBench }) {
  const save = mpx => { ls.set('mpx', mpx); set({ mpx }); };
  const lesson = () => LESSONS.find(l => l.id === get().lessonId) || LESSONS[0];
  const put = (k, lines) => set({ out: { ...get().out, [k]: [...get().out[k], ...lines.filter(x => !(get().exam && x.c === 'help')).map(x => typeof x === 'string' ? { t: x } : x)] } });
  let job = 0;
  return {
    ide: ls.get('ide', 'closed'), mpx: { projects: [], mainOf: {}, extra: {}, tools: {}, ...ls.get('mpx', {}) }, main: 'L', cur: { p: 'L', f: 'main.c' }, tabs: [], page: 'file',
    out: { build: [], tool: [], dbg: [] }, outTab: 'build', bottom: 'Output', extraTabs: [], busy: '', dbg: false, built: {}, dirty: {}, dlg: null, lineFile: null, held: false, guide: null, hi: '',
    bps: ls.get('bps', {}), watches: ls.get('watches', []), startup: ls.get('startup', 'run'),

    setIde(ide) { ls.set('ide', ide); set({ ide, dlg: null}); if (ide === 'closed') { const c = get().cur; if (c.p !== get().main) get().openFile(get().main); } },
    // ----- projets et fichiers -----
    lessonProject() {
      const L = lesson(), x = get().mpx.extra[L.id] || {}, c = get().cur;
      return { id: 'L', name: 'TP_' + L.id, lesson: L, tool: get().mpx.tools[L.id] || 'pk4', files: [{ name: 'main.c', lesson: true, out: x.out, text: isLessonMain(c) ? get().code : get().savedCode(L) }, ...(x.files || [])] };
    },
    allProjects() { return [get().lessonProject(), ...get().mpx.projects]; },
    project(id = get().main) { return get().allProjects().find(p => p.id === id) || get().lessonProject(); },
    fkey(p, f) { return (p === 'L' ? 'L:' + get().lessonId : p) + '/' + f; },
    source() { return assemble(get().project().files); },
    // modifie la liste des fichiers d'un projet : fn reçoit une copie de la liste
    editFiles(pid, fn) {
      const m = get().mpx;
      if (pid === 'L') { const id = lesson().id, x = m.extra[id] || {}, files = [{ name: 'main.c', lesson: true, out: x.out }, ...(x.files || []).map(f => ({ ...f }))], r = fn(files) || files; save({ ...m, extra: { ...m.extra, [id]: { out: !!r.find(f => f.lesson)?.out, files: r.filter(f => !f.lesson) } } }); }
      else save({ ...m, projects: m.projects.map(p => p.id !== pid ? p : { ...p, files: (fs => fn(fs) || fs)(p.files.map(f => ({ ...f }))) }) });
    },
    writeCur(code) { const { p, f } = get().cur; get().editFiles(p, fs => { const x = fs.find(y => y.name === f); if (x) x.text = code; }); },
    markDirty() { const k = get().fkey(get().cur.p, get().cur.f); if (!get().dirty[k]) set({ dirty: { ...get().dirty, [k]: true } }); },
    openFile(p, f) {
      const P = get().project(p), F = P.files.find(x => x.name === f) || P.files.find(x => isC(x) && !x.out) || P.files.find(x => !x.out); if (!F) { if (P.id === 'L') return; return set({ page: 'start' }); }
      const c = { p: P.id, f: F.name }, same = c.p === get().cur.p && c.f === get().cur.f;
      set({ ...(same ? {} : { cur: c, code: F.text ?? '' }), page: 'file', tabs: get().tabs.some(t => t.p === c.p && t.f === c.f) ? get().tabs : [...get().tabs, c] });
    },
    closeTab(p, f) {
      const tabs = get().tabs.filter(t => t.p !== p || t.f !== f); set({ tabs });
      if (get().cur.p === p && get().cur.f === f) { const t = tabs[tabs.length - 1]; if (t) get().openFile(t.p, t.f); else set({ page: 'start' }); }
    },
    addFile(pid, name, text) { get().editFiles(pid, fs => { const x = fs.find(f => f.name === name); if (x) { x.out = false; if (!x.lesson) x.text = text; } else fs.push({ name, text }); }); get().openFile(pid, name); },
    setOut(pid, name, out) { get().editFiles(pid, fs => { fs.find(f => f.name === name).out = out; }); if (out) get().closeTab(pid, name); else get().openFile(pid, name); },
    setExcl(pid, name) { get().editFiles(pid, fs => { const f = fs.find(x => x.name === name); if (!f.lesson) f.excl = !f.excl; }); },
    renameFile(pid, a, b) {
      get().editFiles(pid, fs => { fs.find(f => f.name === a).name = b; });
      const ka = get().fkey(pid, a), bps = { ...get().bps }; if (bps[ka]) { bps[get().fkey(pid, b)] = bps[ka]; delete bps[ka]; } ls.set('bps', bps);
      set({ bps, tabs: get().tabs.map(t => t.p === pid && t.f === a ? { p: pid, f: b } : t), cur: get().cur.p === pid && get().cur.f === a ? { p: pid, f: b } : get().cur });
    },
    newProject(name, tool, asMain) { const id = 'p' + Date.now().toString(36); save({ ...get().mpx, projects: [...get().mpx.projects, { id, name, tool, files: [] }] }); if (asMain) get().setMain(id); return id; },
    renameProject(id, name) { save({ ...get().mpx, projects: get().mpx.projects.map(p => p.id === id ? { ...p, name } : p) }); },
    deleteProject(id) {
      if (get().main === id) get().setMain('L');
      const m = get().mpx, mainOf = Object.fromEntries(Object.entries(m.mainOf).filter(([, v]) => v !== id)), tabs = get().tabs.filter(t => t.p !== id);
      save({ ...m, mainOf, projects: m.projects.filter(p => p.id !== id) }); set({ tabs }); if (get().cur.p === id) get().openFile('L', 'main.c');
    },
    setMain(id) { if (engine.sim) get().halt(); save({ ...get().mpx, mainOf: { ...get().mpx.mainOf, [get().lessonId]: id } }); set({ main: id }); },
    setTool(id, tool) { const m = get().mpx; if (id === 'L') save({ ...m, tools: { ...m.tools, [get().lessonId]: tool } }); else save({ ...m, projects: m.projects.map(p => p.id === id ? { ...p, tool } : p) }); },
    // après un changement de leçon : reprend le projet principal choisi pour elle
    lessonOpened() {
      const m = get().mpx, id = m.mainOf[get().lessonId], main = m.projects.some(p => p.id === id) ? id : 'L', f = get().project(main).files.find(x => isC(x) && !x.out);
      set({ main, tabs: get().tabs.filter(t => t.p !== 'L'), out: { build: [], tool: [], dbg: [] }, lineFile: null, busy: '', held: false }); job++;
      if (f) get().openFile(main, f.name); else set({ tabs: [...get().tabs, { p: 'L', f: 'main.c' }], page: get().page });
    },
    // place une ligne (erreur ou exécution) dans le bon fichier
    showLine(k, line) { const at = locate(engine.asm, line); if (!line) return set({ [k]: 0 }); if (engine.asm && (get().cur.f !== at.f || get().cur.p !== get().main)) get().openFile(get().main, at.f); set({ [k]: at.n, lineFile: at.f }); },
    openAt(f, n) { if (get().ide === 'closed') get().setIde('split'); get().openFile(get().main, f); set({ jump: { n, k: Math.random() } }); },
    // ----- points d'arrêt -----
    // un point d'arrêt posé sur « void main(void) », une accolade ou un commentaire agit sur l'instruction suivante du même fichier
    bpAt(f, n) { const A = engine.asm, X = engine.compiled?.execLines, g = A ? global_(A, f, n) : 0; if (!X || !g || X.has(g)) return g; const k = Math.min(...[...X].filter(x => x > g)); return Number.isFinite(k) && locate(A, k).f === f ? k : 0; },
    bpLines() { const A = engine.asm; if (!A) return new Set(); const s = new Set(); for (const f of get().project().files) for (const n of get().bps[get().fkey(get().main, f.name)] || []) { const g = get().bpAt(f.name, n) || global_(A, f.name, n); if (g) s.add(g); } return s; },
    setBps(key, lines) { const bps = { ...get().bps }; const l = [...new Set(lines)].filter(n => n > 0).sort((a, b) => a - b); if (l.length) bps[key] = l; else delete bps[key]; ls.set('bps', bps); set({ bps }); if (get().dbg && engine.sim) engine.sim.bps = get().bpLines(); },
    toggleBp(n, p = get().cur.p, f = get().cur.f) { const k = get().fkey(p, f), l = get().bps[k] || []; get().setBps(k, l.includes(n) ? l.filter(x => x !== n) : [...l, n]); },
    setWatches(watches) { ls.set('watches', watches); set({ watches }); },
    addWatch(n) { n = n.trim(); if (n && !get().watches.some(w => w.n === n)) get().setWatches([...get().watches, { n, base: 'hex' }]); set({ bottom: 'Variables' }); },
    // ----- Build / Run / Debug -----
    async ideGo(kind) {
      const st = get(), P = st.project(), dir = `U:/${P.name}.X`, build = kind === 'build' || kind === 'clean' || kind === 'buildd', debug = kind === 'debug' || kind === 'buildd', type = debug ? 'debug' : 'production';
      if (!build && P.tool === 'none') return set({ dlg: { k: 'tool', then: kind } });
      if (engine.sim) st.halt();
      const me = ++job, live = () => me === job, t0 = Date.now(), file = `dist/default/${type}/${P.name}.X.${type}.${debug ? 'elf' : 'hex'}`, cs = P.files.filter(f => isC(f) && !f.out && !f.excl);
      set({ out: { build: [], tool: [], dbg: [] }, outTab: 'build', bottom: 'Output', busy: 'Build', dirty: {}, held: false, page: st.page });
      if (kind === 'clean') put('build', [`make -f nbproject/Makefile-default.mk SUBPROJECTS= .clean-conf`, `rm -r build/default/production`, `rm -r dist/default/production`, { t: 'CLEAN SUCCESSFUL (total time: 52ms)', c: 'ok' }]);
      put('build', [`make -f nbproject/Makefile-default.mk SUBPROJECTS= .build-conf`, `make[1]: Entering directory '${dir}'`, `make  -f nbproject/Makefile-default.mk ${file}`, `make[2]: Entering directory '${dir}'`]);
      await wait(150); if (!live()) return;
      put('build', cs.map(f => ({ t: `"C:\\Program Files\\Microchip\\xc8\\v2.31\\bin\\xc8-cc.exe" -mcpu=18F452 -c ${debug ? '-D__DEBUG=1 -mdebugger=pickit4 ' : ''}-O0 -std=c99 -o build/default/${type}/${f.name.replace(/\.c$/i, '.p1')} ${f.name}`, c: 'cmd' })));
      await wait(200); if (!live()) return;
      const c = get().compileOnly({ debug, quiet: true }), secs = () => Math.max(1, Math.round((Date.now() - t0) / 1000)) + 's';
      const text = f => P.files.find(x => x.name === f)?.text || '';
      (c ? c.warnings : []).forEach(w => { const at = locate(engine.asm, w.line || 0); put('build', report({ f: at.f, n: w.line ? at.n : 0, msg: w.msg, xc8: w.line ? xc8Warning(w.msg) : '' }, text(at.f), true)); });
      if (!c) {
        const L = engine.lastErr.all, main = engine.asm.mains, link = /^\(1091\)/.test(L[0].xc8), real = L.filter(e => !/^implicit declaration/.test(e.xc8)).length, goal = link ? file : `build/default/${type}/${L[0].f.replace(/\.[ch]$/i, '.p1')}`, red = t => ({ t, c: 'err' });
        put('build', [...L.flatMap(e => report(e, text(e.f))),
          ...(main > 1 ? [{ t: `   [PIC Lab] ${main} fichiers contiennent un main() : garde-en un seul (clic droit sur l'autre → Remove From Project).`, c: 'help' }] : []),
          ...(!cs.length ? [{ t: '   [PIC Lab] Aucun fichier .c dans Source Files : File → New File…', c: 'help' }] : []),
          ...(real && !link ? [`${real} error${real > 1 ? 's' : ''} generated.`] : []), '(908) exit status = 1',
          red(`nbproject/Makefile-default.mk: recipe for target '${goal}' failed`), `make[2]: Leaving directory '${dir}'`, red("nbproject/Makefile-default.mk: recipe for target '.build-conf' failed"), `make[1]: Leaving directory '${dir}'`, red("nbproject/Makefile-impl.mk: recipe for target '.build-impl' failed"),
          red(`make[2]: *** [${goal}] Error 1`), red('make[1]: *** [.build-conf] Error 2'), red('make: *** [.build-impl] Error 2'), '', red(`BUILD FAILED (exit value 2, total time: ${secs()})`)]);
        return set({ busy: '' });
      }
      const data = c.watchInfo.reduce((s, w) => s + (w.size || 0), 0);
      put('build', ['', 'Memory Summary:', `    Data space           used ${data.toString(16).toUpperCase().padStart(5)}h (${String(data).padStart(6)}) of   600h bytes   (${(data / 15.36).toFixed(1).padStart(5)}%)   [variables globales]`, { t: '    [PIC Lab] La taille du programme n\'est pas calculée : ton code est simulé, sans vrai fichier .hex.', c: 'help' }, '', `make[2]: Leaving directory '${dir}'`, `make[1]: Leaving directory '${dir}'`, '', { t: `BUILD SUCCESSFUL (total time: ${secs()})`, c: 'ok' }]);
      set({ built: { ...get().built, [P.id === 'L' ? get().lessonId : P.id]: type } });
      if (build) return set({ busy: '' });
      put('build', [`Loading code from ${dir}/${file}...`, 'Program loaded with pack,PIC18Fxxx_DFP,Microchip', 'Loading completed']);
      const sim = P.tool === 'sim';
      if (!sim) {
        set({ outTab: 'tool', busy: 'Programming' });
        put('tool', ['', '*****************************************************', '', 'Connecting to MPLAB PICkit 4...', '']); await wait(250); if (!live()) return;
        put('tool', ['Target voltage detected', 'Target device PIC18F452 found.', '', 'Device Erased...', '', 'Programming...', '']); await wait(350); if (!live()) return;
        put('tool', ['The following memory area(s) will be programmed:', 'program memory', 'configuration memory', '', { t: 'Programming/Verify complete', c: 'ok' }]);
        const n = get().bpLines().size; if (debug && n > 1) put('tool', [{ t: `[PIC Lab] ${n} points d'arrêt : le vrai PIC18F452 n'en accepte sans doute qu'un seul avec le PICkit 4. Ici ils marchent tous.`, c: 'help' }]);
      } else put('build', [{ t: '[PIC Lab] Outil = Simulator : le programme tourne sans la maquette, comme sur le vrai MPLAB X. Pour piloter la carte, choisis PICkit 4 (Project Properties).', c: 'help' }]);
      set({ busy: '' }); get().start(c, { debug, bench: sim ? blankBench() : null });
      if (debug) { put('dbg', ['Launching', 'Initializing debugger', 'User program running']); set({ outTab: 'dbg' }); if (get().startup === 'main') { engine.sim.arm('any'); get().settle(); } }
    },
    // avance tout de suite un peu : la plupart des pas se terminent sans attendre l'image suivante
    settle() { const sim = engine.sim; for (let i = 0; i < 15 && sim.state === 'run' && !sim.pic.brk; i++) sim.runCycles(sim.pic.fcy / 1000); if (sim.pic.brk || sim.state !== 'run') get().afterFrame(); else if (get().state !== 'run') set({ state: 'run', curLine: 0 }); },
    halted() { const sim = engine.sim; sim.pic.brk = false; set({ state: 'pause', simTime: sim.pic.S.C / sim.pic.fcy, wv: get().wv }); get().showLine('curLine', sim.pic.S.L); put('dbg', ['User program stopped']); },
    dbgStep(k, line) { const sim = engine.sim; if (!get().dbg || !sim || get().state !== 'pause') return; sim.arm(k, line); get().settle(); },
    // exemple guidé : crée un petit projet et garde celui d'avant pour y revenir
    guideStart() { const old = get().mpx.projects.find(p => p.name === 'Exemple_Debug'); if (old) get().deleteProject(old.id); const prev = get().main, id = get().newProject('Exemple_Debug', 'pk4', true); get().addFile(id, 'exemple.c', EXEMPLE); if (get().ide === 'closed') get().setIde('split'); set({ guide: { i: 0, id, prev }, bottom: 'Output' }); },
    guideEnd() { const g = get().guide; if (!g) return; set({ guide: null, hi: '' }); if (get().dbg) get().dbgFinish(); if (get().mpx.projects.some(p => p.id === g.id)) get().deleteProject(g.id); if (g.prev !== 'L' && get().mpx.projects.some(p => p.id === g.prev)) { get().setMain(g.prev); get().openFile(g.prev); } },
    dbgPause() { if (get().dbg && get().state === 'run') get().halted(); },
    dbgContinue() { if (get().dbg && get().state === 'pause') { engine.sim.stepMode = null; put('dbg', ['User program running']); set({ state: 'run', curLine: 0 }); } },
    dbgCursor(line) { const A = engine.asm, n = A && get().cur.p === get().main ? global_(A, get().cur.f, line) : 0; if (!engine.compiled?.execLines.has(n)) return get().say('Pas d\'instruction sur cette ligne : place le curseur sur une ligne exécutée.'); get().dbgStep('cursor', n); },
    dbgReset() { if (!get().dbg) return; const c = engine.compiled, b = engine.sim.bench; get().start(c, { debug: true, bench: b === engine.bench ? null : b }); engine.sim.arm('any'); get().settle(); },
    dbgFinish() { if (!get().dbg) return; put('dbg', ['User program finished']); get().halt(); },
    hold() { if (get().held) { set({ held: false }); if (engine.sim) set({ state: 'run' }); } else if (engine.sim && !get().dbg && get().state === 'run') set({ held: true, state: 'pause' }); },
    bpBroken(p, f, n) { return !!(get().dbg && engine.compiled?.execLines && p === get().main && !get().bpAt(f, n)); },
  };
}
