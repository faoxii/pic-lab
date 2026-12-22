import { useRef, useEffect } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, ContactShadows, Grid } from '@react-three/drei';
import { useStore, engine } from '../state.js';
import { placements, calloutSpots, calloutDom, scenePoints } from '../layout.js';
import { PicBoard, ModuleBoard, BncBoard } from './Boards.jsx';
import { Wires, pointer } from './Wires.jsx';
import { cancelPending } from '../interact.js';
import { acquire } from '../scope.js';

const HOME = { pos: new THREE.Vector3(0, 44, 38), target: new THREE.Vector3(0, 0, 7) };

function SimDriver() {
  // La simulation a sa propre boucle : la 3D n'est redessinée que si quelque chose a changé.
  const invalidate = useThree(s => s.invalidate), acc = useRef(0);
  useEffect(() => { let raf = 0, last = 0, draw = 0; const loop = n => {
    raf = requestAnimationFrame(loop); let dt = last ? (n - last) / 1000 : 0; last = n; if (dt <= 0) return;
    const st = useStore.getState(), sim = engine.sim; if (st.state === 'run' && !st.zoom && st.ide !== 'full' && n - draw > 30) { draw = n; invalidate(); }
    if (st.active.includes('bnc')) acquire(st.scope, engine.bench, sim);
    if (sim && st.state === 'run') {
      dt = Math.min(dt, 0.05);
      const want = sim.pic.fcy * dt * st.speed;
      const t0 = performance.now(); sim.runCycles(want); const used = performance.now() - t0;
      const eff = used > dt * 900 ? (dt * 900 / used) : 1;
      acc.current += dt;
      st.afterFrame();
      if (acc.current > 0.2) { acc.current = 0; useStore.setState({ simTime: sim.pic.S.C / sim.pic.fcy, effSpeed: eff }); }
    }
  }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf); }, [invalidate]);
  return null;
}

// Demande une image quand l'état change ou quand on touche à la scène ; rien tant que tout est immobile.
function Redraw() {
  const { gl, invalidate } = useThree(), active = useStore(s => s.active.join()), wv = useStore(s => s.wv), run = useStore(s => s.state);
  useEffect(() => {
    const un = useStore.subscribe((s, p) => { if (s.zoom && p.zoom || s.ide === 'full' && p.ide === 'full') return; if (s.simTime !== p.simTime && s.state === p.state) return; invalidate(3); });
    const el = gl.domElement.parentElement, go = () => invalidate(2), ev = ['pointermove', 'pointerdown', 'pointerup', 'pointerleave', 'wheel']; ev.forEach(e => el.addEventListener(e, go, { passive: true })); addEventListener('keydown', go); addEventListener('keyup', go); addEventListener('pointerup', go); document.fonts?.ready.then(() => invalidate(3));
    return () => { un(); ev.forEach(e => el.removeEventListener(e, go)); removeEventListener('keydown', go); removeEventListener('keyup', go); removeEventListener('pointerup', go); };
  }, [gl, invalidate]);
  // les ombres ne bougent que si le montage change
  useEffect(() => { gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = true; invalidate(3); }, [gl, invalidate, active, wv, run]);
  return null;
}
function Expose() { const { camera, size } = useThree(); useEffect(() => { window.__piclab = Object.assign(window.__piclab || {}, { camera, size, THREE }); }, [camera, size]); return null; }
function CalloutSync() {
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => {
    const spots = calloutSpots(useStore.getState().active);
    for (const sp of spots) {
      const el = calloutDom[sp.id]; if (!el) continue;
      v.current.set(...sp.pos).project(camera);
      const vis = v.current.z < 1;
      el.style.transform = `translate(-50%,-50%) translate(${(v.current.x * 0.5 + 0.5) * size.width}px, ${(-v.current.y * 0.5 + 0.5) * size.height}px)`;
      el.style.visibility = vis ? 'visible' : 'hidden';
    }
  });
  return null;
}
// déplacement au clavier : flèches, ZQSD ou WASD 
const panKeys = new Set();
if (typeof window !== 'undefined') {
  const inEd = e => e.target.closest && (e.target.closest('.cm-editor') || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName));
  const map = e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'ArrowUp' || k === 'z' || k === 'w') return 'f'; if (k === 'ArrowDown' || k === 's') return 'b';
    if (k === 'ArrowLeft' || k === 'q' || k === 'a') return 'l'; if (k === 'ArrowRight' || k === 'd') return 'r'; return null; };
  addEventListener('keydown', e => { if (inEd(e) || e.ctrlKey || e.metaKey) return; const d = map(e); if (d) { panKeys.add(d); if (e.key.startsWith('Arrow')) e.preventDefault(); } });
  addEventListener('keyup', e => { const d = map(e); if (d) panKeys.delete(d); });
  addEventListener('blur', () => panKeys.clear());
}
function CameraRig() {
  const { camera, controls, size, invalidate } = useThree();
  const goal = useRef(null);
  const cmd = useStore(s => s.camCmd);
  const activeKey = useStore(s => s.active.join(','));
  // vue d'origine : tout le banc tient entre le bandeau du haut et les leçons
  const fitHome = () => {
    const pts = scenePoints(useStore.getState().active), small = size.width < 700, box = small ? [8, 104, size.width - 8, size.height - 84] : [72, 134, size.width - 14, size.height - 118];
    const cam = camera.clone(); cam.aspect = size.width / size.height; cam.updateProjectionMatrix(); const dir = HOME.pos.clone().sub(HOME.target).normalize(), t = HOME.target.clone(), v = new THREE.Vector3(); let d = 58;
    for (let i = 0; i < 14; i++) {
      cam.position.copy(t).addScaledVector(dir, d); cam.lookAt(t); cam.updateMatrixWorld(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of pts) { v.set(...p).project(cam); const x = (v.x + 1) / 2 * size.width, y = (1 - v.y) / 2 * size.height; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const k = 2 * d * Math.tan(cam.fov * Math.PI / 360) / size.height; t.x += ((x0 + x1) - (box[0] + box[2])) / 2 * k; t.z += ((y0 + y1) - (box[1] + box[3])) / 2 * k * 1.25;
      d = Math.min(128, Math.max(40, d * Math.max((x1 - x0) / (box[2] - box[0]), (y1 - y0) / (box[3] - box[1]))));
    }
    return { pos: t.clone().addScaledVector(dir, d), target: t };
  };
  const moved = useRef(false); // l'utilisateur a bougé la vue : un redimensionnement ne la recadre plus
  useEffect(() => { if (!controls) return; const f = () => { moved.current = true; goal.current = null; }; controls.addEventListener('start', f); return () => controls.removeEventListener('start', f); }, [controls]);
  useEffect(() => { if (controls) { moved.current = false; goal.current = fitHome(); invalidate(); } }, [activeKey, controls]);
  useEffect(() => { if (controls && !moved.current) goal.current = fitHome(); invalidate(); }, [size.width, size.height]);
  useEffect(() => {
    if (!cmd || !controls) return; invalidate();
    const t = controls.target.clone(), off = camera.position.clone().sub(t);
    if (cmd.type === 'rot') off.applyAxisAngle(new THREE.Vector3(0, 1, 0), cmd.v);
    if (cmd.type === 'zoom') off.multiplyScalar(cmd.v);
    if (cmd.type === 'home') { goal.current = fitHome(); return; }
    if (cmd.type === 'top') { goal.current = { pos: new THREE.Vector3(0, 52, 0.5), target: new THREE.Vector3(0, 0, 0) }; return; }
    goal.current = { pos: t.clone().add(off), target: t };
  }, [cmd]);
  useFrame((_, dt) => {
    if (panKeys.size) invalidate();
    if (panKeys.size && controls) {
      const fwd = controls.target.clone().sub(camera.position); fwd.y = 0;
      if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const sp = camera.position.distanceTo(controls.target) * 0.9 * Math.min(dt, 0.05);
      const mv = new THREE.Vector3();
      if (panKeys.has('f')) mv.add(fwd); if (panKeys.has('b')) mv.sub(fwd); if (panKeys.has('r')) mv.add(right); if (panKeys.has('l')) mv.sub(right);
      if (mv.lengthSq()) { mv.normalize().multiplyScalar(sp); camera.position.add(mv); controls.target.add(mv); controls.update(); goal.current = null; }
    }
    const g = goal.current; if (!g || !controls) return; invalidate();
    camera.position.lerp(g.pos, 0.15); controls.target.lerp(g.target, 0.15); controls.update();
    if (camera.position.distanceTo(g.pos) < 0.05) goal.current = null;
  });
  return null;
}

export default function Scene() {
  const active = useStore(s => s.active);
  useStore(s => s.wv); const pl = placements(active);
  return (
    <Canvas shadows frameloop="demand" dpr={[1, 2]} camera={{ position: HOME.pos.toArray(), fov: 34, near: 0.5, far: 400 }}
      onPointerMissed={() => cancelPending()} gl={{ antialias: true }}>
      <color attach="background" args={['#f2ebdc']} />
      <ambientLight intensity={1.6} />
      <hemisphereLight args={['#fffaf0', '#c9bda4', 0.9]} />
      <directionalLight position={[12, 30, 14]} intensity={1.8} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-40} shadow-camera-right={40} shadow-camera-top={40} shadow-camera-bottom={-40} shadow-bias={-0.0004} />
      <Grid position={[0, 0.001, 0]} args={[200, 200]} cellSize={1} cellThickness={0.6} cellColor="#e2d8c3" sectionSize={8} sectionThickness={1} sectionColor="#d4c7ab" fadeDistance={110} fadeStrength={1.5} infiniteGrid />
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]} receiveShadow
        onPointerMove={e => pointer.copy(e.point)}>
        <planeGeometry args={[400, 400]} />
        <shadowMaterial opacity={0.12} />
      </mesh>
      <ContactShadows key={active.join()} frames={1} position={[0, 0.01, 0]} scale={90} blur={2.2} far={6} opacity={0.35} resolution={1024} color="#5a4a2a" />
      <PicBoard />
      {active.map(m => pl[m] && <ModuleBoard key={m} m={m} slot={pl[m]} />)}
      {pl.bncm && <BncBoard slot={pl.bncm} />}
      <Wires />
      <SimDriver />
      <Redraw />
      <CameraRig />
      <CalloutSync />
      <Expose />
      <OrbitControls makeDefault target={HOME.target.toArray()} enableDamping dampingFactor={0.12} minDistance={8} maxDistance={140} maxPolarAngle={Math.PI / 2.15} />
    </Canvas>
  );
}
