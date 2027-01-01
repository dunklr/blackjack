// Sind Karten, Würfel und Kessel gleichmäßig verteilt? Gezählt wird über die echten Regeln, mit festem Zufall,
// damit der Test nicht ab und zu von selbst scheitert.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';
import '../js/roulette.js';
import '../js/poker.js';
import '../js/schock.js';
import '../js/arsch.js';
import '../js/maumau.js';
import '../js/jack.js';

const { Duel, Poker, Arsch, Mau, Jack, Schock, Roulette, packCards } = globalThis.BJ;
// mulberry32
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };

// Chi-Quadrat über alle Ausgänge, umgerechnet in Standardabweichungen (Wilson und Hilferty).
function even(list, outcomes, what) {
  const count = new Map();
  for (const x of list) count.set(x, (count.get(x) || 0) + 1);
  assert.equal(count.size, outcomes, `${what}: jeder Ausgang kommt vor`);
  const want = list.length / outcomes;
  const chi = [...count.values()].reduce((sum, n) => sum + (n - want) ** 2 / want, 0);
  const k = 2 / (9 * (outcomes - 1));
  const z = ((chi / (outcomes - 1)) ** (1 / 3) - (1 - k)) / Math.sqrt(k);
  assert.ok(Math.abs(z) < 4, `${what}: ${z.toFixed(1)} Standardabweichungen`);
}
// deals: je Runde die Liste der Karten nach Plätzen. Jeder Platz muss jede Karte gleich oft sehen,
// und keine Karte darf davon abhängen, was in der Runde davor auf dem Platz lag.
function fair(deals, outcomes, what) {
  deals[0].forEach((_, i) => even(deals.map((d) => d[i]), outcomes, `${what}, Karte ${i + 1}`));
  const again = deals.slice(1).filter((d, n) => d[0] === deals[n][0]).length;
  const want = (deals.length - 1) / outcomes;
  assert.ok(Math.abs(again - want) < 4 * Math.sqrt(want), `${what}: Wiederholung ${again} statt ${want.toFixed(0)}`);
}
const ROUNDS = 20000;
const rounds = (fn) => Array.from({ length: ROUNDS }, fn);

test('Blackjack allein', () => {
  const d = new Duel(3, seeded(1), 1000);
  fair(rounds(() => {
    Object.assign(d, { playerHearts: 5, rivalHearts: 5, gold: 1000 });
    d.deal(10);
    const seen = packCards([...d.hands[0].cards, ...d.dealer]);
    while (d.phase === 'player') d.stand();
    while (d.phase === 'dealer') d.dealerStep();
    return seen;
  }), 52, 'Blackjack');
});
test('Poker', () => {
  const rng = seeded(2);
  fair(rounds(() => {
    const t = new Poker({}, rng);
    t.start();
    return packCards([...t.players.flatMap((p) => p.cards), ...t.deck.slice(-5)]);
  }), 52, 'Poker');
});
test('Arschloch', () => {
  const rng = seeded(3);
  // Die Hände liegen sortiert, darum zählt je Karte, bei wem sie landet: 6 von 32 je Platz.
  const owners = new Map();
  for (let n = 0; n < ROUNDS; n++) {
    const t = new Arsch(null, rng);
    t.start();
    t.hands.forEach((hand, s) => packCards(hand).forEach((c) => { const o = owners.get(c) || owners.set(c, [0, 0, 0, 0, 0]).get(c); o[s]++; }));
  }
  assert.equal(owners.size, 32);
  const want = ROUNDS * 6 / 32;
  const sd = Math.sqrt(want * (26 / 32));
  for (const [card, seats] of owners) for (const n of seats) assert.ok(Math.abs(n - want) < 4.5 * sd, `${card}: ${n} statt ${want}`);
});
test('Mau Mau', () => {
  const rng = seeded(7);
  // Auch hier liegen die Hände sortiert: je Karte 5 von 52 je Platz, offen 1 von 52. Und wer anfängt, lost der Zufall.
  const owners = new Map();
  const begin = [0, 0, 0, 0, 0];
  for (let n = 0; n < ROUNDS; n++) {
    const t = new Mau(-1, rng);
    t.start();
    begin[t.turn]++;
    [...t.hands, t.pile].forEach((hand, s) => packCards(hand).forEach((c) => { const o = owners.get(c) || owners.set(c, [0, 0, 0, 0, 0, 0]).get(c); o[s]++; }));
  }
  assert.equal(owners.size, 52);
  const near = (n, p, what) => assert.ok(Math.abs(n - ROUNDS * p) < 4.5 * Math.sqrt(ROUNDS * p * (1 - p)), `${what}: ${n}`);
  for (const [card, seats] of owners) seats.forEach((n, s) => near(n, (s < 5 ? 5 : 1) / 52, card));
  for (const n of begin) near(n, 1 / 5, 'Beginn');
});
test('Blackjack mit Freunden', () => {
  const rng = seeded(4);
  fair(rounds(() => {
    const t = new Jack(undefined, 0, rng);
    t.start();
    for (let s = 0; s < 5; s++) t.bet(s, 10);
    t.deal();
    return packCards([...t.hands.flatMap((l) => l[0].cards), t.bank[0]]);
  }), 52, 'Gemeinsames Blackjack');
});
test('Schocken', () => {
  const t = new Schock({}, seeded(5));
  const throws = rounds(() => [t.die(), t.die(), t.die()]);
  fair(throws, 6, 'Würfel');
  even(throws.map((d) => d.join('')), 216, 'Ganzer Wurf');
});
test('Roulette', () => {
  const r = new Roulette(100, seeded(6));
  fair(rounds(() => { r.gold = 100; r.place('red', 1); return [r.spin().number]; }), 37, 'Kessel');
});
