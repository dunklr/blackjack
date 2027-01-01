// Akku: Steht das Bild, zeichnet das Spiel nur im Takt der Flammen. Bewegt sich etwas, läuft es flüssig.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close, number, computers } from './hilfe.js';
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
  for (const id of ['blackjack', 'roulette', 'schock']) {
    await g.open(id);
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
  await g.open('roulette');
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
    await g.open('roulette');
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

test('Drehen, während die anderen am Zug sind: Danach schläft die Schleife wieder', async () => {
  const wires = new Broker();
  const h = await start({ size: phone, wires });
  await h.press('withFriends');
  await h.page.evaluate(() => { document.getElementById('fName').value = 'Max'; document.getElementById('fOpen').click(); });
  await h.until(async () => { await new Promise((r) => setTimeout(r, 4)); return /Verbunden/.test(await h.text('fState')); });
  await computers(h);
  const a = await start({ size: phone, wires, hash: `#tisch=${await h.text('fShow')}` });
  const run = async (ms) => { for (let t = 0; t < ms; t += 100) { await Promise.all([h.run(100), a.run(100)]); await new Promise((r) => setTimeout(r, 4)); } };
  await a.page.evaluate(() => { document.getElementById('fName').value = 'Eva'; document.getElementById('fJoin').click(); });
  await run(3000);
  await h.press('fGo');
  // Arschloch: Max spielt, bis Eva dran ist. Eva überlegt.
  for (let i = 0; i < 60 && !(await a.shown('aTurn')); i++) {
    await h.page.evaluate(() => {
      if (!document.getElementById('aTurn').getBoundingClientRect().width) return;
      [...document.querySelectorAll('.pick')].find((b) => !b.disabled)?.click();
      const play = document.getElementById('aPlay');
      (play.disabled ? document.getElementById('aPass') : play).click();
    });
    await run(500);
  }
  assert.ok(await a.shown('aTurn'));
  await run(1000);
  await h.page.evaluate(() => { const raf = window.requestAnimationFrame; window.__wakes = 0; window.requestAnimationFrame = (f) => { window.__wakes++; return raf.call(window, f); }; });
  await h.page.setViewportSize({ width: 812, height: 402 });
  await run(2500);
  const before = await h.page.evaluate(() => window.__wakes);
  await run(3000);
  const n = await h.page.evaluate(() => window.__wakes) - before;
  assert.ok(n < 60, `${n} Mal aufgewacht in 3 Sekunden Stillstand`);
  assert.deepEqual([h.errors, a.errors], [[], []]);
  await h.done();
  await a.done();
});

test('Der Roulettekessel kommt nach dem Wurf zur Ruhe, die Kugel bleibt in ihrem Fach', async () => {
  const g = await start({ size: phone });
  await count(g);
  await g.page.evaluate(() => { const { render } = BJ.Scene.prototype; BJ.Scene.prototype.render = function spy(now) { if (this.wheel) window.__wheel = this.wheel; render.call(this, now); }; });
  const wheel = () => g.page.evaluate(() => ({ rot: window.__wheel.rot, off: window.__wheel.ball.a - window.__wheel.rot - BJ.slotAngle(5) }));
  await g.open('roulette');
  await g.page.evaluate(() => document.querySelector('#board .field').click());
  await g.roll('rSpin', number(5));
  await g.until(async () => !(await g.off('rNext')));
  const first = await wheel();
  await calmDown(g);
  const rest = await wheel();
  await g.run(2000);
  assert.equal((await wheel()).rot, rest.rot);
  assert.ok(rest.rot > first.rot, 'dreht erst noch aus');
  assert.ok(Math.abs(rest.off) < 1e-9 && Math.abs(first.off) < 1e-9);
  assert.deepEqual(g.errors, []);
  await g.done();
});
