// Petit écran (téléphone) : textures et ombres allégées, caméra et gestes adaptés
const W = typeof window === 'undefined' ? null : window;
export const SMALL = !!W && Math.min(W.innerWidth, W.innerHeight) <= 600;
// Au doigt, glisser déplace toujours la vue : rien ne se règle ni ne se débranche en passant, il faut toucher.
// Le type vient de l'appui, car l'événement click ne le donne pas dans tous les navigateurs.
let touch = false, x0 = 0, y0 = 0, slid = false;
if (W) {
  W.addEventListener('pointerdown', e => { touch = e.pointerType === 'touch'; x0 = e.clientX; y0 = e.clientY; slid = false; }, true);
  W.addEventListener('pointermove', e => { if (touch && Math.hypot(e.clientX - x0, e.clientY - y0) > 14) slid = true; }, true);
}
export const finger = () => touch;
export const sliding = () => touch && slid;
// Un doigt bouge toujours un peu : tolérance plus large qu'à la souris
export const tapped = e => touch ? !slid : e.delta <= 6;
