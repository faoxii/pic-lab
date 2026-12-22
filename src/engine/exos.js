// Exercices complets du CTP : énoncé tiré au hasard, correction, et correcteur automatique.
// Le correcteur relance le programme sur un banc séparé, agit sur les entrées (tension, fréquence, boutons, touches, température) et regarde les sorties.
// Sujets inventés à partir des TP et d'un exercice de CTP de 2016 (timer, puis mesure analogique cadencée) : pas des sujets officiels.
import CC from './compiler.js';
import PICM from './machine.js';
import { TEMPO, LCD, I2C_LIB, CLAVIER, SEG_DEFS, SEG_FUNCS } from './lessons.js';
const pick = (l, r) => l[Math.floor(r() * l.length)], fr = v => String(v).replace('.', ',');
export const H = '#include <xc.h>\n#pragma config OSC = XT\n#pragma config WDT = OFF\n', AN = [0, 1, 3, 4], ANPIN = ['RA0', 'RA1', 'RA3', 'RA5'];
const ms = v => v >= 1000 ? `${fr(v / 1000)} s` : `${v} ms`;
// réglage du timer 0 : le plus petit prédiviseur qui tient sur 16 bits
const t0 = t => { let k = 0, d = 1; while (t / d > 65536) { d *= 2; k++; } return { d, con: d === 1 ? 0x88 : 0x80 | (k - 1), n: Math.round(t / d) }; };
export const T0 = t => { const x = t0(t); return { init: `T0CON = 0x${x.con.toString(16)};          // Timer0, 16 bits, prédiviseur 1:${x.d}\n    TMR0 = 65536 - ${x.n};             // ${x.n} x ${x.d} us = ${t / 1000} ms\n    INTCONbits.TMR0IE = 1;\n    INTCONbits.GIE = 1;`, load: `TMR0 = 65536 - ${x.n};` }; };
const NOMBRE = `
// affiche un entier sur le LCD
void lcd_nombre(unsigned int n)
{
    char c[5];
    unsigned char nb = 0;
    do { c[nb] = '0' + (n % 10); n = n / 10; nb++; } while (n != 0);
    while (nb > 0) { nb--; lcd_char(c[nb]); }
}
`;
const NOTES = [['Do', 262], ['Ré', 294], ['Mi', 330], ['Fa', 349], ['Sol', 392], ['La', 440], ['Si', 494], ['Do aigu', 524]];
const near = (v, ref, tol) => v !== null && isFinite(v) && Math.abs(v - ref) <= tol;

// Banc de correction
export class Rig {
  constructor(code, wiring, modules, fosc, prep) {
    const c = CC.compile(code, PICM.SFR), b = this.b = new PICM.Bench(); b.active = new Set(modules); this.err = null;
    for (const m of modules) for (const s in b.wiring[m]) b.wiring[m][s] = wiring[m]?.[s] ?? null;
    b.rebuild(); prep?.(b); this.sim = new PICM.Sim(b, (k, m) => { if (k === 'error') this.err = m; }); this.sim.load(c, c.xtal || fosc); this.sim.start(); this.pic = this.sim.pic;
  }
  go(t) { const n = t * this.pic.fcy / 1000; for (let i = 0; i < n && !this.err; i += 5000) this.sim.runCycles(Math.min(5000, n - i)); return this; }
  inp() { this.pic.inputsChanged(); return this; }
  press(i) { this.b.bp[i] = 1; this.inp().go(120); this.b.bp[i] = 0; return this.inp().go(80); }
  // texte le plus souvent présent : évite de lire le LCD pendant une écriture
  lcd() { const n = {}; for (let i = 0; i < 11; i++) { this.go(23); const s = [0, 1].map(l => Array.from({ length: 16 }, (_, c) => String.fromCharCode(this.b.lcd.charAt(l, c) & 255)).join('')).join(' '); n[s] = (n[s] || 0) + 1; } return Object.keys(n).sort((a, b) => n[b] - n[a])[0]; }
  seg(t = 120) { // nombre lu sur les 4 afficheurs, null si illisible
    const C = this.pic.S; this.b.segFrame(C.C); this.go(t); const F = this.b.segFrame(C.C), D = [0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F]; let n = 0;
    for (const d of F) { const max = Math.max(...d.slice(0, 7)); if (max < 0.01) continue; let m = 0; d.slice(0, 7).forEach((v, k) => { if (v > max * 0.4) m |= 1 << k; }); const q = D.indexOf(m); if (q < 0) return null; n = n * 10 + q; } return n;
  }
  steps(p) { const h = (this.b.hist[p] || []).slice(-14), d = h.slice(1).map((x, i) => (x[0] - h[i][0]) * 1e3 / this.pic.fcy).sort((a, b) => a - b); return d.length > 3 ? d[d.length >> 1] : null; }
}
const num = s => { const m = /\d+/.exec(s); return m ? +m[0] : null; };
const series = (l, vals, ref, tol, u) => { const bad = vals.findIndex((v, i) => !near(v, ref[i], tol(ref[i]))); return { ok: bad < 0, l, d: bad < 0 ? 'mesuré : ' + vals.map(v => fr(+v.toFixed(1)) + u).join(' · ') : `attendu ${fr(+ref[bad].toFixed(1))}${u}, obtenu ${vals[bad] === null ? 'rien de lisible' : fr(+vals[bad].toFixed(1)) + u}` }; };

export const EXO = {
  adc: {
    draw: r => ({ t: pick([100, 200, 250, 400, 500], r), ch: Math.floor(r() * 4) }),
    text: p => `Toutes les ${ms(p.t)}, grâce à une interruption de timer, mesure la tension du potentiomètre pot${p.ch} (entrée AN${AN[p.ch]}, broche ${ANPIN[p.ch]}). Affiche-la en millivolts sur le LCD, sans aucun autre nombre à l'écran. Inverse RC0 à chaque mesure pour pouvoir vérifier la période à l'oscilloscope.`,
    grade(G, p) {
      const V = [1, 2.5, 4.2], got = [], R = G(); let per = null;
      for (const v of V) { R.b.pot[p.ch] = v; R.inp().go(2.5 * p.t + 300); got.push(num(R.lcd())); } R.go(5 * p.t); per = R.steps(16);
      const it = !!(R.pic.reg.INTCON & 0x20) || !!(R.pic.reg.PIE1 & 3);
      return [R, [{ ok: it && near(per, p.t, p.t * 0.02), l: `RC0 s'inverse toutes les ${ms(p.t)} par interruption`, d: per === null ? 'RC0 ne bouge pas' : `mesuré : ${fr(+per.toFixed(2))} ms${it ? '' : ', mais aucune interruption de timer n\'est autorisée'}` }, { ok: got.every(v => v !== null), l: 'un nombre s\'affiche sur le LCD', d: '' }, series('la tension affichée est juste', got, V.map(v => v * 1000), v => 25 + v * 0.02, ' mV')]];
    },
    fix(p) { const T = T0(p.t * 1000); return `${H}${TEMPO}${LCD}${NOMBRE}
volatile unsigned char mesurer = 0;

void __interrupt(high_priority) myHighint(void)
{
    if (INTCONbits.TMR0IF)
    {
        INTCONbits.TMR0IF = 0;
        ${T.load}
        LATCbits.LATC0 = !LATCbits.LATC0;
        mesurer = 1;              // le travail long se fait dans le main
    }
}

void main(void)
{
    unsigned int n, mv;
    TRISCbits.TRISC0 = 0;
    init_lcd_ports();
    lcd_init();
    ADCON1 = 0b10000000;          // résultat justifié à droite, AN0..AN7 analogiques
    ADCON0 = 0b10${AN[p.ch].toString(2).padStart(3, '0')}001;          // Fosc/32, canal AN${AN[p.ch]}, ADC allumé
    ${T.init}
    while (1)
    {
        if (mesurer)
        {
            mesurer = 0;
            ADCON0bits.GODONE = 1;
            while (ADCON0bits.GODONE);
            n = ((unsigned int)ADRESH << 8) + ADRESL;
            mv = ((unsigned long)n * 5000UL) / 1023UL;
            lcd_placer_curseur(1, 0);
            lcd_nombre(mv);
            lcd_string(" mV   ");
        }
    }
}
`; },
  },
  freq: {
    draw: r => ({ per: r() < 0.5 }),
    text: p => `Le GBF envoie un signal carré 0–5 V sur RB0 (INT0). Affiche sa ${p.per ? 'période en microsecondes' : 'fréquence en hertz'} sur le LCD, sans aucun autre nombre à l'écran. L'affichage doit suivre quand on change la fréquence (essaie entre ${p.per ? '100 et 2000' : '100 et 4000'} Hz).`,
    grade(G, p) {
      const F = p.per ? [200, 800, 1600] : [150, 1000, 3500], got = [], R = G();
      for (const f of F) { R.b.gbf.f = f; R.inp().go(2600); got.push(num(R.lcd())); }
      const ref = F.map(f => p.per ? 1e6 / f : f);
      return [R, [{ ok: got.every(v => v !== null), l: 'un nombre s\'affiche sur le LCD', d: '' }, { ok: new Set(got).size === 3, l: 'l\'affichage change avec la fréquence', d: '' }, series(p.per ? 'la période est juste' : 'la fréquence est juste', got, ref, v => p.per ? Math.max(30, v * 0.01) : Math.max(2, v * 0.01), p.per ? ' µs' : ' Hz')]];
    },
    fix: p => p.per ? `${H}${TEMPO}${LCD}${NOMBRE}
volatile unsigned int periode = 0, avant = 0;
volatile unsigned char nouveau = 0;

void __interrupt(high_priority) myHighint(void)
{
    unsigned int t;
    if (INTCONbits.INT0IF)            // un front montant du GBF
    {
        INTCONbits.INT0IF = 0;
        t = TMR1L;                    // lire TMR1L d'abord : TMR1H est figé en même temps (RD16)
        t = t + ((unsigned int)TMR1H << 8);
        periode = t - avant;          // 1 pas = 1 us ; le timer ne s'arrête jamais : aucune us perdue
        avant = t;
        nouveau = 1;
    }
}

void main(void)
{
    unsigned int v;
    ADCON1 = 0b00000111;
    TRISBbits.TRISB0 = 1;
    init_lcd_ports();
    lcd_init();
    T1CON = 0b10000001;               // Timer1 en marche, 1:1, lecture 16 bits (RD16)
    INTCON2bits.INTEDG0 = 1;          // front montant
    INTCONbits.INT0IE = 1;
    INTCONbits.GIE = 1;
    while (1)
    {
        if (nouveau)
        {
            INTCONbits.GIE = 0;       // on copie les 2 octets sans être coupé
            v = periode;
            nouveau = 0;
            INTCONbits.GIE = 1;
            lcd_placer_curseur(1, 0);
            lcd_nombre(v);
            lcd_string(" us    ");
            tempo_ms(200);
        }
    }
}
` : `${H}${TEMPO}${LCD}${NOMBRE}
volatile unsigned int compteur = 0, frequence = 0;
volatile unsigned char nouveau = 0;

void __interrupt(high_priority) myHighint(void)
{
    if (INTCONbits.INT0IF)            // un front montant du GBF
    {
        INTCONbits.INT0IF = 0;
        compteur++;
    }
    if (INTCONbits.TMR0IF)            // 1 seconde écoulée
    {
        INTCONbits.TMR0IF = 0;
        TMR0 = 65536 - 62500;
        frequence = compteur;         // fronts en 1 s = Hz
        compteur = 0;
        nouveau = 1;
    }
}

void main(void)
{
    ADCON1 = 0b00000111;
    TRISBbits.TRISB0 = 1;
    init_lcd_ports();
    lcd_init();
    INTCON2bits.INTEDG0 = 1;          // front montant
    INTCONbits.INT0IE = 1;
    ${T0(1e6).init}
    while (1)
    {
        if (nouveau)
        {
            nouveau = 0;
            lcd_placer_curseur(1, 0);
            lcd_nombre(frequence);
            lcd_string(" Hz    ");
        }
    }
}
`,
  },
  moteur: {
    draw: r => ({ T: pick([250, 500, 1000, 2000, 4000], r) }),
    text: p => `Commande de moteur : sors sur RC2 un PWM de période T = ${p.T >= 1000 ? p.T / 1000 + ' ms' : p.T + ' µs'}. Le rapport cyclique suit le potentiomètre pot0 (AN0) : 0 V donne 0 %, 2,5 V donne 50 %, 5 V donne 100 %.`,
    grade(G, p) {
      const V = [1, 2.5, 4], got = [], R = G(); let T = null, on = true;
      for (const v of V) { R.b.pot[0] = v; R.inp().go(1200); on = on && R.pic.pwmActive() && !(R.pic.tris[2] & 4); const w = R.pic.pwm(); T = w.T * 1e6 / R.pic.fcy; got.push(on ? w.Th / w.T * 100 : null); }
      return [R, [{ ok: !!on, l: 'le PWM sort sur RC2', d: on ? '' : 'RC2 en sortie, CCP1M = 1100, TMR2ON = 1' }, { ok: !!on && near(T, p.T, p.T * 0.01), l: `T = ${p.T} µs`, d: on ? `mesuré : ${fr(T)} µs` : '' }, series('le rapport cyclique suit le potentiomètre', got, V.map(v => v * 20), () => 2.5, ' %')]];
    },
    fix(p) { const k = p.T <= 1024 ? 4 : 16, n = p.T / k; return `${H}
// T = (PR2 + 1) x 4 x Tosc x ${k} = ${n} x ${k} us = ${p.T} us
// Th est réglé sur 10 bits : il va de 0 à 4 x (PR2 + 1) = ${4 * n}
void main(void)
{
    unsigned int n, th;
    ADCON1 = 0b10001110;              // justifié à droite, AN0 seule analogique
    ADCON0 = 0b10000001;              // Fosc/32, canal AN0, ADC allumé
    TRISCbits.TRISC2 = 0;
    PR2 = ${n - 1};
    T2CON = 0b000001${k === 4 ? '01' : '10'};               // Timer2 en marche, prédiviseur 1:${k}
    CCP1CON = 0b00001100;             // mode PWM
    while (1)
    {
        ADCON0bits.GODONE = 1;
        while (ADCON0bits.GODONE);
        n = ((unsigned int)ADRESH << 8) + ADRESL;
        th = ((unsigned long)n * ${4 * n}UL) / 1023UL;
        CCPR1L = th >> 2;             // 8 bits de poids fort
        CCP1CONbits.DC1B = th & 3;    // 2 bits de poids faible
    }
}
`; },
  },
  chrono: {
    draw: r => ({ t: pick([10, 20, 50, 100, 200], r) }),
    text: p => `Compteur sur les 4 afficheurs 7 segments : il part de 0 et augmente de 1 toutes les ${ms(p.t)} (interruption de timer). BP1 (RB1) le démarre puis l'arrête, un appui = un seul changement. À l'arrêt, BP0 (RB0) le remet à zéro.`,
    grade(G, p) {
      const R = G(), a = R.go(500).seg(); R.press(1).go(1800); R.press(1); const n = 2000 / p.t, b = R.seg(), c = R.go(700).seg(); R.press(0); const z = R.seg();
      return [R, [{ ok: a === 0, l: 'le compteur part de 0 et attend BP1', d: a === 0 ? '' : a === null ? 'afficheurs éteints ou chiffre illisible' : `lu : ${a}` }, { ok: b > 0 && near(b, n, Math.max(1, n * 0.03)), l: `il augmente de 1 toutes les ${ms(p.t)}`, d: b === null ? 'chiffre illisible' : `2 s entre les deux appuis : lu ${b}, attendu ${n}` }, { ok: b > 0 && b === c, l: 'BP1 l\'arrête', d: b === c ? '' : `${b} puis ${c} après l'appui` }, { ok: b > 0 && z === 0, l: 'BP0 le remet à zéro', d: z === 0 ? '' : `lu : ${z}` }]];
    },
    fix(p) { const T = T0(p.t * 1000); return `${H}${SEG_DEFS}${SEG_FUNCS}
volatile unsigned int compteur = 0;
volatile unsigned char marche = 0;

void __interrupt(high_priority) myHighint(void)
{
    if (INTCONbits.TMR0IF)
    {
        INTCONbits.TMR0IF = 0;
        ${T.load}
        if (marche && compteur < 9999) compteur++;
    }
    if (INTCON3bits.INT1IF)           // BP1 : marche / arrêt
    {
        INTCON3bits.INT1IF = 0;
        marche = !marche;
    }
    if (INTCONbits.INT0IF)            // BP0 : remise à zéro, à l'arrêt seulement
    {
        INTCONbits.INT0IF = 0;
        if (!marche) compteur = 0;
    }
}

void main(void)
{
    ADCON1 = 0b00000111;
    init_afficheur();                 // PORTD et RB2..RB5 en sortie, RB0 et RB1 en entrée
    INTCON2bits.INTEDG0 = 0;          // front descendant : le bouton met la broche à 0
    INTCON2bits.INTEDG1 = 0;
    INTCONbits.INT0IF = 0;
    INTCON3bits.INT1IF = 0;
    INTCONbits.INT0IE = 1;
    INTCON3bits.INT1IE = 1;
    ${T.init}
    while (1)
        refresh_afficheur(compteur, 4);   // 4 = pas de point
}
`; },
  },
  piano: {
    draw(r) { const K = [1, 2, 3, 4, 5, 6, 7, 8, 9], n = NOTES.map((_, i) => i), take = l => l.splice(Math.floor(r() * l.length), 1)[0]; return { k: [0, 1, 2].map(() => [take(K), take(n)]) }; },
    text: p => `Le buzzer est sur RC2. Tant qu'une touche du clavier est appuyée, joue sa note en PWM, avec Th = T/2 : ${p.k.map(([k, n]) => `touche ${k} = ${NOTES[n][0]} (${NOTES[n][1]} Hz)`).join(', ')}. Quand on relâche, le son s'arrête.`,
    grade(G, p) {
      const R = G().go(100), f = [], q = []; let off = true;
      const cut = () => { const w = R.pic.pwm(); return !R.pic.pwmActive() || !!(R.pic.tris[2] & 4) || w.Th === 0; }; off = cut();
      for (const [k] of p.k) { const key = `${Math.floor((k - 1) / 3)},${(k - 1) % 3}`; R.b.keys.add(key); R.inp().go(250); const w = R.pic.pwm(), on = !cut(); f.push(on ? w.f : null); q.push(on ? w.Th / w.T * 100 : null); R.b.keys.delete(key); R.inp().go(250); off = off && cut(); }
      return [R, [series('chaque touche joue la bonne note', f, p.k.map(([, n]) => NOTES[n][1]), v => v * 0.01, ' Hz'), series('Th = T/2', q, [50, 50, 50], () => 1, ' %'), { ok: off && f.some(v => v !== null), l: 'silence quand rien n\'est appuyé', d: off ? '' : 'le PWM continue : mets CCPR1L et DC1B à 0' }]];
    },
    fix: p => `${H}${CLAVIER}
// PR2 = 1 000 000 / (16 x f) - 1   (prédiviseur 1:16, 4 MHz)
void jouer(unsigned char pr2)
{
    unsigned int th = 2 * ((unsigned int)pr2 + 1);   // moitié de 4 x (PR2 + 1)
    PR2 = pr2;
    CCPR1L = th >> 2;
    CCP1CONbits.DC1B = th & 3;
}

void silence(void)
{
    CCPR1L = 0;                       // Th = 0
    CCP1CONbits.DC1B = 0;
}

void main(void)
{
    char t;
    init_clavier();
    TRISCbits.TRISC2 = 0;
    T2CON = 0b00000110;               // Timer2 en marche, prédiviseur 1:16
    CCP1CON = 0b00001100;             // mode PWM
    silence();
    while (1)
    {
        t = scan_clavier();
        switch (t)
        {
${p.k.map(([k, n]) => `            case '${k}': jouer(${Math.round(1e6 / 16 / NOTES[n][1]) - 1}); break;   // ${NOTES[n][0]}, ${NOTES[n][1]} Hz`).join('\n')}
            default:  silence();
        }
    }
}
`,
  },
  i2cx: {
    draw: r => { const tl = 18 + Math.floor(r() * 6); return { dip: Math.floor(r() * 8), tl, th: tl + 2 + Math.floor(r() * 5), bits: pick([9, 10, 12], r) }; },
    text: p => `Les micro-switchs du DS1631 ont été changés : trouve sa nouvelle adresse. Règle-le en ${p.bits} bits, avec TOUT à 1 au-dessus de TH = ${p.th} °C et à 0 en dessous de TL = ${p.tl} °C. Affiche la température sur le LCD avec au moins un chiffre après la virgule (ex. 21.5), mise à jour au moins toutes les 2 secondes. Attention aux températures négatives.`,
    grade(G, p) {
      const V = [18.5, 31, -4.5, -0.5], got = [], R = G(b => { b.i2c.dip.temp = p.dip; b.i2c.ambient = 21; }).go(1500), D = R.b.i2c.temp;
      for (const v of V) { R.b.i2c.ambient = v; R.go(4200); const m = /([-−]?)\s*(\d+)\s*[.,]\s*(\d+)/.exec(R.lcd()); got.push(m ? (m[1] ? -1 : 1) * parseFloat(m[2] + '.' + m[3]) : null); }
      const s = v => v > 32767 ? v - 65536 : v, cfg = 9 + (D.cfg >> 2 & 3) === p.bits && !!(D.cfg & 2), seen = D.temp !== 0xC400;
      return [R, [{ ok: seen, l: 'le DS1631 répond et fait des mesures', d: seen ? '' : 'mauvaise adresse, ou commande 0x51 (Start Convert T) jamais envoyée' }, { ok: cfg, l: `configuration : ${p.bits} bits, TOUT actif à 1`, d: `lu : ${9 + (D.cfg >> 2 & 3)} bits, POL = ${D.cfg >> 1 & 1}` }, { ok: s(D.th) === p.th * 256 && s(D.tl) === p.tl * 256, l: `TH = ${p.th} °C et TL = ${p.tl} °C`, d: `lu : TH = ${fr(s(D.th) / 256)} °C, TL = ${fr(s(D.tl) / 256)} °C (attends 10 ms entre deux écritures)` },
        series('températures positives', got.slice(0, 2), V.slice(0, 2), () => 0.06, ' °C'), series('températures négatives', got.slice(2), V.slice(2), () => 0.06, ' °C')]];
    },
    fix: p => { const w = '0x' + ((0x48 | p.dip) << 1).toString(16).toUpperCase(), rd = '0x' + ((0x48 | p.dip) << 1 | 1).toString(16).toUpperCase(), cfg = (p.bits - 9) << 2 | 2; return `${H}${TEMPO}${LCD}${NOMBRE}${I2C_LIB}
// 1001 = DS1631, puis A2 A1 A0 = ${p.dip.toString(2).padStart(3, '0')} (micro-switchs 1, 2, 3)
#define DS_ECRIRE ${w}
#define DS_LIRE   ${rd}

void ds_seuil(unsigned char commande, unsigned char degres)
{
    i2c_start(); i2c_write(DS_ECRIRE); i2c_write(commande);
    i2c_write(degres); i2c_write(0x00); i2c_stop();
    tempo_ms(10);                     // écriture en EEPROM
}

void afficher_temperature(unsigned char haut, unsigned char bas)
{
    unsigned int v = ((unsigned int)haut << 8) + bas;
    lcd_placer_curseur(1, 0);
    if (haut & 0b10000000)            // négatif : complément à 2 sur les 16 bits
    {
        lcd_char('-');
        v = ~v + 1;
    }
    lcd_nombre(v >> 8);               // partie entière
    lcd_char('.');
    lcd_nombre(((v & 0xFF) * 10) >> 8);   // premier chiffre après la virgule
    lcd_string(" C    ");
}

void main(void)
{
    unsigned char haut, bas;
    ADCON1 = 0b00000111;
    init_lcd_ports();
    lcd_init();
    i2c_init();
    i2c_start(); i2c_write(DS_ECRIRE); i2c_write(0xAC);
    i2c_write(0b${cfg.toString(2).padStart(8, '0')}); i2c_stop();   // ${p.bits} bits, POL = 1, mesure continue
    tempo_ms(10);
    ds_seuil(0xA1, ${p.th});               // TH
    ds_seuil(0xA2, ${p.tl});               // TL
    i2c_start(); i2c_write(DS_ECRIRE); i2c_write(0x51); i2c_stop();   // Start Convert T
    while (1)
    {
        tempo_ms(800);                // 750 ms au plus en 12 bits
        i2c_start(); i2c_write(DS_ECRIRE); i2c_write(0xAA);
        i2c_restart(); i2c_write(DS_LIRE);
        haut = i2c_read(0);           // ACK : on veut la suite
        bas = i2c_read(1);            // NACK : dernier octet
        i2c_stop();
        afficher_temperature(haut, bas);
    }
}
`; },
  },
};
// timer + PWM + I2C dans le même programme
EXO.synthese = {
  draw: r => ({ t: pick([250, 500, 1000], r), T: pick([500, 1000, 2000, 4000], r) }),
  text: p => `Ventilateur piloté par la température. Toutes les ${ms(p.t)}, grâce à une interruption de timer, lis la température du DS1631 en I2C (adresse 7 bits : 1001011) et inverse RC0. Sors sur RC2 un PWM de période T = ${p.T >= 1000 ? p.T / 1000 + ' ms' : p.T + ' µs'} dont le rapport cyclique, en %, vaut 2 fois la partie entière de la température : 25 °C donne 50 %. On reste entre 0 et 50 °C.`,
  grade(G, p) {
    const V = [20, 30, 41], got = [], R = G(b => { b.i2c.ambient = 21; }).go(1500); let T = null, on = true;
    for (const v of V) { R.b.i2c.ambient = v; R.go(2 * p.t + 2500); on = on && R.pic.pwmActive() && !(R.pic.tris[2] & 4); const w = R.pic.pwm(); T = w.T * 1e6 / R.pic.fcy; got.push(on ? w.Th / w.T * 100 : null); }
    const per = R.steps(16), it = !!(R.pic.reg.INTCON & 0x20) || !!(R.pic.reg.PIE1 & 3), seen = R.b.i2c.temp.temp !== 0xC400;
    return [R, [{ ok: it && near(per, p.t, p.t * 0.02), l: `RC0 s'inverse toutes les ${ms(p.t)} par interruption`, d: per === null ? 'RC0 ne bouge pas' : `mesuré : ${fr(+per.toFixed(2))} ms${it ? '' : ', mais aucune interruption de timer n\'est autorisée'}` }, { ok: seen, l: 'le DS1631 mesure la température', d: seen ? '' : 'mauvaise adresse, ou commande 0x51 (Start Convert T) jamais envoyée' },
      { ok: !!on && near(T, p.T, p.T * 0.01), l: `PWM sur RC2, T = ${p.T} µs`, d: on ? `mesuré : ${fr(T)} µs` : 'RC2 en sortie, CCP1M = 1100, TMR2ON = 1' }, series('le rapport cyclique suit la température', got, V.map(v => v * 2), () => 1.5, ' %')]];
  },
  fix(p) { const T = T0(p.t * 1000), k = p.T <= 1024 ? 4 : 16, n = p.T / k; return `${H}${TEMPO}${I2C_LIB}
volatile unsigned char lire = 0;

void __interrupt(high_priority) myHighint(void)
{
    if (INTCONbits.TMR0IF)
    {
        INTCONbits.TMR0IF = 0;
        ${T.load}
        LATCbits.LATC0 = !LATCbits.LATC0;
        lire = 1;                     // la lecture I2C, longue, se fait dans le main
    }
}

// T = (PR2 + 1) x ${k} us = ${n} x ${k} = ${p.T} us ; Th va de 0 à 4 x ${n} = ${4 * n}
void main(void)
{
    unsigned char haut, bas;
    unsigned int th;
    ADCON1 = 0b00000111;
    TRISCbits.TRISC0 = 0;
    TRISCbits.TRISC2 = 0;
    i2c_init();
    i2c_start(); i2c_write(0x96); i2c_write(0x51); i2c_stop();   // 1001011 + 0 : Start Convert T
    PR2 = ${n - 1};
    T2CON = 0b000001${k === 4 ? '01' : '10'};               // Timer2 en marche, prédiviseur 1:${k}
    CCP1CON = 0b00001100;             // mode PWM
    ${T.init}
    while (1)
    {
        if (lire)
        {
            lire = 0;
            i2c_start(); i2c_write(0x96); i2c_write(0xAA);
            i2c_restart(); i2c_write(0x97);
            haut = i2c_read(0);       // partie entière, ACK
            bas = i2c_read(1);        // partie décimale, NACK
            i2c_stop();
            if (haut <= 50)           // pas avant la première mesure (-60 °C)
            {
                th = ((unsigned long)haut * 2 * ${4 * n}UL) / 100UL;
                CCPR1L = th >> 2;
                CCP1CONbits.DC1B = th & 3;
            }
        }
    }
}
`; },
};
// ---------- Exercices nouveaux : aucun n'a été fait en TP, chacun mélange 3 ou 4 éléments ----------
const FB = [1000, 1250, 2000, 2500], hx = (v, n = 2) => '0x' + v.toString(16).toUpperCase().padStart(n, '0');
const buz = R => { const w = R.pic.pwm(); return R.pic.pwmActive() && !(R.pic.tris[2] & 4) && w.Th > 0 && w.Th < w.T ? w : null; };
const note = (R, f) => { const w = buz(R); return !!w && near(w.f, f, f * 0.01) && near(w.Th / w.T, 0.5, 0.01); };
const vu = R => { const w = buz(R); return w ? `mesuré : ${fr(Math.round(w.f))} Hz, Th = ${fr(+(w.Th / w.T * 100).toFixed(1))} % de T` : 'pas de son sur RC2'; };
const cadence = (R, t) => { const per = R.steps(16), it = !!(R.pic.reg.INTCON & 0x20) || !!(R.pic.reg.PIE1 & 3); return { ok: it && near(per, t, t * 0.02), l: `RC0 s'inverse toutes les ${ms(t)} par interruption`, d: per === null ? 'RC0 ne bouge pas' : `mesuré : ${fr(+per.toFixed(2))} ms${it ? '' : ', mais aucune interruption de timer n\'est autorisée'}` }; };
// deux lectures courtes identiques : sinon un chiffre qui change pendant la lecture se mélange au suivant (5 puis 4 ressemble à 9)
const seg = R => { let a = R.seg(35); for (let i = 0; i < 8; i++) { const b = R.seg(35); if (b !== null && b === a) return b; a = b; } return null; };
const lu = v => v === null ? 'chiffre illisible ou afficheurs éteints' : `lu : ${v}`;
// son à f Hz avec Th = T/2, prédiviseur 1:4 : T = (PR2 + 1) x 4 us
const SON = f => { const n = 250000 / f; return `
// f = ${f} Hz : T = ${1e6 / f} us = ${n} x 4 us ; Th = T/2 = ${2 * n} x 4 x 0,25 us
void son(void)     { CCPR1L = ${2 * n >> 2}; CCP1CONbits.DC1B = ${2 * n & 3}; }
void silence(void) { CCPR1L = 0; CCP1CONbits.DC1B = 0; }

void init_son(void)
{
    TRISCbits.TRISC2 = 0;
    PR2 = ${n - 1};
    T2CON = 0b00000101;               // Timer2 en marche, prédiviseur 1:4
    CCP1CON = 0b00001100;             // mode PWM
    silence();
}
`; };
const IT0 = (t, suite) => `
void __interrupt(high_priority) myHighint(void)
{
    if (INTCONbits.TMR0IF)
    {
        INTCONbits.TMR0IF = 0;
        ${T0(t * 1000).load}
${suite}    }
}
`;
const CAN = `
unsigned int mesure(void)             // AN0, de 0 à 1023
{
    ADCON0bits.GODONE = 1;
    while (ADCON0bits.GODONE);
    return ((unsigned int)ADRESH << 8) + ADRESL;
}
`, CAN_INIT = `ADCON1 = 0b10001110;              // justifié à droite, AN0 seule analogique
    ADCON0 = 0b10000001;              // Fosc/32, canal AN0, ADC allumé`;
const DS = `
unsigned char temperature(void)       // partie entière
{
    unsigned char haut, bas;
    i2c_start(); i2c_write(0x96); i2c_write(0xAA);
    i2c_restart(); i2c_write(0x97);
    haut = i2c_read(0);
    bas = i2c_read(1);
    i2c_stop();
    return haut;
}
`, DS_INIT = `i2c_init();
    i2c_start(); i2c_write(0x96); i2c_write(0x51); i2c_stop();   // Start Convert T`;

EXO.alarme = {
  draw: r => ({ t: pick([250, 500, 1000], r), S: 26 + Math.floor(r() * 10), f: pick(FB, r) }),
  text: p => `Alarme de chambre froide. Toutes les ${ms(p.t)}, grâce à une interruption de timer, lis la température du DS1631 (adresse 7 bits : 1001011) et inverse RC0. Dès que sa partie entière atteint ${p.S} °C, le buzzer (RC2) sonne en PWM à ${p.f} Hz avec Th = T/2. Un appui sur BP0 (RB0) coupe le son. Il ne pourra sonner de nouveau qu'après être repassé sous ${p.S} °C.`,
  grade(G, p) {
    const w = 2 * p.t + 1800, R = G(b => { b.i2c.ambient = p.S - 4; }).go(1200), at = v => { R.b.i2c.ambient = v; R.go(w); }; at(p.S - 0.6); const a = !buz(R); at(p.S + 0.4); const b = note(R, p.f), d = vu(R); R.press(0); let c = !buz(R); R.go(w); c = c && !buz(R); at(p.S - 2); const e = !buz(R); at(p.S + 2); const g = note(R, p.f);
    return [R, [cadence(R, p.t), { ok: b, l: `le buzzer sonne à ${p.f} Hz à partir de ${p.S} °C`, d }, { ok: a && b, l: `silence en dessous de ${p.S} °C`, d: a ? '' : 'il sonne déjà juste en dessous' }, { ok: b && c, l: 'BP0 coupe le son, et il reste coupé', d: '' }, { ok: b && c && e && g, l: 'l\'alarme se réarme quand la température est redescendue', d: '' }]];
  },
  fix: p => `${H}${I2C_LIB}${DS}${SON(p.f)}
volatile unsigned char lire = 0;
${IT0(p.t, '        LATCbits.LATC0 = !LATCbits.LATC0;\n        lire = 1;\n')}
void main(void)
{
    unsigned char temp, chaud = 0, coupe = 0;
    ADCON1 = 0b00000111;
    TRISCbits.TRISC0 = 0;
    TRISBbits.TRISB0 = 1;
    ${DS_INIT}
    init_son();
    ${T0(p.t * 1000).init}
    while (1)
    {
        if (lire)
        {
            lire = 0;
            temp = temperature();
            chaud = (temp >= ${p.S} && temp < 128);   // 128 et plus = température négative
            if (!chaud) coupe = 0;                // réarmement
        }
        if (chaud && PORTBbits.RB0 == 0) coupe = 1;   // bouton appuyé = 0
        if (chaud && !coupe) son(); else silence();
    }
}
`,
};
EXO.radar = {
  draw: r => ({ b: pick([100, 200, 250, 400], r), f: pick(FB, r) }),
  text: p => `Radar de recul. La tension du potentiomètre pot0 (AN0, broche RA0) représente la distance : 0 V = 0 cm, 5 V = 200 cm. Le buzzer est sur RC2, en PWM à ${p.f} Hz avec Th = T/2. Plus de 150 cm : silence. Entre 50 et 150 cm : bips, ${p.b} ms de son puis ${p.b} ms de silence, cadencés par une interruption de timer. Moins de 50 cm : son continu.`,
  grade(G, p) {
    const R = G().go(100), look = (v, t) => { R.b.pot[0] = v; R.inp().go(2 * p.b + 200); const o = []; for (let i = 0; i < t; i += 4) { R.go(4); o.push(!!buz(R)); } return o; };
    const loin = [4.6, 3.95].every(v => look(v, 3 * p.b).every(x => !x)), m = look(2.5, 9 * p.b), prs = look(1.05, 3 * p.b).every(x => x), ok = prs && note(R, p.f), d = vu(R), e = []; m.forEach((x, i) => { if (i && x !== m[i - 1]) e.push(i * 4); });
    const L = e.slice(1).map((x, i) => x - e[i]), it = !!(R.pic.reg.INTCON & 0x20) || !!(R.pic.reg.PIE1 & 3), bip = L.length >= 5 && L.every(x => near(x, p.b, 8 + p.b * 0.02));
    return [R, [{ ok, l: `moins de 50 cm : son continu à ${p.f} Hz`, d: prs ? d : 'le son est coupé ou haché à 42 cm' }, { ok: bip && it, l: `entre 50 et 150 cm : bips de ${p.b} ms par interruption`, d: L.length ? `mesuré : ${L.slice(0, 4).join(', ')} ms${it ? '' : ', mais aucune interruption de timer n\'est autorisée'}` : 'aucun bip à 100 cm' }, { ok: loin && (prs || L.length > 0), l: 'plus de 150 cm : silence', d: loin ? '' : 'le buzzer sonne encore' }]];
  },
  fix: p => `${H}${CAN}${SON(p.f)}
volatile unsigned char bip = 0;
${IT0(p.b, '        bip = !bip;\n')}
void main(void)
{
    unsigned int n;
    ${CAN_INIT}
    init_son();
    ${T0(p.b * 1000).init}
    while (1)
    {
        n = mesure();
        if (n > 767) silence();       // 150 cm = 3,75 V = 767
        else if (n < 256) son();      // 50 cm = 1,25 V = 256
        else if (bip) son();
        else silence();
    }
}
`,
};
EXO.vumetre = {
  draw: r => ({ t: pick([50, 100, 200, 250], r), inv: r() < 0.5 }),
  text: p => `Vumètre. Toutes les ${ms(p.t)}, grâce à une interruption de timer, mesure la tension du potentiomètre pot0 (AN0, broche RA0) et inverse RC0. Affiche-la sur les 8 LED du MCP23008 (I2C, adresse 7 bits : 0100000) : une LED de plus à chaque 0,625 V, donc 2 V allume 3 LED. La première à s'allumer est ${p.inv ? 'GP7, puis GP6, GP5…' : 'GP0, puis GP1, GP2…'} Registres utiles : IODIR = 0x00 (0 = sortie), GPIO = 0x09.`,
  grade(G, p) {
    const V = [0.3, 1.6, 3.4, 4.8], N = [0, 2, 5, 7], got = [], R = G().go(200), bits = v => v.toString(2).padStart(8, '0'), msk = n => p.inv ? 0xFF << (8 - n) & 255 : (1 << n) - 1;
    for (const v of V) { R.b.pot[0] = v; R.inp().go(2.5 * p.t + 150); got.push(R.b.i2c.es1.out); } R.go(6 * p.t); const out = R.b.i2c.es1.r[0] === 0, cnt = got.map(v => bits(v).split('1').length - 1), bad = got.findIndex((v, i) => v !== msk(N[i]));
    return [R, [cadence(R, p.t), { ok: out, l: 'les 8 broches du MCP23008 sont en sortie', d: out ? '' : `IODIR = ${hx(R.b.i2c.es1.r[0])}, attendu 0x00` }, { ok: cnt.every((c, i) => c === N[i]), l: 'le bon nombre de LED s\'allume', d: V.map((v, i) => `${fr(v)} V : ${cnt[i]} LED`).join(' · ') }, { ok: bad < 0, l: `les LED s'allument à partir de GP${p.inv ? 7 : 0}`, d: bad < 0 ? '' : `à ${fr(V[bad])} V : ${bits(got[bad])}, attendu ${bits(msk(N[bad]))} (GP7 à gauche)` }]];
  },
  fix: p => `${H}${I2C_LIB}${CAN}
void mcp_ecrire(unsigned char registre, unsigned char valeur)
{
    i2c_start(); i2c_write(0x40);     // 0100000 + 0 : écriture
    i2c_write(registre); i2c_write(valeur);
    i2c_stop();
}

volatile unsigned char mesurer = 0;
${IT0(p.t, '        LATCbits.LATC0 = !LATCbits.LATC0;\n        mesurer = 1;\n')}
void main(void)
{
    unsigned char nb, i, leds;
    TRISCbits.TRISC0 = 0;
    ${CAN_INIT}
    i2c_init();
    mcp_ecrire(0x00, 0x00);           // IODIR : tout en sortie
    ${T0(p.t * 1000).init}
    while (1)
    {
        if (mesurer)
        {
            mesurer = 0;
            nb = mesure() / 128;      // 0,625 V = 1024 / 8 = 128 pas
            leds = 0;
            for (i = 0; i < nb; i++)
                leds = ${p.inv ? '(leds >> 1) | 0b10000000' : '(leds << 1) | 1'};
            mcp_ecrire(0x09, leds);   // GPIO
        }
    }
}
`,
};
EXO.servo = {
  draw: r => { const [lo, hi] = pick([[1000, 2000], [500, 2500], [800, 2200]], r); return { T: pick([10000, 16000, 20000, 25000], r), lo, hi }; },
  text: p => `Servomoteur. Sors sur RC0 un signal de période T = ${p.T / 1000} ms. Le niveau haut Th dépend du potentiomètre pot0 (AN0, broche RA0) : ${fr(p.lo / 1000)} ms à 0 V, ${fr(p.hi / 1000)} ms à 5 V, et proportionnel entre les deux. Attention : à 4 MHz, le module PWM ne dépasse pas 4,096 ms de période. Il faut donc fabriquer le signal avec un timer et ses interruptions.`,
  grade(G, p) {
    const V = [0.5, 2.5, 4.5], th = [], per = [], R = G().go(200), us = 1e6 / R.pic.fcy;
    for (const v of V) { R.b.pot[0] = v; R.inp().go(8 * p.T / 1000 + 100); const h = (R.b.hist[16] || []).slice(-9), up = h.findIndex((x, i) => x[1] === 1 && h[i + 2]); if (up < 0 || h.length < 9) { th.push(null); per.push(null); } else { th.push((h[up + 1][0] - h[up][0]) * us / 1000); per.push((h[up + 2][0] - h[up][0]) * us / 1000); } }
    const it = !!(R.pic.reg.INTCON & 0x20) || !!(R.pic.reg.PIE1 & 7) || !!(R.pic.reg.PIE2 & 3), W = V.map(v => (p.lo + (p.hi - p.lo) * v / 5) / 1000), T = p.T / 1000;
    return [R, [{ ...series(`T = ${T} ms`, per, V.map(() => T), v => v * 0.01, ' ms') }, { ok: it && per.every(v => v !== null), l: 'le signal est fait par interruption de timer', d: it ? '' : 'aucune interruption de timer n\'est autorisée' }, { ok: th.every((v, i) => near(v, W[i], 0.05)), l: 'Th suit le potentiomètre', d: V.map((v, i) => `${fr(v)} V : ${th[i] === null ? 'rien' : fr(+th[i].toFixed(3)) + ' ms'} (attendu ${fr(+W[i].toFixed(3))})`).join(' · ') }]];
  },
  fix: p => `${H}${CAN}
volatile unsigned int haut = ${p.lo};     // Th en us

void __interrupt(high_priority) myHighint(void)
{
    if (INTCONbits.TMR0IF)
    {
        INTCONbits.TMR0IF = 0;
        if (LATCbits.LATC0 == 0)      // début de période : on monte pendant Th
        {
            LATCbits.LATC0 = 1;
            TMR0 = -haut;
        }
        else                          // puis on descend pendant T - Th
        {
            LATCbits.LATC0 = 0;
            TMR0 = haut - ${p.T};
        }
    }
}

void main(void)
{
    unsigned int th;
    TRISCbits.TRISC0 = 0;
    LATCbits.LATC0 = 0;
    ${CAN_INIT}
    T0CON = 0b10001000;               // Timer0, 16 bits, sans prédiviseur : 1 pas = 1 us
    INTCONbits.TMR0IE = 1;
    INTCONbits.GIE = 1;
    while (1)
    {
        th = ${p.lo} + ((unsigned long)mesure() * ${p.hi - p.lo}UL) / 1023UL;
        INTCONbits.GIE = 0;           // haut fait 2 octets : on le change sans être coupé
        haut = th;
        INTCONbits.GIE = 1;
    }
}
`,
};
EXO.minuteur = {
  draw: r => ({ N: 8 + Math.floor(r() * 8), t: pick([200, 250, 500], r), f: pick(FB, r), d: pick([1000, 2000], r) }),
  text: p => `Minuteur de cuisine. Au départ, les afficheurs 7 segments montrent ${p.N}. Un appui sur BP0 (RB0) lance le décompte : −1 toutes les ${ms(p.t)}, par interruption de timer. Arrivé à 0, le buzzer (RC2) sonne en PWM à ${p.f} Hz, Th = T/2, pendant ${ms(p.d)}, puis se tait. L'affichage reste à 0 jusqu'au prochain appui, qui relance le tout depuis ${p.N}.`,
  grade(G, p) {
    const R = G().go(400), a = seg(R), fc = R.pic.fcy / 1000, t0 = R.pic.S.C, el = () => (R.pic.S.C - t0) / fc; let muet = !buz(R); R.press(0); R.go(Math.max(0, p.N * p.t / 2 - 260)); const b = seg(R), ref = p.N - (el() - 60) / p.t; muet = muet && !buz(R);
    R.go(Math.max(0, (p.N - 1) * p.t - 80 - el())); let on = 0, ok = false, d = ''; const end = p.N * p.t + p.d + p.t + 300; while (el() < end && !R.err) { R.go(5); if (buz(R)) { on += 5; if (!ok) { ok = note(R, p.f); d = vu(R); } } } const stop = !buz(R), z = seg(R); R.press(0); const c = seg(R), run = b !== null && b < p.N && near(b, ref, 1.6);
    return [R, [{ ok: a === p.N, l: `${p.N} affiché au départ`, d: lu(a) }, { ok: run && z === 0, l: `décompte de 1 toutes les ${ms(p.t)} jusqu'à 0`, d: `à mi-chemin : ${lu(b)}, attendu environ ${Math.round(ref)} ; à la fin : ${lu(z)}` }, { ok: ok && muet, l: `le buzzer sonne à ${p.f} Hz à la fin`, d: !muet ? 'il sonne avant la fin' : d || 'pas de son à 0' }, { ok: ok && stop && near(on, p.d, 60), l: `pendant ${ms(p.d)}`, d: `mesuré : ${on} ms` }, { ok: run && z === 0 && c !== null && near(c, p.N, 2), l: 'un nouvel appui relance le minuteur', d: lu(c) }]];
  },
  fix: p => `${H}${SEG_DEFS}${SEG_FUNCS}${SON(p.f)}
volatile unsigned char reste = ${p.N}, marche = 0, bip = 0;

void __interrupt(high_priority) myHighint(void)
{
    if (INTCONbits.TMR0IF)            // toutes les ${p.t} ms
    {
        INTCONbits.TMR0IF = 0;
        ${T0(p.t * 1000).load}
        if (bip > 0)
        {
            bip--;
            if (bip == 0) silence();
        }
        if (marche)
        {
            reste--;
            if (reste == 0)
            {
                marche = 0;
                bip = ${p.d / p.t};              // ${p.d / p.t} x ${p.t} ms = ${p.d} ms
                son();
            }
        }
    }
    if (INTCONbits.INT0IF)            // BP0
    {
        INTCONbits.INT0IF = 0;
        if (!marche)
        {
            reste = ${p.N};
            bip = 0;
            silence();
            marche = 1;
            ${T0(p.t * 1000).load}           // le premier pas dure ${p.t} ms complets
        }
    }
}

void main(void)
{
    ADCON1 = 0b00000111;
    init_afficheur();
    init_son();
    INTCON2bits.INTEDG0 = 0;          // front descendant : bouton appuyé = 0
    INTCONbits.INT0IF = 0;
    INTCONbits.INT0IE = 1;
    ${T0(p.t * 1000).init}
    while (1)
        refresh_afficheur(reste, 4);
}
`,
};
EXO.tours = {
  draw: r => ({ S: pick([3000, 6000], r), f: pick(FB, r) }),
  text: p => `Compte-tours. Un capteur, remplacé ici par le GBF (signal carré sur RB0), donne une impulsion par tour de moteur. Une fois par seconde, grâce à une interruption de timer, affiche la vitesse en tours par minute sur les 7 segments : 20 Hz donne 1200. Au-dessus de ${p.S} tr/min, le buzzer (RC2) prévient en PWM à ${p.f} Hz avec Th = T/2.`,
  grade(G, p) {
    const F = [20, 75, 140], got = [], al = [], R = G(b => { b.gbf.f = 20; }); let d = ''; for (const f of F) { R.b.gbf.f = f; R.inp().go(2500); got.push(seg(R)); al.push(note(R, p.f)); if (buz(R) || f === 140) d = vu(R); if (f * 60 < p.S && buz(R)) al.push(true); }
    const it = !!(R.pic.reg.INTCON & 0x20) || !!(R.pic.reg.PIE1 & 3), good = al.length === 3 && al.every((v, i) => v === F[i] * 60 > p.S);
    return [R, [{ ok: got.every(v => v !== null) && new Set(got).size === 3, l: 'l\'affichage suit le moteur', d: got.map(lu).join(' · ') }, { ...series('la vitesse est juste, à un tour près', got, F.map(f => f * 60), () => 61, ' tr/min') }, { ok: it && got.some(v => v > 0), l: 'mesure cadencée par interruption de timer', d: '' }, { ok: al[al.length - 1] === true, l: `le buzzer sonne à ${p.f} Hz en survitesse`, d }, { ok: good, l: `il sonne seulement au-dessus de ${p.S} tr/min`, d: good ? '' : `essais à ${F.map(f => f * 60).join(', ')} tr/min` }]];
  },
  fix: p => `${H}${SEG_DEFS}${SEG_FUNCS}${SON(p.f)}
volatile unsigned int tours = 0, vitesse = 0;

void __interrupt(high_priority) myHighint(void)
{
    if (INTCONbits.INT0IF)            // un tour
    {
        INTCONbits.INT0IF = 0;
        tours++;
    }
    if (INTCONbits.TMR0IF)            // une seconde
    {
        INTCONbits.TMR0IF = 0;
        ${T0(1e6).load}
        vitesse = tours * 60;         // tours par seconde x 60
        tours = 0;
        if (vitesse > ${p.S}) son(); else silence();
    }
}

void main(void)
{
    unsigned int v;
    ADCON1 = 0b00000111;
    init_afficheur();                 // RB0 reste en entrée
    init_son();
    INTCON2bits.INTEDG0 = 1;
    INTCONbits.INT0IE = 1;
    ${T0(1e6).init}
    while (1)
    {
        INTCONbits.GIE = 0;           // vitesse fait 2 octets : copie sans être coupé
        v = vitesse;
        INTCONbits.GIE = 1;
        refresh_afficheur(v, 4);
    }
}
`,
};
EXO.memoire = {
  draw: r => ({ A: pick([0x0010, 0x0100, 0x0240, 0x1000, 0x2A00], r) }),
  text: p => `Boîte noire. À chaque appui sur BP0 (RB0), lis la température du DS1631 (adresse 7 bits : 1001011) et range sa partie entière dans la mémoire 24LC256 EPROM.1 (adresse 7 bits : 1010011) : la première à l'adresse ${hx(p.A, 4)}, la suivante à ${hx(p.A + 1, 4)}, etc. Un appui sur BP1 (RB1) relit la mémoire et affiche sur le LCD la plus grande valeur enregistrée, sans aucun autre nombre à l'écran. Au plus 20 mesures. Une écriture prend 5 ms.`,
  grade(G, p) {
    const V = [22, 31, 27], R = G(b => { b.i2c.ambient = 20; }).go(1500), M = R.b.i2c.ee1.d; for (const v of V) { R.b.i2c.ambient = v + 0.3; R.go(1800); R.press(0); } R.go(50); const m = [...M.slice(p.A, p.A + 3)], one = M[p.A + 3] === 0xFF; R.press(1); const a = num(R.lcd()), w = m.every((v, i) => v === V[i]); if (w) M[p.A + 1] = 48; R.press(1); const b = num(R.lcd());
    return [R, [{ ok: m.some(v => v !== 0xFF), l: 'la mémoire est écrite à la bonne adresse', d: `${hx(p.A, 4)} : ${m.map(v => hx(v)).join(' ')}` }, { ok: w, l: 'les 3 températures sont rangées dans l\'ordre', d: `attendu : ${V.map(v => hx(v)).join(' ')} (${V.join(', ')} °C)` }, { ok: w && one, l: 'un appui = une seule mesure', d: one ? '' : 'il y a des valeurs en trop : attends le relâchement du bouton' }, { ok: a === 31, l: 'BP1 affiche le maximum', d: a === null ? 'aucun nombre sur le LCD' : `lu : ${a}, attendu 31` }, { ok: a === 31 && b === 48, l: 'le maximum vient bien de la mémoire', d: b === 48 ? '' : 'le correcteur a changé la mémoire, l\'affichage n\'a pas suivi' }]];
  },
  fix: p => `${H}${TEMPO}${LCD}${NOMBRE}${I2C_LIB}${DS}
void ee_ecrire(unsigned int adr, unsigned char v)
{
    i2c_start(); i2c_write(0xA6);     // 1010011 + 0
    i2c_write(adr >> 8); i2c_write(adr & 0xFF);
    i2c_write(v);
    i2c_stop();
    tempo_ms(6);                      // temps d'écriture : 5 ms
}

unsigned char ee_lire(unsigned int adr)
{
    unsigned char v;
    i2c_start(); i2c_write(0xA6);
    i2c_write(adr >> 8); i2c_write(adr & 0xFF);
    i2c_restart(); i2c_write(0xA7);
    v = i2c_read(1);
    i2c_stop();
    return v;
}

void main(void)
{
    unsigned char nb = 0, i, v, max;
    ADCON1 = 0b00000111;
    TRISB = 0b00000011;               // RB0 et RB1 : boutons
    init_lcd_ports();
    lcd_init();
    ${DS_INIT}
    while (1)
    {
        if (PORTBbits.RB0 == 0 && nb < 20)
        {
            ee_ecrire(${hx(p.A, 4)} + nb, temperature());
            nb++;
            tempo_ms(20);
            while (PORTBbits.RB0 == 0);   // attend le relâchement
            tempo_ms(20);
        }
        if (PORTBbits.RB1 == 0)
        {
            max = 0;
            for (i = 0; i < nb; i++)
            {
                v = ee_lire(${hx(p.A, 4)} + i);
                if (v > max) max = v;
            }
            lcd_placer_curseur(1, 0);
            lcd_nombre(max);
            lcd_string("   ");
            while (PORTBbits.RB1 == 0);
            tempo_ms(20);
        }
    }
}
`,
};
const d2 = v => String(v).padStart(2, '0');
EXO.reveil = {
  draw: r => ({ h: 6 + Math.floor(r() * 17), m: 5 + Math.floor(r() * 50), d: pick([3, 4, 5], r), f: pick(FB, r) }),
  text: p => `Réveil. Au démarrage, mets l'horloge DS1307 (I2C, adresse 7 bits : 1101000) à ${d2(p.h)}:${d2(p.m)}:55. Affiche ensuite l'heure sur le LCD au format HH:MM:SS, à jour chaque seconde. À ${d2(p.h)}:${d2(p.m + 1)}:00, le buzzer (RC2) sonne en PWM à ${p.f} Hz avec Th = T/2, pendant ${p.d} s, puis se tait. Rappels : registre 0 = secondes, 1 = minutes, 2 = heures, en BCD ; le bit 7 des secondes doit être à 0 pour que l'horloge tourne.`,
  grade(G, p) {
    const R = G(), t = () => { const m = /(\d\d)\s*:\s*(\d\d)\s*:\s*(\d\d)/.exec(R.lcd()); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null; }, z = p.h * 3600 + p.m * 60 + 60, hms = v => v === null ? 'pas d\'heure lisible' : `${d2(Math.floor(v / 3600))}:${d2(Math.floor(v / 60) % 60)}:${d2(v % 60)}`; R.go(1200); const a = t(); let muet = !buz(R); R.go(1800); const b = t(); muet = muet && !buz(R);
    const c = R.b.i2c.rtc.r, run = !(c[0] & 0x80) && c[1] === (Math.floor(p.m / 10) << 4 | p.m % 10) && c[2] === (Math.floor(p.h / 10) << 4 | p.h % 10); let on = 0, ok = false, d = ''; for (let i = 0; i < (p.d + 4.2) * 1000 && !R.err; i += 20) { R.go(20); if (buz(R)) { on += 20; if (!ok) { ok = note(R, p.f); d = vu(R); } } } const e = t();
    return [R, [{ ok: run, l: `l'horloge est réglée à ${d2(p.h)}:${d2(p.m)}:55 et tourne`, d: run ? '' : c[0] & 0x80 ? 'elle est arrêtée (bit 7 des secondes)' : `lu 3 s après : ${[2, 1, 0].map(i => d2((c[i] & 127).toString(16))).join(':')}` }, { ok: a !== null && a >= z - 5 && a < z - 2, l: 'l\'heure s\'affiche en HH:MM:SS', d: hms(a) }, { ok: a !== null && b !== null && b - a >= 1 && b - a <= 3 && e !== null && e > z, l: 'l\'affichage avance chaque seconde', d: `${hms(a)}, puis ${hms(b)}, puis ${hms(e)}` }, { ok: ok && muet, l: `le buzzer sonne à ${p.f} Hz à l'heure du réveil`, d: muet ? d || 'pas de son' : 'il sonne trop tôt' }, { ok: ok && near(on, p.d * 1000, 350), l: `pendant ${p.d} s`, d: `mesuré : ${fr(on / 1000)} s` }]];
  },
  fix: p => `${H}${TEMPO}${LCD}${I2C_LIB}${SON(p.f)}
void lcd_bcd(unsigned char v)         // 0x45 affiche 45
{
    lcd_char('0' + (v >> 4));
    lcd_char('0' + (v & 0x0F));
}

void main(void)
{
    unsigned char s, m, h;
    ADCON1 = 0b00000111;
    init_lcd_ports();
    lcd_init();
    i2c_init();
    init_son();
    i2c_start(); i2c_write(0xD0);     // 1101000 + 0
    i2c_write(0x00);                  // on commence au registre 0
    i2c_write(0x55);                  // secondes, bit 7 = 0 : l'horloge tourne
    i2c_write(0x${d2(p.m)});                  // minutes
    i2c_write(0x${d2(p.h)});                  // heures, format 24 h
    i2c_stop();
    while (1)
    {
        i2c_start(); i2c_write(0xD0); i2c_write(0x00);
        i2c_restart(); i2c_write(0xD1);
        s = i2c_read(0) & 0x7F;
        m = i2c_read(0);
        h = i2c_read(1);              // NACK : dernier octet
        i2c_stop();
        lcd_placer_curseur(1, 0);
        lcd_bcd(h); lcd_char(':'); lcd_bcd(m); lcd_char(':'); lcd_bcd(s);
        if (h == 0x${d2(p.h)} && m == 0x${d2(p.m + 1)} && s < 0x${d2(p.d)}) son();
        else silence();
        tempo_ms(100);
    }
}
`,
};
// Corrige `code` avec le câblage posé par l'élève. Renvoie [{ ok, l, d }]
export function grade(p, { code, wiring, modules, fosc = 4e6 }) {
  const no = modules.filter(m => m !== 'bnc' && Object.values(wiring[m] || {}).every(v => v === null)); if (no.length) return [{ ok: false, l: 'Branche d\'abord les modules', d: 'onglet Câblage' }];
  try {
    const [R, res] = EXO[p.kind].grade(prep => new Rig(code, wiring, modules, fosc, b => { b.wiring.bnc.ch1 = 16; b.rebuild(); prep?.(b); }), p);
    return R.err ? [{ ok: false, l: 'Le programme s\'est arrêté', d: R.err }] : res;
  } catch (e) { if (!(e instanceof CC.CErr)) throw e; return [{ ok: false, l: 'Le programme ne compile pas', d: `ligne ${e.line || '?'} : ${e.message}` }]; }
}
