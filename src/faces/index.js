import * as gbf from './gbf.js'; import * as bnc from './rtb.js'; import { SCREEN } from './rtb.js';
import { Pen, hit } from './kit.js'; import { FACE } from '../layout.js';
export const FACES = { gbf, bnc };
// view = [x0, y0, px par mm] pour ne montrer qu'une partie de la façade. part : 'body' ou 'screen' (oscilloscope)
function paint(cv, m, s, press, view, part) { const { fw, fh } = FACE[m], g = cv.getContext('2d'), [x0, y0, k] = view || [0, 0, cv.width / fw]; g.setTransform(1, 0, 0, 1, 0, 0); if (part !== 'screen') g.clearRect(0, 0, cv.width, cv.height); g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); const p = new Pen(g, press); FACES[m].draw(p, s, part); void fh; return p.hots; }
const bodies = new WeakMap();
export function render(cv, m, s, press, view, part) {
  if (m !== 'bnc' || part) return paint(cv, m, s, press, view, part);
  // la façade ne change qu'à un réglage : on la garde en image et on ne redessine que l'écran
  let B = bodies.get(cv); if (!B) bodies.set(cv, B = { c: document.createElement('canvas'), k: '' }); const k = [cv.width, cv.height, view, press, bodyKey(s)].join('|');
  if (B.k !== k) { B.k = k; if (B.c.width !== cv.width || B.c.height !== cv.height) { B.c.width = cv.width; B.c.height = cv.height; } B.h = paint(B.c, m, s, press, view, 'body'); }
  const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(B.c, 0, 0); return [...B.h, ...paint(cv, m, s, press, view, 'screen')];
}
export const bodyKey = s => { const S = s.scope; return JSON.stringify([S.k, S.on, S.run, S.single, S.trigd, S.sel, S.quick, S.lock, S.tl, S.bus.on, S.cur.on, S.trig.mode, S.trig.src, !!S.menu, S.ch.map(c => c.on)]); };
// Interaction commune à la façade 2D et à l'objet 3D. get() rend l'état courant, pos(ev) la position en mm ou null.
export function press(m, hots, x, y, ev, { get, onPress, pos, tap }) {
  const h = hit(hots, x, y); if (!h) return null; const F = FACES[m]; let acc = 0, moved = false, y0 = null, ly = ev.clientY, lx = ev.clientX;
  if (h.k === 'btn') { F.act(get(), h.id); onPress?.(h.id); } else if (h.k === 'lcd') F.act(get(), 'lcd', [x, y, 'down']);
  const mv = e => { if (h.k === 'knob') { acc += (ly - e.clientY) + (e.clientX - lx); ly = e.clientY; lx = e.clientX; const n = Math.trunc(acc / 7); if (n) { acc -= n * 7; moved = true; F.turn(get(), h.id, n); } } else if (h.k === 'scr') { const q = pos?.(e)?.[1] ?? e.clientY * 0.35; if (y0 === null) y0 = pos ? y : ev.clientY * 0.35; if (moved || Math.abs(q - y0) > 2) { moved = true; F.act(get(), 'scroll', [h.id, q - y0]); y0 = q; } } else if (h.k === 'lcd') { const q = pos?.(e); if (q) F.act(get(), 'lcd', [...q, 'move']); } };
  const end = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (h.k === 'btn') onPress?.(null); else if (h.k === 'scr') { if (!moved) F.act(get(), h.id); } else if (h.k === 'knob' && !moved) { const dx = x - h.cx; if (h.push && Math.abs(dx) < h.r * 0.45) F.act(get(), h.id + ':push'); else F.turn(get(), h.id, dx < 0 ? -1 : 1); } };
  if (tap) { end(); return h; }
  addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end); return h;
}
export { hit, SCREEN };
