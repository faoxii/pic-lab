import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useStore, engine, pinName } from '../state.js';
import { CH, COL } from '../scope.js';
import { tapped } from '../device.js';
import { MODS, FACE, LINK, TOP, facePin, toWorld, placements, WIRE_COLORS, RIBBON_COLORS, SIG_LABEL } from '../layout.js';
import { modPinWorld, picPinWorld, modConnWorld, picConnWorld } from '../interact.js';

export const pointer = new THREE.Vector3(0, 0, 0);

const OUT = new THREE.Vector3(0, 0.35, 1.5); // un câble sort d'une prise BNC vers l'avant
function curveBetween(a, b, lift = 1.2, bnc) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const dist = A.distanceTo(B);
  const up = new THREE.Vector3(0, lift, 0);
  const mid = A.clone().lerp(B, 0.5).add(new THREE.Vector3(0, 1.4 + dist * 0.12, 0));
  return new THREE.CatmullRomCurve3([A, A.clone().add(bnc === 'a' || bnc === 'ab' ? OUT : up), mid, B.clone().add(bnc === 'b' || bnc === 'ab' ? OUT : up), B], false, 'centripetal');
}
const plugGeo = new THREE.BoxGeometry(0.34, 0.75, 0.34);
const plugM = new THREE.MeshStandardMaterial({ color: '#b9bcbe', metalness: 0.8, roughness: 0.3 });
const plugMat = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.5 });

function Wire({ a, b, color, onRemove, label, bnc = '' }) {
  const da = bnc.includes('a') ? 0 : 0.35, db = bnc.includes('b') ? 0 : 0.35;
  const geo = useMemo(() => new THREE.TubeGeometry(curveBetween([a[0], a[1] + da, a[2]], [b[0], b[1] + db, b[2]], 1.2, bnc), 64, bnc ? 0.11 : 0.075, 8, false), [a, b, da, db, bnc]);
  const [hov, setHov] = [useStore(s => s.hover && s.hover.id === 'w:' + label), null];
  return (
    <group>
      <mesh geometry={geo} castShadow
        onPointerOver={e => { e.stopPropagation(); document.body.style.cursor = 'pointer'; useStore.setState({ hover: { id: 'w:' + label, text: `${label} · clic pour retirer le fil`, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); }}
        onPointerOut={() => { document.body.style.cursor = ''; if (useStore.getState().hover?.id === 'w:' + label) useStore.setState({ hover: null }); }}
        onClick={e => { e.stopPropagation(); if (!tapped(e)) return; useStore.setState({ hover: null }); onRemove(); }}>
        <meshStandardMaterial color={color} roughness={0.45} emissive={hov ? color : '#000'} emissiveIntensity={hov ? 0.5 : 0} />
      </mesh>
      {[[a, da], [b, db]].map(([q, d], i) => d ? <mesh key={i} geometry={plugGeo} material={plugMat} position={[q[0], q[1] + 0.2, q[2]]} /> : <mesh key={i} material={plugM} position={[q[0], q[1] - 0.05, q[2] + 0.05]} rotation-x={1.2} castShadow><cylinderGeometry args={[0.34, 0.34, 1, 24]} /></mesh>)}
    </group>
  );
}

const black = new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.45 }), orange = new THREE.MeshStandardMaterial({ color: '#e8501e', roughness: 0.5 }), steel = new THREE.MeshStandardMaterial({ color: '#b9bcbe', metalness: 0.8, roughness: 0.3 });
const UP = new THREE.Vector3(0, 1, 0), tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : new THREE.Vector3(...p)), false, 'centripetal'), 56, r, 8, false);
const over = (id, text) => ({ onPointerOver: e => { e.stopPropagation(); document.body.style.cursor = 'pointer'; useStore.setState({ hover: { id, text, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); }, onPointerOut: () => { document.body.style.cursor = ''; if (useStore.getState().hover?.id === id) useStore.setState({ hover: null }); } });
const End = ({ p }) => <mesh material={plugM} position={[p[0], p[1] - 0.05, p[2] + 0.05]} rotation-x={1.2} castShadow><cylinderGeometry args={[0.34, 0.34, 1, 24]} /></mesh>;
// câble BNC du module à l'oscilloscope
function Coax({ i, a, b }) {
  const k = [...a, ...b].join(), geo = useMemo(() => tube([[a[0], a[1] + 0.9, a[2]], [a[0], a[1] + 2.8, a[2]], [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 2.2, (a[2] + b[2]) / 2 + 1], [b[0], b[1] + 0.35, b[2] + 1.5], b], 0.12), [k]); // eslint-disable-line
  return <group><mesh geometry={geo} material={black} castShadow {...over('cx' + i, `Câble BNC : CHANNEL ${i + 1} → Ch ${i + 1} (×1)`)} /><mesh material={plugM} position={[a[0], a[1] + 0.35, a[2]]}><cylinderGeometry args={[0.4, 0.4, 0.8, 24]} /></mesh><mesh material={black} position={[a[0], a[1] + 1.2, a[2]]}><cylinderGeometry args={[0.16, 0.3, 1.1, 16]} /></mesh><End p={b} /></group>;
}
// sonde posée sur une broche : pointe, curseur ×1 / ×10, pince de masse
function Probe({ i, pin, a, b, lean, onRemove }) {
  const sw = useStore(s => (s.sv, s.scope.sw[i])), dir = useMemo(() => new THREE.Vector3(lean, 1, -0.22).normalize(), [lean]), q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(UP, dir), [dir]), A = [a[0], a[1] - 0.2, a[2]], gz = a[2] < 0 ? -3.2 : 3.2, k = [...a, ...b, lean].join();
  const { cable, gnd } = useMemo(() => { const at = d => new THREE.Vector3(...A).addScaledVector(dir, d), t = at(4.4), g = at(1.75); return { cable: tube([t, at(5.6), [(t.x + b[0]) / 2, Math.max(t.y, b[1]) + 1.2, (t.z + b[2]) / 2 + 1], [b[0], b[1] + 0.35, b[2] + 1.5], b], 0.09), gnd: tube([g, [g.x - 1.1, g.y + 0.5, g.z + 0.9], [-8.4 - i * 0.3, 2, gz + 0.5], [-7.7, TOP + 1.25, gz]], 0.05) }; }, [k]); // eslint-disable-line
  const name = `Sonde C${i + 1} sur ${pinName(pin)}`, ev = { ...over('pb' + i, `${name} · clic pour la retirer`), onClick: e => { e.stopPropagation(); if (tapped(e)) { useStore.setState({ hover: null }); onRemove(); } } };
  return <group>
    <mesh geometry={cable} material={black} castShadow {...ev} /><mesh geometry={gnd} material={black} raycast={() => null} /><End p={b} />
    <mesh material={steel} position={[-7.7 + i * 0.04, TOP + 0.95, gz]} rotation-z={0.15}><boxGeometry args={[0.2, 0.8, 0.28]} /></mesh>
    <group position={A} quaternion={q}><group {...ev}>
      <mesh material={black} position-y={0.5}><cylinderGeometry args={[0.15, 0.06, 1, 14]} /></mesh><mesh material={black} position-y={1.35} castShadow><cylinderGeometry args={[0.22, 0.17, 0.75, 18]} /></mesh><mesh material={black} position-y={1.75}><cylinderGeometry args={[0.42, 0.42, 0.13, 26]} /></mesh>
      <mesh material={black} position-y={2.7} castShadow><cylinderGeometry args={[0.24, 0.27, 1.8, 20]} /></mesh><mesh position-y={3.5}><cylinderGeometry args={[0.265, 0.265, 0.16, 20]} /><meshStandardMaterial color={COL[i]} /></mesh><mesh material={black} position-y={4}><cylinderGeometry args={[0.1, 0.22, 0.85, 16]} /></mesh></group>
      <mesh material={orange} position={[0, sw === 1 ? 2.2 : 2.65, 0.26]} {...over('ps' + i, `Curseur de la sonde C${i + 1} : ×${sw} · clic pour passer en ×${sw === 1 ? 10 : 1}`)} onClick={e => { e.stopPropagation(); if (tapped(e)) { useStore.setState({ hover: null }); useStore.getState().setSwitch(i); } }}><boxGeometry args={[0.24, 0.6, 0.16]} /></mesh>
    </group>
  </group>;
}

function Ribbon({ a, b, axA, axB, onRemove, label }) {
  const geos = useMemo(() => RIBBON_COLORS.map((_, i) => {
    const o = (i - 3.5) * 0.15;
    const A = [a[0] + axA[0] * o, a[1] + 0.3, a[2] + axA[2] * o], B = [b[0] + axB[0] * o, b[1] + 0.3, b[2] + axB[2] * o];
    return new THREE.TubeGeometry(curveBetween(A, B, 0.9), 64, 0.075, 6, false);
  }), [a, b, axA, axB]);
  const hov = useStore(s => s.hover && s.hover.id === 'r:' + label);
  const ev = {
    onPointerOver: e => { e.stopPropagation(); document.body.style.cursor = 'pointer'; useStore.setState({ hover: { id: 'r:' + label, text: `Nappe ${label} · clic pour la retirer`, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); },
    onPointerOut: () => { document.body.style.cursor = ''; if (useStore.getState().hover?.id === 'r:' + label) useStore.setState({ hover: null }); },
    onClick: e => { e.stopPropagation(); if (!tapped(e)) return; useStore.setState({ hover: null }); onRemove(); },
  };
  const idc = (p, ax) => <mesh position={[p[0], p[1] + 0.2, p[2]]} rotation-y={Math.atan2(-ax[2], ax[0])}><boxGeometry args={[1.5, 0.45, 0.75]} /><meshStandardMaterial color="#6b6e72" /></mesh>;
  return (
    <group>
      {geos.map((g, i) => <mesh key={i} geometry={g} {...ev}><meshStandardMaterial color={RIBBON_COLORS[i]} roughness={0.5} emissive={hov ? '#ffffff' : '#000'} emissiveIntensity={hov ? 0.15 : 0} /></mesh>)}
      {idc(a, axA)}{idc(b, axB)}
    </group>
  );
}

function PendingWire() {
  const pending = useStore(s => s.pending);
  const mesh = useRef();
  useFrame(() => {
    if (!pending || !mesh.current) return;
    const a = pending.pos, b = [pointer.x, Math.max(1.2, pointer.y + 0.8), pointer.z];
    const g = new THREE.TubeGeometry(curveBetween([a[0], a[1] + 0.35, a[2]], b, 0.8), 40, pending.type.includes('conn') ? 0.3 : 0.075, 8, false);
    mesh.current.geometry.dispose(); mesh.current.geometry = g;
  });
  if (!pending) return null;
  return <mesh ref={mesh} raycast={() => null}><tubeGeometry /><meshStandardMaterial color="#ffb020" transparent opacity={0.85} emissive="#ffb020" emissiveIntensity={0.3} /></mesh>;
}

export function Wires() {
  const active = useStore(s => s.active);
  const wiring = useStore(s => s.wiring);
  const ribbons = useStore(s => s.ribbons);
  useStore(s => s.wv); const disconnect = useStore(s => s.disconnect), disconnectRibbon = useStore(s => s.disconnectRibbon);
  const pl = placements(active);
  const items = [];
  let ci = 0;
  if (active.includes('bnc') && wiring.bnc) {
    const pr = CH.map((c, i) => [i, wiring.bnc[c]]).filter(([i, p]) => LINK[i] === 'probe' && p !== null && p !== undefined).map(([i, p]) => ({ i, p, a: picPinWorld(p) })).sort((u, v) => u.a[0] - v.a[0]);
    pr.forEach((q, r) => items.push(<Probe key={'pb' + q.i} i={q.i} pin={q.p} a={q.a} b={facePin(pl.bnc, 'bnc', CH[q.i])} lean={(r - (pr.length - 1) / 2) * 0.55} onRemove={() => disconnect('bnc', CH[q.i])} />));
    CH.forEach((c, i) => { const p = wiring.bnc[c]; if (LINK[i] !== 'bnc' || p === null || p === undefined) return; const [x, z] = toWorld(pl.bncm, MODS.bncm.jacks[c]); items.push(<Coax key={'cx' + i} i={i} a={[x, TOP + 0.5, z]} b={facePin(pl.bnc, 'bnc', c)} />); });
  }
  for (const m of active) {
    if (!wiring[m]) continue;
    const covered = new Set();
    for (const [g, r] of Object.entries(MODS[m].ribbons)) {
      const port = ribbons[m + '.' + g]; if (port === undefined) continue;
      r.sigs.forEach(s => covered.add(s));
      const sl = pl[m]; const an = sl.r + (r.r || 0), axA = [Math.cos(an), 0, -Math.sin(an)];
      items.push(<Ribbon key={'r' + m + g} a={modConnWorld(m, g, active)} b={picConnWorld(port)} axA={axA} axB={[1, 0, 0]} label={`${r.label} → PORT${'ABCDE'[port]}`} onRemove={() => disconnectRibbon(m, g)} />);
    }
    for (const s of Object.keys(MODS[m].pins)) {
      const p = wiring[m][s]; if (p === null || p === undefined || covered.has(s) || m === 'bnc' && LINK[+s[2] - 1] === 'probe') { ci++; continue; }
      items.push(<Wire key={'w' + m + s + p} a={modPinWorld(m, s, active)} b={picPinWorld(p)} bnc={m === 'gbf' ? 'a' : ''} color={m === 'bnc' ? COL[+s[2] - 1] : m === 'gbf' ? '#33363a' : WIRE_COLORS[(ci++) % WIRE_COLORS.length]} label={`${SIG_LABEL(s)} → ${pinName(p)}`} onRemove={() => disconnect(m, s)} />);
    }
  }
  if (active.includes('gbf') && active.includes('bnc')) for (const ch of CH) if (engine.bench.scopeSrc[ch] === 'gbf')
    items.push(<Wire key={'gd' + ch} a={modPinWorld('gbf', 'out', active)} b={facePin(pl.bnc, 'bnc', ch)} bnc="ab" color="#33363a" label={`GBF → Ch ${ch[2]}`} onRemove={() => useStore.getState().disconnectDirect(ch)} />);
  return <group>{items}<PendingWire /></group>;
}
