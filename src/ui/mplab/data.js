// Lecture des variables et des registres pour les fenêtres Variables et mémoire (sans effet de bord sur le PIC)
import { engine, PICM, SFR } from '../../state.js';
import CC from '../../engine/compiler.js';
import { SFR_ADDR } from '../../engine/project.js';
const { PORTS, PMASK } = PICM;
export const SFRS = Object.keys(SFR_ADDR).filter(n => SFR.regs[n]).sort();
export const hx = (v, w = 2) => (v >>> 0).toString(16).toUpperCase().padStart(w, '0');
export function readSfr(n) {
  const p = engine.sim?.pic; if (!p) return null; const r = p.reg, i = PORTS.indexOf(n.at(-1));
  if (i >= 0 && n.startsWith('LAT')) return p.lat[i]; if (i >= 0 && n.startsWith('TRIS')) return p.tris[i];
  if (i >= 0 && n.startsWith('PORT')) { let v = 0; for (let b = 0; b < 8; b++) { if (!(PMASK[i] >> b & 1)) continue; const pin = i * 8 + b; let l; if (!(p.tris[i] >> b & 1)) l = p.lat[i] >> b & 1; else if (p.isAnalog(pin)) l = 0; else l = p.bench.extLevel(pin, p) ?? (i === 1 && !(r.INTCON2 & 0x80) ? 1 : 0); v |= l << b; } return v; }
  const T = { TMR0: p.t0.val, TMR0L: p.t0.val & 255, TMR0H: p.t0.val >> 8, TMR1: p.t1.val, TMR1L: p.t1.val & 255, TMR1H: p.t1.val >> 8, ADRES: r.ADRESH << 8 | r.ADRESL };
  return T[n] ?? r[n] ?? 0;
}
const poke = (n, v) => { const w = engine.sim.pic.R; (w.w || w)[n]?.(v); };
const ty = t => t.k === 'int' ? { w: t.bits === 1 ? 8 : t.bits, s: !t.uns } : t.k === 'float' ? { flt: true } : { w: 16, ptr: true };
// adresses des variables : placées à la suite, comme le ferait l'éditeur de liens (valeurs indicatives)
export function addresses() {
  const c = engine.compiled; if (!c) return {}; if (c.addr) return c.addr; let a = 1; const o = {}, loc = {};
  c.watchInfo.forEach(w => { if (w.cnst) o[w.name] = null; else { o[w.name] = a; a += w.size; } }); (c.locals || []).forEach((l, i) => { loc[i] = a; a += CC.sizeOf(l.t) || 1; }); return c.addr = { g: o, l: loc, end: a };
}
// une ligne de la fenêtre Variables ; null si le nom n'existe pas ou n'est pas visible ici
export function look(name) {
  const sim = engine.sim; let m;
  if ((m = /^(\w+?)bits\.(\w+)$/.exec(name)) && SFR.bits[m[1] + 'bits']?.[m[2]]) { const [r, p, w] = SFR.bits[m[1] + 'bits'][m[2]], v = readSfr(r); return { type: 'SFR bit', addr: SFR_ADDR[r], v: v === null ? null : v >> p & (1 << w) - 1, w: w, set: x => poke(r, readSfr(r) & ~((1 << w) - 1 << p) | (x & (1 << w) - 1) << p) }; }
  if (SFR.regs[name]) { const w = SFR.regs[name].w; return { type: 'SFR', addr: SFR_ADDR[name], v: readSfr(name), w, set: x => poke(name, x), kids: Object.entries(SFR.bits[name + 'bits'] || {}).filter(([, d], i, a) => d[0] === name && a.findIndex(q => q[1][1] === d[1] && q[1][2] === d[2]) === i).map(([b]) => ({ n: b, full: `${name}bits.${b}` })) }; }
  if (!sim) return null;
  const idx = /^(\w+)\[(\d+)\]$/.exec(name), base = idx ? idx[1] : name, A = addresses(), F = sim.pic.S.F, f = F[F.length - 1], L = f?.v.get(base); let T, v, addr, set;
  if (L) { T = engine.compiled.locals[L[0]].t; v = L[1](); addr = A.l[L[0]]; set = L[2]; }
  else { const i = engine.compiled.watchInfo.findIndex(w => w.name === base); if (i < 0) return null; T = engine.compiled.watchInfo[i].t; v = sim.prog.watch()[i][1]; addr = A.g[base]; set = sim.prog.poke && (x => sim.prog.poke(i, x)); }
  if (T.k === 'arr') { const e = T.of, n = v?.length || 0; if (idx) return +idx[2] < n && e.k !== 'arr' ? { type: CC.tname(e), addr: addr && addr + idx[2] * CC.sizeOf(e), v: v[+idx[2]], ...ty(e), set: x => { v[+idx[2]] = x; } } : null; return { type: CC.tname(T), addr, text: e.k === 'int' && e.bits === 8 ? '"' + Array.from(v || []).map(c => c > 31 && c < 127 ? String.fromCharCode(c) : c ? '.' : '').join('') + '"' : '', kids: e.k === 'arr' ? [] : Array.from({ length: Math.min(n, 64) }, (_, i) => ({ n: `[${i}]`, full: `${base}[${i}]` })) }; }
  return { type: CC.tname(T), addr, v: T.k === 'ptr' ? null : v, text: T.k === 'ptr' ? v ? `→ [${v.o}]` : 'NULL' : null, ...ty(T), set: T.k === 'ptr' ? null : set };
}
export function fmt(r, base) {
  if (!r) return ''; if (r.text) return r.text; if (r.v === null || r.v === undefined) return ''; if (r.flt) return String(+r.v.toPrecision(7));
  const w = r.w || 8, u = w >= 32 ? r.v >>> 0 : r.v & (2 ** w - 1);
  if (base === 'dec') return String(r.v); if (base === 'bin') return '0b' + u.toString(2).padStart(w, '0'); if (base === 'char') return u > 31 && u < 127 ? `'${String.fromCharCode(u)}'` : `'\\x${hx(u)}'`;
  return '0x' + hx(u, Math.ceil(w / 4));
}
export const parseVal = s => { s = s.trim(); const c = /^'(.)'$/.exec(s); if (c) return c[1].charCodeAt(0); const v = /^0b[01]+$/i.test(s) ? parseInt(s.slice(2), 2) : /^0x[0-9a-f]+$/i.test(s) ? parseInt(s, 16) : /^-?\d*\.?\d+$/.test(s) ? +s : NaN; return Number.isFinite(v) ? v : null; };
// contenu de la mémoire de données (4 Ko) : variables aux adresses indicatives, registres aux vraies adresses
export function dataMem() {
  const m = new Uint8Array(4096), sim = engine.sim; if (!sim) return m; const c = engine.compiled, A = addresses();
  const wr = (a, t, v) => { if (a == null) return; if (t.k === 'arr') { const s = CC.sizeOf(t.of.k === 'arr' ? t.of.of : t.of); Array.from(v || []).forEach((x, i) => wr(a + i * s, t.of.k === 'arr' ? t.of.of : t.of, x)); return; } if (t.k === 'float') { const b = new Uint8Array(new Float32Array([v]).buffer); b.forEach((x, i) => { m[a + i & 4095] = x; }); return; } if (t.k !== 'int') return; for (let i = 0; i < (t.bits === 1 ? 1 : t.bits / 8); i++) m[a + i & 4095] = v >> 8 * i; };
  sim.prog.watch().forEach(([n, v], i) => wr(A.g[n], c.watchInfo[i].t, v)); for (const f of sim.pic.S.F) for (const [i, g] of f.v.values()) wr(A.l[i], c.locals[i].t, g());
  for (const n of SFRS) if (SFR.regs[n].w === 8) m[SFR_ADDR[n]] = readSfr(n); return m;
}
export const functions = src => { const t = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, m => m.replace(/[^\n]/g, ' ')), o = []; for (const m of t.matchAll(/^[ \t]*((?:[A-Za-z_][\w ]*[ *]+)(?:__interrupt\s*\([^)]*\)\s*)?)([A-Za-z_]\w*)\s*\(([^;{}()]*)\)\s*\{/gm)) if (!/^(else|return)\b/.test(m[1].trim()) && !['if', 'for', 'while', 'switch'].includes(m[2])) o.push({ n: m[2], a: m[3].trim(), r: m[1].trim(), l: t.slice(0, m.index).split('\n').length }); return o; };
