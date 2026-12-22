// ===================== Module I2C de l'IG2I : bus, composants et décodage des trames =====================
// Les niveaux de SDA et SCL sont enregistrés dans deux historiques [cycle, niveau] : l'oscilloscope lit ces historiques,
// il ne « connaît » pas le contenu des trames.

// Historiques : liste de [cycle, valeur] triée. Renvoie l'indice du dernier changement avant (ou à) C, -1 si aucun.
export function idxAt(h, C) { let lo = 0, hi = h.length - 1; if (hi < 0 || C < h[0][0]) return -1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (h[m][0] <= C) lo = m; else hi = m - 1; } return lo; }
export function pushH(h, C, v) { const l = h[h.length - 1]; if (l && l[1] === v) return; if (l && C <= l[0]) { l[1] = v; return; } h.push([C, v]); if (h.length > 60000) h.splice(0, 20000); }
const bcd = v => (Math.floor(v / 10) << 4) | v % 10, unbcd = v => (v >> 4) * 10 + (v & 15);

// ---------- DS1631 : capteur de température ----------
class DS1631 {
  constructor(b) { this.b = b; this.th = 0x0F00; this.tl = 0x0A00; this.nv = 0; this.por(); }
  por() { this.temp = 0xC400; this.cfg = 0x8C | this.nv; this.done = Infinity; this.run = false; this.out = null; this.outH = []; this.ptr = null; }
  get bits() { return 9 + ((this.cfg >> 2) & 3); }
  mask(v) { return v & (0xFFFF << (16 - this.bits)) & 0xFFFF; }
  convTime() { return 0.09375 * (1 << ((this.cfg >> 2) & 3)); }
  begin(C) { this.cfg &= 0x7F; this.done = C + this.convTime() * this.b.fcy; }
  level() { return this.out === null ? ((this.cfg & 2) ? 0 : 1) : this.out; }
  sync(C) {
    while (C >= this.done) {
      const t = this.done, s = v => (v & 0x8000) ? v - 65536 : v;
      const raw = Math.max(-55 * 256, Math.min(125 * 256, Math.round(this.b.ambient * 256)));
      this.temp = this.mask(raw & 0xFFFF); this.cfg |= 0x80;
      const T = s(this.temp), hi = s(this.mask(this.th)), lo = s(this.mask(this.tl)), act = (this.cfg & 2) ? 1 : 0;
      if (T >= hi) { this.cfg |= T > hi ? 0x40 : 0; this.out = act; } else if (T < lo) { this.cfg |= 0x20; this.out = 1 - act; } else if (this.out === null) this.out = 1 - act;
      pushH(this.outH, t, this.out);
      if (this.run && !(this.cfg & 1)) { this.cfg &= 0x7F; this.done = t + this.convTime() * this.b.fcy; } else this.done = Infinity;
    }
  }
  start(rw) { if (!rw) { this.ptr = null; } this.n = 0; return true; }
  write(v, C) {
    if (this.ptr === null) {
      this.ptr = v; this.n = 0;
      if (v === 0x51) { this.run = true; if (this.done === Infinity) this.begin(C); }
      else if (v === 0x22) { this.run = false; }
      else if (v === 0x54) { const o = this.outH; this.por(); this.outH = o; this.ptr = v; }
      else if (![0xAA, 0xA1, 0xA2, 0xAC].includes(v)) { this.b.warn('ds_cmd' + v, `DS1631 : commande 0x${hex(v)} inconnue (51, 22, AA, A1, A2, AC ou 54)`); return false; }
      return true;
    }
    const n = this.n++;
    if (this.ptr === 0xAC && n === 0) { this.cfg = (this.cfg & 0x90) | (v & 0x6F); this.nv = v & 3; }
    else if ((this.ptr === 0xA1 || this.ptr === 0xA2) && n < 2) { const k = this.ptr === 0xA1 ? 'th' : 'tl'; this[k] = n === 0 ? (v << 8) | (this[k] & 255) : (this[k] & 0xFF00) | v; }
    else this.b.warn('ds_more', 'DS1631 : octet en trop après la commande 0x' + hex(this.ptr));
    return true;
  }
  read() {
    const n = this.n++;
    if (this.ptr === null) return 0xFF;
    if (this.ptr === 0xAC) return this.cfg;
    const w = this.ptr === 0xAA ? this.temp : this.ptr === 0xA1 ? this.mask(this.th) : this.ptr === 0xA2 ? this.mask(this.tl) : 0xFFFF;
    return n === 0 ? w >> 8 : n === 1 ? w & 255 : 0xFF;
  }
  stop() { }
  next() { return this.done; }
}

// ---------- DS1307 : horloge temps réel ----------
class DS1307 {
  constructor(b) { this.b = b; this.por(); }
  por() { this.r = new Uint8Array(64); this.r.set([0x80, 0, 0, 1, 1, 1, 0, 3]); this.t0 = 0; this.ptr = 0; this.buf = this.r.slice(0, 8); }
  running() { return !(this.r[0] & 0x80); }
  tick() { // + 1 seconde
    const r = this.r; let s = unbcd(r[0] & 0x7F) + 1; if (s < 60) { r[0] = bcd(s); return; } r[0] = 0;
    let m = unbcd(r[1] & 0x7F) + 1; if (m < 60) { r[1] = bcd(m); return; } r[1] = 0;
    let day = false;
    if (r[2] & 0x40) { let h = unbcd(r[2] & 0x1F), pm = r[2] & 0x20; h++; if (h === 12) { if (pm) day = true; pm ^= 0x20; } if (h > 12) h = 1; r[2] = 0x40 | pm | bcd(h); }
    else { let h = unbcd(r[2] & 0x3F) + 1; if (h > 23) { h = 0; day = true; } r[2] = bcd(h); }
    if (!day) return;
    r[3] = (r[3] & 7) % 7 + 1; const y = unbcd(r[6]); let mo = unbcd(r[5]) || 1, d = unbcd(r[4]) + 1;
    if (d > [31, y % 4 ? 28 : 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1]) { d = 1; mo++; } if (mo > 12) { mo = 1; r[6] = bcd((y + 1) % 100); }
    r[4] = bcd(d); r[5] = bcd(mo);
  }
  sync(C) { if (!this.running()) { this.t0 = C; return; } while (C >= this.t0 + this.b.fcy) { this.t0 += this.b.fcy; this.tick(); } }
  // sortie SQW/OUT (drain ouvert + rappel) ; à 1 Hz les secondes changent sur le front descendant
  sqwF() { return (this.r[7] & 0x10) && this.running() ? [1, 4096, 8192, 32768][this.r[7] & 3] : 0; }
  level(C) { const f = this.sqwF(); if (!f) return (this.r[7] & 0x10) ? 1 : this.r[7] >> 7 & 1; const ph = (C - this.t0) / this.b.fcy * f; return ph - Math.floor(ph) < 0.5 ? 0 : 1; }
  start(rw, C) {
    if (!this.b.battery) { this.b.warn('rtc_bat', 'DS1307 : la pile ronde est enlevée, il ne répond pas (NACK). Sans pile, sa broche VBAT devrait être reliée à la masse.'); return false; }
    this.sync(C); this.buf = this.r.slice(0, 8); this.first = !rw; return true; }
  write(v, C) {
    if (this.first) { this.first = false; this.ptr = v & 0x3F; return true; }
    const p = this.ptr; this.ptr = (p + 1) & 0x3F;
    const M = [0xFF, 0x7F, 0x7F, 7, 0x3F, 0x1F, 0xFF, 0x93]; this.r[p] = p < 8 ? v & M[p] : v;
    if (p === 0) this.t0 = C; // la chaîne de division repart de zéro
    if (p < 7 && ((v & 15) > 9 || (p < 2 && (v & 0x7F) > 0x59))) this.b.warn('rtc_bcd', `DS1307 : 0x${hex(v)} n'est pas du BCD valide pour le registre 0x0${p} (ex. 45 s s'écrit 0x45)`);
    return true;
  }
  read() { const p = this.ptr; this.ptr = (p + 1) & 0x3F; return p < 7 ? this.buf[p] : this.r[p]; }
  stop() { }
  next(C) { const f = this.sqwF(); if (!f || !this.b.watch.sqw) return Infinity; const h = this.b.fcy / f / 2; return this.t0 + (Math.floor((C - this.t0) / h + 1e-9) + 1) * h; }
}

// ---------- 24LC256 : mémoire 32 Ko ----------
class EEPROM {
  constructor(b, n) { this.b = b; this.n = n; this.d = new Uint8Array(32768).fill(0xFF); this.por(); }
  por() { this.ptr = 0; this.busy = -1; this.page = null; this.last = null; }
  sync() { }
  start(rw, C) { this.page = null; if (C < this.busy) return false; this.k = rw ? 2 : 0; return true; }
  write(v) {
    if (this.k === 0) { this.ptr = (v & 0x7F) << 8; this.k = 1; return true; }
    if (this.k === 1) { this.ptr |= v; this.k = 2; this.base = this.ptr & ~63; this.page = []; return true; }
    this.page.push([this.ptr, v]); if (this.page.length === 65) this.b.warn('ee_page', '24LC256 : plus de 64 octets dans une même écriture : on réécrit le début de la page');
    if ((this.ptr & 63) === 63 && this.page.length < 64) this.cross = true;
    else if (this.cross) { this.cross = false; this.b.warn('ee_cross', '24LC256 : l\'écriture dépasse la fin de la page de 64 octets : la suite revient au début de la page'); }
    this.ptr = this.base | ((this.ptr + 1) & 63); return true;
  }
  read() { const v = this.d[this.ptr]; this.ptr = (this.ptr + 1) & 0x7FFF; return v; }
  stop(C) { this.cross = false; if (this.page && this.page.length) { for (const [a, v] of this.page) this.d[a] = v; this.last = this.page[0][0]; this.b.eeV++; this.busy = C + 5e-3 * this.b.fcy; } this.page = null; }
  next() { return Infinity; }
}

// ---------- MCP23008 : extension E/S 1 (8 LED) ----------
class MCP23008 {
  constructor(b) { this.b = b; this.por(); }
  por() { this.r = new Uint8Array(11); this.r[0] = 0xFF; this.ptr = 0; }
  get out() { return this.r[10] & ~this.r[0] & 255; }
  sync() { }
  start(rw) { this.first = !rw; return true; }
  adv() { if (!(this.r[5] & 0x20)) this.ptr = (this.ptr + 1) % 11; }
  write(v) {
    if (this.first) { this.first = false; this.ptr = v; if (v > 10) this.b.warn('mcp_reg', `MCP23008 : le registre 0x${hex(v)} n'existe pas (0x00 à 0x0A)`); return true; }
    const p = this.ptr; if (p === 9 || p === 10) { this.r[10] = v; if (this.r[0] === 0xFF) this.b.warn('mcp_dir', 'MCP23008 : toutes les broches sont encore en entrée (IODIR = 0xFF au démarrage) : écris 0x00 dans IODIR pour allumer les LED'); } else if (p < 7) this.r[p] = v; this.adv(); return true;
  }
  read() { const p = this.ptr; const v = p === 9 ? (this.out ^ (this.r[1] & this.r[0])) : p < 11 ? this.r[p] : 0; this.adv(); return v; }
  stop() { }
  next() { return Infinity; }
}
// ---------- PCF8574A : extension E/S 2 ----------
class PCF8574A {
  constructor(b) { this.b = b; this.por(); }
  por() { this.p = 0xFF; }
  sync() { } start() { return true; } write(v) { this.p = v; return true; } read() { return this.p; } stop() { } next() { return Infinity; }
}
const hex = v => v.toString(16).toUpperCase().padStart(2, '0');

// Micro-switchs relevés au TP du 9/12/2026 (scan du bus : 0x96, 0xA6, 0xA8, 0x40, 0x70) : 1 = A2, 2 = A1, 3 = A0, ON = 1
export const DEV = {
  temp: { name: 'DS1631', role: 'capteur de température', base: 0x48, dip: 3, max: 400e3 },
  rtc: { name: 'DS1307', role: 'horloge', base: 0x68, dip: null, max: 100e3 },
  ee1: { name: '24LC256', role: 'EPROM.1', base: 0x50, dip: 3, max: 400e3 },
  ee2: { name: '24LC256', role: 'EPROM.2', base: 0x50, dip: 4, max: 400e3 },
  es1: { name: 'MCP23008', role: 'extension E/S.1 (LED)', base: 0x20, dip: 0, max: 400e3 },
  es2: { name: 'PCF8574A', role: 'extension E/S.2', base: 0x38, dip: 0, max: 100e3 },
};
export class I2CBoard {
  constructor() {
    this.fcy = 1e6; this.ambient = 21.5; this.warn = () => { }; this.watch = { sqw: false }; this.battery = true; this.eeV = 0;
    this.dip = {}; for (const k in DEV) if (DEV[k].dip !== null) this.dip[k] = DEV[k].dip;
    this.temp = new DS1631(this); this.rtc = new DS1307(this); this.ee1 = new EEPROM(this, 1); this.ee2 = new EEPROM(this, 2); this.es1 = new MCP23008(this); this.es2 = new PCF8574A(this);
    this.reset(1e6);
  }
  reset(fcy) { this.fcy = fcy; for (const k in DEV) this[k].por(); this.sel = null; this.rw = 0; this.log = []; }
  addr(k) { return DEV[k].base | (this.dip[k] ?? 0); }
  sync(C) { this.temp.sync(C); this.rtc.sync(C); }
  next(C) { return Math.min(this.temp.next(), this.rtc.next(C)); }
  find(a) { const l = Object.keys(DEV).filter(k => this.addr(k) === a); if (l.length > 1) this.warn('i2c_dup', `Deux composants ont la même adresse 0x${hex(a)} : ils répondent en même temps. Change les micro-switchs.`); return l; }
  // début de trame, octets, fin : appelés par le contrôleur du PIC
  start() { this.wantAddr = true; }
  addrByte(v, C, f) {
    this.wantAddr = false; const a = v >> 1, l = this.find(a); this.rw = v & 1; this.sel = null; this.sync(C);
    for (const k of l) { if (f > DEV[k].max * 1.02) this.warn('i2c_f' + k, `SCL à ${(f / 1e3).toFixed(0)} kHz : le ${DEV[k].name} est limité à ${DEV[k].max / 1e3} kHz`); if (this[k].start(this.rw, C)) this.sel = this.sel || k; }
    return !!this.sel;
  }
  write(v, C, f) { if (this.wantAddr) return this.addrByte(v, C, f); if (!this.sel || this.rw) return false; return this[this.sel].write(v, C) !== false; }
  read(C) { return this.sel && this.rw ? this[this.sel].read(C) : 0xFF; }
  stop(C) { for (const k in DEV) if (this.sel === k || k === 'ee1' || k === 'ee2') this[k].stop(C); this.sel = null; this.wantAddr = false; }
}

// ---------- Décodage à partir des signaux seuls ----------
// scl, sda : historiques [cycle, niveau 0/1]. Renvoie les trames : { t0, t1, stop, restart, addr, rw, ackA, bytes: [{ v, ack, t0, t1, addr }] }
export function decodeI2C(scl, sda, from = -Infinity, to = Infinity) {
  const frames = []; let i = Math.max(0, idxAt(scl, from)), j = Math.max(0, idxAt(sda, from));
  if (!scl.length || !sda.length) return frames;
  let c = scl[i][1], d = sda[j][1], cur = null, bits = 0, v = 0, tb = 0; i++; j++;
  while (i < scl.length || j < sda.length) {
    const tc = i < scl.length ? scl[i][0] : Infinity, td = j < sda.length ? sda[j][0] : Infinity, t = Math.min(tc, td); if (t > to) break;
    if (td <= tc) { // SDA d'abord : SCL garde son ancien niveau
      const nd = sda[j++][1]; if (nd === d) continue;
      if (c === 1 && tc !== td) {
        if (nd === 0) { if (cur) { cur.t1 = t; cur.restart = true; } cur = { t0: t, t1: null, bytes: [], stop: false, restart: false }; frames.push(cur); bits = 0; v = 0; }
        else if (cur) { cur.t1 = t; cur.stop = true; cur = null; }
      }
      d = nd; continue;
    }
    const nc = scl[i++][1]; if (nc === c) continue; c = nc; if (!cur) continue;
    if (c === 1) { if (bits === 0) tb = t; if (bits < 8) v = (v << 1) | d; bits++; if (bits === 9) cur.bytes.push({ v, ack: d === 0, t0: tb, t1: t, tAck: t }); }
    else if (bits === 9) { cur.bytes[cur.bytes.length - 1].t1 = t; bits = 0; v = 0; }
  }
  for (const f of frames) if (f.bytes.length) { const a = f.bytes[0]; a.addr = true; f.addr = a.v >> 1; f.rw = a.v & 1; f.ackA = a.ack; }
  return frames;
}
