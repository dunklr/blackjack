// Blackjack: Nach jeder Runde kommen alle Karten zurück, vor jeder wird der ganze Stapel neu gemischt.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';

const { Duel, packCards } = globalThis.BJ;
const inPlay = (d) => packCards([...d.deck, ...d.dealer, ...d.hands.flatMap((h) => h.cards)]);
const play = (d) => { while (d.phase === 'player') d.stand(); while (d.phase === 'dealer') d.dealerStep(); };

test('Jede Runde beginnt mit allen 52 Karten', () => {
  const d = new Duel(3, Math.random, 1000);
  for (let round = 0; round < 50; round++) {
    Object.assign(d, { playerHearts: 5, rivalHearts: 5, gold: 1000 });
    d.deal(10);
    assert.equal(d.deck.length, 48);
    assert.equal(new Set(inPlay(d)).size, 52);
    play(d);
  }
});
test('Jede Runde hat eine neue Reihenfolge', () => {
  const d = new Duel(3, Math.random, 1000);
  const seen = new Set();
  for (let round = 0; round < 20; round++) {
    Object.assign(d, { playerHearts: 5, rivalHearts: 5, gold: 1000 });
    d.deal(10);
    seen.add(inPlay(d).join());
    play(d);
  }
  assert.equal(seen.size, 20);
});
test('Eine fortgesetzte Runde behält ihre Karten', () => {
  let d;
  do { d = new Duel(0); d.deal(10); } while (d.phase !== 'player');
  const twin = Duel.revive(0, JSON.parse(JSON.stringify(d.pack())));
  assert.deepEqual(inPlay(twin), inPlay(d));
  assert.deepEqual(twin.hit(), d.hit());
});
