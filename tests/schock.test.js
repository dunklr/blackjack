import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/schock.js';

const { Schock, SCHOCK_LIDS, SCHOCK_TEMPERS, rateDice, decideSchock, playSchock, callsDark } = globalThis.BJ;
// Würfel in fester Reihenfolge
const loaded = (...dice) => { const list = dice.flat(); return () => { if (!list.length) throw new Error('keine Würfel mehr'); return (list.shift() - 0.5) / 6; }; };
const table = (state, ...dice) => { const g = new Schock({ begin: 0, ...state }, loaded(...dice)); g.start(); return g; };
// Alle würfeln einmal und bleiben stehen
function once(g, dark = false) { g.call(dark); while (g.phase === 'roll') { g.roll(); if (g.options.stay && g.turn === g.begin) g.stay(); } return g.settle(); }

test('Rangfolge und Deckel', () => {
  const order = [[1, 1, 1], [6, 1, 1], [1, 2, 1], [6, 6, 6], [2, 2, 2], [4, 5, 6], [3, 1, 2], [6, 6, 5], [6, 6, 1], [6, 5, 5], [6, 4, 2], [5, 5, 4], [2, 2, 1]];
  const rated = order.map(rateDice);
  for (let i = 1; i < rated.length; i++) assert.ok(rated[i - 1].value > rated[i].value, `${rated[i - 1].name} > ${rated[i].name}`);
  assert.deepEqual(rated.map((r) => r.lids), [13, 6, 2, 3, 3, 2, 2, 1, 1, 1, 1, 1, 1]);
  assert.equal(rateDice([1, 4, 1]).name, 'Schock 4');
});

test('Der Schlechteste bekommt die Deckel des besten Wurfs und beginnt', () => {
  const g = table({}, [6, 4, 2], [1, 1, 5], [2, 2, 1], [3, 3, 3], [5, 4, 1]);
  const r = once(g);
  assert.deepEqual([r.best, r.worst, r.moved, r.from], [1, 2, 5, 'pile']);
  assert.deepEqual([g.pile, g.lids, g.begin], [8, [0, 0, 5, 0, 0], 2]);
});

test('Mit ist Shit: Der Spätere ist schlechter dran', () => {
  const r = once(table({ begin: 3 }, [4, 2, 1], [1, 1, 3], [4, 2, 1], [6, 5, 1], [1, 1, 3]));
  assert.deepEqual([r.best, r.worst, r.shit], [4, 0, 3]); // oben zählt der Frühere als Bester
  assert.equal(once(table({}, [4, 2, 1], [1, 1, 3], [4, 3, 1], [6, 5, 1], [1, 1, 3])).shit, null);
  const all = once(table({}, [4, 3, 1], [4, 3, 1], [4, 3, 1], [4, 3, 1], [4, 3, 1]));
  assert.deepEqual([all.best, all.worst, all.shit], [0, 4, 0]);
});

test('Dunkel im Ersten: ein Wurf für jeden, doppelte Deckel', () => {
  const g = table({}, [6, 4, 2], [1, 1, 5], [2, 2, 1], [3, 3, 3], [5, 4, 1]);
  g.call(true);
  assert.equal(g.options.stay, false);
  g.roll();
  assert.equal(g.turn, 1);
  assert.deepEqual(g.view(0).dice, []); // auch der eigene Wurf bleibt dunkel
  while (g.phase === 'roll') g.roll();
  const r = g.settle();
  assert.deepEqual([r.worth, r.moved, g.lids[2]], [10, 10, 10]);
});

test('Es gibt nie mehr Deckel, als da sind', () => {
  const g = table({ lids: [2, 4, 3, 1, 0], pile: 3 }, [6, 4, 2], [1, 1, 5], [2, 2, 1], [3, 3, 3], [5, 4, 1]);
  assert.equal(once(g).moved, 3);
  assert.deepEqual(g.field, [0, 1, 2, 3]); // Der Stapel ist leer, ohne Deckel ist man raus
  const h = table({ lids: [2, 4, 3, 1, 3], pile: 0 }, [6, 4, 2], [1, 1, 5], [2, 2, 1], [1, 1, 6], [5, 4, 1]);
  const r = once(h);
  assert.deepEqual([r.from, r.moved, h.lids], [3, 1, [2, 4, 4, 0, 3]]);
  assert.deepEqual(h.field, [0, 1, 2, 4]);
});

test('Schock aus beendet die Hälfte sofort', () => {
  const g = table({ lids: [2, 4, 3, 1, 0], pile: 3 }, [6, 4, 2], [1, 1, 1], [2, 2, 1], [3, 3, 3], [5, 4, 1]);
  const r = once(g);
  assert.deepEqual([r.loser, r.match, r.half], [2, null, 1]);
  assert.deepEqual([g.lids, g.pile, g.lost], [[0, 0, 13, 0, 0], 0, [2]]);
  g.nextHalf();
  assert.deepEqual([g.pile, g.field.length, g.begin], [13, 5, 2]);
});

test('Zwei Verlierer spielen ein Finale, zweimal derselbe verliert gleich', () => {
  const win = [[1, 1, 1], [2, 2, 1], [3, 3, 3], [4, 3, 1], [5, 4, 1]];
  const same = table({ lost: [1] }, ...win);
  assert.equal(once(same).match, 1);
  const g = new Schock({ begin: 0, lost: [3] }, loaded(...win, [2, 2, 1], [1, 1, 1]));
  g.start();
  assert.equal(once(g).match, null);
  assert.deepEqual(g.lost, [3, 1]);
  g.nextHalf();
  g.start();
  assert.deepEqual(g.order, [1, 3]);
  assert.equal(once(g).match, 1);
});

test('Der Erste gibt die Zahl der Würfe vor', () => {
  const g = table({}, [6, 4, 2], [1, 3, 5], [2, 2], [3, 3, 3], [5, 4, 1], [6, 6, 2]);
  g.call(false);
  g.roll();
  g.roll();
  g.roll([0]);
  assert.deepEqual([g.players[0].dice, g.players[0].out], [[1, 2, 2], [1]]);
  assert.deepEqual([g.turn, g.limit], [1, 3]); // Nach dem dritten Wurf geht es von selbst weiter
  const h = table({}, [6, 4, 2], [1, 3, 5]);
  h.call(false); h.roll(); h.stay(); h.roll();
  assert.deepEqual([h.turn, h.players[1].used], [2, 1]); // Mehr als einen Wurf gibt es nicht
});

test('Jeder Würfel darf liegen bleiben, mindestens einer kommt in den Becher', () => {
  const g = table({}, [5, 2, 5], [4], [3, 1]);
  g.call(false);
  g.roll();
  assert.throws(() => g.roll([0, 1, 2]));
  assert.throws(() => g.roll([0, 0]));
  assert.throws(() => g.roll([3]));
  g.roll([0, 2]);
  assert.deepEqual([g.players[0].dice, g.players[0].out], [[5, 4, 5], [5, 5]]);
  g.roll([1]); // auch zuvor gehaltene dürfen wieder mit
  assert.deepEqual([g.players[0].dice, g.view(1).others[0].dice], [[3, 4, 1], [4]]);
});

test('Von zwei Sechsen darf eine zur Eins werden, wenn noch ein Wurf folgt', () => {
  const g = table({}, [6, 1, 6], [4], [2, 3, 5]);
  g.call(false);
  g.roll();
  assert.throws(() => g.roll([], 1));
  g.roll([1], 2);
  assert.deepEqual(g.players[0].dice, [4, 1, 1]);
  assert.throws(() => g.roll([], 0));
});

test('General und Straße nur aus einem Wurf, Schock auch zusammengesetzt', () => {
  assert.deepEqual([rateDice([4, 4, 4], false).name, rateDice([4, 4, 4], false).lids], ['4-4-4', 1]);
  assert.deepEqual([rateDice([5, 4, 6], false).value, rateDice([5, 4, 6], false).lids], [654, 1]);
  assert.equal(rateDice([1, 1, 5], false).lids, 5);
  assert.equal(rateDice([1, 1, 1], false).lids, 13);
  // 0 baut einen General zusammen, 1 wirft ihn im zweiten Wurf am Stück, 2 baut eine Straße, 3 einen Schock
  const g = table({}, [4, 4, 2], [4], [5, 3, 1], [2, 2, 2], [3, 4, 1], [5], [1, 6, 5], [1], [6, 5, 3]);
  g.call(false);
  g.roll(); g.roll([0, 1]); g.stay();
  g.roll(); g.roll(); // Beim zweiten und letzten Wurf geht es von selbst weiter
  g.roll(); g.roll([0, 1]);
  g.roll(); g.roll([0, 1]);
  g.roll(); g.stay();
  const r = g.settle();
  assert.deepEqual(r.rated.map((x) => x.name), ['4-4-4', 'General 2', '5-4-3', 'Schock 6', '6-5-3']);
  assert.deepEqual([r.best, r.worst, r.moved], [3, 0, 6]);
});

test('Gegner halten nichts für einen zusammengesetzten General', () => {
  const at = (dice, whole) => decideSchock({ dice, sixes: [], whole, used: 1, limit: 2, first: false, pile: 5, lids: 0, others: Array(4).fill({ used: 0, dice: [], whole: true, before: false }) }, SCHOCK_TEMPERS[3]);
  for (const dice of [[2, 2, 3], [3, 3, 2], [4, 4, 2]]) assert.notDeepEqual(at(dice, true).hold?.length, 2);
  assert.equal(at([2, 2, 2], true).move, 'stay');
  assert.equal(at([2, 2, 2], false).move, 'roll');
});

test('Der dritte Wurf bleibt auch für den Werfer verdeckt', () => {
  const g = table({}, [6, 4, 1], [3, 2], [5, 5]);
  g.call(false);
  g.roll();
  g.roll([2]);
  assert.deepEqual(g.view(0).dice, [3, 2, 1]);
  g.roll([2]);
  assert.deepEqual(g.view(0).dice, []);
  assert.deepEqual(g.view(1).others[0], { used: 3, dice: [1], whole: false, before: true });
  assert.deepEqual(g.players[0].dice, [5, 5, 1]);
});

test('Nur der letzte erlaubte Wurf ist verdeckt, bei jedem', () => {
  const g = table({}, [6, 4, 2], [1, 3, 5], [3, 3, 2], [4, 3, 3], [5]);
  g.call(false);
  g.roll(); g.roll(); // zweiter Wurf, auch offen
  assert.deepEqual(g.view(1).others[0].dice, [1, 3, 5]);
  g.stay(); // zwei Würfe vorgegeben
  // Platz 1 würfelt nur einmal: Der Wurf liegt für alle offen, vor und nach dem Stehenlassen.
  g.roll();
  assert.deepEqual([g.view(1).dice, g.view(0).others[0].dice, g.view(2).others[1].dice], [[3, 3, 2], [3, 3, 2], [3, 3, 2]]);
  g.stay();
  assert.deepEqual([g.turn, g.open(1), g.view(0).others[0].dice, g.view(2).others[1].dice], [2, true, [3, 3, 2], [3, 3, 2]]);
  // Platz 2 nimmt den zweiten: Nur was liegen geblieben ist, ist zu sehen.
  g.roll();
  assert.deepEqual(g.view(3).others.find((o) => o.used === 1 && o.dice[0] === 4).dice, [4, 3, 3]);
  g.roll([1, 2]);
  assert.deepEqual([g.open(2), g.view(2).dice, g.view(0).others[1].dice], [false, [], [3, 3]]);
  const before = JSON.stringify([0, 1, 2, 3, 4].map((s) => g.view(s)));
  g.players[2].dice = [1, 3, 3];
  assert.equal(JSON.stringify([0, 1, 2, 3, 4].map((s) => g.view(s))), before);
});

test('Dritter und dunkler Wurf bleiben auch beim Ersten verdeckt', () => {
  const g = table({}, [6, 4, 2], [1, 3, 5], [4, 4]);
  g.call(false);
  g.roll(); g.roll(); g.roll([0]);
  const before = JSON.stringify([0, 1, 2, 3, 4].map((s) => g.view(s)));
  g.players[0].dice = [1, 1, 1];
  assert.equal(JSON.stringify([0, 1, 2, 3, 4].map((s) => g.view(s))), before);
  const dark = table({}, [6, 4, 2]);
  dark.call(true); dark.roll();
  assert.deepEqual(dark.view(1).others[0].dice, []);
});

test('Der letzte erlaubte Wurf bleibt verdeckt, auch wenn der Erste weniger als drei vorgibt', () => {
  const two = table({}, [6, 4, 2], [4, 4, 4], [3, 3, 2], [5]);
  two.call(false);
  two.roll(); two.roll(); two.stay();
  assert.deepEqual(two.view(1).others[0].dice, [4, 4, 4]); // Was der Erste gezeigt hat, bleibt offen
  two.roll();
  assert.deepEqual(two.view(1).dice, [3, 3, 2]);
  two.roll([0, 1]);
  assert.deepEqual([two.turn, two.view(1).dice, two.view(2).others[1].dice], [2, [], [3, 3]]);
  const one = table({}, [6, 4, 2], [3, 3, 2]);
  one.call(false);
  one.roll(); one.stay(); one.roll();
  assert.deepEqual([one.turn, one.view(1).dice, one.view(2).others[1].dice], [2, [], []]);
});

test('Sechsen aus verschiedenen Würfen werden nicht zur Eins', () => {
  const g = table({}, [6, 2, 3], [6, 4], [5, 5, 5]);
  g.call(false);
  g.roll();
  g.roll([0]);
  assert.deepEqual([g.players[0].dice, g.options.sixes], [[6, 6, 4], []]);
  assert.throws(() => g.roll([], 0));
  // Zwei neue Sechsen neben einer alten: nur eine der neuen
  const h = table({}, [6, 2, 3], [6, 6], [4, 4]);
  h.call(false);
  h.roll();
  h.roll([0]);
  assert.deepEqual(h.options.sixes, [1, 2]);
  assert.throws(() => h.roll([], 0));
  h.roll([], 1);
  assert.equal(h.players[0].dice[1], 1);
  // Beide aus dem ersten Wurf liegen gelassen: Sie stammen weiter aus einem Wurf
  const k = table({}, [6, 6, 3], [4]);
  k.call(false);
  k.roll();
  k.roll([0, 1]);
  assert.deepEqual(k.options.sixes, [0, 1]);
});

test('Gegner reagieren auf den offenen Wurf des Ersten', () => {
  const at = (dice, open) => decideSchock({ dice, sixes: [], whole: true, used: 1, limit: 2, first: false, pile: 5, lids: 0, others: [{ used: 2, dice: open, whole: true, before: true }] }, SCHOCK_TEMPERS[3]);
  assert.equal(at([4, 3, 1], [3, 2, 2]).move, 'stay'); // Der Erste liegt schon schlechter
  assert.equal(at([4, 3, 1], [4, 3, 1]).move, 'roll'); // Gleichstand verliert der Spätere
  assert.equal(at([6, 5, 4], [6, 5, 5]).move, 'stay');
});

test('Gegner drehen Sechsen nur, wenn sie dürfen', () => {
  const at = (sixes) => decideSchock({ dice: [6, 1, 6], sixes, whole: false, used: 1, limit: 3, first: false, pile: 5, lids: 0, others: Array(3).fill({ used: 0, dice: [], whole: true, before: false }) }, SCHOCK_TEMPERS[3]);
  assert.equal(at([]).six ?? -1, -1);
  assert.ok([0, 2].includes(at([0, 2]).six));
});

test('Gegner spielen vernünftig', () => {
  const at = (dice, used, limit, first = false) => decideSchock({ dice, sixes: [0, 1, 2].filter((i) => dice[i] === 6 && dice.filter((d) => d === 6).length > 1), whole: true, used, limit, first, pile: 5, lids: 0, others: Array(4).fill({ used: 0, dice: [], whole: true, before: false }) }, SCHOCK_TEMPERS[3]);
  assert.equal(at([1, 1, 1], 1, 3).move, 'stay');
  assert.equal(at([1, 1, 6], 1, 1).move, 'stay');
  assert.equal(at([2, 2, 1], 1, 3).move, 'roll');
  const two = at([1, 2, 1], 1, 3);
  if (two.move === 'roll') assert.deepEqual(two.hold, [0, 2]);
  const six = at([6, 1, 6], 1, 3);
  assert.ok(six.six === 0 || six.six === 2);
  assert.deepEqual(six.hold, [1]);
});

// Ein Platz vor einer Entscheidung, die vier anderen kommen noch.
const facing = (dice, more = {}) => ({
  dice, sixes: [0, 1, 2].filter((i) => dice[i] === 6 && dice.filter((d) => d === 6).length > 1), whole: true, used: 1, limit: 3, first: false,
  pile: 5, lids: 0, others: Array(4).fill({ used: 0, dice: [], whole: true, before: false }), ...more,
});
const host = SCHOCK_TEMPERS[0];
const slips = () => 0; // würfelt immer den Fehler
const rarely = () => host.slip * 1.01; // knapp darüber: nur die ganz seltenen Fehler

test('Gegner patzen so oft wie ausgemacht: Wirt 6, Ritter 4, Mönch 3, Tod 1 Prozent', () => {
  // Reihenfolge am Tisch: Wirt, Mönch, Ritter, Tod
  assert.deepEqual(SCHOCK_TEMPERS.map((t) => t.slip), [0.06, 0.03, 0.04, 0.01]);
  for (const temper of SCHOCK_TEMPERS) {
    const view = facing([6, 5, 3], { limit: 2, others: [{ used: 1, dice: [6, 5, 4], whole: true, before: true }, { used: 0, dice: [], whole: true, before: false }] });
    const best = decideSchock(view, temper).move;
    let odd = 0;
    for (let i = 0; i < 1000; i++) if (playSchock(view, temper, () => (i + 0.5) / 1000).move !== best) odd++;
    assert.equal(odd, Math.round(temper.slip * 1000));
  }
});

test('Ohne Patzer spielen die Gegner wie gerechnet', () => {
  for (const dice of [[6, 1, 6], [2, 2, 1], [6, 5, 4], [1, 4, 3]]) assert.deepEqual(playSchock(facing(dice), host, () => 0.99), decideSchock(facing(dice), host));
});

test('Zu gierig: ein guter Wurf kommt noch mal in den Becher', () => {
  const view = facing([6, 5, 4], { limit: 2 });
  assert.equal(decideSchock(view, host).move, 'stay');
  const m = playSchock(view, host, slips);
  assert.equal(m.move, 'roll');
  assert.ok(m.hold.length < 3);
});

test('Zu früh zufrieden: ein schwacher Wurf bleibt stehen', () => {
  assert.equal(decideSchock(facing([4, 3, 1]), host).move, 'roll');
  assert.equal(playSchock(facing([4, 3, 1]), host, slips).move, 'stay');
});

test('Kein Gegner wirft einen Schock oder General aus Versehen weg', () => {
  for (const dice of [[1, 1, 1], [1, 6, 1], [2, 1, 1], [2, 2, 2], [6, 6, 6]]) {
    for (const rng of [slips, rarely]) assert.deepEqual(playSchock(facing(dice), host, rng), decideSchock(facing(dice), host));
  }
});

test('Zwei Sechsen lässt keiner vorschnell liegen', () => {
  assert.ok(playSchock(facing([6, 1, 6]), host, slips).six >= 0);
});

test('Keiner bleibt bei einem Wurf, der offen schon verloren hat', () => {
  const view = facing([4, 3, 1], { limit: 2, others: [{ used: 1, dice: [6, 5, 3], whole: true, before: true }, { used: 1, dice: [5, 4, 2], whole: true, before: true }] });
  assert.equal(playSchock(view, host, slips).move, 'roll');
});

test('Ganz selten: Sechsen übersehen oder den falschen Würfel behalten', () => {
  assert.equal(playSchock(facing([6, 1, 6]), host, rarely).six ?? -1, -1);
  const view = facing([5, 1, 3]);
  assert.deepEqual(decideSchock(view, host).hold, [1]);
  assert.deepEqual(playSchock(view, host, rarely).hold, [0]);
  // Höchstens 3 von 1000 Entscheidungen
  assert.equal(playSchock(facing([6, 1, 6]), host, () => host.slip + 0.0031).six >= 0, true);
});

test('Tausend Partien: 13 Deckel bleiben 13, jede Partie endet mit einem Verlierer', () => {
  let rounds = 0;
  for (let n = 0; n < 1000; n++) {
    const g = new Schock();
    for (let i = 0; ; i++) {
      assert.ok(i < 2000);
      g.start();
      rounds++;
      g.call(callsDark(g.view(g.turn), SCHOCK_TEMPERS[2]));
      while (g.phase === 'roll') {
        if (g.dark || !g.options.stay) { g.roll(); continue; }
        const m = Math.random() < 0.5 && g.options.roll ? { move: 'roll', hold: [0, 1, 2].filter(() => Math.random() < 0.4).slice(0, 2) } : { move: 'stay' };
        if (m.move === 'stay') g.stay(); else g.roll(m.hold);
      }
      const r = g.settle();
      assert.equal(g.pile + g.lids.reduce((a, b) => a + b), SCHOCK_LIDS);
      if (r.match !== null) { assert.ok(g.lost.filter((s) => s === r.match).length >= 2); break; }
      if (r.loser !== null) g.nextHalf();
    }
  }
  assert.ok(rounds > 1000);
});
