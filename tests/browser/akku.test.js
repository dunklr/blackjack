// Akku: Steht das Bild, zeichnet das Spiel nur im Takt der Flammen. Bewegt sich etwas, läuft es flüssig.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close, number } from './hilfe.js';
import { Broker } from '../vermittler.js';

after(close);
const phone = { width: 402, height: 812 };
const count = (g) => g.page.evaluate(() => {
  const { render } = BJ.Scene.prototype;
  window.__draws = 0;
  BJ.Scene.prototype.render = function counted(now) { window.__draws++; render.call(this, now); };
});
async function draws(g, ms) {
  const before = await g.page.evaluate(() => window.__draws);
  await g.run(ms);
  return await g.page.evaluate(() => window.__draws) - before;
}
const calmDown = async (g) => { await g.run(8000); const n = await draws(g, 2200); assert.ok(n >= 18 && n <= 24, `${n} Bilder in 2,2 Sekunden Stillstand`); };

test('Stillstand: höchstens zehn Bilder in der Sekunde, im Menü und in jedem Spiel', async () => {
  const g = await start({ size: phone });
  await count(g);
  await calmDown(g);
  for (const id of ['play', 'roulette', 'schock']) {
    await g.press(id);
    await calmDown(g);
    await g.press('menu');
    await g.until(() => g.page.evaluate(() => document.body.dataset.view === 'title'));
  }
  assert.deepEqual(g.errors, []);
  await g.done();
});

test('Bewegung läuft flüssig, der ausdrehende Kessel mit halb so vielen Bildern', async () => {
  const g = await start({ size: phone });
  await count(g);
  await g.press('roulette');
  await g.page.evaluate(() => document.querySelector('#board .field').click());
  await g.roll('rSpin', number(5));
  await g.run(600);
  const spin = await draws(g, 1000);
  assert.ok(spin >= 55, `${spin} Bilder beim Lauf der Kugel`);
  await g.until(async () => !(await g.off('rNext')));
  await g.run(1000);
  const late = await draws(g, 1000);
  assert.ok(late >= 25 && late <= 40, `${late} Bilder beim Ausdrehen`);
  assert.deepEqual(g.errors, []);
  await g.done();
});

test('Am Handy höchstens 30 Bilder in der Sekunde, die Kugel läuft gleich lang wie am PC', async () => {
  const times = [];
  for (const touch of [false, true]) {
    const g = await start({ size: phone, touch });
    await count(g);
    await g.press('roulette');
    await g.page.evaluate(() => document.querySelector('#board .field').click());
    await g.roll('rSpin', number(5));
    await g.run(600);
    const spin = await draws(g, 1000);
    if (touch) assert.ok(spin >= 28 && spin <= 32, `${spin} Bilder am Handy`);
    times.push(await g.until(async () => !(await g.off('rNext'))));
    assert.deepEqual(g.errors, []);
    await g.done();
  }
  assert.ok(Math.abs(times[0] - times[1]) <= 200, `Dauer PC und Handy: ${times} ms`);
});

test('Schließt der Spielleiter den Tisch, darf das Handy des Gastes wieder dunkel werden', async () => {
  const wires = new Broker();
  const both = [await start({ wires, size: phone }), await start({ wires, size: phone })];
  const [h, a] = both;
  const until = async (check) => {
    for (let i = 0; i < 400; i++) { if (await check()) return; await Promise.all(both.map((g) => g.run(100))); await new Promise((r) => setTimeout(r, 4)); }
    throw new Error(`Zustand nicht erreicht: ${check}`);
  };
  for (const g of both) {
    await g.page.evaluate(() => {
      window.__locks = 0;
      Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.__locks++; return { release: async () => { window.__locks--; } }; } } });
      document.getElementById('withFriends').click();
      document.getElementById('fName').value = 'Eva';
    });
  }
  const locks = (g) => g.page.evaluate(() => window.__locks);
  await h.press('fOpen');
  await until(async () => /Verbunden/.test(await h.text('fState')));
  const code = await h.text('fShow');
  await a.page.evaluate((c) => { document.getElementById('fCode').value = c; }, code);
  await a.press('fJoin');
  await until(async () => /Du sitzt/.test(await a.text('fState')));
  assert.equal(await locks(a), 1);
  await h.press('fLeave');
  await until(async () => a.page.evaluate(() => !document.getElementById('fStart').hidden));
  assert.equal(await locks(a), 0);
  assert.equal(await locks(h), 0);
  for (const g of both) { assert.deepEqual(g.errors, []); await g.done(); }
});
