// Arschloch im echten Browser: Tausch auf jedem Platz, Ass, Menü, Neuladen, Drehen.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';

after(close);
const clean = (g) => { assert.deepEqual(g.errors, []); assert.deepEqual(g.outside, []); };
const ready = (g) => g.until(async () => (await g.shown('aTurn')) || (await g.shown('aAfter')));
const free = (g) => g.page.evaluate(() => [...document.querySelectorAll('.pick')].map((b) => !b.disabled));
const tap = (g, i) => g.page.evaluate((n) => document.querySelectorAll('.pick')[n].click(), i);
const count = async (g) => (await free(g)).length;
const save = (places, more) => ({ arsch: { places, rounds: 2, streak: 1, best: 3, ...more } });
const total = ({ hands, rest, gone, pile }) => hands.flat().length + rest.length + gone.length + pile.flatMap((p) => p.cards).length;
// Spielt die Runde zu Ende: legt die niedrigste passende Karte, sonst passt du.
async function playOut(g, each = async () => {}) {
  for (let i = 0; i < 60; i++) {
    await ready(g);
    if (await g.shown('aAfter')) return;
    await each(i);
    await ready(g);
    if (await g.shown('aAfter')) return;
    const at = (await free(g)).indexOf(true);
    if (at >= 0) await tap(g, at);
    await g.press(at >= 0 && !(await g.off('aPlay')) ? 'aPlay' : 'aPass');
  }
  throw new Error('Runde endet nicht');
}
async function endsWell(g) {
  const s = await g.saved('arsch');
  assert.equal(s.round, null);
  assert.deepEqual([...s.places].sort(), [0, 1, 2, 3, 4]);
  assert.equal(s.streak, s.places.indexOf(0) > 2 ? 0 : 2);
  assert.equal(await g.shown('sheet'), false);
}

for (const [role, places, cards, need] of [['König', [0, 1, 2, 3, 4], 8, 2], ['Vizekönig', [1, 0, 2, 3, 4], 7, 1], ['Vize-Arschloch', [1, 2, 3, 0, 4], 6, 0], ['Arschloch', [1, 2, 3, 4, 0], 6, 0]]) {
  test(`Tausch als ${role}, dann die ganze Runde`, async () => {
    const g = await start({ saves: save(places) });
    await g.press('arsch');
    await ready(g);
    assert.equal(await g.text('aRole'), role);
    assert.equal(await count(g), cards);
    if (need) {
      assert.ok(await g.off('aPlay'));
      for (let i = 0; i < need; i++) await tap(g, i);
      await g.press('aPlay');
      await g.press('aPlay'); // doppelt gedrückt zählt einmal
      await ready(g);
      const { round } = await g.saved('arsch');
      assert.equal(total(round), 32);
    }
    if (places[4] === 0) assert.equal(await g.off('aPass'), true, 'das Arschloch spielt aus');
    await playOut(g);
    await endsWell(g);
    clean(g);
    await g.done();
  });
}

for (const way of ['aTake', 'aLeave']) {
  test(`Mittelmann: ${way === 'aTake' ? 'nimmt zwei auf und legt zwei ab, auch nach dem Neuladen' : 'lässt die zwei liegen'}`, async () => {
    const g = await start({ saves: save([1, 2, 0, 3, 4]), size: { width: 402, height: 812 } });
    await g.press('arsch');
    await ready(g);
    assert.deepEqual([await count(g), await g.shown('aTake'), await g.shown('aPlay')], [6, true, false]);
    const { round: { rest } } = await g.saved('arsch');
    await g.press(way);
    if (way === 'aTake') {
      await ready(g);
      assert.equal(await count(g), 8);
      await g.reload();
      await g.press('arsch');
      await ready(g);
      assert.equal(await count(g), 8);
      assert.ok(await g.off('aPlay'));
      await tap(g, 0);
      assert.ok(await g.off('aPlay'));
      await tap(g, 5);
      await g.press('aPlay');
    }
    await ready(g);
    const { round } = await g.saved('arsch');
    assert.equal(round.phase, 'play');
    if (way === 'aLeave') assert.deepEqual(round.rest, rest);
    await playOut(g);
    await endsWell(g);
    clean(g);
    await g.done();
  });
}

test('Ass als letzte Karte: Warnung, danach automatisch Arschloch', async () => {
  const all = ['7', '8', '9', '10', 'B', 'D', 'K', 'A'].flatMap((r) => ['schellen', 'herz', 'laub', 'eichel'].map((s) => s + r));
  const hands = [['laub9', 'eichelA'], ['herz7', 'herz8'], ['laub7', 'laub8'], ['eichel7', 'eichel8'], ['schellen7', 'schellen8']];
  const rest = ['schellenK', 'herzK'];
  const round = { phase: 'play', turn: 0, step: 3, took: false, top: -1, passed: [], out: [], aced: [], hands, rest, gone: all.filter((c) => !hands.flat().includes(c) && !rest.includes(c)), pile: [], gave: [['schellenA', 'herzA'], ['laubA']] };
  const g = await start({ saves: save([1, 2, 3, 4, 0], { round }) });
  await g.press('arsch');
  await ready(g);
  await tap(g, 1);
  assert.equal(await g.text('aInfo'), 'Du spielst aus');
  await tap(g, 0);
  assert.match(await g.text('aInfo'), /nur das Ass/);
  await g.press('aPlay');
  await g.until(() => g.shown('aAfter'));
  assert.match(await g.text('aMessage'), /Du bist das Arschloch, das Ass/);
  assert.equal((await g.saved('arsch')).places[4], 0);
  assert.equal((await g.saved('arsch')).streak, 0);
  clean(g);
  await g.done();
});

test('Serie: Mittelmann zählt weiter, Vize-Arschloch beendet sie', async () => {
  const all = ['7', '8', '9', '10', 'B', 'D', 'K', 'A'].flatMap((r) => ['schellen', 'herz', 'laub', 'eichel'].map((s) => s + r));
  for (const [out, hands, streak, role] of [
    [[1, 2], [['eichelK'], [], [], ['eichel7', 'eichel8'], ['schellen7', 'schellen8']], 2, 'Mittelmann'],
    [[1, 2, 3], [['eichelK'], [], [], [], ['schellen7', 'schellen8']], 0, 'Vize-Arschloch'],
  ]) {
    const rest = ['schellenD', 'herzD'];
    const round = { phase: 'play', turn: 0, step: 3, took: false, top: -1, passed: [], out, aced: [], hands, rest, gone: all.filter((c) => !hands.flat().includes(c) && !rest.includes(c)), pile: [], gave: [['schellenA', 'herzA'], ['laubA']] };
    const g = await start({ saves: save([1, 2, 3, 4, 0], { round }) });
    await g.press('arsch');
    await playOut(g);
    const s = await g.saved('arsch');
    assert.deepEqual([await g.text('aRole'), s.streak, s.best], [role, streak, 3]);
    clean(g);
    await g.done();
  }
});

test('Menü, Neuladen und Drehen mitten in der Runde ändern keine Karte', async () => {
  const g = await start({ size: { width: 402, height: 812 } });
  await g.press('arsch');
  await ready(g);
  let checks = 0;
  await playOut(g, async (i) => {
    const before = await g.saved('arsch');
    assert.equal(total(before.round), 32);
    const cards = await count(g);
    if (i % 3 === 0) { await g.press('menu'); await g.until(() => g.shown('title')); await g.press('arsch'); }
    if (i % 3 === 1) { await g.reload(); await g.press('arsch'); }
    if (i % 3 === 2) { await g.page.setViewportSize({ width: 812, height: 402 }); await g.run(1500); await g.page.setViewportSize({ width: 402, height: 812 }); await g.run(1500); }
    await ready(g);
    assert.equal(await count(g), cards);
    assert.deepEqual((await g.saved('arsch')).round.hands, before.round.hands);
    checks++;
  });
  assert.ok(checks > 2);
  // Menü mitten in einer Bewegung: Die Runde ist sauber gespeichert.
  await g.press('aNext');
  await g.run(300);
  await g.press('menu');
  await g.until(() => g.shown('title'));
  assert.equal(await g.text('arsch'), 'Arschloch weiter');
  await g.press('arschNew');
  await ready(g);
  assert.equal((await g.saved('arsch')).places, null);
  assert.equal(await g.text('aRole'), '1. Runde');
  clean(g);
  await g.done();
});

test('Beschädigter Spielstand: Hinweis, Serie und Rekord bleiben', async () => {
  for (const bad of [{ places: [0, 0, 1, 2, 3] }, { round: { phase: 'play' } }]) {
    const g = await start({ saves: save([0, 1, 2, 3, 4], bad) });
    await g.press('arsch');
    await g.until(() => g.shown('sheet'));
    assert.equal(await g.text('sheetTitle'), 'Spielstand beschädigt');
    await g.press('sheetPrimary');
    await ready(g);
    const s = await g.saved('arsch');
    assert.deepEqual([s.streak, s.best], [1, 3]);
    clean(g);
    await g.done();
  }
});

test('Regeln zeigen die Farben als Karten: Karo, Herz, Pik, Kreuz, passend zum Stil', async () => {
  const g = await start({ size: { width: 360, height: 640 } });
  await g.press('arsch');
  const look = () => g.page.evaluate(() => {
    document.querySelector('nav [data-rules]').click();
    const box = document.getElementById('rules').getBoundingClientRect();
    const items = [...document.querySelectorAll('#suitList li')];
    const out = { names: items.map((i) => i.textContent), pics: items.map((i) => i.firstChild.toDataURL()), fits: items.every((i) => i.getBoundingClientRect().left > box.left && i.getBoundingClientRect().right < box.right) };
    document.getElementById('rules').close();
    return out;
  });
  const old = await look();
  assert.deepEqual(old.names, ['Schellen (Karo)', 'Herz', 'Laub (Pik)', 'Eichel (Kreuz)']);
  await ready(g);
  await g.press('nextStyle');
  const now = await look();
  assert.deepEqual(now.names, ['Karo', 'Herz', 'Pik', 'Kreuz']);
  assert.ok(old.fits && now.fits);
  assert.equal(new Set([...old.pics, ...now.pics]).size, 8);
  clean(g);
  await g.done();
});
