import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, RoundedBox, Edges } from '@react-three/drei';
import { useStore, engine, pinName } from '../state.js';
import { PIC, PIC_PORTS, MODS, FACE, LINK, P, TOP, SIG_LABEL } from '../layout.js';
import Instrument from './Instrument.jsx';
import { picTexture, modTexture, makeLcd, labelTexture } from '../textures.js';
import I2CModule from './I2CModule.jsx';
import { Pcb, HeaderPin, Headers, Many, legMat, RibbonConn, Box, INK } from './parts.jsx';
import { pick, targets } from '../interact.js';
import PICM from '../engine/machine.js';
const { PORTS, PMASK, KEY_LAYOUTS } = PICM;

function pinStateText(p) {
  const sim = engine.sim; if (!sim) return 'simulation arrêtée';
  const pic = sim.pic, P_ = p >> 3, b = p & 7;
  if (pic.tris[P_] >> b & 1) { if (pic.isAnalog(p)) return 'entrée analogique'; const v = engine.bench.extLevel(p, pic); return `entrée, lue ${v === null ? '0 (rien de branché)' : v}`; }
  return `sortie à ${pic.lat[P_] >> b & 1}`;
}
// ---------------- Carte processeur ----------------
const picLeg = new THREE.BoxGeometry(0.12, 0.24, 0.22);
export function PicBoard() {
  const tex = useMemo(() => picTexture(), []);
  const wv = useStore(s => s.wv);
  const pending = useStore(s => s.pending);
  const leds = useRef({});
  const powerLed = useRef();
  const chipTex = useMemo(() => labelTexture('PIC18F452-I/P', { bg: '#151515', fg: '#cfcfcf', size: 34 }), []);
  const kitTex = useMemo(() => labelTexture('MPLAB PICkit 4', { bg: '#c9ccd0', fg: '#c0262e', size: 34 }), []);
  const pins = []; PORTS.forEach((P_, i) => { for (let b = 0; b < 8; b++) if (PMASK[i] >> b & 1) pins.push(i * 8 + b); });
  const wantPin = pending && pending.type === 'mod';
  const wantConn = pending && pending.type === 'mconn';
  useFrame(() => {
    const sim = engine.sim, pic = sim && sim.pic, B = engine.bench;
    for (const p of pins) {
      const m = leds.current[p]; if (!m) continue;
      let c = '#2a1410', e = 0, ec = '#000';
      if (pic) {
        const P_ = p >> 3, b = p & 7;
        if (pic.tris[P_] >> b & 1) { if (pic.isAnalog(p)) { c = '#5a4410'; } else { const v = B.extLevel(p, pic); const lv = v === null ? ((P_ === 1 && !(pic.reg.INTCON2 & 0x80)) ? 1 : 0) : v; if (lv) { c = '#4b8cff'; e = 1.2; ec = '#4b8cff'; } else c = '#14243c'; } }
        else if (pic.lat[P_] >> b & 1) { c = '#ff4a2a'; e = 1.6; ec = '#ff3a1a'; } else c = '#4a1612';
      }
      m.color.set(c); m.emissive.set(ec); m.emissiveIntensity = e;
    }
    if (powerLed.current) powerLed.current.emissiveIntensity = 2.2;
  });
  const sel0 = () => useStore.setState({ selected: { title: 'Module Processor PIC 18F452', desc: 'Microcontrôleur PIC18F452 (40 broches, 8 bits). Quartz HS, régulateur 5 V, connecteur PICkit pour la programmation. Les ports A à E sont accessibles par des barrettes (fils) et des connecteurs blancs (nappes 8 fils). Chaque broche a une LED : rouge = sortie à 1, bleu = entrée lue à 1, orange foncé = analogique.' }, tab: 'apercu' });
  return (
    <group>
      <Pcb w={PIC.w} d={PIC.d} texture={tex} />
      {/* barrettes + LED d'état */}
      <Headers at={pins.map(p => { const h = PIC_PORTS[PORTS[p >> 3]]; return [h.x0 + (p & 7) * P, h.z]; })} />
      {pins.map(p => {
        const P_ = PORTS[p >> 3], b = p & 7, h = PIC_PORTS[P_], x = h.x0 + b * P, z = h.z;
        const ledZ = z + (z < 0 ? 1.05 : -1.05);
        return (
          <group key={p}>
            <HeaderPin x={x} z={z} id={`pic:${p}`} glow={wantPin} hint={() => `${pinName(p)} — ${pinStateText(p)}${(engine.bench.byPin[p] || []).length ? ' · reliée à ' + engine.bench.byPin[p].map(([m, s]) => SIG_LABEL(s)).join(', ') : ''}`} onPick={() => pick(targets.pic(p))} />
            <mesh position={[x, TOP + 0.06, ledZ]}>
              <cylinderGeometry args={[0.15, 0.15, 0.12, 12]} />
              <meshStandardMaterial ref={el => leds.current[p] = el} color="#2a1410" />
            </mesh>
          </group>
        );
      })}
      {[-3.2, 3.2].map(z => <mesh key={z} material={jackM} position={[-7.7, TOP + 0.3, z]}><cylinderGeometry args={[0.09, 0.09, 0.6, 10]} /></mesh>)}
      {/* connecteurs nappe */}
      {PORTS.map((P_, i) => {
        const c = PIC_PORTS[P_].conn; let n = 0; for (let b = 0; b < 8; b++) if (PMASK[i] >> b & 1) n++;
        return <RibbonConn key={P_} x={c.x} z={c.z} n={n} id={`pconn:${i}`} glow={wantConn && n === 8} hint={() => `Connecteur nappe PORT${P_}${n < 8 ? ` (${n} broches)` : ''}`} onPick={() => pick(targets.pconn(i))} />;
      })}
      {/* puce DIP40 */}
      <group position={[-1.6, TOP, -0.2]}>
        <Box args={[5.8, 0.5, 1.7]} position={[0, 0.3, 0]} color="#161616" />
        <mesh position={[0, 0.56, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[3.6, 3.6 / chipTex.aspect]} /><meshBasicMaterial map={chipTex.texture} /></mesh>
        <mesh position={[-2.6, 0.56, 0]} rotation-x={-Math.PI / 2}><circleGeometry args={[0.18, 16]} /><meshBasicMaterial color="#333" /></mesh>
        <Many at={Array.from({ length: 40 }, (_, i) => [-2.7 + (i % 20) * 0.284, 0.12, i < 20 ? 0.92 : -0.92])} geometry={picLeg} material={legMat} />
      </group>
      {/* quartz, condensateurs, régulateur, LED, borniers */}
      <RoundedBox args={[1.2, 0.45, 0.5]} radius={0.2} position={[-6.4, TOP + 0.25, -1.0]}><meshStandardMaterial color="#d9dde0" metalness={0.85} roughness={0.25} /></RoundedBox>
      {[[-7.6, -1.0], [-5.2, -1.0]].map(([x, z], i) => <mesh key={i} position={[x, TOP + 0.2, z]}><sphereGeometry args={[0.2, 12, 8]} /><meshStandardMaterial color="#e2a63b" /></mesh>)}
      <Box args={[1, 0.25, 0.4]} position={[-1.6, TOP + 0.13, 1.4]} color="#2f6fd0" />
      <group position={[6.2, TOP, 0.9]}>
        <Box args={[1.1, 0.9, 0.5]} position={[0, 0.45, 0]} color="#1a1a1a" />
        <Box args={[1.1, 0.9, 0.1]} position={[0, 0.55, -0.3]} color="#c9ccd0" metal={0.8} rough={0.3} />
      </group>
      <mesh position={[7.6, TOP + 0.3, -0.6]}><sphereGeometry args={[0.25, 16, 12]} /><meshStandardMaterial ref={powerLed} color="#3b7bff" emissive="#3b7bff" emissiveIntensity={2} /></mesh>
      <Box args={[0.9, 0.35, 0.5]} position={[5.6, TOP + 0.2, -0.7]} color="#d8d8d8" />
      <Box args={[1.4, 0.8, 1.1]} position={[7.8, TOP + 0.4, 3.0]} color="#4fbf8a" />
      <Box args={[1.4, 0.8, 1.1]} position={[7.8, TOP + 0.4, 4.4]} color="#ef8a2c" />
      {/* PICkit */}
      <group position={[11.8, 0, -3.0]}>
        <Box args={[2.4, 0.9, 4.6]} position={[0, 0.45, 0]} color="#c9ccd0" metal={0.6} rough={0.35} />
        <mesh position={[0, 0.91, 0.3]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}><planeGeometry args={[3.6, 3.6 / kitTex.aspect]} /><meshBasicMaterial map={kitTex.texture} /></mesh>
        <Box args={[1.6, 0.3, 0.6]} position={[-1.5, TOP + 0.1, 0]} color="#151515" />
      </group>
    </group>
  );
}

// ---------------- Modules ----------------
const SEG_RECTS = [ // [x, z, w, d] dans un afficheur 1.8 × 2.9 (a b c d e f g dp)
  [0, -1.2, 1.0, 0.2], [0.6, -0.6, 0.2, 1.0], [0.6, 0.6, 0.2, 1.0], [0, 1.2, 1.0, 0.2], [-0.6, 0.6, 0.2, 1.0], [-0.6, -0.6, 0.2, 1.0], [0, 0, 1.0, 0.2], [0.85, 1.25, 0.22, 0.22],
];
function Seg7Visual() {
  const mats = useRef([]);
  const last = useRef({ C: -1, b: null });
  useFrame(() => {
    const sim = engine.sim; let b = last.current.b;
    if (sim && sim.pic.S.C !== last.current.C) { b = engine.bench.segFrame(sim.pic.S.C); last.current = { C: sim.pic.S.C, b }; }
    for (let d = 0; d < 4; d++) for (let k = 0; k < 8; k++) {
      const m = mats.current[d * 8 + k]; if (!m) continue;
      // luminosité proportionnelle au temps allumé (100 % = allumé en continu, 25 % = multiplexage 4 afficheurs normal)
      const duty = sim && b ? b[d][k] : 0; const vis = Math.min(1, duty * 4);
      m.emissiveIntensity = vis < 0.004 ? 0 : 0.08 + 2.7 * Math.pow(vis, 0.9);
      m.color.set(vis < 0.004 ? '#3a0f0a' : vis < 0.35 ? '#8a2014' : '#ff3a22');
    }
  });
  return (
    <group>
      {[0, 1, 2, 3].map(d => (
        <group key={d} position={[-3.3 + d * 2.2, TOP, 1.3]}>
          <Box args={[2.05, 0.7, 3.4]} position={[0, 0.35, 0]} color="#1b1b1b" />
          {SEG_RECTS.map(([x, z, w, dd], k) => (
            <mesh key={k} position={[x, 0.71, z]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[w, dd]} />
              <meshStandardMaterial ref={el => mats.current[d * 8 + k] = el} color="#3a0f0a" emissive="#ff2a12" emissiveIntensity={0} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
      {[0, 1, 2, 3].map(i => (
        <mesh key={'t' + i} position={[2.0 + i * 0.9, TOP + 0.3, -1.3]}><cylinderGeometry args={[0.32, 0.32, 0.6, 16]} /><meshStandardMaterial color="#cfd3d6" metalness={0.85} roughness={0.25} /></mesh>
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={'r' + i} position={[-5.0 + i * 0.6, TOP + 0.14, -1.3]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.1, 0.1, 0.7, 8]} /><meshStandardMaterial color="#d9c49a" /></mesh>
      ))}
    </group>
  );
}
// Petites pièces communes aux cartes : borniers 5 V orange et picots GND
const Power = ({ x, z }) => <group position={[x, TOP, z]}><Box args={[1.5, 0.75, 0.9]} position={[0, 0.38, 0]} color="#e8791e" />{[-0.35, 0.35].map(d => <mesh key={d} material={jackM} position={[d, 0.77, 0]}><cylinderGeometry args={[0.19, 0.19, 0.04, 16]} /></mesh>)}</group>;
const Gnd = ({ x, z }) => <mesh material={jackM} position={[x, TOP + 0.2, z]}><boxGeometry args={[0.16, 0.4, 0.26]} /></mesh>;
const Screws = ({ at, y }) => at.map(([x, z]) => <mesh key={x + ',' + z} material={jackM} position={[x, y, z]}><cylinderGeometry args={[0.2, 0.2, 0.12, 16]} /></mesh>);
const solder = new THREE.SphereGeometry(0.13, 10, 6);
function LcdVisual() { // d'après la photo du TP : écran bleu, nappe à gauche, potentiomètre de contraste
  const lcd = useMemo(() => makeLcd(), []);
  useFrame(() => { lcd.draw(engine.bench.lcd, !!engine.sim); });
  return (
    <group>
      <group position={[1.1, TOP, -0.3]}>
        <Box args={[10.4, 0.14, 4.7]} position={[0, 0.42, 0]} color="#1f7f49" /><Box args={[9.2, 0.42, 3.1]} position={[0, 0.7, 0.1]} color="#0d0e10" />
        <mesh position={[0, 0.92, 0.1]} rotation-x={-Math.PI / 2}><planeGeometry args={[8.2, 8.2 * lcd.texture.image.height / lcd.texture.image.width]} /><meshBasicMaterial map={lcd.texture} toneMapped={false} /></mesh>
        <Screws y={0.53} at={[[-4.9, -2.05], [4.9, -2.05], [-4.9, 2.05], [4.9, 2.05]]} />
        <Many at={Array.from({ length: 16 }, (_, i) => [-4.3 + i * 0.37, 0.52, -2.05])} geometry={solder} material={jackM} />
      </group>
      <Box args={[0.8, 0.45, 0.8]} position={[-4.95, TOP + 0.22, 0.95]} color="#1f5fc4" /><mesh position={[-4.95, TOP + 0.75, 0.95]}><cylinderGeometry args={[0.16, 0.16, 0.6, 14]} /><meshStandardMaterial color="#e9ebec" /></mesh>
      <Power x={-3.6} z={-5.3} /><Power x={5.1} z={-5.2} /><Gnd x={-3.9} z={2.75} /><Gnd x={3.4} z={3.2} />
    </group>
  );
}
function useHold() {
  const controls = useThree(s => s.controls);
  return (on) => { if (controls) controls.enabled = !on; };
}
const keyTexCache = {}, KX = 1.35, KZ = -1.9; // centre de la platine sur la carte
function KeypadVisual() {
  const layout = KEY_LAYOUTS.std;
  const refs = useRef({});
  const hold = useHold();
  useFrame(() => { for (const k in refs.current) { const m = refs.current[k]; if (m) m.position.y = TOP + (engine.bench.keys.has(k) ? 0.32 : 0.48); } });
  return (
    <group>
      {/* platine : cadre noir, plaque claire dessous, 4 vis, réseaux de 10 kΩ, petit circuit soudé */}
      <Box args={[7.5, 0.1, 7.1]} position={[KX, TOP + 0.07, KZ]} color="#9aa09f" edges={false} /><Box args={[7.1, 0.22, 6.7]} position={[KX, TOP + 0.2, KZ]} color="#1b1c1e" />
      <Screws y={TOP + 0.33} at={[-1, 1].flatMap(a => [-1, 1].map(b => [KX + a * 3.3, KZ + b * 3.1]))} />
      <Box args={[0.2, 0.42, 1.7]} position={[-2.85, TOP + 0.21, -2.1]} color="#e0a02c" edges={false} /><Box args={[1.7, 0.42, 0.2]} position={[0.7, TOP + 0.21, 3]} color="#e0a02c" edges={false} />
      <Box args={[4.2, 0.08, 0.75]} position={[1.75, TOP + 0.05, 2.15]} color="#a89a72" edges={false} /><Many at={Array.from({ length: 8 }, (_, i) => [0.35 + i * 0.4, TOP + 0.12, 2.15])} geometry={solder} material={jackM} />
      <Power x={-3.1} z={-6.35} /><Power x={2.6} z={-6.35} /><Gnd x={-3.9} z={-3.75} /><Gnd x={-3.9} z={-0.4} /><Gnd x={-1.1} z={4.2} /><Gnd x={2.9} z={4.3} />
      {layout.flatMap((rowK, r) => rowK.map((lab, c) => {
        const k = r + ',' + c; const tx = keyTexCache[lab] || (keyTexCache[lab] = labelTexture(lab, { bg: '#f3f2ee', fg: '#141414', size: 60 }));
        const down = e => { e.stopPropagation(); engine.bench.keys.add(k); hold(true); e.target.setPointerCapture?.(e.pointerId); engine.sim?.pic.inputsChanged(); };
        const up = e => { engine.bench.keys.delete(k); hold(false); engine.sim?.pic.inputsChanged(); };
        return (
          <group key={k} ref={el => refs.current[k] = el} position={[KX + (c - 1.5) * 1.6, TOP + 0.48, KZ + (r - 1.5) * 1.5]}>
            <RoundedBox args={[1.12, 0.4, 1.05]} radius={0.1} onPointerDown={down} onPointerUp={up} onPointerLeave={up}
              onPointerOver={() => document.body.style.cursor = 'pointer'} onPointerOut={() => document.body.style.cursor = ''}>
              <meshStandardMaterial color="#f3f2ee" roughness={0.45} />
            </RoundedBox>
            <mesh position={[0, 0.205, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.72 * tx.aspect, 0.72]} /><meshBasicMaterial map={tx.texture} transparent /></mesh>
          </group>
        );
      }))}
    </group>
  );
}
function ButtonsVisual() {
  const caps = useRef([]); const hold = useHold();
  useFrame(() => caps.current.forEach((m, i) => { if (m) m.position.y = TOP + (engine.bench.bp[i] ? 0.55 : 0.75); }));
  return (
    <group>
      {[0, 1, 2, 3].map(i => {
        const down = e => { e.stopPropagation(); engine.bench.bp[i] = 1; hold(true); e.target.setPointerCapture?.(e.pointerId); engine.sim?.pic.inputsChanged(); };
        const up = () => { if (!engine.bench.bp[i]) return; engine.bench.bp[i] = 0; hold(false); engine.sim?.pic.inputsChanged(); };
        return (
          <group key={i} position={[-2.7 + i * 1.8, 0, 0.9]}>
            <Box args={[1.4, 0.45, 1.4]} position={[0, TOP + 0.22, 0]} color="#1c1c1c" />
            <mesh ref={el => caps.current[i] = el} position={[0, TOP + 0.75, 0]} onPointerDown={down} onPointerUp={up} onPointerLeave={up}
              onPointerOver={() => document.body.style.cursor = 'pointer'} onPointerOut={() => document.body.style.cursor = ''}>
              <cylinderGeometry args={[0.55, 0.6, 0.5, 24]} /><meshStandardMaterial color="#b9bcbf" metalness={0.5} roughness={0.35} />
              <Edges color={INK} threshold={30} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
function SwitchesVisual() {
  const levers = useRef([]);
  useFrame(({ invalidate }) => levers.current.forEach((m, i) => { if (m) { const t = engine.bench.sw[i] ? -0.5 : 0.5; if (Math.abs(t - m.rotation.x) > 0.002) invalidate(); m.rotation.x += (t - m.rotation.x) * 0.3; } }));
  return (
    <group>
      {[0, 1, 2, 3].map(i => (
        <group key={i} position={[-2.7 + i * 1.8, 0, 0.9]}>
          <Box args={[0.9, 0.6, 1.6]} position={[0, TOP + 0.3, 0]} color="#e04a28" />
          <group ref={el => levers.current[i] = el} position={[0, TOP + 0.6, 0]}>
            <mesh position={[0, 0.45, 0]} onClick={e => { e.stopPropagation(); engine.bench.sw[i] ^= 1; engine.sim?.pic.inputsChanged(); useStore.setState({ wv: useStore.getState().wv + 1 }); }}
              onPointerOver={() => document.body.style.cursor = 'pointer'} onPointerOut={() => document.body.style.cursor = ''}>
              <boxGeometry args={[0.5, 0.9, 0.5]} /><meshStandardMaterial color="#f4f4f4" /><Edges color={INK} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}
function PotsVisual() {
  const knobs = useRef([]); const hold = useHold(); const drag = useRef(null);
  useFrame(() => knobs.current.forEach((m, i) => { if (m) m.rotation.y = -(-135 + engine.bench.pot[i] / 5 * 270) * Math.PI / 180; }));
  return (
    <group>
      {[0, 1, 2, 3].map(i => (
        <group key={i} position={[-2.7 + i * 1.8, TOP, 0.9]}>
          <Box args={[1.3, 0.4, 1.3]} position={[0, 0.2, 0]} color="#2f6fd0" />
          <group ref={el => knobs.current[i] = el} position={[0, 0.4, 0]}>
            <mesh position={[0, 0.3, 0]}
              onPointerDown={e => { e.stopPropagation(); drag.current = { i, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, v: engine.bench.pot[i] }; hold(true); e.target.setPointerCapture?.(e.pointerId); }}
              onPointerMove={e => { const d = drag.current; if (!d || d.i !== i) return; const dv = ((e.nativeEvent.clientX - d.x) - (e.nativeEvent.clientY - d.y)) / 80; engine.bench.pot[i] = Math.max(0, Math.min(5, d.v + dv)); engine.sim?.pic.inputsChanged(); useStore.setState({ hover: { id: 'pot' + i, text: `POT${i} = ${engine.bench.pot[i].toFixed(2)} V`, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); }}
              onPointerUp={() => { drag.current = null; hold(false); useStore.setState({ hover: null }); }}
              onPointerOver={e => { document.body.style.cursor = 'grab'; useStore.setState({ hover: { id: 'pot' + i, text: `POT${i} = ${engine.bench.pot[i].toFixed(2)} V — glisse pour tourner`, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); }}
              onPointerOut={() => { document.body.style.cursor = ''; if (!drag.current) useStore.setState({ hover: null }); }}>
              <cylinderGeometry args={[0.55, 0.6, 0.6, 24]} /><meshStandardMaterial color="#e8e8e8" /><Edges color={INK} threshold={30} />
            </mesh>
            <mesh position={[0, 0.61, -0.3]}><boxGeometry args={[0.1, 0.02, 0.5]} /><meshBasicMaterial color="#d23a2a" /></mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

function BuzzerVisual() {
  const ring = useRef();
  useFrame(() => { const f = engine.sim ? engine.bench.buzFreq(engine.sim.pic) : 0; if (ring.current) { ring.current.emissiveIntensity = f > 0 ? 0.6 + 0.4 * Math.sin(performance.now() / 40) : 0; } });
  return (
    <group position={[0, TOP, 0.8]}>
      <mesh position={[0, 0.5, 0]} castShadow><cylinderGeometry args={[1.3, 1.3, 1, 32]} /><meshStandardMaterial color="#1a1a1a" /><Edges color={INK} threshold={30} /></mesh>
      <mesh position={[0, 1.01, 0]} rotation-x={-Math.PI / 2}><ringGeometry args={[0.15, 0.32, 24]} /><meshStandardMaterial ref={ring} color="#333" emissive="#ffb020" emissiveIntensity={0} /></mesh>
    </group>
  );
}
// Module BNC : barrettes CHANNEL 1 à 4 et prises BNC debout
const jackM = new THREE.MeshStandardMaterial({ color: '#cfd2d4', metalness: 0.85, roughness: 0.28 });
export function BncBoard({ slot }) {
  const M = MODS.bncm, tex = useMemo(() => modTexture('bncm'), []), glow = useStore(s => s.pending?.type === 'pic'); useStore(s => s.wv);
  return <group position={[slot.x, 0, slot.z]}>
    <Pcb w={M.w} d={M.d} texture={tex} /><Headers at={[...Object.values(M.pins), [0, -0.4]]} />
    {Object.entries(M.pins).map(([s, [x, z]], i) => <HeaderPin key={s} x={x} z={z} id={`mod:bnc:${s}`} glow={glow && LINK[i] === 'bnc'}
      hint={() => { if (LINK[i] !== 'bnc') return `${SIG_LABEL(s)} : la voie ${i + 1} utilise une sonde (choix dans INSTRUMENTS)`; const p = engine.bench.wiring.bnc[s]; return `${SIG_LABEL(s)} (Module BNC) — ${engine.bench.scopeSrc[s] === 'gbf' ? 'voie prise par le GBF' : p === null ? 'non branché : clique puis choisis une broche du PIC' : 'relié à ' + pinName(p) + ' · clic pour débrancher'}`; }}
      onPick={() => { if (LINK[i] !== 'bnc') useStore.getState().setLink(i, 'bnc'); pick(targets.mod('bnc', s)); }} />)}
    {Object.entries(M.jacks).map(([s, [x, z]]) => <group key={s} position={[x, TOP, z]}><mesh material={jackM} position-y={0.12} castShadow><boxGeometry args={[0.95, 0.24, 0.95]} /></mesh><mesh material={jackM} position-y={0.6} castShadow><cylinderGeometry args={[0.32, 0.36, 0.8, 24]} /></mesh><mesh material={jackM} position-y={0.8} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.06, 0.06, 0.86, 10]} /></mesh></group>)}
    {[[-3.2, 3.1], [2.5, 3.1]].map(([x, z]) => <Box key={x} args={[1.4, 0.8, 0.9]} position={[x, TOP + 0.4, z]} color="#e8791e" />)}
  </group>;
}
export function ModuleBoard({ m, slot }) { return FACE[m] ? <Instrument m={m} slot={slot} /> : <Board m={m} slot={slot} />; }
function Board({ m, slot }) {
  const M = MODS[m];
  const tex = useMemo(() => modTexture(m), [m]);
  useStore(s => s.wv);
  const pending = useStore(s => s.pending);
  const wantPin = pending && pending.type === 'pic';
  const wantConn = pending && pending.type === 'pconn';
  const Visual = { seg7: Seg7Visual, lcd: LcdVisual, keypad: KeypadVisual, buttons: ButtonsVisual, switches: SwitchesVisual, pots: PotsVisual, buzzer: BuzzerVisual, i2c: I2CModule }[m];
  return (
    <group position={[slot.x, 0, slot.z]} rotation-y={slot.r}>
      <Pcb w={M.w} d={M.d} texture={tex} />
      {m === 'keypad' ? <><Headers two="z" at={['c1', 'c2', 'c3', 'c4'].map(s => M.pins[s])} /><Headers two="x" at={['r1', 'r2', 'r3', 'r4'].map(s => M.pins[s])} /></> : <Headers two={M.two} at={Object.values(M.pins)} />}
      {Object.entries(M.pins).map(([s, [x, z]]) => (
        <HeaderPin key={s} x={x} z={z} id={`mod:${m}:${s}`} glow={wantPin}
          hint={() => { const p = engine.bench.wiring[m][s]; return `${SIG_LABEL(s)} (${M.title.replace('Module ', '')}) — ${p === null ? 'non branché : clique puis choisis une broche du PIC' : 'relié à ' + pinName(p) + ' · clic pour débrancher'}`; }}
          onPick={() => pick(targets.mod(m, s))} />
      ))}
      {Object.entries(M.ribbons).map(([g, r]) => (
        <RibbonConn key={g} x={r.x} z={r.z} r={r.r} n={8} id={`mconn:${m}:${g}`} glow={wantConn}
          hint={() => { const p = useStore.getState().ribbons[m + '.' + g]; return `Nappe ${r.label} — ${p === undefined ? 'clique puis choisis un connecteur blanc du PIC' : 'branchée sur PORT' + PORTS[p] + ' · clic pour débrancher'}`; }}
          onPick={() => pick(targets.mconn(m, g))} />
      ))}
      <Visual />
    </group>
  );
}
