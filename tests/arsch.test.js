// Arschloch: Regeln, Hausregeln, Gegner und Speichern
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';
import '../js/arsch.js';

const { Arsch, ARSCH_RULES, ARSCH_TEMPERS, arschPlays, decideArsch, chooseLay } = globalThis.BJ;
const seeded = (seed) => { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; }; };
const trip = (x) => JSON.parse(JSON.stringify(x));
const C = (text) => text.split(' ').filter(Boolean).map((t, i) => ({ rank: t, suit: ['eichel', 'laub', 'herz', 'schellen'][i % 4] }));
// Lage zum Weiterspielen: Hände von Hand gelegt
function set(hands, turn = 0, rules = ARSCH_RULES) {
  const t = new Arsch(null, Math.random, rules);
  Object.assign(t, { phase: 'play', hands: hands.map(C), turn });
  return t;
}
const ranks = (cards) => cards.map((c) => c.rank).join(' ');
const pick = (t, text) => { const hand = [...t.hands[t.turn]]; return text.split(' ').map((r) => hand.splice(hand.findIndex((c) => c.rank === r), 1)[0]); };
// Ein Schritt eines Gegners, egal in welcher Lage
function step(t, move = decideArsch, temper = ARSCH_TEMPERS[1], rng = Math.random) {
  if (t.phase === 'swap') {
    if (!t.took) t.take(true);
    else t.lay(chooseLay(t.view(t.turn), t.spare));
    return;
  }
  const m = move(t.view(t.turn), temper, rng);
  if (m) t.play(m); else t.pass();
}

test('Verteilen: 32 Karten, jeder sechs, zwei bleiben übrig', () => {
  const t = new Arsch(null, seeded(1));
  t.start();
  assert.deepEqual(t.hands.map((h) => h.length), Array(5).fill(6));
  assert.equal(t.rest.length, 2);
  assert.equal(t.deck.length, 32);
  assert.equal(t.phase, 'play'); // in der ersten Runde gibt es noch keine Plätze
});

test('Die Karo 7 beginnt die erste Runde, liegt sie weg, dann Herz, Pik, Kreuz. Danach beginnt das Arschloch', () => {
  const seen = new Set();
  for (let n = 0; n < 400; n++) {
    const t = new Arsch(n % 4 ? null : [2, 0, 4, 1, 3], seeded(n));
    t.start();
    if (t.places) {
      while (t.phase === 'swap') step(t);
      assert.equal(t.turn, 3);
      continue;
    }
    const suit = ['schellen', 'herz', 'laub', 'eichel'].find((x) => !t.rest.some((c) => c.rank === '7' && c.suit === x));
    seen.add(suit);
    assert.ok(t.hands[t.turn].some((c) => c.rank === '7' && c.suit === suit));
  }
  assert.ok(seen.has('herz'));
});

test('Tausch: König und Vizekönig geben ihre schlechtesten, Arschloch und Vize-Arschloch ihre besten', () => {
  const h = (c) => ARSCH_RULES.order.indexOf(c.rank) * 4 + ARSCH_RULES.suits.indexOf(c.suit);
  const ids = (cards) => cards.map(h).sort((a, b) => a - b);
  for (let n = 0; n < 200; n++) {
    const places = [3, 1, 0, 4, 2];
    const plain = new Arsch(null, seeded(n)); // gleiche Karten ohne Tausch
    plain.start();
    const t = new Arsch(places, seeded(n));
    t.start();
    const dealt = plain.hands.map(ids);
    const [king, vice, middle, low, last] = places;
    assert.deepEqual(ids(t.hands[king]), [...dealt[king].slice(2), ...dealt[last].slice(-2)].sort((a, b) => a - b));
    assert.deepEqual(ids(t.hands[last]), [...dealt[last].slice(0, -2), ...dealt[king].slice(0, 2)].sort((a, b) => a - b));
    assert.deepEqual(ids(t.hands[vice]), [...dealt[vice].slice(1), ...dealt[low].slice(-1)].sort((a, b) => a - b));
    assert.deepEqual(ids(t.hands[low]), [...dealt[low].slice(0, -1), ...dealt[vice].slice(0, 1)].sort((a, b) => a - b));
    assert.deepEqual(ids(t.hands[middle]), dealt[middle]);
    assert.deepEqual([t.phase, t.turn], ['swap', middle]);
  }
});

test('Der Mittelmann nimmt die übrigen zwei auf und legt zwei beliebige ab', () => {
  const t = new Arsch([3, 1, 0, 4, 2], seeded(5));
  t.start();
  assert.throws(() => t.lay(t.hands[0].slice(0, 2)), 'erst aufnehmen');
  const { rest } = t;
  t.take(true);
  assert.equal(t.hands[0].length, 8);
  assert.throws(() => t.take(true));
  assert.throws(() => t.lay(t.hands[0].slice(0, 1)), 'er muss zwei ablegen');
  t.lay([rest[0], t.hands[0].find((c) => !rest.includes(c))]);
  assert.deepEqual(t.hands.map((x) => x.length), Array(5).fill(6));
  assert.equal(t.rest.length, 2);
  assert.deepEqual([t.phase, t.turn], ['play', 2]);
});

test('Der Mittelmann darf die zwei Karten auch liegen lassen', () => {
  const t = new Arsch([1, 2, 0, 3, 4], seeded(9));
  t.start();
  while (t.turn) step(t);
  const before = [...t.rest];
  t.take(false);
  assert.deepEqual(t.rest, before);
  assert.equal(t.phase, 'play');
});

test('Legen: gleich viele und höher. Wer passt, darf wieder legen, sobald er dran ist', () => {
  const t = set(['8 8 K K 7', '9 9 10', '7 10 10', '7 B B', '7 7 9']);
  assert.throws(() => t.pass(), 'wer ausspielt, muss legen');
  assert.throws(() => t.play(pick(t, '8 K')));
  t.play(pick(t, '8 8'));
  assert.throws(() => t.play(pick(t, '10')));
  t.pass();
  t.play(pick(t, '10 10'));
  t.play(pick(t, 'B B'));
  t.pass();
  assert.equal(t.turn, 0);
  t.pass();
  assert.equal(t.turn, 1); // hat vorhin gepasst und ist trotzdem wieder dran
  t.pass();
  assert.equal(t.turn, 2);
  assert.equal(t.pass(), true); // nach den Buben haben alle anderen gepasst
  assert.deepEqual([t.turn, t.pile.length, t.passed.length], [3, 0, 0]);
});

test('Erst passen, dann im selben Stapel drüberlegen', () => {
  const t = set(['7 9', 'K 8', '9 7', '7 8', '7 8']);
  t.play(pick(t, '7'));
  t.pass();
  t.play(pick(t, '9'));
  t.pass(); t.pass(); t.pass();
  t.play(pick(t, 'K'));
  assert.deepEqual([t.turn, t.passed, t.pile.length], [2, [], 3]);
});

test('Gleich hoch reicht nicht', () => {
  const t = set(['7 9', '7 8', '7 8', '7 8', '7 8']);
  t.play(pick(t, '7'));
  assert.throws(() => t.play(pick(t, '7')));
  t.play(pick(t, '8'));
});

test('Asse: niemand schlägt sie, der Stapel endet sofort', () => {
  const t = set(['A 9 8', '5 6', '7 8', '7 8', '7 8']);
  assert.equal(t.play(pick(t, 'A')), true);
  assert.deepEqual([t.turn, t.pile.length], [0, 0]);
});

test('Wer als letzte Karte ein Ass legt oder behält, ist automatisch Arschloch', () => {
  const others = ['7 8', '7 8', '7 8', '7 8'];
  const keep = set(['9 A', ...others]);
  assert.ok(keep.ruins(pick(keep, '9')));
  assert.ok(!keep.ruins(pick(keep, 'A')));
  keep.play(pick(keep, '9'));
  assert.deepEqual([keep.aced, keep.out, keep.hands[0].length, keep.turn], [[0], [], 0, 1]);
  for (let i = 0; i < 4; i++) keep.pass();
  assert.equal(keep.turn, 1); // die Runde geht ohne ihn weiter
  const lay = set(['A A', ...others]);
  lay.play(pick(lay, 'A A'));
  assert.deepEqual([lay.aced, lay.turn], [[0], 1]);
  while (lay.phase !== 'done') { if (lay.options.length) lay.play(lay.options[0]); else lay.pass(); }
  assert.equal(lay.result.at(-1), 0);
  // Das Ass vor der letzten Karte ist in Ordnung.
  const good = set(['9 A', ...others]);
  good.play(pick(good, 'A'));
  good.play(pick(good, '9'));
  assert.deepEqual([good.out, good.aced], [[0], []]);
});

test('Bleiben zwei am Ass hängen, ist der Erste das Arschloch', () => {
  const t = set(['7 A', '8 A', '9', '10', 'B']);
  for (const card of ['7', '8', '9', '10']) t.play(pick(t, card));
  assert.deepEqual([t.phase, t.result], ['done', [2, 3, 4, 1, 0]]);
});

test('Ist der Beste fertig, spielt der Nächste aus. Der Letzte ist das Arschloch', () => {
  const t = set(['K', '7 8', '9 10', '9 9', '7 7']);
  t.play(pick(t, 'K'));
  assert.deepEqual(t.out, [0]);
  t.pass(); t.pass(); t.pass();
  assert.equal(t.pass(), true);
  assert.equal(t.turn, 1);
  t.play(pick(t, '7'));
  t.play(pick(t, '9'));
  t.pass(); t.pass(); t.pass();
  assert.equal(t.turn, 2);
  t.play(pick(t, '10'));
  t.pass(); t.pass(); t.pass();
  assert.equal(t.turn, 3);
  t.play(pick(t, '9 9'));
  t.pass(); t.pass();
  assert.equal(t.turn, 4);
  t.play(pick(t, '7 7'));
  assert.deepEqual([t.phase, t.result], ['done', [0, 2, 3, 4, 1]]);
});

test('Ganze Runden: Karten vollständig, immer ein Zug möglich, jede Lage übersteht Schließen', () => {
  const rules = ARSCH_RULES;
  for (let n = 0; n < 240; n++) {
    const rng = seeded(n);
    const t = new Arsch(n % 4 ? [0, 1, 2, 3, 4].sort(() => rng() - 0.5) : null, rng, rules);
    t.start();
    for (let i = 0; t.phase !== 'done'; i++) {
      assert.ok(i < 400, 'Runde endet nicht');
      const twin = new Arsch(t.places, rng, rules);
      assert.ok(twin.revive(trip(t.pack())), JSON.stringify(t.pack()));
      assert.deepEqual(twin.pack(), t.pack());
      assert.deepEqual(twin.view(t.turn), t.view(t.turn));
      if (t.phase === 'play' && !t.pile.length) assert.ok(t.options.length);
      const { turn } = t;
      step(t, decideArsch, ARSCH_TEMPERS[turn % 4], rng);
      const all = [...t.hands.flat(), ...t.rest, ...t.gone, ...t.pile.flatMap((p) => p.cards)];
      assert.equal(new Set(all).size, rules.order.length * 4);
    }
    assert.deepEqual([...t.result].sort(), [0, 1, 2, 3, 4]);
  }
});

test('Kaputte Runden werden verworfen', () => {
  const t = new Arsch([0, 1, 2, 3, 4], seeded(3));
  t.start();
  const good = trip(t.pack());
  const bad = (change, places = [0, 1, 2, 3, 4]) => { const s = trip(good); change(s); return new Arsch(places).revive(s); };
  assert.equal(bad(() => {}), true);
  assert.equal(bad(() => {}, null), false);
  assert.equal(bad((s) => { s.hands[0].pop(); }), false);
  assert.equal(bad((s) => { s.hands[0][0] = s.hands[1][0]; }), false);
  assert.equal(bad((s) => { s.turn = 1; }), false);
  assert.equal(bad((s) => { s.took = true; }), false);
  assert.equal(new Arsch().revive(null), false);
});

test('Gegner kennen nur ihre Karten, offen Gelegtes und die Kartenzahl der anderen', () => {
  const t = new Arsch([4, 3, 2, 1, 0], seeded(8));
  t.start();
  while (t.phase === 'swap') step(t);
  for (let i = 0; i < 9; i++) step(t);
  for (let seat = 0; seat < 5; seat++) {
    const before = trip(t.view(seat));
    // fremde Karten untereinander und mit den übrigen tauschen: nichts davon darf durchscheinen
    const twin = new Arsch(t.places);
    twin.revive(trip(t.pack()));
    const foreign = [...twin.hands.filter((_, s) => s !== seat).flat(), ...twin.rest].reverse();
    twin.hands = twin.hands.map((h, s) => (s === seat ? h : foreign.splice(0, h.length)));
    twin.rest = foreign;
    assert.deepEqual(trip(twin.view(seat)), before);
  }
});

test('Gegner spielen besser als blindes Ablegen', () => {
  const simple = (v) => arschPlays(v.rules, v.hand, v.pile).sort((a, b) => ARSCH_RULES.order.indexOf(a[0].rank) - ARSCH_RULES.order.indexOf(b[0].rank) || b.length - a.length)[0] || null;
  const rng = seeded(11);
  for (const [i, temper] of ARSCH_TEMPERS.entries()) {
    let sum = 0;
    let aced = 0;
    for (let n = 0; n < 500; n++) {
      const t = new Arsch(null, rng);
      t.start();
      while (t.phase !== 'done') step(t, t.turn === n % 5 ? decideArsch : simple, temper, rng);
      sum += t.result.indexOf(n % 5);
      aced += t.aced.includes(n % 5);
    }
    console.log(`# Gegner ${i + 1}: Platz im Schnitt ${(sum / 500 + 1).toFixed(2)}, am Ass hängen geblieben ${aced}`);
    assert.ok(sum / 500 < 1.9, `Gegner ${i + 1} landet im Schnitt auf ${sum / 500 + 1}`);
  }
});

// Alle Züge, die ein Gegner in dieser Lage macht, wenn er immer patzt ('passt' fürs Passen)
function blunders(hand, pile, { others = [5, 5, 5, 5], blunder = 1 } = {}) {
  const t = set([hand, ...others.map((n) => Array(n).fill('7').join(' '))]);
  const view = { ...t.view(0), pile, seen: [] };
  const found = new Set();
  const rng = seeded(5);
  for (let i = 0; i < 200; i++) {
    const cards = decideArsch(view, { ...ARSCH_TEMPERS[1], slip: 0, blunder }, rng);
    found.add(cards ? ranks(cards) : 'passt');
  }
  return [...found].sort();
}

test('Patzer: zu früh eine hohe Karte, unnötig passen', () => {
  assert.deepEqual(blunders('7 9 10 B D K', { rank: '8', count: 1 }, { blunder: 0 }), ['9']);
  assert.deepEqual(blunders('7 9 10 B D K', { rank: '8', count: 1 }), ['K', 'passt']);
});

test('Patzer: ein Paar zerreißen', () => {
  assert.deepEqual(blunders('7 8 9 9 9', { rank: '8', count: 1 }, { blunder: 0 }), ['passt']);
  assert.deepEqual(blunders('7 8 9 9 9', { rank: '8', count: 1 }), ['9']);
});

test('Patzer: am Ende mit dem Ass verzocken', () => {
  assert.deepEqual(blunders('7 A', null, { blunder: 0 }), ['A']);
  assert.deepEqual(blunders('7 A', null), ['7']);
});

test('Kein Patzer, wenn der Zug die Runde beendet oder es nichts zu entscheiden gibt', () => {
  assert.deepEqual(blunders('K', { rank: '8', count: 1 }), ['K']);
  assert.deepEqual(blunders('7 8', { rank: 'K', count: 1 }), ['passt']);
});

test('Patzer bleiben selten: Wirt am häufigsten, Tod am seltensten', () => {
  const rng = seeded(21);
  const share = ARSCH_TEMPERS.map((temper) => {
    let [turns, wrong] = [0, 0];
    const move = (view) => {
      const sure = decideArsch(view, { ...temper, slip: 0, blunder: 0 }, rng);
      const real = decideArsch(view, { ...temper, slip: 0 }, rng);
      if (arschPlays(view.rules, view.hand, view.pile).length) { turns++; wrong += JSON.stringify(sure) !== JSON.stringify(real); }
      return real;
    };
    for (let n = 0; n < 2500; n++) {
      const t = new Arsch([0, 1, 2, 3, 4], rng);
      t.start();
      while (t.phase !== 'done') step(t, move, temper, rng);
    }
    return 100 * wrong / turns;
  });
  console.log(`# Patzer in Prozent der Züge mit Wahl: ${share.map((x) => x.toFixed(2)).join(', ')}`);
  const aim = [[2.4, 3.6], [0.9, 2.1], [0.9, 2.1], [0.25, 0.75]];
  share.forEach((x, i) => assert.ok(x >= aim[i][0] && x <= aim[i][1], `Gegner ${i + 1}: ${x}`));
});

test('Runden aus der ersten Fassung (mit step und gave) gehen weiter', () => {
  const t = new Arsch([0, 1, 2, 3, 4], seeded(3));
  t.start();
  step(t);
  step(t);
  const old = { ...trip(t.pack()), step: 3, gave: [['herzA', 'laubA'], ['herzK']] };
  assert.equal(new Arsch([0, 1, 2, 3, 4]).revive(old), true);
});
