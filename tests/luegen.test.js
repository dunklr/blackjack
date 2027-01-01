// Lügen: Regeln, Gegner, Speichern
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';
import '../js/luegen.js';

const { Luegen, LUEGEN_TEMPERS: TEMPERS, decideLuegen, claimWords, packCards } = globalThis.BJ;
const seeded = (seed) => { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; }; };
const C = (text) => text.split(' ').filter(Boolean).map((t, i) => ({ rank: t, suit: ['eichel', 'laub', 'herz', 'schellen'][i % 4] }));
function set(hands, turn = 0) {
  const t = new Luegen(0);
  Object.assign(t, { phase: 'play', hands: hands.map(C), turn });
  return t;
}
const five = (mine, next = '2 3 4') => [mine, next, '5 6 7', '8 9 10', 'B B B'];
const all = (t) => [...t.hands.flat(), ...t.pile.flatMap((p) => p.cards), ...t.gone.flatMap((rank) => C(`${rank} ${rank} ${rank} ${rank}`))];
// Führt den Zug eines Gegners aus
function apply(t, m) {
  if (m.kind === 'shed') t.shed(m.rank);
  else if (m.kind === 'doubt') return t.doubt();
  else if (m.kind === 'accept') t.accept();
  else t.play(m.cards, m.rank);
  return null;
}

test('Verteilen: alle 52 Karten, wer anfängt, bekommt eine der zwei übrigen', () => {
  for (const first of [0, 4]) {
    const t = new Luegen(first, seeded(3));
    t.start();
    assert.equal(new Set(packCards(t.hands.flat())).size, 52);
    assert.deepEqual([0, 1, 2, 3, 4].map((n) => t.hands[(first + n) % 5].length), [11, 11, 10, 10, 10]);
    assert.deepEqual([t.turn, t.rank, t.phase], [first, null, 'play']);
  }
});

test('Die Ansage ist frei, die Karten müssen nicht dazu passen', () => {
  const t = set(five('2 D 5'));
  t.play(t.hands[0].slice(0, 2), 'K');
  assert.deepEqual([t.rank, t.turn, t.hands[0].length, t.pile[0].cards.length], ['K', 1, 1, 2]);
});

test('Der Nächste muss beim angesagten Wert bleiben', () => {
  const t = set(five('2 D 5'));
  t.play([t.hands[0][0]], 'K');
  assert.throws(() => t.play([t.hands[1][0]], 'D'));
  t.play([t.hands[1][0]]);
  assert.equal(t.rank, 'K');
});

test('Erlaubt sind eine bis vier eigene Karten und ein Wert, den es noch gibt', () => {
  const t = set(five('2 3 4 5 6 7'));
  const [hand, other] = t.hands;
  assert.throws(() => t.play([], 'K'));
  assert.throws(() => t.play(hand.slice(0, 5), 'K'));
  assert.throws(() => t.play([hand[0], hand[0]], 'K'));
  assert.throws(() => t.play([other[0]], 'K'));
  assert.throws(() => t.play([hand[0]]));
  assert.throws(() => t.play([hand[0]], 'X'));
  t.gone = ['K'];
  assert.throws(() => t.play([hand[0]], 'K'));
  assert.throws(() => t.doubt(), 'ohne Ansage gibt es nichts zu zweifeln');
});

test('Gelogen: Der Lügner nimmt den ganzen Stapel, der Zweifler fängt neu an', () => {
  const t = set(five('K 2 3'));
  t.play([t.hands[0][0]], 'K');
  t.play([t.hands[1][0]]);
  const r = t.doubt();
  assert.deepEqual([r.lie, r.seat, r.by, r.taker], [true, 1, 2, 1]);
  assert.deepEqual(r.cards.map((c) => c.rank), ['2']);
  assert.deepEqual([t.hands[1].length, t.turn, t.rank, t.pile.length], [4, 2, null, 0]);
});

test('Gestimmt: Der Zweifler nimmt den Stapel, der Ehrliche fängt neu an', () => {
  const t = set(five('K K 3'));
  t.play(t.hands[0].slice(0, 2), 'K');
  const r = t.doubt();
  assert.deepEqual([r.lie, r.taker, t.hands[1].length, t.turn, t.rank], [false, 1, 5, 0, null]);
});

test('Eine einzige falsche Karte ist schon eine Lüge', () => {
  const t = set(five('K K 3 4'));
  t.play(t.hands[0].slice(0, 3), 'K');
  assert.equal(t.doubt().lie, true);
});

test('Letzte Karte: Erst wenn der Nächste glaubt oder falsch zweifelt, ist gewonnen', () => {
  for (const [hand, act, winner] of [['K', 'accept', 0], ['2', 'accept', 0], ['K', 'doubt', 0], ['2', 'doubt', null]]) {
    const t = set(five(hand));
    t.play([...t.hands[0]], 'K');
    assert.equal(t.phase, 'play');
    assert.equal(t.last, true);
    assert.throws(() => t.play([t.hands[1][0]]), 'darauf legt niemand mehr');
    t[act]();
    assert.equal(t.winner, winner);
    assert.equal(t.phase, winner === null ? 'play' : 'done');
  }
  const t = set(five('K 2'));
  t.play([t.hands[0][0]], 'K');
  assert.throws(() => t.accept(), 'sonst glaubt man, indem man legt');
});

test('Vier Gleiche: offen weg, du bleibst dran, den Wert kann niemand mehr neu ansagen', () => {
  const t = set(five('D D D D 3'));
  assert.deepEqual(t.quads, ['D']);
  t.shed('D');
  assert.deepEqual([t.gone, t.hands[0].length, t.turn], [['D'], 1, 0]);
  assert.throws(() => t.shed('3'));
  const end = set(five('D D D D'));
  end.shed('D');
  assert.deepEqual([end.phase, end.winner], ['done', 0]);
  // Wer seine letzte Karte gelegt hat, kommt zuerst.
  const late = set(five('K', 'D D D D'));
  late.play([...late.hands[0]], 'K');
  assert.deepEqual(late.quads, []);
  assert.throws(() => late.shed('D'));
});

test('Gegner sehen nur eigene Karten, Ansagen und Aufgedecktes', () => {
  for (let n = 0; n < 40; n++) {
    const rng = seeded(n + 1);
    const t = new Luegen(n % 5, rng);
    t.start();
    for (let i = 0; i < n && t.phase === 'play'; i++) apply(t, decideLuegen(t.view(t.turn), TEMPERS[i % 4], rng));
    if (t.phase !== 'play') continue;
    const me = t.turn;
    const view = t.view(me);
    const seen = new Set([...t.hands[me], ...t.pile.filter((p) => p.seat === me).flatMap((p) => p.cards), ...t.shown.flat()]);
    const keys = new Set(packCards([...seen]));
    const found = [];
    JSON.stringify(view, (k, v) => { if (v && v.suit && v.rank) found.push(v.suit + v.rank); return v; });
    assert.ok(found.length && found.every((k) => keys.has(k)));
  }
});

test('Was beim Aufdecken zu sehen war, gilt als bekannt, bis der Besitzer wieder legt', () => {
  const t = set(five('2 3 4'));
  t.play([t.hands[0][0]], 'K');
  t.doubt();
  assert.deepEqual(t.view(2).others.find((o) => o.seat === 0).shown.map((c) => c.rank), ['2']);
  t.play([t.hands[1][0]], 'A');
  t.turn = 0;
  t.play([t.hands[0][0]]);
  assert.deepEqual(t.view(2).others.find((o) => o.seat === 0).shown, []);
});

test('Gegner: Wer drei Könige hält, glaubt keine zwei', () => {
  for (const temper of TEMPERS) {
    const t = set(['5 6 7 8', 'K K K 2', '5 6 7', '8 9 10', 'B B B']);
    t.play(t.hands[0].slice(0, 2), 'K');
    for (let n = 0; n < 50; n++) assert.equal(decideLuegen(t.view(1), temper, seeded(n)).kind, 'doubt');
  }
});

test('Gegner spielen ganze Runden nur mit erlaubten Zügen, und die Runde endet', () => {
  for (let n = 0; n < 300; n++) {
    const rng = seeded(n * 7 + 1);
    const t = new Luegen(n % 5, rng);
    t.start();
    let moves = 0;
    while (t.phase === 'play') {
      apply(t, decideLuegen(t.view(t.turn), TEMPERS[(t.turn + 3) % 4], rng));
      assert.equal(all(t).length, 52);
      assert.ok(++moves < 1500, `Runde ${n} endet nicht`);
    }
    assert.equal(t.hands[t.winner].length, 0);
  }
});

test('Speichern: Die Runde geht genauso weiter, Unsinn wird abgelehnt', () => {
  for (let n = 1; n < 60; n++) {
    const rng = seeded(n);
    const t = new Luegen(n % 5, rng);
    t.start();
    for (let i = 0; i < n * 2 && t.phase === 'play'; i++) apply(t, decideLuegen(t.view(t.turn), TEMPERS[i % 4], rng));
    if (t.phase !== 'play') continue;
    const saved = JSON.parse(JSON.stringify(t.pack()));
    const u = new Luegen(0);
    assert.equal(u.revive(saved), true);
    assert.deepEqual(u.pack(), t.pack());
    assert.deepEqual(u.view(u.turn), t.view(t.turn));
    for (const bad of [{}, null, { ...saved, turn: 7 }, { ...saved, rank: 'X' }, { ...saved, hands: saved.hands.slice(1) }, { ...saved, hands: saved.hands.map((h, s) => (s === t.turn ? h.slice(1) : h)) }]) assert.equal(new Luegen(0).revive(bad), false);
  }
});

test('Ansagen in Worten', () => {
  assert.deepEqual([claimWords('K', 2), claimWords('K', 1), claimWords('7', 1), claimWords('A', 1), claimWords('2', 3)], ['Zwei Könige', 'Ein König', 'Eine Sieben', 'Ein Ass', 'Drei Zweien']);
});
