// Knack: Regeln, Leben, Gegner und Speichern
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';
import '../js/knack.js';

const { Knack, KNACK_TEMPERS, knackScore, decideKnack, scoreText, packCards, readCards } = globalThis.BJ;
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const C = (text) => readCards(text.split(' '));
const all = ['7', '8', '9', '10', 'B', 'D', 'K', 'A'].flatMap((r) => ['schellen', 'herz', 'laub', 'eichel'].map((s) => s + r));
// Lage von Hand: hands je Platz, '' für ausgeschieden
function set(hands, middle, { lives = hands.map((h) => (h ? 3 : -1)), turn = 0, ...more } = {}) {
  const t = new Knack({ lives, dealer: lives.findLastIndex((n) => n >= 0) }, seeded(1));
  const used = [...hands, middle].join(' ').split(' ');
  Object.assign(t, { phase: 'play', turn, turns: 5, hands: hands.map((h) => (h ? C(h) : [])), middle: C(middle), deck: C(all.filter((c) => !used.includes(c)).join(' ')), ...more });
  return t;
}
const LOW = ['herz7 laub8 eichel9', 'herz8 laub9 eichel10', 'herz9 laub10 eichelB', 'herz10 laubB eichelD', 'herzB laubD eichelK'];
const count = (t) => new Set(packCards([...t.hands.flat(), ...t.middle, ...t.other, ...t.deck, ...t.gone])).size;

test('Werte: beste Farbe, drei Gleiche 30,5, Knack 31, Feuer darüber', () => {
  for (const [cards, text] of [['herzA herzK herz7', '28'], ['herzA herz10 herzD', '31'], ['herzA laubK eichel7', '11'], ['herz7 laub7 eichel7', '30,5'], ['herzA laubA eichelA', 'Feuer'], ['herz7 herz8 laubA', '15']]) assert.equal(scoreText(knackScore(C(cards))), text);
});

test('Geber: Behalten legt den zweiten Stapel in die Mitte, Ablehnen den angeschauten', () => {
  for (const kind of ['keep', 'other']) {
    const t = new Knack({ dealer: 1 }, seeded(5));
    t.start();
    assert.deepEqual([t.dealer, t.turn, t.phase, t.middle.length, t.deck.length], [2, 2, 'choose', 0, 14]);
    const [first, second] = [t.hands[2], t.other];
    assert.equal(t.can({ kind: 'push' }), false);
    t.act({ kind });
    assert.deepEqual([t.hands[2], t.middle], kind === 'keep' ? [first, second] : [second, first]);
    assert.equal(t.turn, 3, 'der Nächste nach dem Geber beginnt');
  }
});

test('Der Geber wechselt reihum und überspringt Ausgeschiedene', () => {
  const t = new Knack({ lives: [3, 0, -1, 2, -1], dealer: 1 }, seeded(5));
  t.start();
  assert.equal(t.dealer, 3);
  assert.deepEqual(t.hands.map((h) => h.length), [3, 3, 0, 3, 0]);
});

test('Tauschen: eine oder alle drei, zwei gehen nicht', () => {
  const t = set(LOW, 'schellen7 schellen8 herzK');
  t.act({ kind: 'swap', own: 1, mid: 2 });
  assert.deepEqual([packCards(t.hands[0]), packCards(t.middle)], [['herz7', 'herzK', 'eichel9'], ['schellen7', 'schellen8', 'laub8']]);
  assert.deepEqual(packCards(t.known[0]), ['herzK']);
  t.act({ kind: 'all' });
  assert.deepEqual([packCards(t.hands[1]), packCards(t.middle)], [['schellen7', 'schellen8', 'laub8'], LOW[1].split(' ')]);
  for (const bad of [null, {}, { kind: 'swap', own: 3, mid: 0 }, { kind: 'swap', own: 0 }, { kind: 'keep' }]) assert.throws(() => t.act(bad));
});

test('Schieben alle hintereinander, kommen drei neue Karten; ein Tausch dazwischen zählt neu', () => {
  const t = set(LOW, 'schellen7 schellen8 herzK');
  const old = t.middle;
  for (let i = 0; i < 4; i++) assert.equal(t.act({ kind: 'push' }), false);
  assert.equal(t.act({ kind: 'push' }), true);
  assert.deepEqual([t.turn, t.gone, t.middle.some((c) => old.includes(c))], [0, old, false]);
  for (let i = 0; i < 4; i++) t.act({ kind: 'push' });
  t.act({ kind: 'swap', own: 0, mid: 0 });
  if (t.phase === 'play') assert.equal(t.act({ kind: 'push' }), false);
});

test('Stapel leer: Die weggelegten Karten werden neu gemischt, keine geht verloren', () => {
  const t = set(LOW, 'schellen7 schellen8 herzK');
  for (let i = 0; i < 60; i++) { t.act({ kind: 'push' }); assert.equal(count(t), 32); assert.equal(t.middle.length, 3); }
});

test('Zumachen: Jeder andere ist genau noch einmal dran, dann verliert der Schlechteste', () => {
  const t = set(LOW, 'schellen7 schellen8 schellen9', { turn: 2 });
  t.act({ kind: 'close' });
  const order = [];
  while (t.phase === 'play') { order.push(t.turn); assert.equal(t.can({ kind: 'close' }), false); assert.equal(t.act({ kind: 'push' }), false); }
  assert.deepEqual(order, [3, 4, 0, 1]);
  assert.deepEqual([t.result.kind, t.result.losers, t.lives], ['shown', [0], [2, 3, 3, 3, 3]]);
});

test('Im ersten Zug darf niemand zumachen, außer er tauscht alle drei', () => {
  for (const lives of [[3, 3, 3, 3, 3], [3, -1, 0, -1, 1]]) {
    const hands = ['herzA herzK laub8', ...LOW.slice(1)].map((h, s) => (lives[s] < 0 ? '' : h));
    const t = set(hands, 'schellen7 laub7 eichel8', { lives, turns: 0 });
    for (const temper of KNACK_TEMPERS) assert.notEqual(decideKnack(t.view(0), temper, seeded(2)).kind, 'close');
    for (let i = 0; i < t.active.length; i++) {
      assert.equal(t.can({ kind: 'close' }), false);
      assert.throws(() => t.act({ kind: 'close' }));
      t.act(i ? { kind: 'push' } : { kind: 'swap', own: 2, mid: 0 });
    }
    assert.deepEqual([t.turn, t.can({ kind: 'close' })], [0, true]);
  }
  const t = set(LOW, 'schellenA schellenK schellen9', { turns: 0 });
  assert.deepEqual(decideKnack(t.view(0), KNACK_TEMPERS[0], seeded(2)), { kind: 'all' });
  t.act({ kind: 'all' });
  assert.deepEqual([t.closer, t.open, t.turn, t.can({ kind: 'close' })], [0, [0], 1, false]);
});

test('Alle drei tauschen macht zu und legt die Karten offen, auch gespeichert', () => {
  const t = set(LOW, 'schellen7 schellen8 schellen9', { turn: 2 });
  t.act({ kind: 'all' });
  assert.deepEqual([t.closer, t.open, t.turn], [2, [2], 3]);
  assert.deepEqual(packCards(t.view(3).others.find((o) => o.seat === 2).known), ['schellen7', 'schellen8', 'schellen9']);
  t.act({ kind: 'all' }); // im letzten Zug: auch offen, zugemacht hat der Erste
  assert.deepEqual([t.closer, t.open], [2, [2, 3]]);
  const saved = JSON.parse(JSON.stringify(t.pack()));
  const copy = new Knack({ lives: t.lives, dealer: t.dealer });
  assert.ok(copy.revive(saved));
  assert.deepEqual(copy.open, [2, 3]);
  for (const open of [[9], [2, 2], [0], 'x']) assert.equal(copy.revive({ ...saved, open }), false);
  delete saved.open; // Spielstand der vorigen Fassung
  assert.ok(copy.revive(saved));
  const order = [];
  while (t.phase === 'play') { order.push(t.turn); t.act({ kind: 'push' }); }
  assert.deepEqual([order, t.result.kind], [[4, 0, 1], 'shown']);
});

test('Gegner nehmen alle drei nur, wenn sie damit zumachen wollen', () => {
  for (const temper of KNACK_TEMPERS) {
    const see = (middle, more) => set(LOW, middle, more).view(0);
    assert.deepEqual(decideKnack(see('schellenA schellenK schellen9'), temper, seeded(2)), { kind: 'all' });
    assert.deepEqual(decideKnack(see('schellenA schellenK schellen10'), temper, seeded(2)), { kind: 'all' });
    assert.notEqual(decideKnack(see('schellen7 schellen8 laubK'), temper, seeded(2)).kind, 'all');
    assert.deepEqual(decideKnack(see('schellen7 schellen8 schellen9', { closer: 4 }), temper, seeded(2)), { kind: 'all' }, 'im letzten Zug zählt nur der Wert');
  }
});

test('Gleichstand ganz unten: Beide verlieren ein Leben', () => {
  const t = set(['herz7 laub8 eichel9', 'herz8 laub9 eichel7', ...LOW.slice(2)], 'schellen7 schellen8 schellenK', { turn: 2 });
  t.act({ kind: 'close' });
  while (t.phase === 'play') t.act({ kind: 'push' });
  assert.deepEqual([t.result.losers, t.lives], [[0, 1], [2, 2, 3, 3, 3]]);
});

test('Knack deckt sofort auf, nur der Schlechteste verliert. Auch nach dem Zumachen', () => {
  for (const closer of [-1, 4]) {
    const t = set(['herzA herzK laub7', ...LOW.slice(1, 4), 'herzB laubD eichelK'], 'schellen7 schellen8 herzD', { closer });
    t.act({ kind: 'swap', own: 2, mid: 2 });
    assert.deepEqual([t.phase, t.result.kind, t.result.seat, t.result.losers], ['done', 'knack', 0, [1, 2, 3, 4].filter((s) => t.result.scores[s] === 10)]);
  }
});

test('Feuer: Alle anderen verlieren ein Leben', () => {
  const t = set(['herzA laubA eichel7', ...LOW.slice(1, 4), ''], 'schellenA schellen8 herzD', { lives: [0, 3, 0, 1, -1] });
  t.act({ kind: 'swap', own: 2, mid: 0 });
  assert.deepEqual([t.result.kind, t.lives, t.result.out, t.result.swims], ['fire', [0, 2, -1, 0, -1], [2], [3]]);
});

test('Knack beim Verteilen: nach der Wahl des Gebers sofort aufdecken', () => {
  const t = set(['herzA herzK herzD', ...LOW.slice(1, 4), 'herzB laubD eichelK'], 'schellen7 schellen8 schellen9', { turn: 4 });
  Object.assign(t, { phase: 'choose', dealer: 4, other: t.middle, middle: [] });
  t.act({ kind: 'keep' });
  assert.deepEqual([t.phase, t.result.seat], ['done', 0]);
});

test('Drei Leben, einmal schwimmen, dann raus. Wären alle raus, zählt die Runde nicht', () => {
  const lives = [];
  let t = { lives: [3, 3, 3, 3, 3] };
  for (let i = 0; i < 4; i++) {
    t = set(LOW, 'schellen7 schellen8 schellen9', { turn: 1, lives: t.lives });
    t.act({ kind: 'close' });
    while (t.phase === 'play') t.act({ kind: 'push' });
    lives.push(t.lives[0]);
  }
  assert.deepEqual([lives, t.result.out, t.winner], [[2, 1, 0, -1], [0], -1]);
  const two = set(['herz7 laub8 eichel9', 'herz8 laub9 eichel7', '', '', ''], 'schellen7 schellen8 schellen9', { lives: [0, 0, -1, -1, -1] });
  two.act({ kind: 'close' });
  two.act({ kind: 'push' });
  assert.deepEqual([two.result.draw, two.result.losers, two.lives], [true, [], [0, 0, -1, -1, -1]]);
  two.start();
  assert.equal(two.phase, 'choose');
});

test('Plätze: in der Reihenfolge des Ausscheidens, zugleich heißt gleicher Platz', () => {
  const t = new Knack({ lives: [0, 0, 1, 0, 2] }, seeded(4));
  const out = (list) => { for (const s of list) t.lives[s] = -1; t.fallen.push(list); };
  out([1]);
  out([0, 3]);
  assert.deepEqual([0, 1, 2, 3, 4].map((s) => t.place(s)), [3, 5, 0, 3, 0]);
  const copy = new Knack({ lives: t.lives, fallen: JSON.parse(JSON.stringify(t.fallen)) });
  assert.equal(copy.place(1), 5);
  out([4]);
  assert.deepEqual([0, 1, 2, 3, 4].map((s) => t.place(s)), [3, 5, 1, 3, 2]);
  for (const bad of [undefined, null, [[9]], 'x']) assert.equal(new Knack({ lives: [3, -1, 3, -1, 3], fallen: bad }).place(1), 4);
});

test('Wieder einsteigen: einmal pro Partie mit einem Leben, danach schwimmt man noch einmal', () => {
  const round = (t, seat) => { // seat verliert
    const hands = LOW.map((h, s) => (t.lives[s] < 0 ? '' : s === seat ? 'herz7 laub8 eichel9' : ['herzB laubB herzK', 'herz8 laub9 eichel10'][s] || LOW[s]));
    const n = set(hands.map((h, s) => (h && s !== seat ? ['herzA herz9 laub7', 'laubA laub10 herz8', 'eichelA eichel10 herz10', 'schellenA schellen10 laubB', 'schellenB schellen9 eichelB'][s] : h)), 'schellen7 schellen8 eichel7', { lives: t.lives, turn: 2 });
    n.fallen = t.fallen; n.returns = t.returns;
    n.act({ kind: 'close' });
    while (n.phase === 'play') n.act({ kind: 'push' });
    assert.deepEqual(n.result.losers, [seat]);
    return n;
  };
  let t = new Knack({ lives: [0, 3, 3, 3, -1] });
  assert.equal(t.canReturn(0), false);
  t = round(t, 0);
  assert.deepEqual([t.lives[0], t.place(0), t.place(4), t.canReturn(0)], [-1, 4, 5, true]);
  t.comeback(0);
  assert.deepEqual([t.lives[0], t.place(0), t.place(4)], [1, 0, 5]);
  t = round(t, 0);
  assert.equal(t.lives[0], 0, 'schwimmt noch einmal');
  t = round(t, 0);
  assert.deepEqual([t.lives[0], t.place(0), t.canReturn(0)], [-1, 4, false]);
  assert.throws(() => t.comeback(0));
});

test('Gegner spielen ganze Partien zu Ende, erlaubt und ohne fremde Karten zu kennen', () => {
  const rng = seeded(11);
  const turns = [];
  const wins = Array(5).fill(0);
  const ends = { shown: 0, knack: 0, fire: 0 };
  let swept = 0;
  for (let n = 0; n < 60; n++) {
    let t = new Knack({}, rng);
    while (t.winner < 0) {
      t.start();
      while (t.phase !== 'done') {
        const view = t.view(t.turn);
        const shown = JSON.stringify(view);
        const own = packCards(t.hands[t.turn]);
        for (const s of t.active) if (s !== t.turn) for (const c of packCards(t.hands[s].filter((x) => !t.known[s].includes(x)))) assert.ok(own.includes(c) || !packCards([...view.hand, ...view.middle, ...view.gone, ...view.others.flatMap((o) => o.known)]).includes(c));
        assert.ok(!shown.includes('deck') && !shown.includes('other"'));
        t.act(decideKnack(view, KNACK_TEMPERS[(t.turn + 3) % 4], rng));
        assert.equal(count(t), 32);
        assert.ok(t.turns < 200);
      }
      ends[t.result.kind]++;
      if (t.open.includes(t.closer)) swept++;
      turns.push(t.turns / (t.active.length + t.result.out.length));
    }
    wins[t.winner]++;
  }
  const mean = turns.reduce((a, b) => a + b, 0) / turns.length;
  if (process.env.ZEIG) console.log({ rounds: turns.length / 60, mean, max: Math.max(...turns), wins, ends, swept });
  assert.ok(mean > 1.3 && mean < 5, `Umläufe je Runde: ${mean}`);
  assert.ok(ends.shown > ends.knack && ends.knack > 0);
});

test('Gegner nehmen Knack und Feuer, wenn sie liegen, und schließen nicht mit schlechter Hand', () => {
  for (const temper of KNACK_TEMPERS) {
    const see = (hand, middle, more) => set([hand, ...LOW.slice(1)], middle, more).view(0);
    assert.deepEqual(decideKnack(see('herzA herzK laub7', 'schellen7 schellen8 herzD'), temper, seeded(2)), { kind: 'swap', own: 2, mid: 2 });
    assert.deepEqual(decideKnack(see('herzA laubA eichel7', 'schellenA schellen8 herzD'), temper, seeded(2)), { kind: 'swap', own: 2, mid: 0 });
    assert.notEqual(decideKnack(see('herz7 laub8 eichel9', 'schellen7 schellenK herzD'), temper, seeded(2)).kind, 'close');
    assert.equal(decideKnack(see('herzA herzK herz8', 'schellen7 laub7 eichel8'), temper, seeded(2)).kind, 'close');
  }
});

test('Speichern: Jede Lage überlebt, Unsinn wird abgelehnt', () => {
  const rng = seeded(3);
  for (let n = 0; n < 40; n++) {
    const t = new Knack({ lives: n % 2 ? [3, -1, 0, 2, 1] : null }, rng);
    t.start();
    while (t.phase !== 'done') {
      const saved = JSON.parse(JSON.stringify(t.pack()));
      const copy = new Knack({ lives: t.lives, dealer: t.dealer });
      assert.ok(copy.revive(saved));
      assert.deepEqual(copy.pack(), saved);
      for (const bad of [{ turn: 7 }, { middle: ['herz7'] }, { closer: saved.turn }, { hands: [] }, { phase: 'done' }, { deck: saved.hands[0] }]) assert.equal(copy.revive({ ...saved, ...bad }), false);
      t.act(decideKnack(t.view(t.turn), KNACK_TEMPERS[1], rng));
    }
  }
});
