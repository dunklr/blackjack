import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';
import '../js/poker.js';

const { Poker, bestHand, decide, equity, TEMPERS, POKER_EXAMPLES, newDeck } = globalThis.BJ;
const SUIT = { e: 'eichel', l: 'laub', h: 'herz', s: 'schellen' };
const cards = (text) => text.split(' ').map((c) => ({ rank: c.slice(0, -1), suit: SUIT[c.at(-1)] }));
const hand = (text) => bestHand(cards(text));
function seeded(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

test('Blätter werden richtig erkannt', () => {
  const names = {
    'Ah Kh Dh Bh 10h 2e 3s': 'Royal Flush', '9h Kh Dh Bh 10h 2e 3s': 'Straight Flush', 'Ah 2h 3h 4h 5h Ke Ks': 'Straight Flush',
    '9h 9e 9s 9l 10h 10e 3s': 'Vierling', '9h 9e 9s 10l 10h 10e 3s': 'Full House', '2h 9h Kh Bh 4h 5e 6s': 'Flush',
    '10h Be Ds Kl Ah 2e 3s': 'Straße', 'Ah 2e 3s 4l 5h Ke Ds': 'Straße', '9h 9e 9s 2l 4h Ke Ds': 'Drilling',
    '9h 9e 4s 4l 2h 2e Ds': 'Zwei Paare', '9h 9e 4s 3l 2h Ke Ds': 'Paar', 'Ah 9e 4s 3l 2h Ke Ds': 'Höchste Karte', 'Kh Ae 2s 3l 4h 9e Bs': 'Höchste Karte', '9h 9e': 'Paar',
  };
  for (const [text, name] of Object.entries(names)) assert.equal(hand(text).name, name, text);
});

test('Beispiele der Übersicht stimmen und stehen nach Stärke', () => {
  assert.equal(new Set(POKER_EXAMPLES.map((e) => e.name)).size, 10);
  const values = POKER_EXAMPLES.map(({ name, cards }) => {
    const hand = bestHand(cards);
    assert.equal(hand.name, name);
    assert.equal(new Set(cards.map((c) => c.suit + c.rank)).size, 5);
    return hand.value;
  });
  assert.deepEqual(values, [...values].sort((a, b) => b - a));
});

test('Gleiche Blätter vergleichen Höhe und Beikarten', () => {
  const beats = (a, b) => assert.ok(hand(a).value > hand(b).value, `${a} > ${b}`);
  beats('9h 9e As 3l 2h', '9s 9l Ks Dl Bh');
  beats('2h 3e 4s 5l 6h', 'Ah 2e 3s 4l 5h');
  beats('9h 9e 9s 2l 2h', '8h 8e 8s Al Ah');
  beats('Ah Ae 3s 3l 4h', 'Kh Ke Ds Dl Ah');
  assert.equal(hand('Ah Ke Ds Bl 9h 2e 3s').value, hand('Ae Kh Dl Bs 9e 4e 5s').value);
  assert.equal(hand('9h 9e 4s 4l 2h 2e Ds').five.length, 5);
});

test('Häufigkeit der Blätter stimmt mit der Theorie überein', () => {
  const rng = seeded(7);
  const seen = {};
  const n = 60000;
  for (let i = 0; i < n; i++) { const { name } = bestHand(newDeck(rng).slice(0, 5)); seen[name] = (seen[name] || 0) + 1; }
  // Fünf Karten: 50,12 % nichts, 42,26 % Paar, 4,75 % zwei Paare, 2,11 % Drilling
  for (const [name, p] of [['Höchste Karte', 0.5012], ['Paar', 0.4226], ['Zwei Paare', 0.0475], ['Drilling', 0.0211]]) assert.ok(Math.abs(seen[name] / n - p) < 0.008, name);
});

test('Blinds und Reihenfolge, auch zu zweit', () => {
  const t = new Poker({ button: 4 });
  t.start();
  assert.deepEqual([t.button, t.small, t.big, t.turn], [0, 1, 2, 3]);
  assert.deepEqual([t.pot, t.current, t.options.toCall, t.options.min], [3, 2, 2, 4]);
  const h = new Poker({ stacks: [100, 0, 100, 0, 0], button: 2 });
  h.start();
  assert.deepEqual([h.button, h.small, h.big, h.turn], [0, 0, 2, 0]);
  h.act('call');
  assert.equal(h.turn, 2); // Der große Blind darf noch erhöhen
  h.act('call');
  assert.equal(h.phase, 'deal');
  h.deal();
  assert.equal(h.turn, 2); // Nach dem Flop beginnt der andere
  const later = new Poker({ hands: 6, unit: 3 });
  assert.equal(later.blind, 12);
});

test('Steigen alle aus, gewinnt der Letzte ohne Zeigen', () => {
  const t = new Poker({ button: 4 });
  t.start();
  t.act('raise', 20); for (let i = 0; i < 4; i++) t.act('fold');
  assert.equal(t.phase, 'done');
  assert.equal(t.result.shown, false);
  assert.equal(t.players[3].stack, 103);
  assert.deepEqual(t.result.net, [0, -1, -2, 3, 0]);
});

test('Mindesterhöhung und kurzes All-in', () => {
  const t = new Poker({ stacks: [100, 100, 100, 100, 15], button: 4 });
  t.start();
  t.act('raise', 10); // Platz 3
  assert.throws(() => t.act('raise', 14));
  t.act('raise', 15); // Platz 4 all-in, weniger als die Mindesterhöhung auf 18
  t.act('fold'); t.act('fold'); t.act('fold');
  assert.equal(t.turn, 3);
  assert.equal(t.options.toCall, 5);
  assert.equal(t.options.canRaise, false);
});

test('Nebentöpfe: Wer wenig setzt, gewinnt auch nur wenig', () => {
  const t = new Poker({ stacks: [20, 50, 100, 0, 0], button: 2 });
  t.start();
  Object.assign(t.players[0], { cards: cards('Ah Ae') });
  Object.assign(t.players[1], { cards: cards('Kh Ke') });
  Object.assign(t.players[2], { cards: cards('Dh De') });
  t.deck = cards('2h 7e 9s 3l 4s').reverse();
  while (t.phase !== 'done') {
    if (t.phase === 'deal') t.deal();
    else if (t.options.canRaise) t.act('raise', t.options.max);
    else t.act('call');
  }
  assert.deepEqual(t.players.map((p) => p.stack), [60, 60, 50, 0, 0]);
});

test('Zwei kurze All-ins hintereinander öffnen das Erhöhen, sobald sie zusammen eine volle Erhöhung ergeben', () => {
  const u = new Poker({ stacks: [100, 100, 15, 19, 100], button: 2 });
  u.start(); // Blinds bei 4 und 0: Platz 1 beginnt
  u.act('raise', 10); u.act('raise', 15); u.act('raise', 19); u.act('fold'); u.act('fold');
  assert.equal(u.turn, 1);
  assert.equal(u.options.canRaise, false); // Mitspieler sind alle all-in, es gibt niemanden zum Erhöhen
  const v = new Poker({ stacks: [100, 100, 15, 19, 100], button: 2 });
  v.start();
  v.act('raise', 10); v.act('raise', 15); v.act('raise', 19); v.act('call'); v.act('fold');
  assert.equal(v.options.canRaise, true);
});

test('Ein zu kurzer großer Blind verlangt von niemandem mehr, als er selbst hält', () => {
  const t = new Poker({ stacks: [100, 0, 1, 0, 0], button: 2 });
  t.start(); // Platz 0 zahlt den kleinen Blind 1, Platz 2 hat nur noch 1
  assert.equal(t.phase, 'deal'); // nichts mehr zu entscheiden
  const u = new Poker({ stacks: [0, 322, 3, 6, 334], button: 4, hands: 18 });
  u.start(); // Blinds 5/10, Platz 2 und 3 sind damit all-in
  u.act('fold');
  assert.equal(u.options.toCall, 6);
});

test('Haupttopf und Nebentopf werden getrennt ausgewiesen, Überschuss kommt zurück', () => {
  const t = new Poker({ stacks: [100, 20, 50, 0, 0], button: 2 });
  t.start(); // Platz 0 beginnt
  t.players[0].cards = cards('Dh De');
  t.players[1].cards = cards('Ah Ae');
  t.players[2].cards = cards('Kh Ke');
  t.deck = cards('2h 7e 9s 3l 4s').reverse();
  t.act('raise', 100); t.act('call'); t.act('call');
  while (t.phase !== 'done') t.deal();
  assert.deepEqual(t.result.pots, [{ amount: 60, winners: [1] }, { amount: 60, winners: [2] }]);
  assert.deepEqual(t.result.back, { seat: 0, amount: 50 });
  assert.deepEqual(t.players.map((p) => p.stack), [50, 60, 60, 0, 0]);
});

test('Geteilter Topf', () => {
  const t = new Poker({ stacks: [50, 50, 0, 0, 0], button: 1 });
  t.start();
  t.players[0].cards = cards('2h 3e');
  t.players[1].cards = cards('2s 3l');
  t.deck = cards('Ah Ke Ds Bl 9h').reverse();
  while (t.phase !== 'done') { if (t.phase === 'deal') t.deal(); else t.act('call'); }
  assert.deepEqual(t.players.map((p) => p.stack), [50, 50, 0, 0, 0]);
});

test('Gegner sehen keine fremden Karten', () => {
  const t = new Poker({}, seeded(3));
  t.start();
  const seat = t.turn;
  const view = JSON.stringify(t.view(seat));
  t.players.forEach((p, i) => { if (i !== seat) assert.ok(!view.includes(JSON.stringify(p.cards[0])) && !view.includes(JSON.stringify(p.cards[1]))); });
  const before = decide(t.view(seat), TEMPERS[3], seeded(9));
  for (const p of t.players) if (p !== t.players[seat]) p.cards = cards('Ah Ae'); // andere Karten, gleiche Entscheidung
  t.deck = [];
  assert.deepEqual(decide(t.view(seat), TEMPERS[3], seeded(9)), before);
});

test('Gewinnchance: Asse gegen eine zufällige Hand gewinnen rund 85 Prozent', () => {
  const e = equity({ cards: cards('Ah Ae'), board: [], opponents: 1 }, seeded(5), 20000);
  assert.ok(Math.abs(e - 0.852) < 0.015, String(e));
});

// Spielt einen ganzen Tisch. Kein Gold darf entstehen oder verschwinden.
function playTable(rng, you) {
  const t = new Poker({}, rng);
  while (t.players[0].stack > 0 && t.players.filter((p) => p.stack > 0).length > 1) {
    t.start();
    while (t.phase !== 'done') {
      if (t.phase === 'deal') { t.deal(); continue; }
      const m = t.turn === 0 ? you(t) : decide(t.view(t.turn), TEMPERS[t.turn - 1], rng);
      t.act(m.move, m.to);
      assert.equal(t.players.reduce((s, p) => s + p.stack + p.total, 0), 500);
      assert.ok(t.players.every((p) => p.stack >= 0));
    }
    assert.ok(t.hands < 400);
  }
  return t;
}

test('Ganze Tische laufen sauber durch, reines All-in ist kein Rezept', () => {
  const rng = seeded(11);
  const rate = (n, you) => { let w = 0; for (let i = 0; i < n; i++) if (playTable(rng, you).players[0].stack) w++; return w / n; };
  const shove = rate(120, (t) => (t.options.canRaise ? { move: 'raise', to: t.options.max } : { move: 'call' }));
  assert.ok(shove < 0.3, `All-in gewinnt ${shove}`);
});
