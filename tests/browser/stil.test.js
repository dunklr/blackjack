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
      if (button === 'showStyles') { await g.open('blackjack'); await g.run(3000); }
      const before = await now(g);
      await g.page.click(`#${button}`);
      assert.ok(await open(g));
      assert.equal(await now(g), before, 'Öffnen allein wechselt nichts');
      const fits = await g.page.evaluate(() => {
        const box = document.getElementById('styles');
        const r = box.getBoundingClientRect();
        return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && box.scrollHeight <= box.clientHeight ? 'passt' : JSON.stringify([r, innerWidth, innerHeight, box.scrollHeight, box.clientHeight]);
      });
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
  await g.open('blackjack');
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

test('„Ton“ hat in jedem Stil dieselbe Farbe wie die Knöpfe daneben', async () => {
  for (const size of [SIZES.quer, SIZES.hoch]) {
    const g = await start({ size });
    for (const where of ['Hauptmenü', 'Tisch']) {
      if (where === 'Tisch') { await g.open('blackjack'); await g.run(3000); }
      for (const id of ['mittelalter', 'casino', 'raumstation', 'piraten']) {
        await g.page.click(where === 'Tisch' ? '#showStyles' : '#titleStyle');
        await pick(g, id);
        await g.page.mouse.move(size.width / 2, 5);
        const [ton, other] = await g.page.evaluate((box) => [`${box} .mute`, `${box} .small:not(.mute)`].map((s) => getComputedStyle(document.querySelector(s)).color), where === 'Tisch' ? 'nav' : '#title');
        assert.equal(ton, other, `${where}, ${id}, ${size.width}px`);
      }
    }
    await g.done();
  }
});
