import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/roulette.js';

const { Roulette, ROULETTE_FIELDS: FIELDS, WHEEL, colorOf } = globalThis.BJ;
const rigged = (n, gold = 100) => new Roulette(gold, () => (n + 0.5) / 37);

test('Kessel: 37 Zahlen, 18 rote und 18 schwarze im Wechsel', () => {
  assert.deepEqual([...WHEEL].sort((a, b) => a - b), Array.from({ length: 37 }, (_, i) => i));
  assert.equal(WHEEL.filter((n) => colorOf(n) === 'red').length, 18);
  for (let i = 1; i < 36; i++) assert.notEqual(colorOf(WHEEL[i]), colorOf(WHEEL[i + 1]));
});

test('Jedes Feld hat denselben Bankvorteil von 1/37', () => {
  assert.equal(Object.keys(FIELDS).length, 37 + 12);
  for (const field of Object.keys(FIELDS)) {
    let back = 0;
    for (let n = 0; n <= 36; n++) { const r = rigged(n); r.place(field, 1); back += r.spin().back; }
    assert.equal(back, 36, field); // 37 gesetzt, 36 zurück
  }
});

test('Auszahlung: 35 zu 1, 2 zu 1 und 1 zu 1', () => {
  const net = (n, field) => { const r = rigged(n); r.place(field, 10); return [r.spin().net, r.gold]; };
  assert.deepEqual(net(17, '17'), [350, 450]);
  assert.deepEqual(net(17, 'dozen2'), [20, 120]);
  assert.deepEqual(net(17, 'column2'), [20, 120]);
  assert.deepEqual(net(17, 'black'), [10, 110]);
  assert.deepEqual(net(17, 'red'), [-10, 90]);
  assert.deepEqual(net(0, 'even'), [-10, 90]);
  assert.deepEqual(net(0, '0'), [350, 450]);
});

test('Mehrere Einsätze werden zusammen abgerechnet', () => {
  const r = rigged(8);
  r.place('8', 5); r.place('black', 20); r.place('odd', 10); r.place('8', 5);
  assert.equal(r.on('8'), 10);
  assert.equal(r.gold, 60);
  const s = r.spin();
  assert.equal(s.staked, 40);
  assert.equal(s.back, 360 + 40);
  assert.equal(r.gold, 460);
});

test('Setzen, zurücknehmen, leeren und wiederholen', () => {
  const r = rigged(0);
  assert.equal(r.place('red', 101), false);
  assert.equal(r.place('red', 0), false);
  assert.equal(r.place('quatsch', 5), false);
  assert.throws(() => r.spin());
  r.place('red', 60); r.place('1', 10); r.undo();
  assert.equal(r.gold, 40);
  r.clear();
  assert.equal(r.gold, 100);
  r.place('red', 60); r.spin();
  assert.equal(r.gold, 40);
  assert.equal(r.canRepeat, false);
  r.gold = 60;
  r.repeat();
  assert.deepEqual([r.gold, r.on('red')], [0, 60]);
});

test('Zufall: Alle Zahlen kommen etwa gleich oft', () => {
  const r = new Roulette(1);
  const count = Array(37).fill(0);
  const spins = 370000;
  for (let i = 0; i < spins; i++) { r.gold = 1; r.place('0', 1); count[r.spin().number]++; }
  const chi = count.reduce((sum, c) => sum + (c - spins / 37) ** 2 / (spins / 37), 0);
  assert.ok(chi < 100, `Chi-Quadrat ${chi}`); // erwartet rund 36, über 100 praktisch ausgeschlossen
});
