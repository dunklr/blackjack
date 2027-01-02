// Spielerprofil: Allein gespielte Runden zählen in jedem Spiel genau einmal, auch mit Menü und Neuladen dazwischen.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';

after(close);
const solo = (g, id) => g.page.evaluate((k) => window.__peek('siebzehn-und-vier-profil')?.solo[k] || [0, 0, 0, 0], id);

// Spielt irgendeinen erlaubten Zug, damit die Runden auch zu Ende gehen.
const play = (g) => g.page.evaluate(() => {
  const on = (e) => e && e.getClientRects().length && !e.disabled;
  const any = (list) => list[Math.floor(Math.random() * list.length)];
  if (on(document.getElementById('sheetPrimary'))) { document.getElementById('sheetPrimary').click(); return; }
  const picks = [...document.querySelectorAll('main .pick')].filter(on);
  if (picks.length) any(picks).click();
  const skip = /^(rClear|rUndo|rReady|sheetSecondary|pFold|showRanks|showStyles|showTable|kWatch)$/;
  const all = [...document.querySelectorAll('main .btn, main .field')].filter((b) => on(b) && !b.closest('#title') && !skip.test(b.id));
  const spin = document.getElementById('rSpin');
  if (on(spin) && Math.random() < 0.5) spin.click(); else if (all.length) any(all).click();
});

// own: was das Spiel selbst mitzählt, [gespielt, gewonnen]. null, wo es nichts zum Vergleichen gibt.
const GAMES = {
  blackjack: null, roulette: null, poker: null, knack: null, schock: null,
  arsch: (s) => [s.rounds, null], mau: (s) => [s.rounds, null], luegen: (s) => [s.rounds, s.wins],
};
for (const [id, own] of Object.entries(GAMES)) {
  test(`Allein gespielt: ${id}`, async () => {
    const g = await start();
    // Zählt am Regelwerk vorbei an der Anzeige mit: jede abgerechnete Runde und was sie dir gebracht hat.
    await g.page.evaluate(() => {
      window.ends = { n: 0, w: 0 };
      const count = (gain) => { window.ends.n++; if (gain > 0) window.ends.w++; };
      const { spin } = BJ.Roulette.prototype;
      BJ.Roulette.prototype.spin = function spied() { const r = spin.call(this); count(r.net); return r; };
      const { finish } = BJ.Poker.prototype;
      BJ.Poker.prototype.finish = function spied() { finish.call(this); count(this.result.net[0]); };
    });
    await g.open(id);
    for (let i = 0; i < 300; i++) {
      await g.run(i % 4 ? 250 : 1500);
      if (own && i % 70 === 69) { await g.reload(); await g.open(id); await g.run(500); }
      await play(g);
    }
    await g.run(8000);
    const [n, w] = await solo(g, id);
    assert.ok(w <= n);
    if (own) {
      const [rounds, wins] = own(await g.saved(id));
      assert.ok(rounds > 0);
      assert.equal(n, rounds);
      if (wins !== null) assert.equal(w, wins);
    } else if (id === 'roulette' || id === 'poker') {
      const seen = await g.page.evaluate(() => window.ends);
      assert.ok(n > 1);
      assert.deepEqual([n, w], [seen.n, seen.w]);
    }
    assert.deepEqual(g.errors, []);
    await g.done();
  });
}
