// Gemeinsamer Tisch mit zwei bis fünf Plätzen: Alle Spiele laufen auch mit Lücken, und die Besetzung darf zwischen den Runden wechseln.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';
import '../js/arsch.js';
import '../js/luegen.js';
import '../js/maumau.js';
import '../js/knack.js';
import '../js/schock.js';
import '../js/poker.js';
import '../js/jack.js';

const { Arsch, ARSCH_TEMPERS, decideArsch, chooseLay, Luegen, LUEGEN_TEMPERS, decideLuegen, Mau, MAU_TEMPERS, decideMau, Knack, KNACK_RULES, KNACK_TEMPERS, decideKnack, Schock, SCHOCK_LIDS, SCHOCK_TEMPERS, playSchock, Poker, TEMPERS, decide } = globalThis.BJ;
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const trip = (x) => JSON.parse(JSON.stringify(x));
const ALL = [0, 1, 2, 3, 4];
// Alle Besetzungen mit dem Spielleiter und mindestens einem weiteren
const LINEUPS = Array.from({ length: 16 }, (_, n) => [0, ...[1, 2, 3, 4].filter((s) => n & (1 << (s - 1)))]).filter((l) => l.length > 1);
const pick = (rng) => LINEUPS[Math.floor(rng() * LINEUPS.length)];
const only = (seats, list) => assert.ok(list.every((h, s) => seats.includes(s) || !h.length), 'leerer Platz hat Karten');

function playArsch(t, rng) {
  t.start();
  only(t.seats, t.hands);
  for (let i = 0; t.phase !== 'done'; i++) {
    assert.ok(i < 400, 'Runde endet nicht');
    assert.ok(t.seats.includes(t.turn));
    const twin = new Arsch(t.places, rng, undefined, t.seats);
    assert.ok(twin.revive(trip(t.pack())), JSON.stringify(t.pack()));
    assert.deepEqual(twin.view(t.turn), t.view(t.turn));
    if (t.phase === 'swap') { if (!t.took) t.take(rng() < 0.7); else t.lay(chooseLay(t.view(t.turn), t.spare)); } else {
      const m = decideArsch(t.view(t.turn), ARSCH_TEMPERS[i % 4], rng);
      if (m) t.play(m); else t.pass();
    }
    assert.equal(new Set([...t.hands.flat(), ...t.rest, ...t.gone, ...t.pile.flatMap((p) => p.cards)]).size, 32);
  }
  assert.deepEqual([...t.result].sort(), t.seats);
}

test('Arschloch: Karten, Titel und Tausch je nach Zahl der Spieler', () => {
  for (const [seats, each, rest, ranks, swaps] of [[[0, 3], 10, 12, [0, 4], [2, 2]], [[0, 2, 4], 10, 2, [0, 2, 4], [2, 2]], [[0, 1, 2, 4], 8, 0, [0, 1, 3, 4], [2, 2, 1, 1]], [ALL, 6, 2, ALL, [2, 2, 1, 1]]]) {
    const rng = seeded(4);
    const t = new Arsch(null, rng, undefined, seats);
    playArsch(t, rng);
    assert.deepEqual(seats.map((_, i) => t.rank(i)), ranks);
    const old = t.result;
    t.sit([...seats]);
    t.start();
    assert.deepEqual(seats.map((s) => t.hands[s].length), seats.map(() => each));
    assert.equal(t.rest.length, rest);
    assert.deepEqual(t.gave.map((g) => g.cards.length), swaps);
    assert.deepEqual([t.gave[0].from, t.gave[0].to], [old.at(-1), old[0]], 'Arschloch gibt dem König');
    // Nur bei ungerader Zahl gibt es einen Mittelmann, der die übrigen Karten nehmen darf.
    assert.deepEqual([t.phase, t.turn], seats.length % 2 ? ['swap', old[(seats.length - 1) / 2]] : ['play', old.at(-1)]);
  }
});

test('Arschloch: Wechselt die Besetzung, entfällt der Tausch, sonst bleibt er', () => {
  for (let n = 0; n < 150; n++) {
    const rng = seeded(n);
    const t = new Arsch(null, rng, undefined, pick(rng));
    for (let round = 0; round < 5; round++) {
      const before = t.seats;
      t.sit(rng() < 0.5 ? before : pick(rng));
      const same = String(before) === String(t.seats);
      playArsch(t, rng);
      assert.equal(t.gave.length > 0, same && round > 0);
    }
  }
});

test('Lügen: jede Besetzung, alle 52 Karten, die Runde endet', () => {
  for (const seats of LINEUPS) for (let n = 0; n < 12; n++) {
    const rng = seeded(n * 31 + seats.length);
    const t = new Luegen(seats[n % seats.length], rng, undefined, seats);
    t.start();
    only(seats, t.hands);
    assert.equal(t.hands.flat().length, 52);
    for (let i = 0; t.phase === 'play'; i++) {
      assert.ok(i < 3000, `endet nicht: ${seats}`);
      assert.ok(seats.includes(t.turn));
      const view = t.view(t.turn);
      assert.equal(view.others.length, seats.length - 1);
      if (i % 7 === 0) { const twin = new Luegen(0, rng, undefined, seats); assert.ok(twin.revive(trip(t.pack()))); assert.deepEqual(twin.pack(), t.pack()); }
      const m = decideLuegen(view, LUEGEN_TEMPERS[i % 4], rng);
      if (m.kind === 'shed') t.shed(m.rank); else if (m.kind === 'doubt') t.doubt(); else if (m.kind === 'accept') t.accept(); else t.play(m.cards, m.rank);
    }
    assert.ok(seats.includes(t.winner ?? t.loser)); // leer gespielt oder vier Asse auf der Hand
  }
});

test('Mau Mau: wechselnde Besetzung, am Ende hat jeder seinen Platz', () => {
  const rng = seeded(9);
  const t = new Mau(-1, rng);
  for (let round = 0; round < 400; round++) {
    t.seats = pick(rng);
    t.start();
    only(t.seats, t.hands);
    for (let i = 0; t.phase === 'play'; i++) {
      assert.ok(i < 3000);
      if (i % 9 === 0) { const twin = new Mau(-1, rng, undefined, t.seats); assert.ok(twin.revive(trip(t.pack())), JSON.stringify(t.pack())); }
      if (t.owed >= 0) { t.forget(); continue; }
      assert.ok(t.seats.includes(t.turn));
      const m = decideMau(t.view(t.turn), MAU_TEMPERS[i % 4], rng);
      if (m) t.play(m.card, m.how, rng() < 0.7); else if (t.drew) t.pass(); else t.draw();
    }
    assert.deepEqual([...t.out, t.result.last].sort(), t.seats);
  }
});

test('Knack: Wer dazukommt, hat so viele Leben wie der Schlechteste, mindestens eins. Wer geht, zählt nicht mehr', () => {
  const t = new Knack({ seats: [0, 1, 2], lives: [3, 2, 0, -1, -1] });
  t.sit([0, 1, 2, 3]);
  assert.deepEqual(t.lives, [3, 2, 0, 1, -1]);
  t.sit([0, 1, 3]);
  assert.deepEqual(t.lives, [3, 2, -1, 1, -1]);
  t.lives = [3, 2, -1, 2, -1];
  t.sit([0, 1, 3, 4]);
  assert.deepEqual(t.lives, [3, 2, -1, 2, 2]);
  assert.equal(t.canReturn(2), false);
  for (let n = 0; n < 150; n++) {
    const rng = seeded(n);
    let g = new Knack({ seats: pick(rng) }, rng);
    for (let round = 0; g.winner < 0; round++) {
      assert.ok(round < 200);
      if (rng() < 0.2) { g.sit(pick(rng)); if (g.active.length < 2) g = new Knack({ seats: g.seats }, rng); }
      g.start();
      only(g.seats, g.hands);
      while (g.phase !== 'done') {
        const twin = new Knack({ lives: g.lives, dealer: g.dealer, fallen: g.fallen, returns: g.returns, seats: g.seats }, rng);
        assert.ok(twin.revive(trip(g.pack())));
        g.act(decideKnack(g.view(g.turn), KNACK_TEMPERS[g.turns % 4], rng));
      }
      assert.ok(g.lives.every((l, s) => l <= KNACK_RULES.lives && (g.seats.includes(s) || l === -1)));
    }
    const places = g.seats.map((s) => g.place(s));
    assert.ok(places.every((p) => p >= 1 && p <= g.seats.length), `${places}`);
    assert.equal(places.filter((p) => p === 1).length, 1);
    assert.deepEqual(ALL.filter((s) => !g.seats.includes(s)).map((s) => g.place(s)), ALL.filter((s) => !g.seats.includes(s)).map(() => 0));
  }
});

test('Schocken: Wer Deckel hat oder im Finale steht, wird noch gebraucht, alle anderen dürfen gehen', () => {
  for (let n = 0; n < 200; n++) {
    const rng = seeded(n);
    let g = new Schock({ seats: pick(rng) }, rng);
    for (let round = 0; ; round++) {
      assert.ok(round < 400);
      if (round && rng() < 0.3) g.seats = [...new Set([...pick(rng), ...g.bound])].sort();
      g.start();
      assert.ok(g.order.length > 1 && g.order.every((s) => g.seats.includes(s)));
      g.call(rng() < 0.1);
      while (g.phase === 'roll') {
        const twin = new Schock({ lids: g.lids, pile: g.pile, lost: g.lost, begin: g.begin, seats: g.seats }, rng);
        assert.ok(twin.revive(trip(g.pack()), true), JSON.stringify(g.pack()));
        const m = g.players[g.turn].used ? playSchock(g.view(g.turn), SCHOCK_TEMPERS[round % 4], rng) : { move: 'roll', hold: [] };
        if (m.move === 'stay') g.stay(); else g.roll(m.hold, m.six);
      }
      const r = g.settle();
      assert.equal(g.pile + g.lids.reduce((a, b) => a + b), SCHOCK_LIDS);
      if (r.match !== null) break;
      if (r.loser !== null) g.nextHalf();
    }
  }
});

test('Poker: Wer dazukommt, bringt 100 mit, wer geht, nimmt seins mit. Sonst bleibt das Gold am Tisch', () => {
  for (let n = 0; n < 25; n++) {
    const rng = seeded(n);
    let seats = pick(rng);
    let t = new Poker({}, rng);
    t.sit(seats, seats);
    for (let round = 0; round < 15; round++) {
      if (rng() < 0.4) { const next = pick(rng); t.sit(next, next.filter((s) => !seats.includes(s))); seats = next; }
      if (t.players.filter((p) => p.stack).length < 2) { t = new Poker({}, rng); t.sit(seats, seats); }
      const gold = t.players.reduce((a, p) => a + p.stack, 0);
      t.start();
      only(seats, t.players.map((p) => p.cards));
      while (t.phase !== 'done') {
        assert.ok(Poker.revive(trip(t.pack()), gold), JSON.stringify(t.pack()));
        if (t.phase === 'deal') t.deal(); else { const m = decide(t.view(t.turn), TEMPERS[round % 4], rng); t.act(m.move, m.to); }
      }
      assert.equal(t.players.reduce((a, p) => a + p.stack, 0), gold);
    }
  }
});
