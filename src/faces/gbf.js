// Agilent 33220A : affichage, touches de fonction, clavier numérique, molette
import { ns } from './kit.js';
const SH = [['sine', 'Sine'], ['square', 'Square'], ['triangle', 'Ramp'], ['pulse', 'Pulse'], ['noise', 'Noise'], ['arb', 'Arb']], SOFT = i => 45 + i * 20.5, BLUE = '#26357f', INK = '#eef2ff';
const k2 = g => g.z === '50' ? 1 : 2;
export const value = (g, p) => p === 'freq' ? g.f : p === 'period' ? 1 / g.f : p === 'ampl' ? g.amp * k2(g) : p === 'offset' ? g.offset * k2(g) / 2 : p === 'duty' ? (g.duty ?? 0.5) * 100 : (g.sym ?? 0.5) * 100;
const setv = (st, p, v) => { const g = st.gbf, top = g.shape === 'triangle' ? 2e5 : 2e7, k = k2(g); if (!isFinite(v)) return;
  if (p === 'freq') st.setGbf({ f: +Math.min(top, Math.max(1e-1, v)).toPrecision(9) }); else if (p === 'period') { if (v > 0) st.setGbf({ f: +Math.min(top, Math.max(0.1, 1 / v)).toPrecision(9) }); }
  else if (p === 'ampl') st.setGbf({ amp: +(Math.min(10 * k, Math.max(0.01 * k / 2, v)) / k).toPrecision(6) }); else if (p === 'offset') { const m = 5 * k; st.setGbf({ offset: +(Math.min(m, Math.max(-m, v)) * 2 / k).toPrecision(6) }); }
  else if (p === 'duty') st.setGbf({ duty: Math.min(80, Math.max(20, v)) / 100 }); else st.setGbf({ sym: Math.min(100, Math.max(0, v)) / 100 }); };
const three = (s) => { const [a, b = ''] = s.split('.'); return a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (b ? '.' + b.replace(/(\d{3})(?=\d)/g, '$1,') : ''); };
const UN = { freq: [['MHz', 1e6], ['kHz', 1e3], ['Hz', 1], ['mHz', 1e-3]], period: [['s', 1], ['ms', 1e-3], ['µs', 1e-6], ['ns', 1e-9]], ampl: [['Vpp', 1], ['mVpp', 1e-3], ['Vrms', 'r'], ['mVrms', 'q']], offset: [['V', 1], ['mV', 1e-3]], duty: [['%', 1]], sym: [['%', 1]] };
export function show(g, p) { const v = value(g, p), a = Math.abs(v); if (p === 'freq') { const [k, u] = a >= 1e6 ? [1e6, 'MHz'] : a >= 1e3 ? [1e3, 'kHz'] : [1, 'Hz']; return [three((v / k).toFixed(7)), u, k]; } if (p === 'period') { const [k, u] = a >= 1 ? [1, 's'] : a >= 1e-3 ? [1e-3, 'ms'] : a >= 1e-6 ? [1e-6, 'µs'] : [1e-9, 'ns']; return [three((v / k).toFixed(4)), u, k]; } if (p === 'ampl') return a >= 1 ? [v.toFixed(3), 'Vpp', 1] : [(v * 1e3).toFixed(1), 'mVpp', 1e-3]; if (p === 'offset') return a >= 1 || a === 0 ? [v.toFixed(3), 'VDC', 1] : [(v * 1e3).toFixed(1), 'mVDC', 1e-3]; return [v.toFixed(p === 'duty' ? 0 : 1), '%', 1]; }
const params = g => ['freq', 'ampl', 'offset', ...(g.shape === 'square' ? ['duty'] : g.shape === 'triangle' ? ['sym'] : [])];
export function draw(p, s) {
  const g = s.gbf, u = s.gui, W = 261, H = 104, on = u.power !== false;
  p.rect(0, 0, W, H, '#8d8b84', { r: 7 }); p.rect(4, 4, W - 8, H - 8, p.grad(0, 0, 0, H, '#d9d4c6', '#cbc5b5'), { r: 4 }); p.rect(4, 4, 167, 53, '#5f5e5a', { r: 3 });
  p.text('✺', 11, 11, 7, { col: '#e8e6df' }); p.text('Agilent', 26, 11.4, 5.6, { col: '#efede6', w: 700, font: 'Georgia, serif' }); p.text('33220A', 40, 8.6, 3.4, { col: '#e8e6df', al: 'left' }); p.text('20MHz Function / Arbitrary Waveform Generator', 40, 12.8, 3.2, { col: '#e8e6df', al: 'left' }); p.text('LXI', 153, 10.6, 7, { col: '#e8e6df', w: 800, it: true });
  p.rect(29, 16, 136, 33, '#3f3e3c', { r: 3 }); p.rect(33, 18, 128, 29, on ? p.grad(0, 18, 0, 47, '#2a3b93', BLUE) : '#1a2140', { r: 0.8 });
  if (on) {
    const sh = SH.find(x => x[0] === g.shape)[1];
    p.text(g.on ? '' : 'Output Off', 36, 21, 3.2, { col: INK, al: 'left' }); p.text(g.z === '50' ? `${sh}, 50Ω Load` : `${sh}, High Z Load`, 159, 21, 3.4, { col: INK, al: 'right' });
    p.rect(35.5, 23.4, 123, 11.4, null, { r: 1.6, stroke: INK, lw: 0.4 });
    let labels; const hl = (i, t, y, sel) => { if (sel) p.rect(SOFT(i) - 9.6, y - 1.9, 19.2, 3.9, INK); p.text(t, SOFT(i), y, 3.3, { col: sel ? BLUE : INK, max: 19 }); };
    if (u.menu === 'wave') {
      const ps = params(g), cur = u.param === 'period' ? 'freq' : u.param;
      if (u.entry) { p.text(u.entry, 128, 29.3, 7.4, { col: INK, al: 'right', w: 600 }); labels = UN[u.param].map(x => x[0]); labels[5] = 'CANCEL'; labels.forEach((t, i) => t && hl(i, t, 43, false)); }
      else {
        const [t, un] = show(g, u.param); p.g.font = `600 7.4px "Helvetica Neue", Arial`; const w = p.g.measureText(t).width, x0 = 134 - w; p.text(t, x0, 29.3, 7.4, { col: INK, al: 'left', w: 600 }); p.text(un, 137, 29.8, 5, { col: INK, al: 'left', w: 600 });
        const idx = cursorIndex(t, u.digit); const pre = p.g; pre.font = `600 7.4px "Helvetica Neue", Arial`; const a = pre.measureText(t.slice(0, idx)).width, b = pre.measureText(t[idx] || '').width; p.rect(x0 + a, 33, b, 0.6, INK);
        ps.forEach((q, i) => { const nm = { freq: ['Freq', 'Period'], ampl: ['Ampl', 'HiLevel'], offset: ['Offset', 'LoLevel'], duty: ['Duty', 'Cycle'], sym: ['Symmetry', ''] }[q], two = q === 'freq'; hl(i, nm[0], 39.4, q === cur && !(two && u.param === 'period')); hl(i, nm[1], 43.6, (two && u.param === 'period') || (q === 'duty' && q === cur)); });
      }
    } else if (u.menu === 'util') { p.text('Utility', 97, 29.3, 5.4, { col: INK }); [['Output', 'Setup'], ['DC On', 'DC Off'], ['Sync', ''], ['I/O', ''], ['System', ''], ['', 'DONE']].forEach(([a, b], i) => { hl(i, a, 39.4, false); hl(i, b, 43.6, i === 1); }); }
    else { hl(0, 'Load', 39.4, g.z === '50'); hl(0, 'High Z', 43.6, g.z !== '50'); hl(1, 'Range', 39.4, false); hl(1, 'Auto', 43.6, true); hl(2, 'Normal', 39.4, true); hl(2, 'Invert', 43.6, false); hl(3, 'Adjust', 39.4, false); hl(3, 'Phase', 43.6, false); hl(5, 'DONE', 43.6, false); }
  }
  for (let i = 0; i < 6; i++) p.btn('s' + i, SOFT(i), 54.6, 13, 6, { fill: ['#5f7286', '#46586b'], r: 2, tip: 'Touche associée au menu au-dessus' });
  const F = ['#efebdf', '#d5cfbf'], L = ['#b6ff3a', '#86e015'], ink = '#2c2b28';
  p.btn('graph', 22, 58, 15, 9, { fill: F, label: 'Graph', size: 3.2, col: ink, r: 2.4 }); p.text('Local', 22, 65.6, 2.8, { col: '#555' });
  const wave = { sine: x => Math.sin(x * 6.283), square: x => x < 0.5 ? 1 : -1, triangle: x => 1 - 2 * x, pulse: x => x > 0.3 && x < 0.5 ? 1 : -1, noise: x => Math.sin(x * 91) * Math.sin(x * 47), arb: x => Math.sin(x * 9) * (1 - x) };
  SH.forEach(([id, t], i) => p.btn(id, SOFT(i), 70.5, 16.4, 12, { fill: F, lit: on && g.shape === id ? L : null, label: t, size: 3.2, col: ink, r: 2.4, sub: (x, y) => { const q = []; for (let k = 0; k <= 40; k++) q.push([x - 4 + k / 5, y - wave[id](k / 40) * 1.7 + 1]); p.line(q, ink, 0.5); } }));
  ['Mod', 'Sweep', 'Burst', 'Store/\nRecall', 'Utility', 'Help'].forEach((t, i) => p.btn(['mod', 'sweep', 'burst', 'store', 'utility', 'help'][i], SOFT(i), 87, 16.4, 11, { fill: F, lit: on && t === 'Utility' && u.menu !== 'wave' ? L : null, label: t, size: 3.2, col: ink, r: 2.4 }));
  p.g.beginPath(); p.g.arc(20, 80, 8, 0, 7); p.g.fillStyle = '#bcb6a6'; p.g.fill(); p.btn('pow', 20, 80, 10, 10, { fill: F, label: '⏻', size: 6, col: on ? '#1f7a50' : '#777', r: 5, tip: 'Marche / arrêt' });
  ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', '+/-'].forEach((t, i) => p.btn('k' + t, 184 + (i % 3) * 13.5, 13 + Math.floor(i / 3) * 12.6, 11, 8, { fill: F, label: t, size: 4, col: ink, r: 2.6 }));
  p.knob('dial', 238, 24, 13, { a: (u.dial || 0) * 0.35, col: ['#e6e1d3', '#b3ad9c'], mark: '#7c776a', tip: 'Molette : change le chiffre souligné' }); p.btn('left', 230.5, 47, 11, 7, { fill: F, label: '◀', size: 3.6, col: ink, r: 2.4, tip: 'Chiffre précédent' }); p.btn('right', 245.5, 47, 11, 7, { fill: F, label: '▶', size: 3.6, col: ink, r: 2.4, tip: 'Chiffre suivant' });
  p.btn('trigger', 188, 70.5, 17, 9, { fill: F, label: 'Trigger', size: 3.2, col: ink, r: 4 }); p.btn('output', 188, 87, 17, 9, { fill: F, lit: on && g.on ? L : null, label: 'Output', size: 3.4, col: ink, r: 4, tip: 'Active ou coupe la sortie' });
  p.text('Sync', 210, 71, 3.2, { col: ink }); p.bnc(210, 82, 5.4); p.text('Output', 243, 66, 3.2, { col: ink }); p.text('50 Ω', 243, 97, 2.8, { col: ink });
  // T BNC monté sur la sortie
  p.bnc(243, 85, 5.4); p.rect(230, 82, 26, 8, p.grad(0, 82, 0, 90, '#f2f2f0', '#8b8c8e', '#c9c9c7'), { r: 2 }); p.rect(239, 78, 8, 9, p.grad(239, 0, 247, 0, '#9b9c9e', '#f0f0ee', '#8b8c8e'), { r: 1.5 }); for (const x of [231.5, 254.5]) p.rect(x - 2.4, 80.4, 4.8, 11.2, p.grad(0, 80, 0, 92, '#e6e6e4', '#76777a', '#bdbdbb'), { r: 1 });
}
function cursorIndex(t, digit) { let seen = -1; for (let i = 0; i < t.length; i++) if (/\d/.test(t[i])) { seen++; if (seen === digit) return i; } return t.length - 1; }
const digits = t => (t.match(/\d/g) || []).length;
export function step(g, p, digit) { const [t, , k] = show(g, p), dot = t.replace(/,/g, '').indexOf('.'), neg = t[0] === '-' ? 1 : 0, int = (dot < 0 ? t.replace(/,/g, '').length : dot) - neg; return 10 ** (int - 1 - digit) * k; }
export function act(st, id) {
  const u = st.gui, g = st.gbf, U = q => st.setGui(q); if (id === 'pow') { U({ power: u.power === false }); if (u.power !== false) st.setGbf({ on: false }); return; } if (u.power === false) return;
  if (['sine', 'square', 'triangle'].includes(id)) { st.setGbf({ shape: id, ...(id === 'triangle' ? { f: Math.min(g.f, 2e5) } : {}) }); return U({ menu: 'wave', entry: '', param: ['duty', 'sym'].includes(u.param) ? 'freq' : u.param }); }
  if (id === 'output') return st.setGbf({ on: !g.on }); if (id === 'utility') return U({ menu: u.menu === 'wave' ? 'util' : 'wave', entry: '' });
  if (id === 'left' || id === 'right') return U({ digit: Math.max(0, Math.min(digits(show(g, u.param)[0]) - 1, u.digit + (id === 'left' ? -1 : 1))) });
  if (id[0] === 'k') { if (u.menu !== 'wave') return; const c = id.slice(1); let e = u.entry; if (c === '+/-') e = e.startsWith('-') ? e.slice(1) : '-' + e; else if (c !== '.' || !e.includes('.')) e += c; return U({ entry: e.slice(0, 12) }); }
  if (/^s\d$/.test(id)) {
    const i = +id[1];
    if (u.menu === 'util') return i === 0 ? U({ menu: 'setup' }) : i === 5 ? U({ menu: 'wave' }) : ns(st);
    if (u.menu === 'setup') return i === 0 ? st.setGbf({ z: g.z === '50' ? 'hiz' : '50' }) : i === 5 ? U({ menu: 'wave' }) : ns(st);
    if (u.entry) { if (i === 5) return U({ entry: '' }); const un = UN[u.param][i]; if (!un) return; const v = parseFloat(u.entry), c = 2 * Math.sqrt(g.shape === 'sine' ? 2 : g.shape === 'square' ? 1 : 3); setv(st, u.param, un[1] === 'r' ? v * c : un[1] === 'q' ? v * c / 1e3 : v * un[1]); return U({ entry: '' }); }
    const q = params(g)[i]; if (!q) return; return U({ param: q === 'freq' && u.param === 'freq' ? 'period' : q, digit: q === 'freq' && u.param !== 'freq' ? 0 : Math.min(u.digit, 1) });
  }
  if (id !== 'dial') ns(st);
}
export function turn(st, id, n) { const u = st.gui, g = st.gbf; if (id !== 'dial' || u.power === false || u.menu !== 'wave') return; setv(st, u.param, value(g, u.param) + n * step(g, u.param, u.digit)); st.setGui({ dial: (u.dial || 0) + n, entry: '' }); }
