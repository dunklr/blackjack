// Startbild: Spiel auswählen, dann starten.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';

after(close);
const SIZES = { quer: { width: 1280, height: 800 }, quadratisch: { width: 900, height: 800 }, hoch: { width: 390, height: 780 }, 'kleines Handy': { width: 320, height: 568 }, 'Handy quer': { width: 667, height: 375 } };
const view = (g) => g.page.evaluate(() => document.body.dataset.view);
const isOpen = (g) => g.page.evaluate(() => document.getElementById('games').open);

for (const [format, size] of Object.entries(SIZES)) {
  test(`Spielauswahl: auswählen startet nicht, erst „Spielen“ (${format})`, async () => {
    const g = await start({ size, touch: size.width < 800, saves: { roulette: { gold: 120, best: 150 } } });
    assert.equal(await g.text('gameName'), 'Blackjack');
    for (const [id, label, page] of [['roulette', 'Roulette', 'roulette'], ['poker', 'Poker', 'poker'], ['schock', 'Schock', 'schock'], ['arsch', 'Arschloch', 'arsch'], ['mau', 'Mau Mau', 'mau'], ['luegen', 'Lügen', 'luegen'], ['knack', 'Knack', 'knack'], ['blackjack', 'Blackjack', 'game']]) {
      await g.page.click('#pickGame');
      assert.ok(await isOpen(g));
      const out = await g.page.evaluate(() => {
        const box = document.getElementById('games');
        return [box, ...document.querySelectorAll('#title button')].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight);
        }).map((e) => e.id).concat(box.scrollHeight > box.clientHeight ? 'zu hoch' : []);
      });
      assert.deepEqual(out, []);
      await g.page.click(`#games [data-id=${id}]`);
      assert.ok(!(await isOpen(g)));
      assert.equal(await view(g), 'title');
      assert.equal(await g.text('gameName'), label);
      assert.equal(await g.text('play'), id === 'roulette' ? 'Weiterspielen' : 'Spielen');
      assert.equal(await g.shown('restart'), id === 'roulette');
      await g.page.click('#play');
      assert.equal(await view(g), page);
      await g.press('menu');
      await g.until(() => g.shown('title'));
      assert.equal(await g.text('gameName'), label);
    }
    assert.deepEqual(g.errors, []);
    await g.done();
  });
}

test('Die Auswahl bleibt nach dem Neuladen und nach „Neu“, danebentippen ändert nichts', async () => {
  const g = await start({ saves: { blackjack: { rival: 1, rounds: 4, gold: 180, best: 300 }, roulette: { gold: 120, best: 150 } } });
  assert.equal(await g.text('best'), 'Rekord: 300');
  await g.page.click('#pickGame');
  await g.page.mouse.click(5, 5);
  assert.ok(!(await isOpen(g)));
  assert.equal(await g.text('gameName'), 'Blackjack');
  await g.page.click('#pickGame');
  await g.page.click('#games [data-id=roulette]');
  assert.equal(await g.text('best'), 'Rekord: 150');
  await g.reload();
  assert.equal(await g.text('gameName'), 'Roulette');
  await g.page.click('#restart');
  assert.equal(await g.text('rGold'), '100');
  assert.equal((await g.saved('blackjack')).gold, 180, 'Die anderen Spiele bleiben');
  await g.press('menu');
  await g.until(() => g.shown('title'));
  await g.open('blackjack', true);
  const s = await g.saved('blackjack');
  assert.deepEqual([s.gold, s.rival, s.best, s.pick], [100, 0, 300, 'blackjack']);
  assert.deepEqual(g.errors, []);
  await g.done();
});

test('Ein unbekanntes gemerktes Spiel fällt auf Blackjack zurück', async () => {
  const g = await start({ saves: { blackjack: { pick: 'halma' } } });
  assert.equal(await g.text('gameName'), 'Blackjack');
  assert.deepEqual(g.errors, []);
  await g.done();
});

for (const [format, size] of Object.entries({ ...SIZES, 'iPhone quer': { width: 844, height: 390 } })) {
  test(`Auch acht Spiele passen ganz ins Bild (${format})`, async () => {
    const g = await start({ size, touch: size.width < 850 });
    await g.page.evaluate(() => { const box = document.getElementById('games'); while (box.children.length < 8) box.append(box.lastElementChild.cloneNode(true)); });
    await g.page.click('#pickGame');
    const [r, more, W, H] = await g.page.evaluate(() => { const box = document.getElementById('games'); return [box.getBoundingClientRect().toJSON(), box.scrollHeight - box.clientHeight + box.scrollWidth - box.clientWidth, innerWidth, innerHeight]; });
    assert.ok(r.left >= 0 && r.top >= 0 && r.right <= W && r.bottom <= H && more <= 0, JSON.stringify([r, more, W, H]));
    assert.deepEqual(g.errors, []);
    await g.done();
  });
}
