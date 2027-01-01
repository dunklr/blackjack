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
  assert.deepEqual([got.n, got.forced, t.hands[2].length, t.due], [4, true, 7, 0]);
  lay(t, 'laub5'); // nach dem Ziehen darf man legen, was passt
  assert.equal(t.turn, 3);
});

test('Ziehen: Danach darf man legen oder weitergeben, und der Zug endet nie von selbst', () => {
  const hands = [['laub9', 'laub10', 'laubD'], ...four];
  const a = setup({ hands, top: 'herzK', last: ['eichel5'] });
  const got = a.draw();
  assert.deepEqual([a.options, a.turn, a.drew], [[], 0, true], 'auch ohne passende Karte muss man bestätigen');
  a.pass();
  assert.equal(a.turn, 1);
  const b = setup({ hands, top: 'herzK', last: ['herz5'] });
  assert.deepEqual(b.draw(), got, 'ob etwas passt, verrät das Ziehen nicht');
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

test('Wer fertig ist, ist raus, und gespielt wird, bis nur noch einer Karten hat', () => {
  const t = setup({ hands: [['herz9'], ['herz2', 'herz3'], ['herz4'], ['laub5', 'laubK'], ['eichel3', 'eichel9']], top: 'herzK' });
  lay(t, 'herz9');
  assert.deepEqual([t.phase, t.out, t.turn], ['play', [0], 1]);
  lay(t, 'herz2', {}, true);
  lay(t, 'herz4');
  assert.deepEqual([t.out, t.turn], [[0, 2], 3]);
  t.draw(); t.pass();
  assert.equal(t.turn, 4);
  const end = setup({ hands: [[], ['herz2'], [], ['laub5', 'laubK'], []], out: [4, 0, 2], turn: 1, top: 'herzK' });
  lay(end, 'herz2');
  assert.deepEqual([end.phase, end.result], ['done', { winner: 4, last: 3 }]);
  end.start();
  assert.deepEqual([end.turn, end.out], [3, []]);
});

test('Die letzte Karte wirkt auf den Nächsten, der noch mitspielt', () => {
  const hands = (mine) => [[mine], [], ['laub3', 'laub4'], ['eichel3', 'eichel4'], []];
  const more = { out: [1, 4], top: 'herzK' };
  const seven = setup({ hands: hands('herz7'), ...more });
  lay(seven, 'herz7');
  assert.deepEqual([seven.turn, seven.due, seven.draw().n], [2, 2, 2]);
  const eight = setup({ hands: hands('herz8'), ...more });
  assert.deepEqual([lay(eight, 'herz8'), eight.turn], [2, 3]);
  const wish = setup({ hands: hands('herzB'), ...more });
  assert.throws(() => lay(wish, 'herzB'), 'auch der letzte Bube braucht eine Wahl');
  lay(wish, 'herzB', { wish: 'eichel' });
  assert.deepEqual([wish.turn, wish.suit], [2, 'eichel']);
  const back = setup({ hands: hands('herzB'), ...more });
  lay(back, 'herzB', { turn: true });
  assert.deepEqual([back.turn, back.dir, back.suit], [3, -1, 'herz']);
});

test('Zu zweit: Nach der eigenen Acht ist man gleich wieder dran, der allerletzte Bube braucht keine Wahl', () => {
  const two = (mine) => setup({ hands: [mine, [], [], ['eichel3', 'eichel4'], []], out: [1, 2, 4], top: 'herzK' });
  const t = two(['herz8', 'herz9']);
  assert.deepEqual([lay(t, 'herz8'), t.turn, t.owed], [3, 0, 0]);
  const copy = new Mau();
  assert.ok(copy.revive(t.pack()), 'auch mit offenem Mau gültig');
  t.say();
  lay(t, 'herz9');
  assert.deepEqual(t.result, { winner: 1, last: 3 });
  const jack = two(['laubB']);
  lay(jack, 'laubB');
  assert.equal(jack.phase, 'done');
  const round = two(['laubB', 'herz2', 'herz3']);
  lay(round, 'laubB', { turn: true });
  assert.deepEqual([round.turn, round.dir], [3, -1]);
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
  let tail = 0;
  for (let i = 0; i < 3000; i++) {
    t.start();
    let n = 0;
    while (t.phase === 'play') {
      assert.ok(++n < 2000, 'Runde endet nicht');
      if (t.owed >= 0) { t.forget(); continue; }
      const seat = t.turn;
      if (t.out.includes(0)) tail++;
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
    assert.deepEqual([...t.out, t.result.last].sort(), [0, 1, 2, 3, 4]);
    turns += n;
    longest = Math.max(longest, n);
  }
  if (process.env.ZAHLEN) console.log({ wins, turns: turns / 3000, longest, tail: tail / 3000 });
  assert.ok(wins.every((w) => w > 400), wins.join());
});

test('Beschädigte Spielstände werden abgelehnt', () => {
  const t = new Mau(0, random(5));
  t.start();
  const good = t.pack();
  assert.ok(new Mau().revive(good));
  for (const bad of [{ turn: 7 }, { dir: 0 }, { wish: 'pik' }, { wish: 'herz', pile: ['herz2'] }, { due: 3 }, { owed: 1 }, { out: [2] }, { out: 3 }, { hands: [[], ...good.hands.slice(1)], stock: [...good.stock, ...good.hands[0]] }, { hands: good.hands.slice(1) }, { stock: good.stock.slice(1) }, { stock: [good.hands[0][0], ...good.stock.slice(1)] }, { drew: 1 }, { phase: 'done' }]) {
    assert.equal(new Mau().revive({ ...good, ...bad }), false, JSON.stringify(bad).slice(0, 60));
  }
  assert.equal(new Mau().revive(null), false);
});
