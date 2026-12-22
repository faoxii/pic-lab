// État du CTP blanc : chrono, passage d'une partie à l'autre, remise de la copie
import { drawExam, gradePart, LESSON_OF } from './engine/exam.js';
const copy = v => JSON.parse(JSON.stringify(v));
export function examSlice(set, get, { ls, bench, LESSONS }) {
  const put = exam => { ls.set('exam', exam); set({ exam }); }, clear = ps => { const m = { ...get().mpx, mainOf: { ...get().mpx.mainOf } }; ps.forEach(p => { delete m.mainOf[LESSON_OF[p.kind]]; ls.set('code2.exam.' + LESSON_OF[p.kind], null); ls.set('bench.exam.' + LESSON_OF[p.kind], null); }); ls.set('mpx', m); set({ mpx: m }); };
  return {
    exam: ls.get('exam', null), examRes: null, examHist: ls.get('examHist', []), examDlg: null,
    // pendant l'épreuve, code et câblage sont rangés à part : l'entraînement n'est pas touché
    slot(id) { return (get().exam ? 'exam.' : '') + id; },
    examStart({ min, nb }) {
      const parts = drawExam(nb), now = Date.now(); get().halt(); if (get().guide) get().guideEnd(); clear(parts);
      put({ t0: now, end: now + min * 6e4, min, parts, i: 0, work: [], prev: get().lessonId }); set({ examRes: null, examDlg: null, ctpRes: null, ctp: { ...get().ctp, ...Object.fromEntries(parts.map(p => [p.kind, p.task])) } });
      get().loadLesson(LESSON_OF[parts[0].kind]); set({ tab: 'apercu' });
    },
    examSave() { const e = get().exam; if (!e) return; const work = [...e.work]; work[e.i] = { src: get().source().src, wiring: copy(bench.wiring), fosc: get().fosc, ans: get().ctpAns }; put({ ...e, work }); },
    examGo(i) { if (!get().exam || i === get().exam.i) return; get().examSave(); put({ ...get().exam, i }); get().loadLesson(LESSON_OF[get().exam.parts[i].kind]); set({ tab: 'apercu', zoom: null }); },
    async examFinish() {
      if (!get().exam || get().examDlg === 'wait') return; get().examSave(); const e = get().exam; get().halt(); set({ examDlg: 'wait', zoom: null, dlg: null }); const parts = [];
      for (let i = 0; i < e.parts.length; i++) { await new Promise(r => setTimeout(r, 30)); const p = e.parts[i]; let g; try { g = gradePart(p, e.work[i], LESSONS.find(l => l.id === LESSON_OF[p.kind]).modules); } catch (x) { console.error(x); g = { pts: 0, res: [{ ok: false, l: 'Correction impossible', d: x.message }] }; } parts.push({ ...p, ...g, vu: !!e.work[i] }); }
      const note = Math.round(parts.reduce((s, p) => s + p.pts, 0) * 10) / 10, used = Math.round((Math.min(Date.now(), e.end) - e.t0) / 6e4), hist = [...get().examHist, { d: Date.now(), note, used, min: e.min, p: parts.map(p => [p.kind, p.pts, p.pts === undefined ? 0 : e.parts.find(x => x.kind === p.kind).pts]) }].slice(-30);
      ls.set('examHist', hist); clear(e.parts); put(null); set({ examHist: hist, ctp: ls.get('ctp', {}) }); get().loadLesson(e.prev); set({ examRes: { parts: parts.map((p, i) => ({ ...p, max: e.parts[i].pts })), note, used, min: e.min }, examDlg: 'res' });
    },
  };
}
