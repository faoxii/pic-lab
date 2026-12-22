// Carte « Module I2C » de l'IG2I, d'après les photos de la carte n° 1
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useStore, engine } from '../state.js';
import { TOP } from '../layout.js';
import { labelTexture } from '../textures.js';
import { DEV } from '../engine/i2c.js';
import { tapped } from '../device.js';
import { Box, Many, legMat } from './parts.jsx';

const V = Math.PI / 2, leg = new THREE.BoxGeometry(0.1, 0.22, 0.12), gpin = new THREE.BoxGeometry(0.07, 0.08, 0.07);
function Chip({ x, z, n, txt, vert }) { // boîtier DIP, n broches par côté
  const tx = useMemo(() => labelTexture(txt, { bg: '#1a1a1b', fg: '#a9a9a9', size: 30 }), [txt]), L = n * 0.3 + 0.1;
  return <group position={[x, TOP, z]} rotation-y={vert ? V : 0}><Box args={[L, 0.34, 0.8]} position={[0, 0.24, 0]} color="#1a1a1b" edges={false} />
    <mesh position={[0, 0.415, 0]} rotation-x={-V}><planeGeometry args={[Math.min(L * 0.85, 0.42 * tx.aspect), Math.min(0.42, L * 0.85 / tx.aspect)]} /><meshBasicMaterial map={tx.texture} /></mesh>
    <Many at={Array.from({ length: n * 2 }, (_, i) => [(i % n - (n - 1) / 2) * 0.3, 0.1, i < n ? 0.46 : -0.46])} geometry={leg} material={legMat} />
    <Box args={[0.5, 0.35, 0.24]} position={[-L / 2 - 0.35, 0.18, 0]} color="#2c6fb4" edges={false} /></group>;
}
function Dip({ k, x, z }) { // micro-switch rouge : 1 = A2, 2 = A1, 3 = A0, ON = 1
  const v = useStore(s => (s.wv, engine.bench.i2c.dip[k])), id = 'dip' + k;
  const txt = () => `${DEV[k].name} (${DEV[k].role}) : A2 A1 A0 = ${engine.bench.i2c.dip[k].toString(2).padStart(3, '0')}${k === 'temp' && useStore.getState().lessonId === 'ctp9' && !useStore.getState().ctpRes ? '' : ` → adresse 0x${engine.bench.i2c.addr(k).toString(16).toUpperCase()}`} · clique sur un levier`;
  return <group position={[x, TOP, z]}><Box args={[1.15, 0.42, 1.05]} position={[0, 0.21, 0]} color="#d3202a" edges={false} />
    {[0, 1, 2].map(i => { const on = v >> (2 - i) & 1, zz = 0.32 - i * 0.32; return <group key={i} position={[0, 0.43, zz]}><mesh rotation-x={-V}><planeGeometry args={[0.6, 0.17]} /><meshBasicMaterial color="#7d1016" /></mesh><mesh position={[on ? -0.16 : 0.16, 0.05, 0]}><boxGeometry args={[0.24, 0.12, 0.16]} /><meshStandardMaterial color="#f5f3ee" /></mesh>
      <mesh onClick={e => { e.stopPropagation(); if (tapped(e)) useStore.getState().setDip(k, v ^ (1 << (2 - i))); }} onPointerOver={e => { e.stopPropagation(); document.body.style.cursor = 'pointer'; useStore.setState({ hover: { id, text: txt(), x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); }} onPointerOut={() => { document.body.style.cursor = ''; if (useStore.getState().hover?.id === id) useStore.setState({ hover: null }); }}><boxGeometry args={[0.95, 0.3, 0.31]} /><meshBasicMaterial visible={false} /></mesh></group>; })}
  </group>;
}
const Net = ({ x, z, n = 1.1 }) => <mesh position={[x, TOP + 0.3, z]}><boxGeometry args={[0.18, 0.5, n]} /><meshStandardMaterial color="#c98a1c" roughness={0.4} /></mesh>;
const Grove = ({ x, z, r = 0 }) => <group position={[x, TOP, z]} rotation-y={r}><Box args={[1.3, 0.55, 0.7]} position={[0, 0.27, 0]} color="#f1efe9" edges={false} /><mesh position={[0, 0.56, 0]} rotation-x={-V}><planeGeometry args={[1.05, 0.42]} /><meshBasicMaterial color="#cfccc3" /></mesh><Many at={[-0.36, -0.12, 0.12, 0.36].map(q => [q, 0.58, 0])} geometry={gpin} material={legMat} /></group>;
export default function I2CModule() {
  const bat = useStore(s => (s.wv, engine.bench.i2c.battery));
  const leds = useRef([]), tout = useRef(); const lcd = useMemo(() => labelTexture('Grove - 16 x 2 LCD', { bg: '#2c5fa8', fg: '#dfe9f7', size: 24 }), []);
  useFrame(() => { const B = engine.bench.i2c, on = !!engine.sim, o = on ? B.es1.out : 0; leds.current.forEach((m, i) => { if (m) { const l = o >> i & 1; m.emissiveIntensity = l ? 2.4 : 0; m.color.set(l ? '#ff5a3a' : '#e9e6df'); } }); if (tout.current) { const l = on && B.temp.level(); tout.current.emissiveIntensity = l ? 2.2 : 0; tout.current.color.set(l ? '#ffa62b' : '#e9e6df'); } });
  const led = (x, z, ref) => <mesh position={[x, TOP + 0.24, z]}><sphereGeometry args={[0.2, 18, 12]} /><meshStandardMaterial ref={ref} color="#e9e6df" emissive="#ff3a1a" emissiveIntensity={0} transparent opacity={0.92} roughness={0.2} /></mesh>;
  return <group>
    <Box args={[1.7, 1, 1.4]} position={[-6.9, TOP + 0.5, -5.1]} color="#e07b22" edges={false} /><Box args={[1.7, 1, 1.4]} position={[6.9, TOP + 0.5, -5.1]} color="#e07b22" edges={false} />
    <Grove x={-6.2} z={-3.5} /><Grove x={-6.2} z={-2.3} /><Grove x={0.4} z={-5} r={V} /><Grove x={1.6} z={-5} r={V} />
    {/* horloge et pile */}
    <mesh position={[-3.2, TOP + 0.2, -2.6]} castShadow><cylinderGeometry args={[1.05, 1.1, 0.4, 36]} /><meshStandardMaterial color="#222325" /></mesh><mesh position={[-3.2, TOP + 0.41, -2.6]} visible={bat}><cylinderGeometry args={[0.88, 0.88, 0.06, 36]} /><meshStandardMaterial color="#d5d8da" metalness={0.9} roughness={0.25} /></mesh><mesh position={[-3.2, TOP + 0.45, -2.6]} onClick={e => { e.stopPropagation(); if (tapped(e)) useStore.getState().setBattery(!bat); }} onPointerOver={e => { e.stopPropagation(); document.body.style.cursor = 'pointer'; useStore.setState({ hover: { id: 'pile', text: bat ? 'Pile du DS1307 : clique pour l\'enlever' : 'Pile enlevée : le DS1307 ne répond pas. Clique pour la remettre', x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); }} onPointerOut={() => { document.body.style.cursor = ''; if (useStore.getState().hover?.id === 'pile') useStore.setState({ hover: null }); }}><cylinderGeometry args={[1.05, 1.05, 0.2, 24]} /><meshBasicMaterial visible={false} /></mesh><Chip x={-1.1} z={-3.2} n={4} txt="DS1307" />
    <mesh position={[-1.1, TOP + 0.12, -2.1]} rotation-z={V}><cylinderGeometry args={[0.13, 0.13, 0.7, 12]} /><meshStandardMaterial color="#cfd3d6" metalness={0.9} roughness={0.25} /></mesh>
    {/* capteur, mémoires */}
    <Chip x={-5.5} z={-0.5} n={4} txt="DS1631" /><Dip k="temp" x={-3.1} z={-0.5} /><Net x={-4.15} z={-0.5} />{led(-7.1, -1.05, tout)}
    <Dip k="ee1" x={-6.6} z={1.45} /><Net x={-5.6} z={1.45} /><Chip x={-4} z={1.45} n={4} txt="24LC256" /><Dip k="ee2" x={-6.6} z={3.2} /><Net x={-5.6} z={3.2} /><Chip x={-4} z={3.2} n={4} txt="24LC256" />
    {/* LCD Grove et OLED : présents, non simulés */}
    <Box args={[4.6, 0.2, 3.1]} position={[-0.1, TOP + 0.4, 0.2]} color="#2c5fa8" edges={false} /><Box args={[4.1, 0.4, 1.9]} position={[-0.1, TOP + 0.6, 0.1]} color="#17181a" edges={false} /><mesh position={[-0.1, TOP + 0.81, 0.1]} rotation-x={-V}><planeGeometry args={[3.7, 1.25]} /><meshStandardMaterial color="#3d5a86" roughness={0.25} /></mesh><mesh position={[-0.1, TOP + 0.51, 1.5]} rotation-x={-V}><planeGeometry args={[0.28 * lcd.aspect, 0.28]} /><meshBasicMaterial map={lcd.texture} /></mesh>
    <Box args={[1.7, 0.16, 1.6]} position={[-1.2, TOP + 0.3, 2.9]} color="#1f4f96" edges={false} /><mesh position={[-1.2, TOP + 0.39, 2.85]} rotation-x={-V}><planeGeometry args={[1.45, 0.95]} /><meshStandardMaterial color="#08090b" roughness={0.15} /></mesh>
    {/* extensions */}
    <Dip k="es1" x={3.3} z={-2.3} /><Net x={4.15} z={-2.3} /><Chip x={5} z={-1.6} n={9} txt="MCP23008" vert /><Box args={[0.7, 0.6, 2.7]} position={[5.9, TOP + 0.3, -1.6]} color="#f1efe9" edges={false} />{Array.from({ length: 8 }, (_, i) => <group key={i}>{led(7.05, 0 - i * 0.44, el => { leds.current[i] = el; })}</group>)}<Net x={7.6} z={-1.5} n={2.4} />
    <Dip k="es2" x={3.6} z={2} /><Net x={4.4} z={2} /><Chip x={5.2} z={2.2} n={8} txt="PCF8574A" vert /><Box args={[0.7, 0.6, 2.7]} position={[7, TOP + 0.3, 2.4]} color="#f1efe9" edges={false} />
    <Grove x={4.4} z={5.1} />
  </group>;
}
