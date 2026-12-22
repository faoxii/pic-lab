import test from 'node:test'; import assert from 'node:assert/strict';
import { run, main } from './helpers.js'; import { decodeI2C } from '../src/engine/i2c.js'; import { I2C_LIB, TEMPO } from '../src/engine/lessons.js';
const M = { modules: ['i2c', 'bnc'], wiring: { bnc: { ch1: 'RC4', ch2: 'RC3' } } }, go = (body, o) => run(main(TEMPO + I2C_LIB + body), { ...M, ...o });
const F = b => decodeI2C(b.bus.scl, b.bus.sda);
test('SCL suit SSPADD et la trame se décode à partir des seuls niveaux', () => {
  const r = go('unsigned char k; void main(void){ i2c_init(); i2c_start(); k = i2c_write(0x96); i2c_write(0xAA); i2c_stop(); while(1); }', { t: 0.01 }), f = F(r.bench);
  assert.equal(f.length, 1); assert.equal(f[0].addr, 0x4B); assert.equal(f[0].rw, 0); assert.deepEqual(f[0].bytes.map(b => [b.v, !!b.ack]), [[0x96, true], [0xAA, true]]);
  const up = r.bench.bus.scl.filter((x, i, h) => i && x[1] && !h[i - 1][1]).map(x => x[0]); assert.equal(up[2] - up[1], 10); // 10 Tcy = 100 kHz
});
test('une adresse absente renvoie NACK', () => { const f = F(go('unsigned char k; void main(void){ i2c_init(); i2c_start(); k = i2c_write(0x90); i2c_stop(); PORTB = k; while(1); }', { t: 0.01 }).bench); assert.equal(f[0].ackA, false); });
test('changer les micro-switchs change l\'adresse', () => { const f = F(go('void main(void){ i2c_init(); i2c_start(); i2c_write(0x90); i2c_stop(); while(1); }', { t: 0.01, prep: b => { b.i2c.dip.temp = 0; } }).bench); assert.equal(f[0].ackA, true); });
test('EEPROM : écriture, attente, relecture, et NACK pendant l\'écriture interne', () => {
  const r = go(`unsigned char a, b2, n1; void main(void){ i2c_init(); TRISD = 0; i2c_start(); i2c_write(0xA6); i2c_write(0); i2c_write(5); i2c_write(0x5A); i2c_stop();
    i2c_start(); n1 = i2c_write(0xA6); i2c_stop(); tempo_ms(6); i2c_start(); i2c_write(0xA6); i2c_write(0); i2c_write(5); i2c_restart(); i2c_write(0xA7); a = i2c_read(1); i2c_stop(); PORTD = a; while(1); }`, { t: 0.05 }), f = F(r.bench);
  assert.equal(r.bench.i2c.ee1.d[5], 0x5A); assert.equal(f[1].ackA, false); assert.equal(f.at(-1).bytes[1].v, 0x5A);
});
test('sans SCL ni SDA branchés : pas de blocage silencieux', () => { const r = go('void main(void){ i2c_init(); i2c_start(); i2c_write(0x96); i2c_stop(); while(1); }', { t: 0.05, prep: b => { b.wiring.i2c.scl = b.wiring.i2c.sda = null; b.rebuild(); } }); assert.ok(r.bad.length > 0); });
test('&variable : la fonction modifie bien la variable', () => { const r = run(main('unsigned char v = 1; void f(unsigned char *p){ *p = *p + 6; } void main(void){ unsigned char w = 2; TRISB = 0; TRISD = 0; f(&v); f(&w); PORTB = v; PORTD = w; while(1); }'), { t: 0.01 }); assert.equal(r.pic.lat[1], 7); assert.equal(r.pic.lat[3], 8); });
