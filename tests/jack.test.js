// Blackjack am gemeinsamen Tisch: Abrechnung, Reihenfolge, Teilen, Spielstand, Erhaltung des Goldes.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';
import '../js/jack.js';

const { Jack, betJack, decideJack, newDeck, handValue } = globalThis.BJ;
const SUITS = [...new Set(newDeck(Math.random).map((c) => c.suit))];
const hand = (ranks) => ranks.map((rank, i) => ({ suit: SUITS[i % 4], rank }));
// Verteilt feste Karten: je Platz eine Hand, dann die Bank, dahinter der Stapel in Ziehreihenfolge.
function deal(hands, bank, next = [], bets = [10, 10, 10, 10, 10]) {
  const t = new Jack();
  t.start();
  bets.forEach((n, s) => t.bet(s, n));
  t.deal();
  Object.assign(t, { hands: hands.map((h, s) => [{ cards: hand(h), bet: bets[s], doubled: false }]), bank: hand(bank), insured: Array(5).fill(0), deck: hand([...next].reverse()), phase: 'play', result: null, turn: -1, active: 0, golds: bets.map((n) => 100 - n) });
  t.nextSeat();
  return t;
}
const T = ['K', '9'];

test('Gewinn, Verlust, Gleichstand, Blackjack 3:2 und Überkauft', () => {
  const t = deal([['K', 'D'], ['K', '8'], T, ['A', 'K'], ['K', '6']], ['10', '9'], ['9']);
  for (let i = 0; i < 3; i++) t.act('stand');
  assert.equal(t.turn, 4); // Blackjack auf Platz 3 wird übersprungen
  t.act('hit');
  assert.equal(t.phase, 'bank');
  assert.equal(t.bankStep(), false);
  assert.deepEqual(t.result.nets, [10, -10, 0, 15, -10]);
  assert.deepEqual(t.golds, [110, 90, 100, 115, 90]);
});

test('Die Bank zieht bis 16 und steht ab 17, auch mit Ass', () => {
  const t = deal([T, T, T, T, T], ['10', '2'], ['4', 'A', '5']);
  for (let i = 0; i < 5; i++) t.act('stand');
  assert.deepEqual([t.bankStep(), t.bankStep(), t.bankStep()], [true, true, false]);
  assert.equal(t.result.bank, 17);
});

test('Teilen: zwei Hände mit gleichem Einsatz, 21 daraus ist kein Blackjack, Teilen geht nur einmal', () => {
  const t = deal([['K', 'D'], T, T, T, T], ['10'], ['A', '5', '6', '7']);
  assert.equal(t.options.split, true);
  t.act('split');
  assert.equal(t.active, 1); // Ass und König sind 21, weiter mit der zweiten Hand
  assert.equal(t.options.split, false);
  t.act('hit');
  assert.equal(t.turn, 1);
  for (let i = 0; i < 4; i++) t.act('stand');
  t.bankStep();
  t.bankStep();
  assert.equal(t.result.nets[0], 20); // 21 gegen 17, 21 gegen 17, je 1:1
});

test('Verdoppeln: doppelter Einsatz, genau eine Karte', () => {
  const t = deal([['6', '5'], T, T, T, T], ['10', '7'], ['K']);
  t.act('double');
  assert.equal(t.turn, 1);
  for (let i = 0; i < 4; i++) t.act('stand');
  t.bankStep();
  assert.equal(t.golds[0], 120);
  assert.throws(() => t.act('hit'));
});

test('Pleite: Die nächste Runde beginnt wieder mit 100. Falsche Einsätze gehen nicht', () => {
  const t = new Jack([0, 5, 100, 100, 100]);
  t.start();
  assert.equal(t.golds[0], 100);
  for (const n of [0, -5, 1.5, '3', 6, NaN]) assert.throws(() => t.bet(1, n));
  t.bet(1, 5);
  assert.throws(() => t.bet(1, 1));
  assert.throws(() => t.deal());
});

test('Pleite: Wer gefragt wird, steigt mit 100 ein oder schaut zu. Die Runde läuft ohne ihn', () => {
  const t = new Jack([0, 0, 50, 0, 50]);
  t.start(undefined, [true, true, true]);
  assert.deepEqual(t.golds, [0, 0, 50, 100, 50]);
  assert.deepEqual([0, 1, 2, 3].map((s) => t.broke(s)), [true, true, false, false]);
  assert.throws(() => t.bet(0, 10));
  assert.throws(() => t.back(2));
  t.back(0);
  t.watch(1);
  assert.throws(() => t.back(1));
  for (const s of [0, 2, 3, 4]) t.bet(s, 10);
  t.deal();
  assert.deepEqual(t.hands.map((l) => l.length), [1, 0, 1, 1, 1]);
  while (t.phase !== 'done') {
    assert.notEqual(t.turn, 1);
    assert.deepEqual(Jack.revive(JSON.parse(JSON.stringify(t.pack()))).pack(), t.pack());
    if (t.phase === 'insure') t.begin(); else if (t.phase === 'bank') t.bankStep(); else t.act('stand');
  }
  assert.equal(t.result.nets[1], 0);
  t.start();
  assert.deepEqual([t.golds[1], t.out[1], t.broke(1)], [0, true, false]);
});

test('3000 Runden mit Computern: Karten stimmen, Gold geht auf, jeder Stand lässt sich laden', () => {
  let t = new Jack();
  for (let i = 0; i < 3000; i++) {
    t.start();
    const before = [...t.golds];
    for (let s = 0; s < 5; s++) t.bet(s, betJack(t.golds[s], s));
    t.deal();
    while (t.phase !== 'done') {
      if (i % 20 === 0) { const back = Jack.revive(JSON.parse(JSON.stringify(t.pack()))); assert.deepEqual(back.pack(), t.pack()); t = back; }
      if (t.phase === 'insure') { for (let s = 0; s < 5; s++) if (t.insured[s] === null) t.insure(s, (i + s) % 2 === 0); t.begin(); } else if (t.phase === 'bank') t.bankStep();
      else { const m = decideJack(t.hand.cards, t.bank[0], t.options); assert.ok(t.options[m], m); t.act(m); }
    }
    assert.equal(t.hands.flat().reduce((n, h) => n + h.cards.length, t.bank.length + t.deck.length), 312);
    t.golds.forEach((n, s) => { assert.equal(n, before[s] + t.result.nets[s]); assert.ok(n >= 0); });
    for (const h of t.hands.flat()) assert.ok(handValue(h.cards).total < 32);
  }
});

test('Kaputte Stände werden abgelehnt', () => {
  for (const bad of [null, {}, { phase: 'play', rounds: 1, golds: [1, 1, 1, 1, 1], bets: [1, 1, 1, 1, 1], turn: 0, active: 0, hands: [], bank: [], deck: [] }]) assert.equal(Jack.revive(bad), null);
});

test('Geteilte Asse bekommen nur je eine Karte', () => {
  const t = deal([['A', 'A'], T, T, T, T], ['10', '7'], ['K', '5']);
  t.act('split');
  assert.equal(t.turn, 1);
  assert.deepEqual(t.hands[0].map((h) => h.cards.length), [2, 2]);
  for (let i = 0; i < 4; i++) t.act('stand');
  t.bankStep();
  assert.equal(t.result.nets[0], 0); // 21 gewinnt, 16 verliert
});

test('Bank-Blackjack nach dem Zug der anderen: Auch der doppelte Einsatz ist weg, nur ein Blackjack bleibt stehen', () => {
  const t = deal([['6', '5'], ['A', 'K'], T, T, T], ['K'], ['10', 'A']);
  t.act('double');
  for (let i = 0; i < 3; i++) t.act('stand');
  assert.equal(t.bankStep(), true);
  assert.equal(t.bankStep(), false);
  assert.deepEqual(t.result.nets, [-20, 0, -10, -10, -10]);
});

test('Alle überkauft: Die Bank zieht nicht. Nur Blackjacks: Sie zieht bei Zehn oder Ass genau eine Karte', () => {
  const none = deal([['K', '6'], T, T, T, T].map(() => ['K', '6']), ['5'], ['K', 'K', 'K', 'K', 'K', '9']);
  for (let i = 0; i < 5; i++) none.act('hit');
  assert.deepEqual([none.phase, none.bank.length], ['done', 1]);
  const bj = Array(5).fill(['A', 'K']);
  assert.equal(deal(bj, ['9']).phase, 'done');
  const t = deal(bj, ['10'], ['2', '9']);
  assert.deepEqual([t.phase, t.bankStep(), t.bankStep(), t.bank.length], ['bank', true, false, 2]);
  assert.deepEqual(t.result.nets, [15, 15, 15, 15, 15]);
});

test('Versicherung: halber Einsatz, zahlt 2:1 bei Blackjack der Bank, sonst ist sie weg', () => {
  for (const [next, nets] of [['K', [0, -10, -10, -10, -10]], ['9', [-15, -10, -10, -10, -10]]]) {
    const t = deal([['K', '6'], T, T, T, T], ['A']);
    Object.assign(t, { phase: 'insure', insured: [null, null, null, null, 0], turn: -1, deck: hand([next]) });
    t.insure(0, true);
    t.insure(1, false);
    assert.throws(() => t.insure(0, true));
    assert.throws(() => t.insure(4, true));
    assert.deepEqual([t.golds[0], t.insured], [85, [5, 0, null, null, 0]]);
    assert.deepEqual(Jack.revive(JSON.parse(JSON.stringify(t.pack()))).pack(), t.pack());
    t.begin();
    for (let i = 0; i < 5; i++) t.act('stand');
    t.bankStep(); t.bankStep();
    assert.deepEqual(t.result.nets, nets);
  }
});
