// Emotes und Spielwünsche am gemeinsamen Tisch: Alle sehen sie am richtigen Platz, nach zehn in 20 Sekunden ist 5 Sekunden Pause.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';
import { Broker } from '../vermittler.js';

after(close);
async function until(all, check, max = 300) {
  for (let i = 0; i < max; i++) {
    if (await check()) return;
    await Promise.all(all.map((g) => g.run(100)));
    await new Promise((r) => setTimeout(r, 4)); // Verschlüsseln läuft in echter Zeit
  }
  throw new Error(`Zustand nicht erreicht: ${check}`);
}
const type = (g, id, text) => g.page.evaluate(([i, v]) => { document.getElementById(i).value = v; }, [id, text]);
const view = (g) => g.page.evaluate(() => document.body.dataset.view);
const emote = (g, id) => g.page.evaluate((i) => { document.getElementById('showEmotes').click(); document.querySelector(`#emotes [data-id=${i}]`).click(); }, id);
// Was gerade zu sehen ist: je Platz Text oder Beschriftung, und ob alles im Bild liegt
const bubbles = (g) => g.page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.bubble')].map((b) => {
  if (b.offsetLeft < 0 || b.offsetTop < 0 || b.offsetLeft + b.offsetWidth > innerWidth || b.offsetTop + b.offsetHeight > innerHeight) throw new Error('Blase ragt aus dem Bild');
  return [b.dataset.seat, b.querySelector('.emote')?.getAttribute('aria-label') || b.firstChild.data];
})));
async function table(names, sizes) {
  const wires = new Broker();
  const h = await start({ wires, size: sizes[0] });
  await h.press('withFriends');
  await type(h, 'fName', 'Max');
  await h.press('fOpen');
  await until([h], async () => /Verbunden/.test(await h.text('fState')));
  const all = [h];
  for (const [i, name] of names.entries()) {
    const g = await start({ wires, size: sizes[i + 1], hash: `#tisch=${await h.text('fShow')}` });
    await type(g, 'fName', name);
    await g.press('fJoin');
    all.push(g);
    await until(all, async () => /Du sitzt/.test(await g.text('fState')));
  }
  return all;
}
async function play(all, game) {
  const [h] = all;
  if (await h.shown('showTable')) await h.press('showTable');
  await h.page.evaluate((k) => document.querySelector(`#fGames [data-id=${k}]`).click(), game);
  await h.press('fGo');
  await until(all, async () => (await Promise.all(all.map(view))).every((v) => v === game));
  await until(all, async () => (await Promise.all(all.map((g) => g.shown('showEmotes')))).every(Boolean));
  for (let i = 0; i < 20; i++) { await Promise.all(all.map((g) => g.run(100))); await new Promise((r) => setTimeout(r, 4)); }
}
const phone = { width: 375, height: 667 };
const flat = { width: 667, height: 375 };

test('In jedem Spiel sehen alle Emote und Spielwunsch am richtigen Platz, danach verschwinden sie', async () => {
  const all = await table(['Eva', 'Tom'], [phone, flat, phone]);
  const [h, a, b] = all;
  assert.equal(await h.shown('showEmotes'), false, 'Vor dem Start gibt es den Knopf nicht');
  for (const game of ['arsch', 'mau', 'schock', 'poker', 'jack', 'roulette', 'luegen', 'knack']) {
    await play(all, game);
    await emote(a, 'laugh');
    await emote(h, 'mau');
    await until(all, async () => (await Promise.all(all.map(bubbles))).every((x) => Object.keys(x).length === 2), 15);
    assert.deepEqual(await bubbles(h), { 0: 'Ich will Mau Mau!', 1: 'Eva: Lachen' }, game);
    assert.deepEqual(await bubbles(a), { 0: 'Du: Lachen', 4: 'Ich will Mau Mau!' }, game);
    assert.deepEqual(await bubbles(b), { 3: 'Ich will Mau Mau!', 4: 'Eva: Lachen' }, game);
    assert.equal(await view(h), game, 'Ein Wunsch wechselt das Spiel nicht');
    await until(all, async () => (await Promise.all(all.map(bubbles))).every((x) => !Object.keys(x).length), 60);
  }
  for (const g of all) { assert.deepEqual(g.errors, []); await g.done(); }
});

test('Zehn Emotes hintereinander gehen, dann ist fünf Sekunden Pause; das Menü passt ins Bild', async () => {
  const all = await table(['Eva'], [phone, flat]);
  const [h, a] = all;
  await play(all, 'arsch');
  for (const g of all) {
    await g.press('showEmotes');
    const box = await g.page.evaluate(() => { const e = document.getElementById('emotes'); const r = e.getBoundingClientRect(); return { in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, whole: e.scrollHeight <= e.clientHeight && e.scrollWidth <= e.clientWidth, count: e.querySelectorAll('button').length }; });
    assert.deepEqual(box, { in: true, whole: true, count: 12 });
    await g.page.evaluate(() => document.getElementById('emotes').close());
  }
  await h.page.evaluate(() => { window.got = 0; new MutationObserver((l) => { for (const m of l) window.got += m.addedNodes.length; }).observe(document.getElementById('bubbles'), { childList: true }); });
  for (let i = 0; i < 10; i++) { assert.equal(await a.off('showEmotes'), false, `Emote ${i + 1}`); await emote(a, ['thumb', 'cry'][i % 2]); }
  assert.equal(await a.off('showEmotes'), true);
  assert.equal(await a.text('showEmotes'), '5');
  await until(all, async () => (await h.page.evaluate(() => window.got)) === 10, 30);
  await until(all, async () => !(await a.off('showEmotes')), 55);
  await emote(a, 'finger');
  await until(all, async () => (await bubbles(h))[1] === 'Eva: Mittelfinger', 15);
  for (const g of all) { assert.deepEqual(g.errors, []); await g.done(); }
});
