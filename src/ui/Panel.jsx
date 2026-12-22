import { useEffect, useRef, useState } from 'react';
import { useStore, engine, LESSONS, lessonWiring, itemDone, pinName, PICM } from '../state.js';
import { MODS, SIG_LABEL, modName } from '../layout.js';
import { MEMO } from './memo.js';
import Instruments from './Instruments.jsx';
import Ctp from './Ctp.jsx';
import { Ic } from './mplab/icons.jsx';
const { PORTS, PMASK, PCFG } = PICM;

// Vérifications faites sur l'état réel du montage
function Checks({ L }) {
  const [, setT] = useState(0); useEffect(() => { const i = setInterval(() => setT(t => t + 1), 400); return () => clearInterval(i); }, []);
  const sim = engine.sim, r = sim ? L.check({ pic: sim.pic, bench: engine.bench, sim }) : null;
  return <div className="checks"><div className="k">VÉRIFIÉ SUR LE MONTAGE</div>{r ? <ul className="res">{r.map(([l, ok], i) => <li key={i} className={ok ? 'ok' : 'ko'}>{ok ? '✓' : '○'} {l}</li>)}</ul> : <p className="mut small">Lance ton programme : les résultats s'affichent ici.</p>}</div>;
}
export function Apercu() {
  const lessonId = useStore(s => s.lessonId), selected = useStore(s => s.selected);
  const L = LESSONS.find(l => l.id === lessonId);
  return (
    <div className="tabbody">
      {selected && <div className="selcard"><div className="k">COMPOSANT</div><h3>{selected.title}</h3><p>{selected.desc}</p><button className="lnk" onClick={() => useStore.setState({ selected: null })}>fermer</button></div>}
      <div className="k">LEÇON</div>
      <h2>{L.title}</h2>
      <p className="goal">{L.goal}</p>
      {L.ctp && <Ctp kind={L.ctp} />}{L.check && <Checks L={L} />}
      <ul className="notes">{L.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
      {L.defi && <div className="defi"><b>Défi :</b> {L.defi}</div>}
      {L.solution && <div className="row" style={{ marginTop: 10 }}><span className="mut small">Le code part d'un squelette à compléter.</span><button className="btn sm" onClick={() => useStore.setState({ modal: 'solution' })}>💡 Voir un exemple de solution</button></div>}
      <div className="howto"><b>Comment câbler ?</b> Clique sur une broche d'un module, puis sur une broche du PIC : un fil se crée. Pour une nappe 8 fils, clique sur un connecteur blanc puis sur un connecteur blanc du PIC. Clique sur un fil pour le retirer.</div>
    </div>
  );
}
function Cablage() {
  const exam = useStore(s => s.exam);
  const lessonId = useStore(s => s.lessonId), wiring = useStore(s => s.wiring), ribbons = useStore(s => s.ribbons), active = useStore(s => s.active);
  const st = useStore.getState();
  const L = LESSONS.find(l => l.id === lessonId);
  const items = L.free ? [] : lessonWiring(L);
  const nDone = items.filter(it => itemDone(it, wiring, ribbons)).length;
  const conflicts = engine.bench.conflicts();
  const extra = [];
  const rbList = Object.entries(ribbons).filter(([k]) => active.includes(k.split('.')[0]));
  for (const m of active) { if (!wiring[m]) continue; const cov = new Set(); for (const [g, r] of Object.entries(MODS[m].ribbons)) if (ribbons[m + '.' + g] !== undefined) r.sigs.forEach(x => cov.add(x)); for (const s in wiring[m]) if (wiring[m][s] !== null && !cov.has(s)) extra.push([m, s, wiring[m][s]]); }
  return (
    <div className="tabbody">
      {L.free ? <div className="howto" style={{ marginTop: 0 }}><b>Banc libre</b> : aucun câblage imposé. Clique sur une broche d'un module puis sur une broche du PIC pour poser un fil.<div style={{ marginTop: 6 }}><button className="btn sm ghost" onClick={() => st.unplugAll()}>Tout débrancher</button></div></div> : <>
      <div className="row between"><div className="k">BRANCHEMENTS DU TP · {nDone}/{items.length}</div>
        <div className="row">{!exam && <button className="btn sm" onClick={() => st.autoWire()}>Câbler pour moi</button>}<button className="btn sm ghost" onClick={() => st.unplugAll()}>Tout débrancher</button></div></div>
      <div className="bar"><i style={{ width: (items.length ? nDone / items.length * 100 : 0) + '%' }} /></div>
      <table className="wt"><tbody>
        {items.map((it, i) => {
          const ok = itemDone(it, wiring, ribbons);
          const txt = it.kind === 'ribbon' ? <>Nappe <b>{MODS[it.mod].ribbons[it.group].label}</b> → <b>PORT{PORTS[it.port]}</b></> : <><b>{SIG_LABEL(it.sig)}</b> <span className="mut">({modName(it.mod)})</span> → <b>{pinName(it.pin)}</b></>;
          return <tr key={i} className={ok ? 'ok' : ''}><td>{ok ? '✓' : '○'}</td><td>{txt}</td></tr>;
        })}
      </tbody></table></>}
      {conflicts.length > 0 && <div className="warnbox"><b>Broches partagées :</b> {conflicts.join(' · ')}</div>}
      <div className="k" style={{ marginTop: 14 }}>EN PLACE · {rbList.length} NAPPE(S), {extra.length} FIL(S)</div>
      <div className="chips">{rbList.map(([k, port]) => { const [m, g] = k.split('.'); return <span key={k} className="chip rb">▤ {MODS[m].ribbons[g].label} → PORT{PORTS[port]}<button onClick={() => st.disconnectRibbon(m, g)}>×</button></span>; })}
        {extra.map(([m, s, p]) => <span key={m + s} className="chip">{SIG_LABEL(s)} → {pinName(p)}<button onClick={() => st.disconnect(m, s)}>×</button></span>)}
        {!extra.length && !rbList.length && <span className="mut">Rien de branché.</span>}</div>
      <p className="mut small" style={{ marginTop: 12 }}>Ajouter ou retirer des modules : bouton <b>+</b> en bas à droite de la scène 3D.</p>
      <p className="mut small">Conventions de la carte : segments et Dis actifs à 0, boutons à 0 quand on appuie, clavier avec pull-down (mettre une ligne à 1).</p>
    </div>
  );
}
const bits8 = v => { let s = ''; for (let b = 7; b >= 0; b--) s += `<b class="${v >> b & 1 ? 'one' : ''}">${v >> b & 1}</b>`; return `<span class="bits">${s}</span>`; };
const hx = (v, n = 2) => '0x' + v.toString(16).toUpperCase().padStart(n, '0');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function debugHtml() {
  const sim = engine.sim; if (!sim) return '<p class="mut">Lance un programme pour voir les registres et les variables.</p>';
  const p = sim.pic, r = p.reg, B = engine.bench;
  const rd = i => { let v = 0; for (let b = 0; b < 8; b++) { if (!(PMASK[i] >> b & 1)) continue; const pin = i * 8 + b; if (p.tris[i] >> b & 1) { if (p.isAnalog(pin)) continue; let l = B.extLevel(pin, p); if (l === null) l = (i === 1 && !(r.INTCON2 & 0x80)) ? 1 : 0; v |= l << b; } else v |= (p.lat[i] >> b & 1) << b; } return v; };
  let s = '<div class="k">VARIABLES GLOBALES</div>';
  try {
    const vals = sim.prog.watch();
    if (!vals.length) s += '<p class="mut">Aucune variable globale (déclare en global ce que tu veux surveiller).</p>';
    else { s += '<table class="reg">'; vals.forEach(([n, v], i) => { const info = engine.compiled.watchInfo[i]; let val; if (info.arr && v) { const a = Array.from(v).slice(0, 16); val = '{' + a.map(x => typeof x === 'number' ? (Number.isInteger(x) ? x : x.toFixed(2)) : '…').join(', ') + (v.length > 16 ? ', …' : '') + '}'; } else if (v && typeof v === 'object') val = '→ [' + v.o + ']'; else if (typeof v === 'number' && !Number.isInteger(v)) val = v.toPrecision(5); else val = v === null ? 'NULL' : v; s += `<tr><td><b>${esc(n)}</b></td><td class="mut">${esc(info.ty)}</td><td>${esc(val)}</td></tr>`; }); s += '</table>'; }
  } catch (e) { }
  s += '<div class="k" style="margin-top:10px">PORTS</div><table class="reg"><tr><th>Port</th><th>TRIS</th><th>LAT (écrit)</th><th>PORT (lu)</th></tr>';
  PORTS.forEach((P_, i) => s += `<tr><td>${P_}</td><td>${bits8(p.tris[i])}</td><td>${bits8(p.lat[i])}</td><td>${bits8(rd(i))}</td></tr>`);
  s += '</table><div class="k" style="margin-top:10px">REGISTRES</div><table class="reg">';
  const row = (n, v, note = '') => s += `<tr><td>${n}</td><td>${hx(v)}</td><td>${bits8(v)}</td><td class="mut">${note}</td></tr>`;
  const ps = (r.T0CON & 8) ? 1 : 2 << (r.T0CON & 7);
  row('T0CON', r.T0CON, `${r.T0CON & 0x80 ? 'ON' : 'OFF'} · ${r.T0CON & 0x40 ? '8' : '16'} bits · ${r.T0CON & 0x20 ? 'horloge EXTERNE' : 'Fosc/4'} · 1:${ps}`);
  s += `<tr><td>TMR0</td><td>${hx(p.t0.val, 4)}</td><td colspan=2>${p.t0.val}</td></tr>`;
  row('INTCON', r.INTCON, 'GIE PEIE T0IE INT0IE RBIE T0IF INT0IF RBIF');
  row('T1CON', r.T1CON); s += `<tr><td>TMR1</td><td>${hx(p.t1.val, 4)}</td><td colspan=2>${p.t1.val}</td></tr>`;
  row('T2CON', r.T2CON, 'TMR2 = ' + r.TMR2 + ' · PR2 = ' + r.PR2);
  row('PIR1', r.PIR1, 'PSPIF ADIF RCIF TXIF SSPIF CCP1IF TMR2IF TMR1IF'); row('PIE1', r.PIE1);
  row('SSPCON1', r.SSPCON1, `WCOL SSPOV SSPEN CKP SSPM · ${(r.SSPCON1 & 0x2F) === 0x28 ? 'I2C maître' : r.SSPCON1 & 0x20 ? 'actif' : 'éteint'}`); row('SSPCON2', r.SSPCON2, 'GCEN ACKSTAT ACKDT ACKEN RCEN PEN RSEN SEN'); row('SSPSTAT', r.SSPSTAT, 'SMP CKE D/A P S R/W UA BF'); row('SSPADD', r.SSPADD, 'SCL = ' + (p.fcy / (r.SSPADD + 1) / 1000).toFixed(1) + ' kHz'); row('SSPBUF', r.SSPBUF);
  row('CCPR1L', r.CCPR1L, `DC1B = ${r.CCP1CON >> 4 & 3} · T = ${(p.pwm().T / p.fcy * 1e6).toFixed(1)} µs · Th = ${(p.pwm().Th / p.fcy * 1e6).toFixed(1)} µs`);
  row('ADCON0', r.ADCON0, `AN${(r.ADCON0 >> 3) & 7} · ${r.ADCON0 & 1 ? 'ADON' : 'éteint'}${r.ADCON0 & 4 ? ' · conversion…' : ''}`);
  row('ADCON1', r.ADCON1, `${r.ADCON1 & 0x80 ? 'droite' : 'gauche'} · AN7…AN0 = ${PCFG[r.ADCON1 & 15]}`);
  const res = r.ADCON1 & 0x80 ? ((r.ADRESH & 3) << 8 | r.ADRESL) : (r.ADRESH << 2 | r.ADRESL >> 6);
  s += `<tr><td>ADRES</td><td>${hx(r.ADRESH)}:${hx(r.ADRESL)}</td><td colspan=2>${res}</td></tr></table>`;
  return s;
}
function Debug() {
  const [, setT] = useState(0);
  useEffect(() => { const i = setInterval(() => setT(t => t + 1), 200); return () => clearInterval(i); }, []);
  return <div className="tabbody mono" dangerouslySetInnerHTML={{ __html: debugHtml() }} />;
}

function Console() {
  const logs = useStore(s => s.logs);
  const ref = useRef();
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [logs]);
  return (
    <div className="term">
      <div className="termhd"><span>TERMINAL</span><button onClick={() => useStore.getState().clearLogs()}>EFFACER</button></div>
      <div className="termbody" ref={ref}>
        {!logs.length && <div className="log info">Appuie sur ▶ pour compiler et lancer le programme.</div>}
        {logs.map(l => <div key={l.id} className={'log ' + l.k}>{l.l ? <a onClick={() => useStore.getState().openAt(l.f || 'main.c', l.l)}>L{l.l}</a> : <span className="nol" />}<span>{l.m}</span></div>)}
      </div>
    </div>
  );
}

export default function Panel() {
  const tab = useStore(s => s.tab), state = useStore(s => s.state);
  const st = useStore.getState();
  const tabs = [['apercu', 'APERÇU'], ['cablage', 'CÂBLAGE'], ['instr', 'INSTRUMENTS'], ['debug', 'DEBUG'], ['memo', 'MÉMO']];
  const file = useStore(s => s.cur.f), dbg = useStore(s => s.dbg);
  const exam = useStore(s => s.exam);
  const running = state === 'run' || state === 'pause';
  const lessonId = useStore(s => s.lessonId);
  return (
    <aside className={'panel'}>
      <div className={'card tabs-card' + (tab === 'instr' || tab === 'debug' || (tab === 'apercu' && (LESSONS.find(l => l.id === lessonId) || {}).ctp) ? ' tall' : '')}>
        <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => useStore.setState({ tab: k })}>{l}</button>)}</div>
        {tab === 'apercu' && <Apercu />}{tab === 'cablage' && <Cablage />}{tab === 'instr' && <Instruments />}{tab === 'debug' && <Debug />}
        {tab === 'memo' && <div className="tabbody memo" dangerouslySetInnerHTML={{ __html: MEMO }} />}
      </div>
      <div className="card code-card">
        <button className="mxopen" onClick={() => st.setIde('split')}><Ic n="x" s={30} /><span><b>Ouvrir MPLAB X</b><small>écrire, compiler et déboguer {file}</small></span><i>→</i></button>
        <div className="row runrow">
          {!exam && <><button className="btn sm ghost" onClick={() => st.guideStart()}>Exemple guidé : le Debug</button><button className="btn sm ghost" onClick={() => useStore.setState({ examDlg: 'start' })}>CTP blanc</button></>}<span style={{ flex: 1 }} />
          {running && <button className="ib" title="Pause" aria-label="Pause" onClick={() => dbg ? (state === 'pause' ? st.dbgContinue() : st.dbgPause()) : st.togglePause()}>{state === 'pause' ? '▶' : '❚❚'}</button>}
          {(running || dbg) && <button className="ib" title="Arrêter" aria-label="Arrêter" onClick={() => st.halt()}>■</button>}
          <button className="run" title="Compiler et lancer (Ctrl+Entrée)" onClick={() => st.compileRun()}>▶ {running ? 'Relancer' : 'Lancer'}</button>
        </div>
        <Console />
      </div>
    </aside>
  );
}
