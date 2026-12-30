// T2: Der Reststapel beim Blackjack übersteht den Gang ins Menü.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';

const { Duel, newDeck, packCards, readDeck } = globalThis.BJ;
const seeded = (seed) => { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; }; };

test('Mit Reststapel geht es mit genau denselben Karten weiter', () => {
  const rest = newDeck(seeded(3)).slice(0, 30);
  const duel = new Duel(0, seeded(9), 100, {}, readDeck(JSON.parse(JSON.stringify(packCards(rest)))));
  assert.equal(duel.deal(10), false); // nicht gemischt
  const [a, b, c, d] = rest.slice(-4).reverse();
  assert.deepEqual([duel.hands[0].cards, duel.dealer], [[a, c], [b, d]]);
  assert.equal(duel.deck.length, 26);
});
test('Unter 20 Karten wird vor der Runde neu gemischt, ab 20 nicht', () => {
  for (const [left, mixed] of [[0, true], [19, true], [20, false]]) {
    const duel = new Duel(0, seeded(1), 100, {}, newDeck(seeded(2)).slice(0, left));
    assert.equal(duel.deal(10), mixed, `${left} Karten`);
  }
});
test('Fehlender oder falscher Reststapel: null, dann frisch gemischt', () => {
  for (const bad of [undefined, null, 'herzA', 5, {}, ['herzA', 'herzA'], ['pikA'], [null]]) assert.equal(readDeck(bad), null);
  assert.equal(new Duel(0, seeded(1), 100, {}, readDeck(undefined)).deck.length, 52);
});
