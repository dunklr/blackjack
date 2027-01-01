// Blackjack: Vor jeder Runde wird der ganze Stapel neu gemischt, eine laufende behält ihre Karten.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';

after(close);
const deck = ['herz2', 'herz3', 'herz4', 'herz5', 'herz6', 'laub2', 'laub3', 'laub4', 'laub5', 'laub6', 'eichel2', 'eichel3', 'eichel4', 'eichel5', 'eichel6', 'schellen2', 'schellen3', 'schellen4', 'schellen5', 'schellen6', 'herz9', 'laub9', 'eichel9', 'schellen9', 'herz8', 'laub8'];
const base = { rival: 0, rounds: 1, gold: 100, hearts: 5, golden: 0, rivalHearts: 3, lastBet: 10, best: 0 };
const bet = (g) => g.page.evaluate(() => document.querySelector('#bets [data-bet="10"]').click());
const ready = (g) => g.until(() => g.shown('bets'));
// Hält, bis wieder gesetzt werden kann
async function over(g) {
  await g.until(async () => (await g.shown('moves')) || (await g.shown('bets')));
  if (await g.shown('moves')) await g.press('stand');
  await ready(g);
}

for (const way of ['Weiter', 'Menü', 'Neuladen']) {
  test(`Vor jeder Runde alle Karten neu gemischt: ${way}`, async () => {
    const g = await start({ saves: { blackjack: base } });
    await g.open('blackjack');
    const seen = new Set();
    for (let n = 0; n < 2; n++) {
      await ready(g);
      await bet(g);
      await g.until(async () => (await g.saved('blackjack')).round); // erst räumt die Hand den Tisch
      const { round: now } = await g.saved('blackjack');
      const all = [...now.deck, ...now.dealer, ...now.hands[0].cards];
      assert.equal(now.deck.length, 48);
      assert.equal(new Set(all).size, 52);
      seen.add(all.join());
      await over(g);
      if (way === 'Menü') { await g.press('menu'); await g.until(() => g.shown('title')); await g.open('blackjack'); }
      if (way === 'Neuladen') { await g.reload(); await g.page.evaluate(() => Math.random()); await g.open('blackjack'); } // der feste Zufall begänne sonst von vorn
    }
    assert.equal(seen.size, 2);
    assert.deepEqual(g.errors, []);
    await g.done();
  });
}
test('Eine unterbrochene Runde behält ihre Karten', async () => {
  const round = { phase: 'player', gold: 90, playerHearts: 5, goldenHearts: 0, rivalHearts: 3, active: 0, deck, dealer: ['laubK', 'laub7'], hands: [{ cards: ['herzK', 'eichel7'], doubled: false, bet: 10 }] };
  const g = await start({ saves: { blackjack: { ...base, gold: 100, round } } });
  await g.open('blackjack');
  await g.until(() => g.shown('moves'));
  await g.press('hit');
  assert.equal((await g.saved('blackjack')).round.hands[0].cards[2], 'laub8');
  await g.done();
});
test('Spielstand mit Reststapel von früher: läuft weiter, gemischt wird trotzdem', async () => {
  for (const old of [deck, 'quatsch']) {
    const g = await start({ saves: { blackjack: { ...base, deck: old } } });
    await g.open('blackjack');
    await ready(g);
    await bet(g);
    assert.equal((await g.saved('blackjack')).round.deck.length, 48);
    assert.deepEqual(g.errors, []);
    await g.done();
  }
});
test('Neuer Gegner bekommt einen frischen Stapel', async () => {
  // Der Gegner hat noch ein Herz und verliert mit 17 gegen 20.
  const lost = { phase: 'dealer', gold: 90, playerHearts: 5, goldenHearts: 0, rivalHearts: 1, active: 0, deck, dealer: ['laubK', 'laub7'], hands: [{ cards: ['herzK', 'eichelK'], doubled: false, bet: 10 }] };
  const g = await start({ saves: { blackjack: { ...base, rivalHearts: 1, round: lost } } });
  await g.open('blackjack');
  await g.until(() => g.shown('sheet'));
  const s = await g.saved('blackjack');
  assert.equal(s.rival, 1);
  await g.press('sheetPrimary');
  await ready(g);
  await bet(g);
  assert.equal((await g.saved('blackjack')).round.deck.length, 48);
  await g.done();
});
