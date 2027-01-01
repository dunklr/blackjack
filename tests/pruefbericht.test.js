// Abnahmefälle aus dem Prüfbericht (Befunde 01 bis 12), soweit sie ohne Browser prüfbar sind.
// Die Bedienung prüft tests/browser/bedienung.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import '../js/engine.js';
import '../js/roulette.js';
import '../js/poker.js';
import '../js/schock.js';

const { Duel, newDeck, Poker, decide, TEMPERS, bestHand, Schock, Roulette, ROULETTE_FIELDS: FIELDS } = globalThis.BJ;
const seeded = (seed) => { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; }; };
const trip = (saved) => JSON.parse(JSON.stringify(saved));
const deckOf = (text) => text.split(' ').map((c) => { const [, suit, rank] = /^([a-z]+)(.+)$/.exec(c); return { suit, rank }; });

// --- Roulette ---
test('01/02 Regeln: alle 49 Felder gegen alle 37 Zahlen', () => {
  // Erwartung unabhängig vom Spielcode
  const reds = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  const expected = (field, n) => {
    if (/^\d+$/.test(field)) return Number(field) === n ? 36 : 0;
    if (n === 0) return 0;
    const no = Number(field.at(-1));
    if (field.startsWith('dozen')) return Math.ceil(n / 12) === no ? 3 : 0;
    if (field.startsWith('column')) return (n % 3 || 3) === no ? 3 : 0;
    return { red: reds.includes(n), black: !reds.includes(n), even: n % 2 === 0, odd: n % 2 === 1, low: n < 19, high: n > 18 }[field] ? 2 : 0;
  };
  let cases = 0;
  for (const field of Object.keys(FIELDS)) for (let n = 0; n <= 36; n++) {
    const r = new Roulette(100, () => (n + 0.5) / 37);
    r.place(field, 10);
    const s = r.spin();
    assert.deepEqual([s.number, s.back, r.gold], [n, 10 * expected(field, n), 90 + 10 * expected(field, n)], `${field} bei ${n}`);
    cases++;
  }
  assert.equal(cases, 1813);
});

// --- Poker ---
// Drei Spieler: Platz 1 gibt, 2 zahlt den kleinen, 0 den großen Blind. Danach scheidet einer aus.
function duelAfter(out, reload) {
  const first = new Poker({ stacks: [250, 2, 248, 0, 0], button: 0, hands: 3 }, seeded(1));
  first.start();
  assert.deepEqual([first.button, first.small, first.big], [1, 2, 0]);
  const stacks = [[0, 254, 246, 0, 0], [254, 0, 246, 0, 0], [254, 246, 0, 0, 0]][out];
  let t = first;
  if (reload) t = new Poker(trip({ stacks, button: first.button, big: first.big, hands: first.hands, unit: 1 }), seeded(2));
  else { stacks.forEach((n, i) => { t.players[i].stack = n; }); t.phase = 'done'; }
  t.start();
  return t;
}
for (const reload of [false, true]) {
  for (const [out, who, button, big] of [[1, 'Geber', 0, 2], [2, 'Small Blind', 0, 1], [0, 'Big Blind', 2, 1]]) {
    test(`03 Von drei auf zwei: ${who} scheidet aus${reload ? ', nach Neuladen' : ''}`, () => {
      const t = duelAfter(out, reload);
      assert.deepEqual([t.button, t.small, t.big], [button, button, big]);
      assert.equal(t.turn, button); // vor dem Flop zuerst
      t.act('call');
      assert.equal(t.turn, big);
      t.act('call');
      t.deal();
      assert.equal(t.turn, big); // ab dem Flop der andere
    });
  }
}

test('03 Im Duell wechselt der große Blind jede Runde', () => {
  const t = duelAfter(1, false);
  const seen = [t.big];
  for (let i = 0; i < 4; i++) { t.act('fold'); t.start(); seen.push(t.big); assert.equal(t.small, t.button); }
  assert.deepEqual(seen, [2, 0, 2, 0, 2]);
});

test('03 Beim Sprung von vier oder fünf auf zwei zahlt niemand zweimal hintereinander groß', () => {
  for (const alive of [4, 5]) for (let button = 0; button < alive; button++) for (let a = 0; a < alive; a++) for (let b = a + 1; b < alive; b++) {
    const t = new Poker({ stacks: [0, 1, 2, 3, 4].map((i) => (i < alive ? 100 : 0)), button }, seeded(3));
    t.start();
    const before = t.big;
    t.players.forEach((p, i) => { p.stack = i === a || i === b ? 250 : 0; });
    t.phase = 'done';
    t.start();
    assert.notEqual(t.big, before, `${alive} Plätze, Geber ${button}, übrig ${a} und ${b}`);
  }
});

test('03 Spielstand ohne das neue Feld bleibt spielbar', () => {
  const t = new Poker({ stacks: [254, 0, 246, 0, 0], button: 1, hands: 4, unit: 1 }, seeded(2));
  t.start();
  assert.equal(t.small, t.button);
  assert.notEqual(t.big, t.button);
});

test('05 Ungedeckter Einsatz: Topf 5, Rückgabe 98, Nettogewinn 3', () => {
  const t = new Poker({ stacks: [100, 100, 100, 0, 0], button: 2 }, seeded(5));
  t.start();
  assert.deepEqual([t.button, t.small, t.big, t.turn], [0, 1, 2, 0]);
  t.act('raise', 100); t.act('fold'); t.act('fold');
  assert.deepEqual(t.result.back, { seat: 0, amount: 98 });
  assert.deepEqual([t.result.pot, t.result.net[0], t.players[0].stack], [5, 3, 103]);
  assert.equal(t.players.reduce((s, p) => s + p.stack, 0), 300);
});

test('Poker: Nebentöpfe stimmen mit einer unabhängigen Rechnung überein', () => {
  let multi = 0;
  for (let n = 0; n < 4000; n++) {
    const rng = seeded(n * 7 + 1);
    const stacks = Array.from({ length: 5 }, () => 1 + Math.floor(rng() * 120));
    const t = new Poker({ stacks }, rng);
    t.start();
    while (t.phase !== 'done') {
      if (t.phase === 'deal') { t.deal(); continue; }
      const o = t.options;
      const r = rng();
      if (r < 0.35 && o.canRaise) t.act('raise', o.max); else if (r < 0.85 || !o.toCall) t.act('call'); else t.act('fold');
    }
    // Einsatz Stück für Stück verteilen: Jedes Goldstück gehört dem besten Blatt, das auch so viel gesetzt hat.
    const spent = Poker.revive(trip(t.eve), stacks.reduce((a, b) => a + b, 0)) && t.eve.players.map((p) => p.total);
    const live = t.eve.players.map((p) => !p.folded);
    const value = t.players.map((p, i) => (live[i] && live.filter(Boolean).length > 1 ? bestHand([...p.cards, ...t.board]).value : 0));
    const share = [0, 0, 0, 0, 0];
    let open = 0;
    for (let coin = 1; coin <= Math.max(...spent); coin++) {
      open += spent.filter((s) => s >= coin).length;
      let able = [0, 1, 2, 3, 4].filter((i) => live[i] && spent[i] >= coin);
      if (!able.length) able = [0, 1, 2, 3, 4].filter((i) => live[i]); // mehr gesetzt haben nur Ausgestiegene
      const top = Math.max(...able.map((i) => value[i]));
      const win = able.filter((i) => value[i] === top);
      for (const i of win) share[i] += open / win.length;
      open = 0;
    }
    t.players.forEach((p, i) => {
      const got = p.stack - t.eve.players[i].stack;
      assert.ok(Math.abs(got - share[i]) < 5, `Runde ${n}, Platz ${i}: ${got} statt ${share[i]}`); // unteilbare Reste
    });
    assert.equal(t.players.reduce((s, p) => s + p.stack, 0), stacks.reduce((a, b) => a + b, 0));
    if (t.result.pots.length > 1) multi++;
  }
  assert.ok(multi > 200, `nur ${multi} Runden mit Nebentopf`);
});

test('T3 Poker: Tisch mit Neuladen nach jeder Runde läuft wie ohne Unterbrechung', () => {
  for (let n = 0; n < 25; n++) {
    const play = (reload) => {
      const rng = seeded(n + 50);
      let t = new Poker({}, rng);
      const log = [];
      for (let i = 0; i < 60 && t.players.filter((p) => p.stack).length > 1; i++) {
        if (reload && i) t = new Poker(trip({ stacks: t.players.map((p) => p.stack), button: t.button, big: t.big, hands: t.hands, unit: 1 }), rng);
        t.start();
        log.push([t.button, t.small, t.big]);
        while (t.phase !== 'done') {
          if (t.phase === 'deal') { t.deal(); continue; }
          const m = decide({ ...t.view(t.turn) }, TEMPERS[t.turn % 4], rng);
          t.act(m.move, m.to);
        }
        log.push(t.players.map((p) => p.stack));
      }
      return log;
    };
    assert.deepEqual(play(true), play(false));
  }
});

// --- Blackjack ---
// Karten in der Reihenfolge, in der sie gezogen werden: du, Gegner, du, Gegner, dann weiter
function duel(cards, gold = 100, rival = 0, hearts) {
  const d = new Duel(rival, seeded(1), gold, hearts);
  const top = deckOf(cards);
  const rest = newDeck(seeded(1)).filter((c) => !top.some((x) => x.suit === c.suit && x.rank === c.rank));
  d.refill = () => { d.deck = [...rest, ...top.reverse()]; }; // statt zu mischen
  return d;
}
test('06 Natürlicher Blackjack rundet zugunsten des Spielers auf', () => {
  for (const [bet, end] of [[10, 115], [25, 138], [75, 213]]) {
    const d = duel('herzA laub9 herzK laub7');
    d.deal(bet);
    assert.deepEqual([d.gold, d.payout.prize], [end, 0]);
    assert.equal(Duel.revive(0, trip(d.pack())).gold, end); // neu geladen: derselbe Stand
  }
});
test('06 21 nach dem Teilen zahlt 1 zu 1', () => {
  const d = duel('herzA laub10 laubA eichel7 herzK herz9');
  d.deal(25);
  d.splitPair();
  while (d.phase === 'player') d.stand();
  while (d.phase === 'dealer') d.dealerStep();
  // Hand 1: 21, Hand 2: 20, Gegner 17. Zweimal 25 Gewinn, kein Zuschlag.
  assert.equal(d.payout.net, 50);
});
test('07 Drei Karten beim Gegner: Wiederaufnahme ergibt dieselbe 19 und rechnet einmal ab', () => {
  const d = duel('herz10 laub9 herz8 laub6 schellen4');
  d.deal(10);
  d.stand();
  const before = trip(d.pack());
  assert.deepEqual(d.dealerStep(), { suit: 'schellen', rank: '4' });
  const after = trip(d.pack());
  assert.equal(after.dealer.length, 3);
  for (const saved of [before, after]) {
    const twin = Duel.revive(0, saved);
    assert.ok(twin, 'Zustand abgelehnt');
    while (twin.phase === 'dealer') twin.dealerStep();
    assert.deepEqual(twin.dealer.map((c) => c.rank), ['9', '6', '4']);
    assert.deepEqual([twin.gold, twin.playerHearts], [90, 4]);
    // Auch der abgerechnete Stand lässt sich wieder lesen und zahlt nicht noch einmal.
    const again = Duel.revive(0, trip(twin.pack()));
    assert.ok(again);
    assert.deepEqual([again.gold, again.playerHearts, again.phase], [90, 4, 'settled']);
  }
});
test('07 Unmögliche Gegnerkarten werden abgelehnt', () => {
  const d = duel('herz10 laub9 herz8 laub6 schellen4');
  d.deal(10);
  const player = trip(d.pack());
  d.stand(); d.dealerStep();
  const good = trip(d.pack());
  assert.equal(Duel.revive(0, { ...good, dealer: ['laub9', 'laub6', 'laub6'] }), null); // doppelt
  assert.equal(Duel.revive(0, { ...good, dealer: ['laub9', 'laub6', good.deck.at(-1)] }), null); // liegt noch im Stapel
  const { deck } = good;
  const from = (...cards) => ({ ...good, dealer: cards, deck: deck.filter((c) => !cards.includes(c)) });
  assert.equal(Duel.revive(0, from('laubK', 'laub7', 'laub2')), null); // ab 17 zieht niemand mehr
  assert.equal(Duel.revive(0, from('laub9')), null);
  assert.equal(Duel.revive(0, { ...player, dealer: ['laub9', 'laub6', 'schellen4'], deck: player.deck.filter((c) => c !== 'schellen4') }), null); // du bist noch dran
});
test('08 Goldene Herzen: nach drei Siegen je eins, nach dem letzten keins', () => {
  const won = [];
  let hearts = 5;
  let golden = 0;
  for (let rival = 0; rival < 4; rival++) {
    const d = duel('herzA laub9 herzK laub7', 100, rival, { player: hearts, golden, rival: 1 });
    d.deal(10);
    assert.ok(d.over);
    won.push(d.playerHearts - hearts);
    hearts = d.playerHearts;
    golden = d.goldenHearts;
  }
  assert.deepEqual([won, golden], [[1, 1, 1, 0], 3]);
});

// --- Schocken ---
const die = (...dice) => { const list = [...dice]; return () => (list.shift() - 0.5) / 6; };
test('09 Finale ohne zwei aktive Plätze: klarer Fehler statt Endlosschleife', () => {
  const run = (lids, pile = 0) => {
    const box = vm.createContext({});
    for (const file of ['engine', 'schock']) vm.runInContext(readFileSync(new URL(`../js/${file}.js`, import.meta.url), 'utf8'), box);
    return vm.runInContext(`(() => { const s = new BJ.Schock({ lids: ${JSON.stringify(lids)}, pile: ${pile}, lost: [0, 1], begin: 0 }); s.start(); return s.order.join(); })()`, box, { timeout: 1500 });
  };
  assert.throws(() => run([0, 0, 6, 7, 0]), /Mitspieler/);
  assert.throws(() => run([6, 0, 7, 0, 0]), /Mitspieler/);
  assert.equal(run([6, 7, 0, 0, 0]), '0,1');
  assert.equal(run([0, 0, 0, 0, 0], 13), '0,1');
});
test('10 Drehen zählt nur mit einem weiteren Wurf', () => {
  const start = (...dice) => { const g = new Schock({ begin: 0 }, die(...dice)); g.start(); g.call(false); g.roll(); return g; };
  const stay = start(6, 6, 1);
  stay.stay();
  assert.deepEqual(stay.players[0].dice, [6, 6, 1]);
  const turned = start(6, 6, 1, 4);
  turned.roll([2], 0);
  assert.equal(globalThis.BJ.rateDice(turned.players[0].dice, turned.whole(0)).name, 'Schock 4');
});
test('12 Finalverläufe: zwei Verschiedene ins Finale, derselbe zweimal beendet die Partie', () => {
  const half = (g, loser) => {
    // Der Beginner wirft Schock aus, der Verlierer 2-2-1, alle anderen 6-5-3.
    g.start();
    const winner = g.order.find((s) => s !== loser);
    const throwsOf = Object.fromEntries(g.order.map((s) => [s, s === winner ? [1, 1, 1] : s === loser ? [2, 2, 1] : [6, 5, 3]]));
    g.rng = die(...g.order.flatMap((s) => throwsOf[s]));
    g.call(true);
    while (g.phase === 'roll') g.roll();
    return g.settle();
  };
  const g = new Schock({ begin: 0 });
  assert.equal(half(g, 0).match, null);
  g.nextHalf();
  assert.equal(half(g, 2).match, null);
  assert.ok(g.final);
  g.nextHalf();
  g.start();
  assert.deepEqual([...g.order].sort(), [0, 2]);
  g.phase = 'idle';
  assert.equal(half(g, 2).match, 2);
  const twice = new Schock({ begin: 0 });
  half(twice, 3);
  twice.nextHalf();
  assert.equal(half(twice, 3).match, 3);
});

// --- Regeltexte ---
test('04, 06, 08, 12 Die Hilfe erklärt die Sonderfälle', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /Zu zweit zahlt der Geber den Small Blind und handelt vor dem Flop zuerst\. Ab dem Flop beginnt der andere Spieler\./);
  assert.match(html, /zu deinen Gunsten aufgerundet/);
  assert.match(html, /Nach jedem besiegten Gegner außer dem letzten/);
  assert.match(html, /ohne dass (das|ihr) Finale (noch )?ausgespielt wird/);
});
