// Mau Mau: Hausregeln, Ablauf, Gegner und Spielstand.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';
import '../js/maumau.js';

const { Mau, MAU_RULES, MAU_TEMPERS, decideMau, packCards, readCards } = globalThis.BJ;
const random = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const all = MAU_RULES.order.flatMap((r) => MAU_RULES.suits.map((s) => s + r));
// Eine Lage nach Maß. Der Rest liegt im Stapel, nur die Karten aus last ganz oben.
function setup({ hands, top, last = [], ...more }) {
  const used = [...hands.flat(), top, ...last];
  const t = new Mau(0, random(3));
  const ok = t.revive({ phase: 'play', turn: 0, dir: 1, wish: null, due: 0, drew: false, owed: -1, hands, stock: [...all.filter((c) => !used.includes(c)), ...[...last].reverse()], pile: [top], ...more });
  assert.ok(ok, 'Lage ist gültig');
  return t;
}
const card = (t, key) => t.hands[t.turn].find((c) => c.suit + c.rank === key);
const lay = (t, key, how, mau) => t.play(card(t, key), how, mau);
const four = [['herz2', 'herz3', 'laub2'], ['laub3', 'laub4', 'eichel2'], ['eichel3', 'eichel4', 'laub5'], ['schellen2', 'schellen3', 'laub6']];
const total = (t) => t.hands.flat().length + t.stock.length + t.pile.length;

test('Austeilen: fünf Karten, eine offen, der Rest im Stapel', () => {
  const t = new Mau(2, random(1));
  t.start();
  assert.deepEqual([t.hands.map((h) => h.length), t.pile.length, t.stock.length, t.turn], [[5, 5, 5, 5, 5], 1, 26, 2]);
});

test('Gleiche Farbe oder gleicher Wert, sonst nichts', () => {
  const t = setup({ hands: [['herz9', 'laubK', 'eichel9', 'laubB'], ...four], top: 'herzK' });
  assert.deepEqual(packCards(t.options).sort(), ['herz9', 'laubB', 'laubK']);
  assert.throws(() => lay(t, 'eichel9'));
  lay(t, 'herz9');
  assert.equal(t.turn, 1);
});

test('Sieben: zwei ziehen, darauf noch eine Sieben heißt vier', () => {
  const t = setup({ hands: [['herz7', 'herz9', 'laubK'], ['laub7', 'laubB', 'herz2'], ['eichel3', 'eichel4', 'laub5'], ['schellen2'], ['laub6']], top: 'herzK', last: ['eichel10', 'eichel9', 'eichel6', 'eichel5'] });
  lay(t, 'herz7');
  assert.deepEqual(packCards(t.options), ['laub7'], 'auf die Sieben geht nur eine Sieben, auch kein Bube');
  lay(t, 'laub7');
  assert.deepEqual([t.turn, t.due], [2, 4]);
  const got = t.draw();
  assert.deepEqual([got.n, got.forced, got.over, t.hands[2].length, t.due], [4, true, false, 7, 0]);
  lay(t, 'laub5'); // nach dem Ziehen darf man legen, was passt
  assert.equal(t.turn, 3);
});

test('Ziehen: Passt nichts, ist der Nächste dran, sonst darf man legen oder weitergeben', () => {
  const hands = [['laub9', 'laub10', 'laubD'], ...four];
  const a = setup({ hands, top: 'herzK', last: ['eichel5'] });
  assert.equal(a.draw().over, true);
  assert.equal(a.turn, 1);
  const b = setup({ hands, top: 'herzK', last: ['herz5'] });
  assert.equal(b.draw().over, false);
  assert.throws(() => b.draw(), 'nur einmal ziehen');
  b.pass();
  assert.deepEqual([b.turn, b.drew], [1, false]);
  assert.throws(() => b.pass(), 'erst ziehen');
});

test('Acht: Der Nächste setzt aus, auch rückwärts', () => {
  const hands = [['herz8', 'herz9', 'laubK'], ...four];
  const t = setup({ hands, top: 'herzK' });
  assert.deepEqual([lay(t, 'herz8'), t.turn], [1, 2]);
  const back = setup({ hands, top: 'herzK', dir: -1 });
  assert.deepEqual([lay(back, 'herz8'), back.turn], [4, 3]);
});

test('Bube mit Farbwunsch: Nur die Farbe zählt, ein Bube darauf überschreibt ihn', () => {
  const t = setup({ hands: [['laubB', 'herz9', 'laubK'], ['herzB', 'eichel10', 'laub10'], ...four.slice(1)], top: 'herzK' });
  for (const how of [undefined, { wish: 'pik' }, { wish: 'herz', turn: true }]) assert.throws(() => lay(t, 'laubB', how));
  lay(t, 'laubB', { wish: 'eichel' });
  assert.deepEqual(packCards(t.options).sort(), ['eichel10', 'herzB']);
  lay(t, 'herzB', { wish: 'laub' });
  assert.deepEqual([t.suit, t.turn], ['laub', 2]);
});

test('Bube mit Richtungswechsel: Die Farbe des Buben zählt', () => {
  const t = setup({ hands: [['laubB', 'herz9', 'laubK'], ...four], top: 'herzK', wish: null });
  lay(t, 'laubB', { turn: true });
  assert.deepEqual([t.dir, t.wish, t.suit, t.turn], [-1, null, 'laub', 4]);
  assert.deepEqual(packCards(t.options), ['laub6']);
});

test('Mau: gesagt, nachgeholt oder vergessen', () => {
  const at = () => setup({ hands: [['herz9', 'laubK'], ...four], top: 'herzK' });
  const said = at();
  lay(said, 'herz9', {}, true);
  assert.equal(said.owed, -1);
  const late = at();
  lay(late, 'herz9');
  assert.equal(late.owed, 0);
  assert.throws(() => late.draw(), 'erst muss Mau geklärt sein');
  late.say();
  assert.deepEqual([late.owed, late.hands[0].length], [-1, 1]);
  const lost = at();
  lay(lost, 'herz9');
  lost.forget();
  assert.deepEqual([lost.owed, lost.hands[0].length, lost.turn], [-1, 2, 1]);
});

test('Letzte Karte: Runde vorbei, Punkte, wer die meisten hat, beginnt', () => {
  const t = setup({ hands: [['laubB'], ['herzA', 'herz2'], ['laubB', 'herzB'].slice(1), ['laubK', 'laubD'], ['eichel3']], top: 'herzK' });
  lay(t, 'laubB'); // als letzte Karte ohne Wunsch
  assert.deepEqual([t.phase, t.result], ['done', { winner: 0, points: [0, 13, 20, 20, 3], last: [2, 3] }]);
  t.start();
  assert.equal(t.turn, 2);
});

test('Leerer Stapel: Die abgelegten Karten werden neu gemischt, die oberste bleibt', () => {
  const hands = [['laub9', 'laub10'], ...four];
  const rest = all.filter((c) => !hands.flat().includes(c));
  const t = setup({ hands, top: 'herzK', stock: [], pile: [...rest.filter((c) => c !== 'herzK'), 'herzK'] });
  const got = t.draw();
  assert.deepEqual([got.mixed, packCards(t.pile), total(t)], [true, ['herzK'], 52]);
  // Liegt gar nichts mehr da, zieht man weniger.
  const big = rest.filter((c) => c !== 'herz7');
  const empty = setup({ hands: [['laub9', 'laub10'], [...four[0], ...big], ...four.slice(1)], top: 'herz7', stock: [], due: 2 });
  assert.equal(empty.draw().n, 0);
});

test('Gegner sehen nur ihre Karten, und 3000 Runden gehen sauber zu Ende', () => {
  const rng = random(11);
  const t = new Mau(-1, rng);
  const wins = [0, 0, 0, 0, 0];
  let turns = 0;
  let longest = 0;
  for (let i = 0; i < 3000; i++) {
    t.start();
    let n = 0;
    while (t.phase === 'play') {
      assert.ok(++n < 2000, 'Runde endet nicht');
      if (t.owed >= 0) { t.forget(); continue; }
      const seat = t.turn;
      const view = t.view(seat);
      if (i < 20) assert.deepEqual(Object.keys(view).sort(), ['before', 'drew', 'due', 'hand', 'next', 'rules', 'top', 'wish']);
      const temper = MAU_TEMPERS[(seat + 3) % 4];
      const move = decideMau(view, temper, rng);
      if (move) t.play(move.card, move.how, rng() >= temper.forget); else if (t.drew) t.pass(); else t.draw();
      assert.equal(total(t), 52);
      if (n % 9 === 0 && t.phase === 'play') {
        const copy = new Mau();
        assert.ok(copy.revive(JSON.parse(JSON.stringify(t.pack()))), JSON.stringify(t.pack()));
        assert.deepEqual(copy.pack(), t.pack());
      }
    }
    wins[t.result.winner]++;
    turns += n;
    longest = Math.max(longest, n);
  }
  if (process.env.ZAHLEN) console.log({ wins, turns: turns / 3000, longest });
  assert.ok(wins.every((w) => w > 400), wins.join());
});

test('Beschädigte Spielstände werden abgelehnt', () => {
  const t = new Mau(0, random(5));
  t.start();
  const good = t.pack();
  assert.ok(new Mau().revive(good));
  for (const bad of [{ turn: 7 }, { dir: 0 }, { wish: 'pik' }, { wish: 'herz', pile: ['herz2'] }, { due: 3 }, { owed: 1 }, { hands: good.hands.slice(1) }, { stock: good.stock.slice(1) }, { stock: [good.hands[0][0], ...good.stock.slice(1)] }, { drew: 1 }, { phase: 'done' }]) {
    assert.equal(new Mau().revive({ ...good, ...bad }), false, JSON.stringify(bad).slice(0, 60));
  }
  assert.equal(new Mau().revive(null), false);
});
