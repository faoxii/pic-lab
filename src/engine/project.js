// Projet façon MPLAB X : assemble les fichiers sources en un seul texte pour le compilateur, avec la correspondance des lignes
export const isC = f => /\.c$/i.test(f.name), isH = f => /\.h$/i.test(f.name);
export function assemble(files) {
  const on = files.filter(f => !f.out), cs = on.filter(f => isC(f) && !f.excl), hs = new Map(on.filter(isH).map(f => [f.name.toLowerCase(), f]));
  if (cs.length === 1 && !hs.size) return { src: cs[0].text, map: null, first: cs[0].name, mains: +hasMain(cs[0].text) };
  const out = [], map = [], seen = new Set();
  const add = (f, depth) => f.text.replace(/\r\n?/g, '\n').split('\n').forEach((l, i) => {
    const m = /^\s*#\s*include\s*["<]([^">]+)[">]/.exec(l), h = m && hs.get(m[1].split(/[\\/]/).pop().toLowerCase());
    if (h && depth < 12) { if (!seen.has(h.name)) { seen.add(h.name); add(h, depth + 1); } return; }
    out.push(l); map.push({ f: f.name, n: i + 1 });
  });
  cs.forEach(f => add(f, 0));
  return { src: out.join('\n'), map, first: cs[0]?.name || '', mains: cs.filter(f => hasMain(f.text)).length };
}
const strip = s => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
export const hasMain = s => /\bmain\s*\([^;{]*\)\s*\{/.test(strip(s));
// Ligne du texte assemblé → fichier et ligne d'origine, et l'inverse
export const locate = (A, n) => A && A.map ? A.map[n - 1] || { f: A.first, n: 1 } : { f: A?.first || 'main.c', n };
export const global_ = (A, f, n) => A.map ? A.map.findIndex(x => x.f === f && x.n === n) + 1 : f === A.first ? n : 0;

// Bits de configuration du PIC18F452 : [adresse, champ, valeur effacée, { option: code }, décalage, largeur, rôle]
const onoff = { ON: 0, OFF: 1 }, act = { OFF: 0, ON: 1 }, T = 'Code Protection bit', W = 'Write Protection bit', R = 'Table Read Protection bit';
export const CONFIG = [
  [0x300001, 'OSC', 'RCIO', { LP: 0, XT: 1, HS: 2, RC: 3, EC: 4, ECIO: 5, HSPLL: 6, RCIO: 7 }, 0, 3, 'Oscillator Selection bits'],
  [0x300001, 'OSCS', 'OFF', onoff, 5, 1, 'Oscillator System Clock Switch Enable bit'],
  [0x300002, 'PWRT', 'OFF', onoff, 0, 1, 'Power-up Timer Enable bit'],
  [0x300002, 'BOR', 'ON', act, 1, 1, 'Brown-out Reset Enable bit'],
  [0x300002, 'BORV', '25', { 45: 0, 42: 1, 27: 2, 25: 3 }, 2, 2, 'Brown-out Reset Voltage bits'],
  [0x300003, 'WDT', 'ON', act, 0, 1, 'Watchdog Timer Enable bit'],
  [0x300003, 'WDTPS', '128', { 1: 0, 2: 1, 4: 2, 8: 3, 16: 4, 32: 5, 64: 6, 128: 7 }, 1, 3, 'Watchdog Timer Postscale Select bits'],
  [0x300005, 'CCP2MUX', 'ON', act, 0, 1, 'CCP2 Mux bit'],
  [0x300006, 'STVR', 'ON', act, 0, 1, 'Stack Full/Underflow Reset Enable bit'],
  [0x300006, 'LVP', 'ON', act, 2, 1, 'Low Voltage ICSP Enable bit'],
  ...[0, 1, 2, 3].map(i => [0x300008, 'CP' + i, 'OFF', onoff, i, 1, T]), [0x300009, 'CPB', 'OFF', onoff, 6, 1, 'Boot Block ' + T], [0x300009, 'CPD', 'OFF', onoff, 7, 1, 'Data EEPROM ' + T],
  ...[0, 1, 2, 3].map(i => [0x30000A, 'WRT' + i, 'OFF', onoff, i, 1, W]), [0x30000B, 'WRTC', 'OFF', onoff, 5, 1, 'Configuration Register ' + W], [0x30000B, 'WRTB', 'OFF', onoff, 6, 1, 'Boot Block ' + W], [0x30000B, 'WRTD', 'OFF', onoff, 7, 1, 'Data EEPROM ' + W],
  ...[0, 1, 2, 3].map(i => [0x30000C, 'EBTR' + i, 'OFF', onoff, i, 1, R]), [0x30000D, 'EBTRB', 'OFF', onoff, 6, 1, 'Boot Block ' + R],
];
// Valeurs des #pragma config d'un programme
export function configOf(src) {
  const o = {}; for (const m of strip(src || '').matchAll(/^\s*#\s*pragma\s+config\s+(.*)$/gm)) for (const p of m[1].split(',')) { const [k, v] = p.split('=').map(x => (x || '').trim().toUpperCase()); if (k && v) o[k] = v; }
  return Object.fromEntries(CONFIG.map(([, f, d, opt]) => [f, o[f] in opt ? o[f] : d]));
}
export const configSource = v => ['// PIC18F452 Configuration Bit Settings', '', "// 'C' source line config statements", '', ...CONFIG.map(([, f, , , , , r]) => `#pragma config ${f} = ${v[f]}`.padEnd(32) + `// ${r}`), '', '// #pragma config statements should precede project file includes.', '', '#include <xc.h>'].join('\n');

// Adresses des registres (documentation du PIC18F452)
const at = (hi, s) => s.split(' ').map((n, i) => [n, hi - i]);
export const SFR_ADDR = Object.fromEntries([...at(0xFFF, 'TOSU TOSH TOSL STKPTR PCLATU PCLATH PCL TBLPTRU TBLPTRH TBLPTRL TABLAT PRODH PRODL INTCON INTCON2 INTCON3 INDF0 POSTINC0 POSTDEC0 PREINC0 PLUSW0 FSR0H FSR0L WREG INDF1 POSTINC1 POSTDEC1 PREINC1 PLUSW1 FSR1H FSR1L BSR INDF2 POSTINC2 POSTDEC2 PREINC2 PLUSW2 FSR2H FSR2L STATUS TMR0H TMR0L T0CON'), ...at(0xFD3, 'OSCCON LVDCON WDTCON RCON TMR1H TMR1L T1CON TMR2 PR2 T2CON SSPBUF SSPADD SSPSTAT SSPCON1 SSPCON2 ADRESH ADRESL ADCON0 ADCON1'), ...at(0xFBF, 'CCPR1H CCPR1L CCP1CON CCPR2H CCPR2L CCP2CON'), ...at(0xFB3, 'TMR3H TMR3L T3CON'), ...at(0xFAF, 'SPBRG RCREG TXREG TXSTA RCSTA'), ...at(0xFA9, 'EEADR EEDATA EECON2 EECON1'), ...at(0xFA2, 'IPR2 PIR2 PIE2 IPR1 PIR1 PIE1'), ...at(0xF96, 'TRISE TRISD TRISC TRISB TRISA'), ...at(0xF8D, 'LATE LATD LATC LATB LATA'), ...at(0xF84, 'PORTE PORTD PORTC PORTB PORTA'), ['ADRES', 0xFC3], ['TMR0', 0xFD6], ['TMR1', 0xFCE], ['TMR3', 0xFB2], ['CCPR1', 0xFBE]]);
