import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';

const { Duel, newDeck, handValue, isBlackjack, RIVALS } = globalThis.BJ;

const cards = (s) => s.split(' ').map((rank) => ({ rank, suit: 'herz' }));
// Reihenfolge beim Austeilen: Spieler, Gegner, Spieler, Gegner, danach Nachziehkarten.
function duel(order, rival = 0) {
  const d = new Duel(rival);
  d.deck = [...cards(Array(30).fill('2').join(' ')), ...cards(order).reverse()];
  d.deal();
  return d;
}
const finish = (d) => { while (d.phase === 'dealer') d.dealerStep(); return d.result; };

test('Deck hat 52 verschiedene Karten', () => {
  assert.equal(new Set(newDeck().map((c) => c.suit + c.rank)).size, 52);
});

test('Asse zählen 11 oder 1', () => {
  assert.deepEqual(handValue(cards('A 6')), { total: 17, soft: true });
  assert.deepEqual(handValue(cards('A 6 K')), { total: 17, soft: false });
  assert.deepEqual(handValue(cards('A A 9')), { total: 21, soft: true });
  assert.deepEqual(handValue(cards('A A K 9')), { total: 21, soft: false });
});

test('Blackjack nur mit zwei Karten', () => {
  assert.ok(isBlackjack(cards('A K')));
  assert.ok(!isBlackjack(cards('7 7 7')));
});

test('Blackjack trifft doppelt und beendet die Runde sofort', () => {
  const d = duel('A 9 K 9');
  assert.equal(d.phase, 'settled');
  assert.equal(d.rivalHearts, 1);
});

test('Blackjack des Gegners kostet ein Herz, beide zusammen keins', () => {
  assert.equal(duel('9 A 9 K').playerHearts, 4);
  const d = duel('A A K K');
  assert.equal(d.result.winner, null);
  assert.equal(d.playerHearts, 5);
});

test('Überkaufen verliert sofort', () => {
  const d = duel('K 5 6 5 K');
  d.hit();
  assert.deepEqual(d.result, { winner: 'rival', reason: 'bust', damage: 1 });
});

test('21 beendet den eigenen Zug', () => {
  const d = duel('5 K 6 8 K');
  d.hit();
  assert.equal(d.phase, 'dealer');
  assert.equal(finish(d).winner, 'player');
});

test('Gegner zieht bei 16 und steht bei 17, auch mit Ass', () => {
  const a = duel('K K 9 6 5');
  a.stand(); finish(a);
  assert.equal(a.dealer.length, 3);
  const b = duel('K A 9 6');
  b.stand(); finish(b);
  assert.equal(b.dealer.length, 2);
  assert.equal(b.result.winner, 'player');
});

test('Gleichstand kostet nichts', () => {
  const d = duel('K K 9 9');
  d.stand();
  assert.equal(finish(d).winner, null);
  assert.equal(d.playerHearts, 5);
  assert.equal(d.rivalHearts, 3);
});

test('Doppelschlag: eine Karte, zwei Herzen, nur zu Beginn', () => {
  const d = duel('5 K 6 8 9');
  d.double();
  assert.equal(d.phase, 'dealer');
  assert.deepEqual(finish(d), { winner: 'player', reason: 'higher', damage: 2 });
  const e = duel('2 K 3 8 2 2');
  e.hit();
  assert.ok(!e.canDouble);
  assert.throws(() => e.double());
});

test('Herzen fallen nie unter null, danach wird nicht mehr ausgeteilt', () => {
  const d = duel('5 K 6 8 9');
  d.rivalHearts = 1;
  d.double(); finish(d);
  assert.equal(d.rivalHearts, 0);
  assert.throws(() => d.deal());
});

test('Zufällige Duelle laufen immer zu Ende', () => {
  for (let n = 0; n < 2000; n++) {
    const d = new Duel(n % RIVALS.length);
    while (!d.over) {
      d.deal();
      while (d.phase === 'player') handValue(d.player).total < 16 ? d.hit() : d.stand();
      finish(d);
      assert.ok(d.result);
    }
  }
});
