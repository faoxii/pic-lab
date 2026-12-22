// Oscilloscope et GBF : la façade 3D porte le même dessin interactif que le panneau.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { useStore, engine, pinName } from '../state.js';
import { FACE, MODS, KF, LINK, SIG_LABEL } from '../layout.js';
import { SMALL, finger, tapped } from '../device.js';
import { FACES, SCREEN, render, bodyKey, press, hit } from '../faces/index.js';
import { pick, targets } from '../interact.js';

const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
const M = { bnc: std('#e4e3de'), gbf: std('#8b8981'), foot: std('#1d1e20'), steel: std('#cfd2d4', { metalness: 0.85, roughness: 0.28 }), dark: std('#141516'), gold: std('#c9a24a', { metalness: 0.8, roughness: 0.3 }), hit: new THREE.MeshBasicMaterial({ visible: false }) };
const V = Math.PI / 2, PX = { bnc: SMALL ? 3.4 : 5.6, gbf: SMALL ? 3 : 5 };

function Bnc({ m, s, x, y }) { // prise cliquable
  const id = `mod:${m}:${s}`, hov = useStore(q => q.hover?.id === id), from = useStore(q => q.pending?.id === id), glow = useStore(q => q.pending && q.pending.type !== 'mconn' && q.pending.type !== 'pconn' && q.pending.mod !== m); useStore(q => q.wv);
  const text = () => { const p = engine.bench.wiring[m][s]; return `${m === 'bnc' ? 'Ch ' + s[2] : SIG_LABEL(s)} (${m === 'bnc' ? LINK[+s[2] - 1] === 'bnc' ? 'par le Module BNC' : 'par une sonde' : MODS[m].title}) — ${engine.bench.scopeSrc[s] === 'gbf' ? 'relié au GBF' : p === null ? 'non branché : clique puis choisis une broche' : 'relié à ' + pinName(p) + ' · clic pour débrancher'}`; };
  return <group position={[x, y, 0]} rotation-x={V}>
    <mesh material={M.steel} position-y={0.25} castShadow><cylinderGeometry args={[0.3, 0.32, 0.5, 28]} /></mesh><mesh material={M.steel} position-y={0.36} rotation-z={V}><cylinderGeometry args={[0.05, 0.05, 0.8, 12]} /></mesh>
    <mesh material={M.dark} position-y={0.505} rotation-x={-V}><circleGeometry args={[0.22, 24]} /></mesh><mesh material={M.gold} position-y={0.5}><cylinderGeometry args={[0.05, 0.05, 0.06, 12]} /></mesh>
    {(hov || from || glow) && <mesh position-y={0.53} rotation-x={-V}><ringGeometry args={[0.36, 0.48, 28]} /><meshBasicMaterial color={from ? '#ffb020' : glow && !hov ? '#7fe0d0' : '#2fd4bd'} transparent opacity={0.9} side={THREE.DoubleSide} /></mesh>}
    <mesh material={M.hit} position-y={0.35} onPointerOver={e => { e.stopPropagation(); document.body.style.cursor = 'pointer'; if (!finger()) useStore.setState({ hover: { id, text: text(), x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); }} onPointerOut={() => { document.body.style.cursor = ''; if (useStore.getState().hover?.id === id) useStore.setState({ hover: null }); }}
      onPointerDown={e => { if (!finger()) e.stopPropagation(); }} onClick={e => { e.stopPropagation(); if (!tapped(e)) return; const far = m === 'bnc' && LINK[+s[2] - 1] === 'bnc' && useStore.getState().pending?.type === 'pic'; pick(targets.mod(m, s)); if (far) useStore.getState().say(`Le fil va sur CHANNEL ${s[2]} du Module BNC, puis le câble BNC va à Ch ${s[2]}.`); }}><cylinderGeometry args={[0.8, 0.8, 0.8, 16]} /></mesh>
  </group>;
}
export default function Instrument({ m, slot }) {
  const F = FACE[m], root = useRef(), hots = useRef([]), down = useRef(null), last = useRef({ t: 0, k: null, b: null, hb: [], hs: [] }), controls = useThree(s => s.controls);
  // façade et écran ont chacun leur texture : à chaque acquisition, seul l'écran est renvoyé à la carte graphique
  const { body, lcd } = useMemo(() => { const tex = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w * PX[m]); c.height = Math.round(h * PX[m]); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, t, mat: new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }) }; }; return { body: tex(F.fw, F.fh), lcd: m === 'bnc' ? tex(SCREEN[2], SCREEN[3]) : null }; }, [F, m]);
  useEffect(() => () => { for (const q of [body, lcd]) { q?.t.dispose(); q?.mat.dispose(); } }, [body, lcd]);
  useFrame(({ invalidate }) => {
    const n = performance.now(), st = useStore.getState(), L = last.current; if (st.zoom) return; const k = m === 'bnc' ? [st.scope.acq?.id, st.sv, down.current].join() : [JSON.stringify(st.gbf), JSON.stringify(st.gui), down.current].join(); if (k === L.k) return; if (n - L.t < (SMALL ? 160 : 80)) { if (st.state !== 'run') invalidate(); return; } L.t = n; L.k = k;
    if (!lcd) { hots.current = render(body.c, m, st, down.current); body.t.needsUpdate = true; return; }
    const b = bodyKey(st) + down.current; if (b !== L.b) { L.b = b; L.hb = render(body.c, m, st, down.current, null, 'body'); body.t.needsUpdate = true; }
    L.hs = render(lcd.c, m, st, down.current, [SCREEN[0], SCREEN[1], PX[m]], 'screen'); lcd.t.needsUpdate = true; hots.current = [...L.hb, ...L.hs];
  });
  const mm = e => { const q = root.current.worldToLocal(e.point.clone()); return [q.x / KF + F.fw / 2, F.fh / 2 - q.y / KF]; };
  const start = (e, tap) => { const [x, y] = mm(e); if (!tap && controls) { controls.enabled = false; const f = () => { controls.enabled = true; removeEventListener('pointerup', f); removeEventListener('pointercancel', f); }; addEventListener('pointerup', f); addEventListener('pointercancel', f); } press(m, hots.current, x, y, e.nativeEvent, { tap, get: useStore.getState, onPress: id => { down.current = id; } }); };
  const at = e => hit(hots.current, ...mm(e)), live = h => h && h.k !== 'lcd';
  return <group ref={root} position={[slot.x, slot.y, slot.z]} rotation-x={-slot.lean}>
    <RoundedBox args={[F.w, F.h, F.d]} radius={0.35} smoothness={4} position-z={-F.d / 2 - 0.01} material={M[m]} castShadow receiveShadow />
    {[-1, 1].map(k => <mesh key={k} material={M.foot} position={[k * F.w * 0.36, -F.h / 2 - 0.1, -1.2]}><boxGeometry args={[2, 0.4, 1.4]} /></mesh>)}
    {lcd && <mesh material={lcd.mat} raycast={() => null} renderOrder={1} position={[(SCREEN[0] + SCREEN[2] / 2 - F.fw / 2) * KF, (F.fh / 2 - SCREEN[1] - SCREEN[3] / 2) * KF, 0.035]}><planeGeometry args={[SCREEN[2] * KF, SCREEN[3] * KF]} /></mesh>}
    <mesh material={body.mat} position-z={0.02}
      onPointerDown={e => { if (finger() || !live(at(e))) return; e.stopPropagation(); start(e); }}
      onPointerMove={e => { e.stopPropagation(); if (finger()) return; const h = at(e); document.body.style.cursor = !h ? 'zoom-in' : h.k === 'knob' ? 'grab' : h.k === 'lcd' ? 'zoom-in' : 'pointer'; const cur = useStore.getState().hover; if (h?.tip) { if (cur?.id !== m + h.id) useStore.setState({ hover: { id: m + h.id, text: h.tip, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); } else if (cur?.id?.startsWith(m)) useStore.setState({ hover: null }); }}
      onPointerOut={() => { document.body.style.cursor = ''; if (useStore.getState().hover?.id?.startsWith(m)) useStore.setState({ hover: null }); }}
      onWheel={e => { const h = at(e); if (h?.k !== 'knob' && h?.k !== 'scr') return; e.stopPropagation(); if (controls) { controls.enabled = false; setTimeout(() => { controls.enabled = true; }, 60); } if (h.k === 'scr') FACES[m].scroll(useStore.getState(), h.id, -e.deltaY * 0.12); else FACES[m].turn(useStore.getState(), h.id, -Math.sign(e.deltaY)); }}
      onClick={e => { e.stopPropagation(); if (!tapped(e)) return; const h = at(e); if (live(h)) { if (finger()) start(e, true); return; } useStore.setState({ zoom: m, inst: m, tab: 'instr' }); }}><planeGeometry args={[F.w, F.h]} /></mesh>
    {Object.entries(MODS[m].pins).map(([s, [px, py]]) => <Bnc key={s} m={m} s={s} x={(px - F.fw / 2) * KF} y={(F.fh / 2 - py) * KF} />)}
  </group>;
}
