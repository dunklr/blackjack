// Stilmenü: öffnen, wählen, danebentippen, auf jedem Format ganz im Bild.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';

after(close);
const SIZES = { quer: { width: 1280, height: 800 }, hoch: { width: 390, height: 780 }, 'kleines Handy': { width: 320, height: 568 }, 'Handy quer': { width: 667, height: 375 } };
const open = (g) => g.page.evaluate(() => document.getElementById('styles').open);
const now = (g) => g.page.evaluate(() => document.body.dataset.style);
const pick = (g, id) => g.page.click(`#styles [data-id=${id}]`);

for (const [format, size] of Object.entries(SIZES)) {
  test(`Stilmenü im Hauptmenü und am Tisch (${format})`, async () => {
    const g = await start({ size, touch: size.width < 1000 });
    for (const button of ['titleStyle', 'showStyles']) {
      if (button === 'showStyles') { await g.press('play'); await g.run(3000); }
      const before = await now(g);
      await g.page.click(`#${button}`);
      assert.ok(await open(g));
      assert.equal(await now(g), before, 'Öffnen allein wechselt nichts');
      // Auch mit vier Stilen muss alles ins Bild passen.
      const fill = (names) => g.page.evaluate((list) => {
        const box = document.getElementById('styles');
        box.querySelectorAll('.probe').forEach((b) => b.remove());
        for (const t of list) { const b = box.firstChild.cloneNode(); b.textContent = t; b.classList.add('probe'); box.append(b); }
      }, names);
      await fill(['Piratenschiff', 'Raumstation']);
      await g.page.click('#styles', { position: { x: 1, y: 1 } }); // Rand schließt, danach neu am Platz
      await g.page.click(`#${button}`);
      const fits = await g.page.evaluate(() => {
        const box = document.getElementById('styles');
        const r = box.getBoundingClientRect();
        return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && box.scrollHeight <= box.clientHeight ? 'passt' : JSON.stringify([r, innerWidth, innerHeight, box.scrollHeight, box.clientHeight]);
      });
      await fill([]);
      assert.equal(fits, 'passt');
      await g.page.mouse.click(size.width - 5, 5); // daneben
      assert.ok(!(await open(g)));
      assert.equal(await now(g), before);
      await g.page.click(`#${button}`);
      const other = before === 'casino' ? 'mittelalter' : 'casino';
      await pick(g, other);
      assert.ok(!(await open(g)));
      assert.equal(await now(g), other);
      assert.equal((await g.saved('blackjack')).style, other);
      assert.deepEqual(await g.page.evaluate(() => [...document.querySelectorAll('#styles [aria-pressed=true]')].map((b) => b.dataset.id)), [other]);
    }
    assert.deepEqual(g.errors, []);
    await g.done();
  });
}

test('Stilmenü mit der Tastatur: Escape schließt, Spieltasten ziehen nicht', async () => {
  const g = await start();
  await g.press('play');
  await g.until(() => g.shown('bets'));
  await g.page.click('#showStyles');
  await g.page.keyboard.press('1');
  assert.ok(await g.shown('bets'), 'Es darf kein Einsatz gesetzt sein');
  await g.page.keyboard.press('Escape');
  assert.ok(!(await open(g)));
  assert.equal(await g.page.evaluate(() => document.activeElement.id), 'showStyles');
  assert.deepEqual(g.errors, []);
  await g.done();
});
