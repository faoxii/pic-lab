// Outils de dessin des façades. Tout est en millimètres d'instrument ; chaque commande dessinée s'inscrit dans « hots »,
// ce qui garantit que la zone cliquable est exactement ce que l'on voit (en 2D comme sur l'objet 3D).
export const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
export class Pen {
  constructor(g, press) { this.g = g; this.hots = []; this.press = press; }
  rect(x, y, w, h, fill, { r = 0, stroke, lw = 0.4 } = {}) { const g = this.g; g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } }
  line(pts, col, lw = 0.4) { const g = this.g; g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
  text(s, x, y, size, { col = '#222', al = 'center', w = 500, font = SANS, ls = 0, max, it } = {}) { const g = this.g; g.fillStyle = col; g.font = `${it ? 'italic ' : ''}${w} ${size}px ${font}`; g.letterSpacing = ls + 'px'; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y, max); g.letterSpacing = '0px'; }
  hot(o) { this.hots.push(o); }
  grad(x0, y0, x1, y1, ...c) { const k = this.g.createLinearGradient(x0, y0, x1, y1); c.forEach((v, i) => k.addColorStop(i / (c.length - 1), v)); return k; }
  btn(id, x, y, w, h, { fill = ['#5a5a5c', '#3f3f41'], label, size = 3, col = '#222', r = 1, tip, lit, sub } = {}) { // x, y : centre
    const g = this.g, dn = this.press === id, X = x - w / 2, Y = y - h / 2;
    this.rect(X - 0.5, Y - 0.4, w + 1, h + 1.3, 'rgba(0,0,0,.42)', { r: r + 0.5 });
    if (lit) { g.save(); g.shadowColor = lit[0]; g.shadowBlur = 14; this.rect(X, Y, w, h, lit[0], { r }); g.restore(); }
    const f = lit || fill, o = dn ? 0.5 : 0; this.rect(X, Y + o, w, h, this.grad(0, Y, 0, Y + h, ...(dn ? [f[1], f[0]] : f)), { r }); this.rect(X + 0.35, Y + o + 0.35, w - 0.7, h * 0.4, `rgba(255,255,255,${dn ? 0.05 : 0.2})`, { r: r * 0.8 });
    if (label) label.split('\n').forEach((t, i, a) => this.text(t, x, y + o + (i - (a.length - 1) / 2) * size * 1.05 + (sub ? -h * 0.2 : 0), size, { col, w: 700, max: w - 0.8 })); if (sub) sub(x, y + o + h * 0.18);
    this.hot({ id, k: 'btn', x: X - 0.6, y: Y - 0.6, w: w + 1.2, h: h + 1.2, tip });
  }
  knob(id, x, y, r, { a = 0, col = ['#6b6b6e', '#2c2c2e'], tip, mark = '#eee', push, notch } = {}) {
    const g = this.g; g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 10; g.shadowOffsetY = 4; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = col[1]; g.fill(); g.restore();
    g.beginPath(); for (let i = 0; i <= 72; i++) { const t = i / 72 * Math.PI * 2, q = r * (i % 2 ? 1 : 0.95); g.lineTo(x + q * Math.cos(t), y + q * Math.sin(t)); } g.fillStyle = this.grad(x, y - r, x, y + r, col[0], col[1]); g.fill();
    g.beginPath(); g.arc(x, y, r * 0.8, 0, 7); g.fillStyle = this.grad(x - r, y - r, x + r, y + r, col[0], col[1]); g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 0.3; g.stroke();
    if (notch) for (let i = 0; i < 10; i++) { const t = a + i * Math.PI / 5; this.line([[x + Math.cos(t) * r * 0.86, y + Math.sin(t) * r * 0.86], [x + Math.cos(t) * r * 0.99, y + Math.sin(t) * r * 0.99]], 'rgba(60,60,62,.55)', r * 0.07); }
    if (mark) this.line([[x + Math.sin(a) * r * 0.3, y - Math.cos(a) * r * 0.3], [x + Math.sin(a) * r * 0.9, y - Math.cos(a) * r * 0.9]], mark, r * 0.13);
    this.hot({ id, k: 'knob', x: x - r, y: y - r, w: 2 * r, h: 2 * r, cx: x, cy: y, r, a, col, mark, tip, push });
  }
  bnc(x, y, r) { const g = this.g; g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = this.grad(x - r, y - r, x + r, y + r, '#f0f0ee', '#77787a', '#d2d2d0'); g.fill(); g.restore(); this.rect(x - r * 1.18, y - r * 0.14, r * 2.36, r * 0.28, '#a9aaab', { r: 0.4 }); for (const [k, c] of [[0.86, '#8f9092'], [0.74, '#2b2b2d'], [0.5, '#efece4'], [0.14, '#c39a3c']]) { g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fillStyle = c; g.fill(); } }
}
export const hit = (hots, x, y) => { for (let i = hots.length - 1; i >= 0; i--) { const h = hots[i]; if (h.k === 'knob' ? Math.hypot(x - h.cx, y - h.cy) <= h.r : x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; } return null; };
export const ns = st => st.say('Cette fonction du vrai appareil n\'est pas simulée ici.');
