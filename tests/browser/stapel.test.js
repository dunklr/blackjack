// T2: Menü und Neuladen zwischen zwei Blackjack-Runden mischen nicht neu.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';

after(close);
const deck = ['herz2', 'herz3', 'herz4', 'herz5', 'herz6', 'laub2', 'laub3', 'laub4', 'laub5', 'laub6', 'eichel2', 'eichel3', 'eichel4', 'eichel5', 'eichel6', 'schellen2', 'schellen3', 'schellen4', 'schellen5', 'schellen6', 'herz9', 'laub9', 'eichel9', 'schellen9', 'herz8', 'laub8'];
const base = { rival: 0, rounds: 1, gold: 100, hearts: 5, golden: 0, rivalHearts: 3, lastBet: 10, best: 0 };
const bet = (g) => g.page.evaluate(() => document.querySelector('#bets [data-bet="10"]').click());
const ready = (g) => g.until(() => g.shown('bets'));
// Eine Runde: halten, bis wieder gesetzt werden kann
async function round(g) {
  await ready(g);
  await bet(g);
  await g.until(async () => (await g.shown('moves')) || (await g.shown('bets')));
  if (await g.shown('moves')) await g.press('stand');
  await ready(g);
}

for (const way of ['Menü', 'Neuladen']) {
  test(`T2 Reststapel übersteht: ${way}`, async () => {
    const g = await start({ saves: { blackjack: base } });
    await g.press('play');
    await round(g);
    const rest = (await g.saved('blackjack')).deck;
    assert.ok(rest.length < 49 && rest.length > 20);
    if (way === 'Menü') { await g.press('menu'); await g.until(() => g.shown('title')); } else await g.reload();
    assert.deepEqual((await g.saved('blackjack')).deck, rest);
    await g.press('play');
    await ready(g);
    await bet(g);
    const now = (await g.saved('blackjack')).round;
    assert.deepEqual([now.hands[0].cards[0], now.dealer[0], now.hands[0].cards[1], now.dealer[1]], rest.slice(-4).reverse());
    assert.deepEqual(g.errors, []);
    await g.done();
  });
}
test('T2 Gespeicherter Stapel wird gespielt, alte und falsche Stände laufen weiter', async () => {
  for (const [saved, first] of [[deck, 'laub8'], [undefined, null], [['herzA', 'herzA'], null], ['quatsch', null]]) {
    const g = await start({ saves: { blackjack: { ...base, deck: saved } } });
    await g.press('play');
    await ready(g);
    await bet(g);
    const s = await g.saved('blackjack');
    if (first) assert.equal(s.round.hands[0].cards[0], first);
    else assert.equal(s.round.deck.length, 48); // frisch gemischt
    assert.equal(s.deck, null);
    assert.deepEqual(g.errors, []);
    await g.done();
  }
});
test('T2 „Blackjack neu“ mischt frisch', async () => {
  const g = await start({ saves: { blackjack: { ...base, deck } } });
  await g.press('restart');
  await ready(g);
  await bet(g);
  assert.equal((await g.saved('blackjack')).round.deck.length, 48);
  await g.done();
});
test('T2 Neuer Gegner bekommt einen frischen Stapel', async () => {
  // Der Gegner hat noch ein Herz und verliert mit 17 gegen 20.
  const lost = { phase: 'dealer', gold: 90, playerHearts: 5, goldenHearts: 0, rivalHearts: 1, active: 0, deck, dealer: ['laubK', 'laub7'], hands: [{ cards: ['herzK', 'eichelK'], doubled: false, bet: 10 }] };
  const g = await start({ saves: { blackjack: { ...base, rivalHearts: 1, round: lost } } });
  await g.press('play');
  await g.until(() => g.shown('sheet'));
  const s = await g.saved('blackjack');
  assert.deepEqual([s.rival, s.deck], [1, null]);
  await g.press('sheetPrimary');
  await ready(g);
  await bet(g);
  assert.equal((await g.saved('blackjack')).round.deck.length, 48);
  await g.done();
});
