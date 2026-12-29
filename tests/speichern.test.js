// Laufende Runden: speichern, lesen und genauso zu Ende spielen wie ohne Unterbrechung.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/engine.js';
import '../js/poker.js';
import '../js/schock.js';

const { Duel, RIVALS, Poker, decide, TEMPERS, Schock, decideSchock, SCHOCK_TEMPERS } = globalThis.BJ;
const seeded = (seed) => { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; }; };
const trip = (saved) => JSON.parse(JSON.stringify(saved));

test('Blackjack: jede Lage übersteht Schließen und Öffnen', () => {
  const seen = new Set();
  for (let n = 0; n < 3000; n++) {
    const rng = seeded(n);
    const rival = n % 4;
    const duel = new Duel(rival, rng, 100, { player: 1 + (n % 5), rival: 1 + (n % RIVALS[rival].hearts) });
    duel.deal(n % 3 ? 10 : 50);
    for (;;) {
      seen.add(duel.pack().phase);
      const twin = Duel.revive(rival, trip(duel.pack()), rng);
      assert.ok(twin);
      const end = (d) => { while (d.phase === 'dealer') d.dealerStep(); };
      if (duel.phase !== 'player') {
        end(duel); end(twin);
        for (const key of ['gold', 'playerHearts', 'goldenHearts', 'rivalHearts', 'payout', 'result', 'dealer', 'hands', 'over']) assert.deepEqual(twin[key], duel[key]);
        break;
      }
      assert.deepEqual(twin.pack(), duel.pack());
      const r = rng();
      if (duel.canSplit && r < 0.7) duel.splitPair(); else if (duel.canDouble && r < 0.3) duel.double(); else if (r < 0.6) duel.hit(); else duel.stand();
    }
  }
  assert.deepEqual([...seen].sort(), ['dealer', 'player', 'settle']);
});

test('Poker: jede Lage übersteht Schließen und Öffnen', () => {
  const seen = new Set();
  for (let n = 0; n < 150; n++) {
    const rng = seeded(n);
    const stacks = n % 3 ? [100, 100, 100, 100, 100] : [90, 0, 160, 7, 243];
    const table = new Poker({ stacks, hands: (n % 5) * 6 }, rng);
    table.start();
    for (let i = 0; ; i++) {
      seen.add(table.pack().phase);
      const twin = Poker.revive(trip(table.pack()), 500, rng);
      assert.ok(twin, JSON.stringify(table.pack()));
      if (table.phase === 'done') {
        assert.deepEqual(twin.players, table.players);
        assert.deepEqual(twin.result, table.result);
        assert.equal(twin.finalPot, table.finalPot);
        break;
      }
      assert.deepEqual(twin.pack(), table.pack());
      assert.equal(Poker.revive(trip(table.pack()), 499), null);
      if (table.phase === 'deal') { table.deal(); continue; }
      assert.deepEqual(twin.view(table.turn), table.view(table.turn));
      const m = decide(table.view(table.turn), TEMPERS[n % 4], rng);
      table.act(m.move, m.to);
    }
  }
  assert.deepEqual([...seen].sort(), ['bet', 'deal', 'showdown']);
});

test('Schocken: jede Lage übersteht Schließen und Öffnen', () => {
  const seen = new Set();
  for (let n = 0; n < 60; n++) {
    const rng = seeded(n);
    const match = new Schock({}, rng);
    for (let guard = 0; guard < 200; guard++) {
      if (!match.field.includes(0)) break;
      match.start();
      const check = () => {
        seen.add(match.phase);
        const twin = new Schock({ lids: match.lids, pile: match.pile, lost: match.lost, begin: 0 }, rng);
        assert.ok(twin.revive(trip(match.pack())), JSON.stringify(match.pack()));
        assert.deepEqual(twin.pack(), match.pack());
        if (match.phase === 'show') { twin.settle(); return twin; }
        assert.deepEqual(twin.options, match.options);
        assert.deepEqual(twin.view(match.turn), match.view(match.turn));
        return twin;
      };
      check();
      match.call(rng() < 0.2);
      while (match.phase === 'roll') {
        check();
        const m = match.players[match.turn].used ? decideSchock(match.view(match.turn), SCHOCK_TEMPERS[n % 4]) : { move: 'roll' };
        if (m.move === 'stay') match.stay(); else match.roll(m.hold, m.six);
      }
      const twin = check();
      const r = match.settle();
      assert.deepEqual(twin.result, r);
      if (r.match !== null) break;
      if (r.loser !== null) match.nextHalf();
    }
  }
  assert.deepEqual([...seen].sort(), ['call', 'roll', 'show']);
});

test('Kaputte Runden werden verworfen statt gespielt', () => {
  const duel = new Duel(0, seeded(4), 100);
  duel.deal(10);
  const table = new Poker({}, seeded(4));
  table.start();
  const match = new Schock({}, seeded(4));
  match.start();
  const odd = [null, -1, 1.5, 'x', [], {}, [null], ['herzA', 'herzA'], 99];
  const spoil = (make, pack) => {
    for (const key of Object.keys(pack)) for (const value of odd) {
      const saved = { ...trip(pack), [key]: value };
      assert.doesNotThrow(() => make(saved), key);
    }
    for (const value of [null, 5, 'x', [], {}]) assert.ok(!make(value));
  };
  spoil((s) => Duel.revive(0, s), duel.pack());
  spoil((s) => Poker.revive(s, 500), table.pack());
  spoil((s) => new Schock({ begin: 0 }).revive(s), match.pack());
  assert.equal(Duel.revive(0, { ...trip(duel.pack()), dealer: ['herzA', 'herzA'] }), null);
});
