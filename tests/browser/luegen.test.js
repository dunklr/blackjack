// Lügen im echten Browser: ansagen, zweifeln, letzte Karte, vier Gleiche, Menü, Neuladen, Drehen.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';

after(close);
const clean = (g) => { assert.deepEqual(g.errors, []); assert.deepEqual(g.outside, []); };
const ready = (g) => g.until(async () => (await g.shown('lTurn')) || (await g.shown('lAfter')), 200000);
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K', 'A'];
const SUITS = ['eichel', 'laub', 'herz', 'schellen'];
const DECK = RANKS.flatMap((r) => SUITS.map((s) => s + r));
const tap = (g, label) => g.page.evaluate((l) => [...document.querySelectorAll('#lCards .pick')].find((b) => b.getAttribute('aria-label').includes(l)).click(), label);
// Angefangene Runde: deine Karten und der Stapel sind vorgegeben, der Rest wird auf die anderen verteilt.
function save(mine, { pile = [], turn = 0, rank = null, gone = [], empty = -1, ...more } = {}) {
  const used = new Set([...mine, ...pile.flatMap((p) => p.cards)]);
  const hands = [mine, [], [], [], []];
  const others = [1, 2, 3, 4].filter((s) => s !== empty);
  DECK.filter((c) => !used.has(c) && !gone.includes(c.replace(/^[a-z]+/, ''))).forEach((c, i) => hands[others[i % others.length]].push(c));
  return { luegen: { rounds: 2, wins: 1, streak: 1, best: 1, round: { first: 0, phase: 'play', turn, rank, gone, hands, shown: [[], [], [], [], []], pile: pile.map((p) => ({ sure: 0, ...p })) }, ...more } };
}

test('Eröffnen: Die Ansage folgt der ersten Karte, lässt sich aber frei wählen', async () => {
  const g = await start({ saves: save(['eichel7', 'laub7', 'herzD', 'herz2']), size: { width: 402, height: 812 } });
  await g.open('luegen');
  await ready(g);
  assert.equal(await g.off('lPlay'), true);
  assert.equal(await g.off('lDoubt'), true);
  await tap(g, 'Sieben');
  await tap(g, 'Sieben');
  await tap(g, 'Dame');
  assert.equal(await g.text('lPlay'), '3 Siebenen ansagen');
  assert.equal(await g.text('lInfo'), 'Das ist gelogen');
  await g.press('lRank');
  await g.page.evaluate(() => document.querySelector('#lRanks [data-id=K]').click());
  assert.equal(await g.text('lPlay'), '3 Könige ansagen');
  await g.press('lPlay');
  const { round } = await g.saved('luegen');
  assert.deepEqual([round.rank, round.turn, round.hands[0], round.pile[0].cards.length], ['K', 1, ['herz2'], 3]);
  clean(g);
  await g.done();
});

test('Asse lassen sich nicht ansagen, nur als etwas anderes ausgeben', async () => {
  const g = await start({ saves: save(['eichelA', 'laubA', 'herz2']), size: { width: 402, height: 812 } });
  await g.open('luegen');
  await ready(g);
  await tap(g, 'Ass');
  assert.equal(await g.off('lPlay'), true);
  assert.equal(await g.text('lInfo'), 'Asse darfst du nicht ansagen, wähl einen Wert');
  assert.equal(await g.page.evaluate(() => document.querySelectorAll('#lRanks [data-id=A]').length), 0);
  await tap(g, 'Zwei');
  assert.equal(await g.text('lPlay'), '2 Zweien ansagen');
  await g.press('lRank');
  await g.page.evaluate(() => document.querySelector('#lRanks [data-id=K]').click());
  await g.press('lPlay');
  assert.equal((await g.saved('luegen')).round.rank, 'K');
  clean(g);
  await g.done();
});

test('„Lüge!“ richtig und falsch: Der Stapel geht an den, der unrecht hatte', async () => {
  for (const [card, mine, line] of [['herz3', 3, /^Gelogen! .+ nimmt 3 Karten/], ['herzK', 6, /^Das hat gestimmt! Du nimmst 3 Karten/]]) {
    const g = await start({ saves: save(['eichel7', 'laub8', 'herzD'], { rank: 'K', pile: [{ seat: 3, cards: ['eichel4', 'laub4'] }, { seat: 4, cards: [card] }] }) });
    await g.open('luegen');
    await ready(g);
    assert.match(await g.text('lInfo'), /Angesagt: Könige, 3 im Stapel/);
    assert.equal(await g.shown('lRank'), false);
    await g.press('lDoubt');
    const { round } = await g.saved('luegen');
    assert.deepEqual([round.hands[0].length, round.pile.length, round.turn], [mine, 0, mine === 3 ? 0 : 4]);
    await g.until(() => g.shown('lMessage'));
    assert.match(await g.text('lMessage'), line);
    await ready(g);
    clean(g);
    await g.done();
  }
});

test('Letzte Karte: glauben beendet die Runde, dein eigener Sieg verlängert die Serie', async () => {
  const g = await start({ saves: save(['eichel7'], { rank: 'K', empty: 4, pile: [{ seat: 4, cards: ['herz3'] }] }) });
  await g.open('luegen');
  await ready(g);
  assert.deepEqual([await g.off('lPlay'), await g.shown('lAccept')], [true, true]);
  await g.press('lAccept');
  await g.until(() => g.shown('lAfter'));
  let s = await g.saved('luegen');
  assert.deepEqual([s.rounds, s.wins, s.streak, s.best, s.round], [3, 1, 0, 1, null]);
  clean(g);
  await g.done();
  const h = await start({ saves: save(['eichel7', 'laub7', 'herz7', 'schellen7']) });
  await h.open('luegen');
  await ready(h);
  assert.equal(await h.text('lShed'), '4 Siebenen weg');
  await h.press('lShed');
  await h.until(() => h.shown('lAfter'));
  s = await h.saved('luegen');
  assert.deepEqual([s.rounds, s.wins, s.streak, s.best], [3, 2, 2, 2]);
  assert.match(await h.text('lMessage'), /Du hast gewonnen! Das war der 2\. Sieg in Folge\. Neuer Rekord!/);
  clean(h);
  await h.done();
});

test('Vier Asse: du verlierst sofort und die Serie endet, bei einem Gegner bleibt sie stehen', async () => {
  // Du zweifelst zu Unrecht und nimmst das vierte Ass auf.
  const g = await start({ saves: save(['eichelA', 'laubA', 'herzA', 'herz2'], { rank: 'K', pile: [{ seat: 3, cards: ['schellenA'] }, { seat: 4, cards: ['herzK'] }] }) });
  await g.open('luegen');
  await ready(g);
  await g.press('lDoubt');
  let s = await g.saved('luegen');
  assert.deepEqual([s.rounds, s.wins, s.streak, s.best, s.round], [3, 1, 0, 1, null]);
  await g.until(() => g.shown('lAfter'));
  assert.equal(await g.text('lMessage'), 'Du hast vier Asse und verlierst.');
  clean(g);
  await g.press('lNext');
  await ready(g);
  await g.done();
  // Der Tod lügt und nimmt sie auf.
  const pile = [{ seat: 3, cards: ['schellenA', 'eichelA', 'laubA', 'herzA'] }, { seat: 4, cards: ['herz3'] }];
  const h = await start({ saves: save(['eichel7', 'laub8'], { rank: 'K', pile }), size: { width: 402, height: 812 } });
  await h.open('luegen');
  await ready(h);
  await h.press('lDoubt');
  s = await h.saved('luegen');
  assert.deepEqual([s.rounds, s.wins, s.streak, s.round], [3, 1, 1, null]);
  await h.until(() => h.shown('lAfter'));
  assert.equal(await h.text('lMessage'), 'Der Tod hat vier Asse und verliert.');
  assert.equal(await h.text('lNote4'), 'Vier Asse');
  await h.page.screenshot({ path: process.env.BILD || undefined });
  clean(h);
  await h.done();
});

test('Alte Runde, in der schon jemand vier Asse hält, wird ohne Fehlermeldung neu gegeben', async () => {
  const g = await start({ saves: save(['eichelA', 'laubA', 'herzA', 'schellenA', 'herz2']) });
  await g.open('luegen');
  await ready(g);
  assert.equal(await g.shown('sheet'), false);
  assert.ok((await g.saved('luegen')).round.hands.every((x) => x.filter((c) => c.endsWith('A')).length < 4));
  clean(g);
  await g.done();
});

test('Ganze Runde mit Menü, Neuladen und Drehen: Keine Karte ändert sich', async () => {
  const g = await start({ size: { width: 402, height: 812 } });
  await g.open('luegen');
  let turns = 0;
  for (; turns < 80; turns++) {
    await ready(g);
    if (await g.shown('lAfter')) break;
    const before = (await g.saved('luegen')).round;
    if (turns < 6) {
      if (turns % 3 === 0) { await g.press('menu'); await g.until(() => g.shown('title')); await g.open('luegen'); }
      if (turns % 3 === 1) { await g.reload(); await g.open('luegen'); }
      if (turns % 3 === 2) { await g.page.setViewportSize({ width: 812, height: 402 }); await g.run(1500); await g.page.setViewportSize({ width: 402, height: 812 }); await g.run(1500); }
      await ready(g);
      assert.deepEqual((await g.saved('luegen')).round, before);
    }
    if (await g.shown('lShed')) { await g.press('lShed'); continue; }
    const own = before.hands[0].map((c) => c.replace(/^[a-z]+/, ''));
    if (before.rank && (await g.shown('lAccept') || !own.includes(before.rank))) { await g.press('lDoubt'); continue; }
    const value = before.rank || own.find((r) => r !== 'A');
    if (!value) { // nur noch Asse
      await g.page.evaluate(() => { document.querySelector('#lCards .pick').click(); document.getElementById('lRank').click(); document.querySelector('#lRanks [data-id]:not(:disabled)').click(); });
      await g.press('lPlay');
      continue;
    }
    await g.page.evaluate(([i, n]) => { for (let k = 0; k < n; k++) document.querySelectorAll('#lCards .pick')[i].click(); }, [[...new Set(own)].indexOf(value), own.filter((r) => r === value).length]);
    assert.equal(await g.text('lInfo'), 'Das stimmt');
    await g.press('lPlay');
  }
  assert.ok(turns > 3 && turns < 80);
  const s = await g.saved('luegen');
  assert.deepEqual([s.round, s.rounds], [null, 1]);
  await g.press('lNext');
  await ready(g);
  assert.equal((await g.saved('luegen')).round.first, 1);
  clean(g);
  await g.done();
});

test('Beschädigter Spielstand: Hinweis, Serie und Rekord bleiben', async () => {
  const g = await start({ saves: { luegen: { rounds: 4, wins: 2, streak: 1, best: 2, round: { phase: 'play' } } } });
  await g.open('luegen');
  await g.until(() => g.shown('sheet'));
  await g.press('sheetPrimary');
  await ready(g);
  const s = await g.saved('luegen');
  assert.deepEqual([s.streak, s.best, s.wins], [1, 2, 2]);
  clean(g);
  await g.done();
});
