// CTP blanc : bandeau avec le chrono et les parties, écran de départ, bilan
import { useEffect, useState } from 'react';
import { useStore } from '../state.js';
import { NAME, calcText, correction, statement } from '../engine/exam.js';
const S = () => useStore.getState(), close = () => useStore.setState({ examDlg: null }), fr = v => String(v).replace('.', ',');
const hms = s => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
export function ExamBar() {
  const e = useStore(s => s.exam), [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!e?.end) return; let n = 0; const t = setInterval(() => { setNow(Date.now()); if (S().examDlg === 'wait') return; if (Date.now() >= S().exam?.end) S().examFinish(); else if (++n % 5 === 0) S().examSave(); }, 1000); return () => clearInterval(t); }, [e?.end]);
  if (!e) return null; const left = Math.max(0, Math.round((e.end - Math.max(now, e.t0)) / 1000));
  return <div className="exbar" role="region" aria-label="CTP blanc"><b className={'extime' + (left < 600 ? ' low' : '')} title="Temps restant">{hms(left)}</b>
    <div className="exparts">{e.parts.map((p, i) => <button key={i} className={i === e.i ? 'on' : ''} aria-current={i === e.i} onClick={() => S().examGo(i)}><b>{i + 1}. {NAME[p.kind]}</b><small>{fr(p.pts)} pts · ~{p.min} min</small></button>)}</div>
    <button className="exend" onClick={() => useStore.setState({ examDlg: 'end' })}>Rendre</button></div>;
}
const Box = ({ children, w, title }) => <div className="modal"><div className="card mbox exbox" role="dialog" aria-label={title} style={{ maxWidth: w }}><h2>{title}</h2>{children}</div></div>;
function Start() {
  const [min, setMin] = useState(120), [nb, setNb] = useState(2), hist = useStore(s => s.examHist);
  const R = (v, set, L) => <div className="row">{L.map(([k, l]) => <button key={k} className={'chip tog' + (v === k ? ' on' : '')} aria-pressed={v === k} onClick={() => set(k)}>{l}</button>)}</div>;
  return <Box title="CTP blanc" w={560}><ol className="exl"><li><b>Timer</b> : un calcul et un programme (3 pts)</li><li><b>PWM</b> : calculer T et Th, puis un programme (4 pts)</li><li><b>Trame I2C</b> : la lire à l'oscilloscope (5 pts)</li><li><b>{nb === 1 ? 'Un exercice' : 'Deux exercices'}</b> qui {nb === 1 ? 'mélange' : 'mélangent'} les éléments (8 pts{nb === 2 && ', 4 chacun'})</li></ol>
    <div className="k">DURÉE</div>{R(min, setMin, [[120, '2 h, comme le vrai'], [60, '1 h'], [30, '30 min']])}<div className="k" style={{ marginTop: 10 }}>EXERCICES À LA FIN</div>{R(nb, setNb, [[2, 'Deux (5 exercices en tout)'], [1, 'Un seul, plus long']])}
    <p className="mut small" style={{ margin: '12px 0' }}>Tu as droit au Mémo et à tes projets MPLAB X. Les corrections, « Câbler pour moi » et les explications en français des erreurs sont cachés. Le chrono continue si tu fermes la page. Sujets et barème inventés, pas officiels.</p>
    {hist.length > 0 && <p className="small">Tes notes : {hist.slice(-6).map(h => `${fr(h.note)}/20`).join(' → ')}</p>}
    <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn ghost" onClick={close}>Annuler</button><button className="btn navy" onClick={() => S().examStart({ min, nb })}>Commencer</button></div></Box>;
}
function Result() {
  const r = useStore(s => s.examRes); if (!r) return null;
  return <Box title={`${fr(r.note)} / 20`} w={760}><p className="mut">Rendu après {r.used} min sur {r.min}.</p><div className="exres">{r.parts.map((p, i) => { const fix = correction(p); return <section key={i}><h3>{i + 1}. {NAME[p.kind]} <span>{fr(p.pts)} / {fr(p.max)}</span></h3><p className="small">{statement(p.task)}</p>{p.task.calc && <p className="small">{calcText(p.kind, p.task.calc)}</p>}
    {p.vu ? <ul className="res">{p.res.map((x, j) => <li key={j} className={x.ok ? 'ok' : 'ko'}><b>{x.ok ? '✓' : '✗'} {x.l}</b>{x.d && <span> — {x.d}</span>}</li>)}</ul> : <p className="mut">Partie pas commencée.{p.task.calc && ` Le calcul : ${p.res.filter(x => /^Calcul/.test(x.l)).map(x => x.d).join(' · ')}`}</p>}{fix && <details className="fix"><summary>Voir une correction</summary><pre>{fix}</pre></details>}</section>; })}</div>
    <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}><button className="btn ghost" onClick={() => useStore.setState({ examDlg: 'start' })}>Refaire un CTP</button><button className="btn navy" onClick={close}>Fermer</button></div></Box>;
}
export function ExamDialogs() {
  const d = useStore(s => s.examDlg), e = useStore(s => s.exam);
  if (d === 'start') return <Start />; if (d === 'res') return <Result />; if (d === 'wait') return <Box title="Correction en cours…" w={360}><p>Tes programmes sont relancés et testés.</p></Box>;
  if (d === 'end' && e) { const no = e.parts.filter((p, i) => !e.work[i] && i !== e.i); return <Box title="Rendre ta copie ?" w={420}><p>{no.length ? `Pas encore commencé : ${no.map(p => NAME[p.kind]).join(', ')}. ` : ''}Tu ne pourras plus rien changer.</p><div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn ghost" onClick={close}>Continuer</button><button className="btn navy" onClick={() => S().examFinish()}>Rendre</button></div></Box>; }
  return null;
}
