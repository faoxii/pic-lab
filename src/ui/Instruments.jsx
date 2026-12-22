import { useEffect, useState } from 'react';
import { useStore, engine, pinName } from '../state.js';
import { FACE, MODS, LINK } from '../layout.js';
import { CH, COL, gain, real } from '../scope.js';
import { DEV } from '../engine/i2c.js';
import Face from './Face.jsx';
const SCR = [20, 17.5, 227, 145.5], KEYS = [258, 17.5, 115, 148];
const TABS = [['bnc', 'OSCILLO'], ['gbf', 'GBF'], ['i2c', 'MODULE I2C']], hx = v => '0x' + v.toString(16).toUpperCase().padStart(2, '0');

export function Zoom() {
  const m = useStore(s => s.zoom), active = useStore(s => s.active), [vp, setVp] = useState([innerWidth, innerHeight]);
  useEffect(() => { const f = () => setVp([innerWidth, innerHeight]); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  if (!m || !active.includes(m)) return null;
  // téléphone debout : écran au-dessus, touches en dessous ; couché : sans le bas de l'appareil (les sondes se branchent sur le banc)
  const stack = m === 'bnc' && vp[0] < 700 && vp[1] > vp[0], low = m === 'bnc' && !stack && vp[1] < 520, crop = low ? [14, 14, 364, 156] : null, [fw, fh] = low ? [364, 156] : [FACE[m].fw, FACE[m].fh], close = () => useStore.setState({ zoom: null });
  return <div className="zoom" role="dialog" aria-label={MODS[m].title} onClick={e => e.target === e.currentTarget && close()}><div style={{ width: stack ? 'min(100%, calc((100dvh - 80px) * .515))' : `min(100%, calc((100dvh - ${low ? 62 : 110}px) * ${fw / fh}))` }}>
    <div className="row between zoomhd"><b>{MODS[m].title}</b><span className="row">{TABS.slice(0, 2).filter(([k]) => active.includes(k)).map(([k, t]) => <button key={k} className={'chip tog' + (k === m ? ' on' : '')} onClick={() => useStore.setState({ zoom: k, inst: k })}>{t}</button>)}<button className="btn sm" onClick={close}>Fermer{vp[0] > 900 ? ' (Échap)' : ''}</button></span></div>
    {stack ? <><Face m="bnc" crop={SCR} /><div style={{ height: 6 }} /><Face m="bnc" crop={KEYS} /></> : <Face key={m + low} m={m} crop={crop} />}{m === 'gbf' && <p className="turn">Tourne ton téléphone pour voir plus grand.</p>}</div></div>;
}
function Probes() {
  const wiring = useStore(s => s.wiring), B = engine.bench, src = (m, s) => B.scopeSrc[s] === 'gbf' ? 'GBF' : wiring[m]?.[s] != null ? pinName(wiring[m][s]) : '—';
  return <div className="probes">{CH.map((c, i) => <span key={c}><i style={{ background: COL[i] }}>C{i + 1}</i>{src('bnc', c)}</span>)}</div>;
}
function I2CPanel() {
  const [, setT] = useState(0), B = engine.bench.i2c, st = useStore.getState(), secret = useStore(s => s.lessonId === 'ctp9' && !s.ctpRes); useStore(s => s.wv);
  useEffect(() => { const i = setInterval(() => setT(t => t + 1), 250); return () => clearInterval(i); }, []);
  const b2 = v => v.toString(16).padStart(2, '0'), t = B.temp, raw = (t.temp << 16) >> 16, r = B.rtc.r, ee = m => m.last === null ? 'rien d\'écrit' : `à 0x${m.last.toString(16).toUpperCase().padStart(4, '0')} : ${Array.from(m.d.slice(m.last, m.last + 8), v => b2(v).toUpperCase()).join(' ')}`;
  const on = !!engine.sim, rows = [['temp', on ? `${t.temp === 0xC400 ? 'pas encore de mesure' : (raw / 256).toFixed(4).replace(/\.?0+$/, '').replace('.', ',') + ' °C'} · config ${hx(t.cfg)} · TOUT = ${t.level()}` : ''], ['rtc', on ? (B.rtc.running() ? `${b2(r[2] & 0x3F)}:${b2(r[1])}:${b2(r[0] & 0x7F)} · ${b2(r[4])}/${b2(r[5])}/${b2(r[6])}` : 'arrêtée (CH = 1)') : ''], ['ee1', ee(B.ee1)], ['ee2', ee(B.ee2)], ['es1', on ? `sorties ${B.es1.out.toString(2).padStart(8, '0')} · IODIR ${hx(B.es1.r[0])}` : ''], ['es2', on ? `port P = ${B.es2.p.toString(2).padStart(8, '0')}` : '']];
  return <><label className="temp"><b>Température de la pièce</b><input type="range" min={-10} max={50} step={0.5} value={B.ambient} onChange={e => { B.ambient = +e.target.value; setT(x => x + 1); }} /><output>{B.ambient.toFixed(1).replace('.', ',')} °C</output></label>
    <table className="wt i2ct"><tbody>{rows.map(([k, v]) => <tr key={k}><td><b>{DEV[k].name}</b><br /><span className="mut small">{DEV[k].role}</span></td><td className="mono">{k === 'temp' && secret ? <b>adresse à trouver</b> : <><b>{hx(B.addr(k))}</b> <span className="mut small">écrire {hx(B.addr(k) << 1)} · lire {hx(B.addr(k) << 1 | 1)}</span></>}<br /><span className="small">{v || '—'}</span>{DEV[k].dip !== null && <span className="dip" title="Micro-switchs 1 2 3 = A2 A1 A0">{[2, 1, 0].map(i => <button key={i} className={B.dip[k] >> i & 1 ? 'on' : ''} aria-label={`A${i} du ${DEV[k].role}`} onClick={() => st.setDip(k, B.dip[k] ^ (1 << i))}>{B.dip[k] >> i & 1}</button>)}</span>}</td></tr>)}</tbody></table>
    <label className="row small"><input type="checkbox" checked={B.battery} onChange={e => st.setBattery(e.target.checked)} /> Pile du DS1307 en place (sans elle, l'horloge ne répond pas)</label>
    <p className="mut small">Adresses relevées au TP. Si les micro-switchs de ta carte sont différents, règle-les ici ou sur la carte 3D.</p></>;
}
function Links() { // comment chaque voie est reliée au montage, et si l'atténuation réglée correspond
  const S = useStore(s => s.scope), st = useStore.getState(); useStore(s => s.sv); useStore(s => s.wv);
  const on = [0, 1, 2, 3].filter(i => S.ch[i].on), bad = on.filter(i => S.ch[i].att !== real(S, i)), gbf = i => engine.bench.scopeSrc[CH[i]] === 'gbf', x = i => gain(S, i);
  return <div className="lnkb small"><b>Comment c'est branché</b>
    {on.map(i => <div key={i} className="row lk"><i style={{ background: COL[i] }}>C{i + 1}</i><button className={'chip tog' + (LINK[i] === 'probe' ? ' on' : '')} disabled={gbf(i)} onClick={() => st.setLink(i, 'probe')}>Sonde</button><button className={'chip tog' + (LINK[i] === 'bnc' ? ' on' : '')} onClick={() => st.setLink(i, 'bnc')}>Module BNC</button>
      {LINK[i] === 'probe' ? <button className="chip" title="Curseur orange sur la sonde" onClick={() => st.setSwitch(i)}>curseur ×{S.sw[i]}</button> : <span className="mut">câble ×1</span>}<span className="mut">oscillo {S.ch[i].att}:1 {S.ch[i].att === real(S, i) ? '✓' : '✗'}</span></div>)}
    {bad.length > 0 && <div className="warnbox">{bad.map(i => 'C' + (i + 1)).join(' et ')} : le réglage de l'oscilloscope ne correspond pas à {LINK[bad[0]] === 'bnc' ? 'un câble BNC (×1)' : `la sonde (×${S.sw[bad[0]]})`}. Les tensions affichées sont <b>{x(bad[0]) > 1 ? `${x(bad[0])} fois trop grandes` : `${1 / x(bad[0])} fois trop petites`}</b>{x(bad[0]) > 1 ? ' et le haut du signal peut sortir de l\'écran (trait rouge)' : ''}. Les temps (T, Th, f) restent justes.<br /><button className="btn sm" onClick={() => bad.forEach(i => st.setAtt(i, real(S, i)))}>Corriger l'atténuation</button></div>}
    {!bad.length && on.length > 0 && <button className="btn sm ghost" onClick={() => on.forEach(i => { if (LINK[i] === 'probe' && S.sw[i] !== 1) st.setSwitch(i); st.setAtt(i, 10); })}>Voir l'erreur ×10 du TP</button>}
    <details><summary>Sonde, câble BNC, ×1, ×10 : c'est quoi ?</summary>
      <p><b>Sonde</b> : la pointe se pose sur la broche, la pince noire va sur GND. Le curseur orange choisit ×1 (signal tel quel) ou ×10 (signal divisé par 10, la sonde perturbe moins le montage).</p>
      <p><b>Module BNC</b> : un fil va du PIC à CHANNEL n, puis un câble BNC va à Ch n. C'est toujours ×1.</p>
      <p><b>Sur l'oscilloscope</b>, il faut dire ce qui est branché : touche Ch 1 → Sonde → Atténuation. <b>1:1</b> pour un câble BNC ou une sonde sur ×1, <b>10:1</b> pour une sonde sur ×10. L'appareil ne le devine pas.</p>
      <p><b>Reconnaître l'erreur</b> : un 5 V du PIC qui s'affiche vers 50 V, ou un trait rouge en haut de l'écran.</p></details></div>;
}
export default function Instruments() {
  const active = useStore(s => s.active), inst = useStore(s => s.inst), st = useStore.getState(), m = inst;
  return <div className="tabbody instbody"><div className="row insthd">{TABS.map(([k, t]) => <button key={k} className={'chip tog' + (m === k ? ' on' : '')} onClick={() => useStore.setState({ inst: k })}>{t}</button>)}{FACE[m] && active.includes(m) && <button className="btn sm fst" onClick={() => useStore.setState({ zoom: m })}>⤢ Plein écran</button>}</div>
    {!active.includes(m) ? <div className="howto">Pas sur la table. <button className="btn sm" onClick={() => st.setActive([...active, m])}>+ Ajouter</button></div> : m === 'i2c' ? <I2CPanel /> : m === 'gbf' ? <><Face m="gbf" /><p className="mut small">Pour une entrée du PIC : Square, Ampl 5 Vpp, Offset 2,5 V.</p></> : <><Face m="bnc" crop={SCR} /><Probes /><Links /><Face m="bnc" crop={KEYS} />
      <div className="howto small"><b>Molettes :</b> glisse dessus, clique à gauche ou à droite, ou utilise la roulette. Au centre = appui.<br /><b>Timer :</b> si l'interruption inverse la broche, la période affichée vaut <b>2 interruptions</b>.</div></>}
  </div>;
}
