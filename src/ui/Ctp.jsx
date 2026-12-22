import { useStore } from '../state.js';
import { statement } from '../engine/ctp.js';
import { EXO } from '../engine/exos.js';
import { calcText } from '../engine/exam.js';
export default function Ctp({ kind }) {
  const p = useStore(s => s.ctp[kind]), res = useStore(s => s.ctpRes), ans = useStore(s => s.ctpAns), state = useStore(s => s.state), exam = useStore(s => s.exam), st = useStore.getState(); if (!p) return null;
  const F = (k, l, ph) => <label key={k}><span>{l}</span><input value={ans[k] || ''} placeholder={ph} autoCapitalize="off" autoCorrect="off" onChange={e => useStore.setState({ ctpAns: { ...ans, [k]: e.target.value } })} /></label>, C = (k, l, a, b) => <div className="ch2" key={k}><span>{l}</span>{[[0, a], [1, b]].map(([v, t]) => <button key={v} className={'chip tog' + (ans[k] === v ? ' on' : '')} onClick={() => useStore.setState({ ctpAns: { ...ans, [k]: v } })}>{t}</button>)}</div>;
  return <div className="ctp">{p.calc && <><p className="sujet">A. {calcText(kind, p.calc)}</p><div className="ctpf">{kind === 'timer' ? F('ct', 'Temps (µs)', '') : <>{F('cT', 'T (µs)', '')}{F('cTh', 'Th (µs)', '')}</>}</div></>}<p className="sujet">{p.calc && 'B. '}{statement(p)}</p>
    {kind === 'trame' && <><div className="row"><button className="btn sm" onClick={() => st.ctpFrame()}>{state === 'run' ? '↻ Relancer la trame' : '▶ Lancer la trame'}</button><button className="btn sm ghost" onClick={() => useStore.setState({ zoom: 'bnc', inst: 'bnc' })}>⤢ Oscilloscope</button></div>
      <div className="ctpf">{F('addr', 'Adresse (7 bits, hexa)', '0x..')}{C('rw', '8e bit', 'Écriture', 'Lecture')}{C('ack', 'À l\'adresse', 'Pas de réponse', 'ACK')}{F('data', 'Données (hexa)', 'ex. A1 1E 00')}{F('fscl', 'Fréquence de SCL (kHz)', '')}{F('dur', 'Durée START → STOP (µs)', '')}</div></>}
    {exam ? <p className="mut small">{kind === 'trame' ? 'Tes réponses sont enregistrées toutes seules. Le décodage automatique de l\'oscilloscope est bloqué.' : 'Teste ton programme toi-même : la correction se fait quand tu rends la copie.'}</p> : <><div className="row"><button className="btn" onClick={() => st.ctpCheck(kind)}>Vérifier</button><button className="btn ghost" onClick={() => st.ctpDraw(kind)}>Autre tirage</button></div>
    {res && <ul className="res">{res.map((r, i) => <li key={i} className={r.ok ? 'ok' : 'ko'}><b>{r.ok ? '✓' : '✗'} {r.l}</b>{r.d && <span> — {r.d}</span>}</li>)}</ul>}
    {EXO[kind] && <p className="mut small">Le correcteur relance ton programme à part, avec ton câblage, et change lui-même les entrées (tension, fréquence, boutons, température…).</p>}
    {EXO[kind] && res && <details className="fix"><summary>Voir une correction</summary><pre>{EXO[kind].fix(p)}</pre></details>}
    {kind === 'trame' && <p className="mut small">Méthode : allume Ch 1 et Ch 2, 20 µs/, Norm, front descendant de C1, Single. Le décodage automatique est bloqué jusqu'à ta première réponse.</p>}
    <p className="mut small">Sujet inventé à partir du cours et des TP, pas un sujet officiel.</p></>}</div>;
}
