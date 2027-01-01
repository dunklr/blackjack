import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';

const { Duel, newDeck, handValue, isBlackjack, RIVALS } = globalThis.BJ;

const cards = (s) => s.split(' ').map((rank) => ({ rank, suit: 'herz' }));
// Reihenfolge beim Austeilen: Spieler, Gegner, Spieler, Gegner, danach Nachziehkarten.
function duel(order, rival = 0, gold = 100, bet = 10) {
  const d = new Duel(rival, Math.random, gold);
  d.refill = () => { d.deck = [...cards(Array(30).fill('2').join(' ')), ...cards(order).reverse()]; }; // statt zu mischen
  d.deal(bet);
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

test('Teilen: nur bei gleichem Wert und nur einmal', () => {
  assert.ok(duel('8 K 8 9').canSplit);
  assert.ok(duel('K K D 9').canSplit);
  assert.ok(!duel('8 K 9 9').canSplit);
  assert.throws(() => duel('8 K 9 9').splitPair());
  const d = duel('8 K 8 9 8 8');
  d.splitPair();
  assert.deepEqual(d.hands.map((h) => h.cards.map((c) => c.rank)), [['8', '8'], ['8', '8']]);
  assert.ok(!d.canSplit);
});

test('Teilen: beide Hände werden nacheinander gespielt', () => {
  const d = duel('8 K 8 9 3 K K');
  d.splitPair();
  assert.equal(d.active, 0);
  d.hit(); // 8+3+K = 21, weiter zur zweiten Hand
  assert.equal(d.active, 1);
  assert.equal(d.phase, 'player');
  d.stand(); // 18 gegen 19
  assert.deepEqual(finish(d).hands.map((h) => h.winner), ['player', 'rival']);
  assert.equal(d.result.winner, null);
  assert.equal(d.result.damage, 0);
  assert.equal(d.playerHearts, 5);
  assert.equal(d.rivalHearts, 3);
});

test('Teilen: zwei gewonnene Hände zählen zusammen, Doppelschlag extra', () => {
  const d = duel('8 K 8 8 3 K K');
  d.splitPair();
  d.double(); // 21, zählt zwei
  d.hands[1].cards[1].rank = 'A'; // 19
  d.stand();
  assert.equal(finish(d).damage, 3);
  assert.equal(d.rivalHearts, 0);
});

test('Teilen: eine überkaufte Hand beendet die Runde nicht, zwei schon', () => {
  const d = duel('8 K 8 9 6 6 K K');
  d.splitPair();
  d.hit();
  assert.equal(d.phase, 'player');
  d.hit();
  assert.equal(d.phase, 'settled');
  assert.equal(d.dealer.length, 2);
  assert.equal(d.playerHearts, 3);
});

test('Teilen: Ass und König danach sind 21, aber kein Blackjack', () => {
  const d = duel('A K A 9 K D');
  d.splitPair();
  assert.equal(d.phase, 'dealer');
  const r = finish(d);
  assert.deepEqual(r.hands.map((h) => h.damage), [1, 1]);
  assert.equal(d.rivalHearts, 1);
});

test('Leerer Stapel wird ohne die Karten auf dem Tisch neu gemischt', () => {
  const d = new Duel(0);
  d.hands[0].cards = cards('A 2');
  d.dealer = cards('3 4');
  d.deck = [];
  d.draw(d.player);
  assert.equal(d.deck.length, 47);
  assert.ok(!d.deck.some((c) => c.suit === 'herz' && 'A234'.includes(c.rank)));
});

test('Gold: Sieg zahlt den Einsatz, Niederlage kostet ihn, Gleichstand gibt ihn zurück', () => {
  const play = (order) => { const d = duel(order, 0, 100, 25); assert.equal(d.gold, 75); d.stand(); finish(d); return d; };
  assert.equal(play('K K 9 8').gold, 125);
  assert.equal(play('K K 8 9').gold, 75);
  assert.equal(play('K K 9 9').gold, 100);
  assert.deepEqual(play('K K 9 8').payout, { net: 25, back: 50, prize: 0 });
});

test('Gold: Blackjack zahlt 3 zu 2, aufgerundet', () => {
  assert.equal(duel('A 9 K 9', 0, 100, 10).gold, 115);
  assert.equal(duel('A 9 K 9', 0, 100, 25).gold, 138);
});

test('Gold: Einsatz muss gedeckt sein', () => {
  for (const bet of [0, -5, 101, 2.5, NaN]) assert.throws(() => duel('K K 9 8', 0, 100, bet));
  assert.equal(duel('K K 9 8', 0, 100, 100).gold, 0);
});

test('Gold: Doppelschlag und Teilen kosten den Einsatz noch einmal', () => {
  const d = duel('5 K 6 8 9', 0, 100, 40);
  d.double(); finish(d);
  assert.equal(d.gold, 180);
  assert.ok(!duel('5 K 6 8 9', 0, 50, 40).canDouble);
  assert.ok(!duel('8 K 8 8', 0, 50, 40).canSplit);
  const s = duel('8 K 8 9 3 K K', 0, 100, 30);
  s.splitPair();
  assert.equal(s.gold, 40);
  s.hit(); s.stand(); finish(s); // links gewonnen, rechts verloren
  assert.equal(s.payout.net, 0);
  assert.equal(s.gold, 100);
});

test('Gold: Mit leerem Beutel ist das Spiel vorbei', () => {
  const d = duel('K K 8 9', 0, 50, 50);
  assert.equal(d.gold, 0);
  assert.ok(!d.over); // Der Einsatz liegt noch auf dem Tisch
  d.stand(); finish(d);
  assert.ok(d.broke && d.over);
  assert.ok(d.playerHearts > 0);
  assert.throws(() => d.deal(0));
});

test('Gold: Alles gesetzt und nicht verloren geht weiter', () => {
  for (const order of ['K K 9 8', 'K K 9 9']) {
    const d = duel(order, 0, 50, 50);
    d.stand(); finish(d);
    assert.ok(!d.broke && !d.over);
  }
});

test('Gold: Wer den Gegner besiegt, bekommt seine Beute', () => {
  const d = duel('K K 9 8', 1);
  d.rivalHearts = 1;
  d.stand(); finish(d);
  assert.equal(d.payout.prize, 75);
  assert.equal(d.gold, 185);
});

test('Herzen: Ein früherer Stand wird fortgesetzt', () => {
  const d = new Duel(2, Math.random, 100, { player: 2, rival: 3 });
  assert.deepEqual([d.playerHearts, d.rivalHearts], [2, 3]);
  const next = new Duel(3, Math.random, 100, { player: 2, rival: 0 });
  assert.deepEqual([next.playerHearts, next.rivalHearts], [2, RIVALS[3].hearts]);
});

test('Zufällige Duelle laufen immer zu Ende', () => {
  for (let n = 0; n < 2000; n++) {
    const d = new Duel(n % RIVALS.length);
    while (!d.over) {
      d.deal(Math.min(d.gold, 1 + Math.floor(Math.random() * 60)));
      if (d.canSplit) d.splitPair();
      while (d.phase === 'player') handValue(d.player).total < 16 ? d.hit() : d.stand();
      finish(d);
      assert.ok(d.result);
      assert.ok(Number.isInteger(d.gold) && d.gold >= 0);
    }
  }
});

test('Herzen: Ein besiegter Gegner bringt ein goldenes, der letzte nicht', () => {
  const beat = (rival, hearts) => {
    const d = duel('K K 9 8', rival);
    Object.assign(d, { rivalHearts: 1, ...hearts });
    d.stand(); finish(d);
    return [d.playerHearts, d.goldenHearts];
  };
  assert.deepEqual(beat(0), [6, 1]);
  assert.deepEqual(beat(1, { playerHearts: 2, goldenHearts: 0 }), [3, 1]);
  assert.deepEqual(beat(2, { playerHearts: 7, goldenHearts: 2 }), [8, 3]);
  assert.deepEqual(beat(3, { playerHearts: 4, goldenHearts: 0 }), [4, 0]);
});

test('Herzen: Goldene gehen zuerst verloren', () => {
  const lose = (player, golden) => {
    const d = duel('9 A 9 K', 1);
    if (d.phase === 'settled') { d.phase = 'player'; }
    Object.assign(d, { playerHearts: player, goldenHearts: golden });
    d.settle();
    return [d.playerHearts, d.goldenHearts];
  };
  assert.deepEqual(lose(6, 1), [5, 0]);
  assert.deepEqual(lose(5, 2), [4, 1]);
  assert.deepEqual(lose(3, 0), [2, 0]);
});
