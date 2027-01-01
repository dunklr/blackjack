// Im Querformat liegen die Karten in der Tischmitte frei: weder die Karten der Gegner noch deine verdecken sie.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';

after(close);
const games = { poker: 'p', arsch: 'a', mau: 'm', luegen: 'l', knack: 'k' };
// exact: Alle drei Reihen passen ganz untereinander. Sonst darf die Mitte auf dem unteren Rand der Gegnerkarten liegen.
const sizes = {
  iPhone: { size: { width: 874, height: 402 }, scale: 3, touch: true, exact: true },
  'flaches Handy': { size: { width: 812, height: 375 }, scale: 3, touch: true },
  'kleines Handy': { size: { width: 667, height: 375 }, scale: 2, touch: true, exact: true },
  PC: { exact: true },
  'Full HD': { size: { width: 1920, height: 1080 } },
  'fast quadratisch': { size: { width: 1024, height: 768 }, exact: true },
};
const look = (g) => g.page.evaluate(() => {
  const { CARD_W, CARD_H } = BJ;
  const { L } = window.__scene;
  const all = window.__scene.cards.map((c, order) => ({ x: c.x, y: c.y, order, who: Math.abs(c.y - L.dealerY) < 1 ? 'rival' : c.y >= L.playerY - 14 ? 'own' : 'middle' }));
  const middle = all.filter((c) => c.who === 'middle');
  const found = [];
  for (const m of middle) for (const c of all) {
    if (c.who === 'middle' || Math.abs(c.x - m.x) >= CARD_W || Math.abs(c.y - m.y) >= CARD_H) continue;
    const deep = CARD_H - Math.abs(c.y - m.y);
    if (c.who === 'rival') found.push({ who: 'rival', deep, above: c.order > m.order });
    else found.push({ who: 'own', deep });
  }
  return { middle: middle.length, found, out: Math.max(...all.map((c) => c.y + CARD_H)) - L.H };
});

for (const [format, { exact, ...options }] of Object.entries(sizes)) {
  test(`Tischmitte liegt frei (${format})`, async () => {
    for (const [game, k] of Object.entries(games)) {
      const g = await start({ ...options, saves: { arsch: { places: [1, 2, 3, 0, 4], rounds: 2, streak: 1, best: 3 } } });
      await g.page.evaluate(() => {
        const { drawCard } = BJ.Scene.prototype;
        BJ.Scene.prototype.drawCard = function seen(c) { window.__scene = this; return drawCard.call(this, c); };
      });
      await g.open(game);
      let seen = 0;
      for (let turn = 0; turn < 4; turn++) {
        await g.until(async () => (await g.shown(`${k}Turn`)) || (await g.shown(`${k}After`)));
        await g.run(600);
        const { middle, found, out } = await look(g);
        seen += middle;
        for (const f of found) {
          if (f.who === 'own') assert.ok(f.deep <= 16, `${game}: deine Karten verdecken ${f.deep} Punkte der Mitte`);
          else assert.ok(!f.above && f.deep <= (exact ? 0 : 14), `${game}: Gegnerkarten über der Mitte ${JSON.stringify(f)}`);
        }
        assert.ok(out <= 26, `${game}: Zahl und Farbe deiner Karten bleiben im Bild`);
        if (await g.shown(`${k}After`)) break;
        await g.page.evaluate((id) => {
          const free = (e) => e.getBoundingClientRect().width > 0 && !e.disabled;
          const card = [...document.querySelectorAll('.pick')].find(free);
          if (card) card.click();
          const buttons = [...document.querySelectorAll('footer .btn')].filter(free);
          const call = document.getElementById('pCall');
          const b = id === 'poker' ? call : buttons.find((e) => e.classList.contains('gold')) || buttons[0];
          if (b) b.click();
        }, game);
        await g.run(300);
      }
      assert.ok(seen > 0, `${game}: in der Mitte lag nie eine Karte`);
      assert.deepEqual(g.errors, []);
      await g.done();
    }
  });
}
