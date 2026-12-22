import { useEffect } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { EditorView, Decoration, gutter, GutterMarker } from '@codemirror/view';
import { StateField, StateEffect, Prec } from '@codemirror/state';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { useStore } from '../state.js';
import { raw } from './mplab/icons.jsx';

const setMarks = StateEffect.define();
const marks = StateField.define({
  create: () => Decoration.none,
  update(v, tr) { v = v.map(tr.changes); for (const e of tr.effects) if (e.is(setMarks)) v = e.value; return v; },
  provide: f => EditorView.decorations.from(f),
});
// ----- habillage MPLAB X : fond blanc, couleurs NetBeans, points d'arrêt dans la marge -----
const mxTheme = EditorView.theme({
  '&': { backgroundColor: '#fff', color: '#000', height: '100%', fontSize: '13px' },
  '.cm-scroller': { lineHeight: '1.35' },
  '.cm-content': { fontFamily: '"Courier New", Menlo, monospace', caretColor: '#000', fontVariantLigatures: 'none', backgroundImage: 'linear-gradient(#f3c4c4,#f3c4c4)', backgroundSize: '1px 100%', backgroundPosition: 'calc(80ch + 6px) 0', backgroundRepeat: 'no-repeat' },
  '.cm-gutters': { backgroundColor: '#e9e8e2', color: '#555', borderRight: '1px solid #c8c7c0' },
  '.cm-foldGutter': { backgroundColor: '#fff', width: '14px', color: '#888' },
  '.cm-activeLine': { backgroundColor: '#e9eff8' }, '.cm-activeLineGutter': { backgroundColor: '#dcdbd3' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: '#b0c5e3 !important' },
  '.cm-errLine': { textDecoration: 'underline wavy #e00', textDecorationSkipInk: 'none' }, '.cm-warnLine': { textDecoration: 'underline wavy #e0b000', textDecorationSkipInk: 'none' },
  '.cm-bpLine': { backgroundColor: '#f3a3a0 !important' }, '.cm-bpxLine': { backgroundColor: '#ece3e2 !important' }, '.cm-curLine': { backgroundColor: '#c5e6ae !important' },
  '.cm-bpg': { fontFamily: '"Courier New", Menlo, monospace', fontSize: '12px', cursor: 'default' }, '.cm-bpg .cm-gutterElement': { minWidth: '34px', textAlign: 'right', padding: '0 5px 0 4px' }, '.cm-bpg svg': { verticalAlign: '-2px' },
});
const mxHl = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.modifier, t.typeName, t.standard(t.typeName)], color: '#0000e6' }, { tag: [t.string, t.character], color: '#ce7b00' }, { tag: [t.comment, t.lineComment, t.blockComment], color: '#969696' },
  { tag: [t.processingInstruction, t.meta, t.macroName], color: '#009900' }, { tag: [t.function(t.variableName)], fontWeight: '700' }, { tag: [t.function(t.definition(t.variableName))], fontWeight: '700' },
]);
class Num extends GutterMarker { constructor(h) { super(); this.h = h; } eq(o) { return o.h === this.h; } toDOM() { const s = document.createElement('span'); s.innerHTML = this.h; return s; } }
const refresh = StateEffect.define(), key = () => { const s = useStore.getState(); return s.fkey(s.cur.p, s.cur.f); };
const mxGutter = gutter({
  class: 'cm-bpg', lineMarkerChange: u => u.docChanged || u.transactions.some(x => x.effects.some(e => e.is(refresh))),
  lineMarker(v, b) { const s = useStore.getState(), n = v.state.doc.lineAt(b.from).number, here = s.cur.p === s.main && s.lineFile === s.cur.f; const bp = (s.bps[key()] || []).includes(n); return new Num(here && s.curLine === n && s.state !== 'run' ? raw('pc') : bp ? raw(s.bpBroken(s.cur.p, s.cur.f, n) ? 'bpx' : 'bp') : String(n)); },
  initialSpacer: () => new Num('000'),
  // un clic ou un double-clic sur le numéro de ligne pose (ou enlève) le point d'arrêt
  domEventHandlers: { mousedown(v, b, e) { if (e.button === 0 && e.detail === 1) useStore.getState().toggleBp(v.state.doc.lineAt(b.from).number); e.preventDefault(); return true; } },
});
const mxWatch = EditorView.updateListener.of(u => {
  if (u.docChanged) { const s = useStore.getState(), l = s.bps[key()]; if (l) { const a = u.startState.doc, z = u.state.doc, all = a.length > 0 && !!u.changes.touchesRange(0, a.length) && (() => { let w = false; u.changes.iterChangedRanges((f, t) => { w = w || (f === 0 && t === a.length); }); return w; })(), m = all ? [...new Set(l.map(n => Math.min(n, z.lines)))] : l.map(n => n <= a.lines ? z.lineAt(Math.min(z.length, u.changes.mapPos(a.line(n).from, 1))).number : 0); if (m.join() !== l.join()) s.setBps(key(), m); } }
  if (u.selectionSet || u.docChanged) { const h = u.state.selection.main.head, li = u.state.doc.lineAt(h); useStore.setState({ pos: [li.number, h - li.from + 1] }); }
});

export const editorRef = { view: null };
export function gotoLine(n) {
  const v = editorRef.view; if (!v || !n) return;
  const line = v.state.doc.line(Math.min(Math.max(1, n), v.state.doc.lines));
  v.dispatch({ selection: { anchor: line.from, head: line.to }, effects: EditorView.scrollIntoView(line.from, { y: 'center' }) }); v.focus();
}

const exts = [cpp(), Prec.highest(mxGutter), mxTheme, syntaxHighlighting(mxHl), marks, mxWatch];
export default function CodeEditor() {
  const code = useStore(s => s.code), setCode = useStore(s => s.setCode);
  const errLine = useStore(s => s.errLine), curLine = useStore(s => s.curLine), warnLines = useStore(s => s.warnLines);
  const here = useStore(s => s.lineFile === null || s.cur.p === s.main && s.lineFile === s.cur.f), file = useStore(s => s.cur.f), bps = useStore(s => s.bps[s.fkey(s.cur.p, s.cur.f)]), dbg = useStore(s => s.dbg), run = useStore(s => s.state === 'run'), jump = useStore(s => s.jump);
  useEffect(() => { if (jump) { useStore.setState({ jump: null }); setTimeout(() => gotoLine(jump.n), 40); } }, [jump]);
  useEffect(() => {
    const v = editorRef.view; if (!v) return;
    const d = [], doc = v.state.doc;
    const add = (n, cls) => { if (n >= 1 && n <= doc.lines) d.push({ from: doc.line(n).from, cls }); };
    if (here) { add(curLine, 'cm-curLine'); add(errLine, 'cm-errLine'); }
    (bps || []).forEach(n => add(n, useStore.getState().bpBroken(useStore.getState().cur.p, file, n) ? 'cm-bpxLine' : 'cm-bpLine'));
    warnLines.forEach(w => { const i = w.lastIndexOf(':'); if (w.slice(0, i) === file) add(+w.slice(i + 1), 'cm-warnLine'); });
    d.sort((a, b) => a.from - b.from);
    const seen = new Set();
    const set = Decoration.set(d.filter(x => !seen.has(x.from) && seen.add(x.from)).map(x => Decoration.line({ class: x.cls }).range(x.from)));
    v.dispatch({ effects: [setMarks.of(set), refresh.of(null)] });
    if (!here) return;
    if (errLine) gotoLine(errLine); else if (curLine) { const l = doc.line(Math.min(curLine, doc.lines)); v.dispatch({ effects: EditorView.scrollIntoView(l.from, { y: 'center' }) }); }
  }, [errLine, curLine, warnLines, code, here, file, bps, dbg, run]);
  return <CodeMirror value={code} height="100%" style={{ height: '100%' }} theme="none" extensions={exts}
    basicSetup={{ lineNumbers: false, foldGutter: true, searchKeymap: true, highlightActiveLine: true, autocompletion: false, tabSize: 4 }}
    onChange={v => { if (v !== useStore.getState().code) setCode(v); }} onCreateEditor={v => { editorRef.view = v; }} />;
}
