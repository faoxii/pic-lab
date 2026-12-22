// Exemple guidé : on apprend le Debug en le faisant. Chaque étape se valide quand le bon geste est fait.
import { useEffect, useRef } from 'react';
import { useStore } from '../../state.js';
import { fmt, look } from './data.js';
const S = () => useStore.getState(), val = () => S().dbg && S().state === 'pause' ? +fmt(look('n'), 'dec') : NaN, line = () => S().state === 'pause' ? S().curLine : 0;
const STEPS = [
  { t: <>Voici un petit programme : <b>n</b> augmente à chaque tour, et son carré sort sur PORTD. <b>Clique sur le numéro de ligne 18</b> : un carré rouge apparaît, c'est un point d'arrêt.</>, ok: g => (S().bps[S().fkey(g.id, 'exemple.c')] || []).includes(18) },
  { t: <>Clique sur <b>Debug Main Project</b> (le bouton jaune). Le programme se compile, part dans le PIC, puis s'arrête sur ta ligne.</>, hi: 'debug', ok: () => S().dbg && line() === 18 },
  { t: <>La flèche verte montre la ligne qui <b>va</b> s'exécuter. En bas, dans <b>Variables</b>, écris <b>n</b> dans « Enter new watch » puis Entrée.</>, on: () => useStore.setState({ bottom: 'Variables' }), ok: () => S().watches.some(w => w.n === 'n') },
  { t: <>n vaut 1. Clique sur <b>Continue</b> (F5) : le programme refait un tour et s'arrête au même endroit. n passe à 2.</>, hi: 'cont', ok: (g, a) => val() > a },
  { t: <>Clique sur <b>Step Into</b> (F7) : tu entres dans la fonction carre(). (Step Over, F8, l'exécuterait sans entrer.)</>, hi: 'into', ok: () => line() === 8 || line() === 9 },
  { t: <>x apparaît dans Variables, c'est une variable de la fonction. Clique sur <b>Step Out</b> (Ctrl+F7) pour en sortir.</>, hi: 'out', ok: () => line() > 11 },
  { t: <>Tu peux aussi changer une valeur : <b>double-clique sur la valeur de n</b>, écris 20, puis Entrée.</>, ok: () => val() >= 20 },
  { t: <>Maintenant sans point d'arrêt : reclique sur la <b>ligne 18</b> pour l'enlever, puis sur <b>Continue</b>. Le programme tourne librement.</>, hi: 'cont', ok: () => S().dbg && S().state === 'run' },
  { t: <>Pendant qu'il tourne, on ne peut rien lire. Clique sur <b>Pause</b> : il s'arrête où il est et les valeurs reviennent.</>, hi: 'pause', ok: () => S().dbg && S().state === 'pause' },
  { t: <>Pour finir, clique sur <b>Finish Debugger Session</b>, le carré rouge.</>, hi: 'finish', ok: () => !S().dbg },
  { t: <><b>C'est tout.</b> À retenir : point d'arrêt → Debug → regarder → Continue ou pas à pas → Finish. « Terminer » efface l'exemple et te rend ton projet.</>, ok: () => false },
];
export default function Guide() {
  const g = useStore(s => s.guide), i = g?.i, before = useRef();
  useEffect(() => {
    if (i === undefined) return; const st = STEPS[i], n0 = val(); st.on?.(); useStore.setState({ hi: st.hi || '' }); before.current = st.ok(S().guide, n0);
    const t = setInterval(() => { const x = S().guide; if (!x) return; const ok = st.ok(x, n0); if (ok && !before.current) useStore.setState({ guide: { ...x, i: i + 1 } }); before.current = ok; }, 150);
    return () => clearInterval(t);
  }, [i]);
  if (!g) return null; const last = i === STEPS.length - 1;
  return <div className="mx-guide" role="status"><b className="n">{i + 1}/{STEPS.length}</b><p>{STEPS[i].t}</p>{!last && <button onClick={() => useStore.setState({ guide: { ...g, i: i + 1 } })}>Passer</button>}<button onClick={() => S().guideEnd()}>{last ? 'Terminer' : 'Quitter'}</button></div>;
}
