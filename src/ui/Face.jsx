// Façade d'instrument en 2D : même dessin et mêmes commandes que sur l'objet 3D
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state.js';
import { FACE, MODS } from '../layout.js';
import { FACES, render, press, hit } from '../faces/index.js';
export default function Face({ m, crop }) {
  const cv = useRef(), hots = useRef([]), down = useRef(null), [tip, setTip] = useState(null), { fw, fh } = FACE[m], [x0, y0, w, h] = crop || [0, 0, fw, fh];
  const pos = e => { const r = cv.current.getBoundingClientRect(); return [x0 + (e.clientX - r.left) / r.width * w, y0 + (e.clientY - r.top) / r.height * h]; };
  useEffect(() => {
    const c = cv.current; let raf = 0, last = '', lt = 0, acc = 0;
    const loop = n => { raf = requestAnimationFrame(loop); if (n - lt < 50) return; const st = useStore.getState(), r = c.getBoundingClientRect(); if (!r.width) return; const k = r.width * Math.min(2, devicePixelRatio || 1) / w, W = Math.round(w * k), H = Math.round(h * k), key = [W, H, down.current, m === 'bnc' ? st.scope.acq?.id + '/' + st.sv : JSON.stringify([st.gbf, st.gui])].join(); if (key === last) return; last = key; lt = n; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } hots.current = render(c, m, st, down.current, [x0, y0, k]); };
    raf = requestAnimationFrame(loop); document.fonts?.ready.then(() => { last = ''; });
    const wheel = e => { const q = hit(hots.current, ...pos(e)); if (q?.k === 'scr') { e.preventDefault(); FACES[m].scroll(useStore.getState(), q.id, -e.deltaY * 0.12); return; } if (q?.k !== 'knob') return; e.preventDefault(); acc += e.deltaY; const n = Math.trunc(acc / 25); if (n) { acc -= n * 25; FACES[m].turn(useStore.getState(), q.id, -Math.sign(n) * Math.min(4, Math.abs(n))); } };
    const touch = e => { const p = e.touches[0], q = p && hit(hots.current, ...pos(p)); if (q && ['knob', 'lcd', 'scr'].includes(q.k)) e.preventDefault(); };
    c.addEventListener('touchstart', touch, { passive: false }); c.addEventListener('wheel', wheel, { passive: false }); return () => { cancelAnimationFrame(raf); c.removeEventListener('wheel', wheel); c.removeEventListener('touchstart', touch); };
  }, [m, x0, y0, w, h]); // eslint-disable-line
  return <canvas ref={cv} className="face" style={{ aspectRatio: `${w} / ${h}`, cursor: tip?.k === 'btn' || tip?.k === 'scr' ? 'pointer' : tip?.k === 'knob' ? 'grab' : 'default' }} title={tip?.tip || ''} role="img" aria-label={'Façade : ' + MODS[m].title}
    onPointerMove={e => { const q = hit(hots.current, ...pos(e)); if (q?.id !== tip?.id) setTip(q); }}
    onPointerDown={e => { if (e.button) return; if (press(m, hots.current, ...pos(e), e, { get: useStore.getState, pos, onPress: id => { down.current = id; } })) e.preventDefault(); }} />;
}
