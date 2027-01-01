// Mau Mau im echten Browser: Mau sagen, Siebenen, Bube, Menü, Neuladen.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';

after(close);
const phone = { width: 402, height: 812 };
const deck = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K', 'A'].flatMap((r) => ['schellen', 'herz', 'laub', 'eichel'].map((s) => s + r));
// Die Gegner halten Karten, mit denen sie auf Herz oder Karo nichts anfangen können, oder nach Maß.
const dull = [['laub2', 'laub3', 'laub4'], ['laub5', 'laub6', 'laub8'], ['eichel2', 'eichel3', 'eichel4'], ['eichel5', 'eichel6', 'eichel8']];
// last: wird in dieser Reihenfolge als Nächstes gezogen
const save = (mine, top, { others = dull, last = [], ...more } = {}) => {
  const hands = [mine, ...others];
  const used = [...hands.flat(), top, ...last];
  return { mau: { starter: 0, rounds: 3, streak: 2, best: 2, round: { phase: 'play', turn: 0, dir: 1, wish: null, due: 0, drew: false, owed: -1, hands, stock: [...deck.filter((c) => !used.includes(c)), ...[...last].reverse()], pile: [top], ...more } } };
};
const clean = (g) => { assert.deepEqual(g.errors, []); assert.deepEqual(g.outside, []); return g.done(); };
const mine = async (g) => !(await g.off('mDraw')) || g.shown('mSuits');
const ready = (g) => g.until(async () => (await mine(g)) || g.shown('mAfter'));
const hand = async (g) => (await g.saved('mau')).round.hands[0];
const tap = (g, label) => g.page.evaluate((l) => { [...document.querySelectorAll('#mCards .pick')].find((b) => b.ariaLabel === l).click(); }, label);
const begin = async (saves, more) => { const g = await start({ saves, size: phone, ...more }); await g.open('mau'); await ready(g); return g; };
const lay = async (g, label) => { await tap(g, label); await g.press('mPlay'); };

test('Mau vorher gesagt: keine Strafe', async () => {
  const g = await begin(save(['herz9', 'schellenK'], 'herzK'));
  await g.press('mMau');
  await lay(g, 'Herz Neun');
  await g.run(5000);
  assert.deepEqual(await hand(g), ['schellenK']);
  await clean(g);
});

test('Mau vergessen: drei Sekunden Zeit, dann eine Karte; nachgeholt zählt es', async () => {
  for (const late of [true, false]) {
    const g = await begin(save(['herz9', 'schellenK'], 'herzK'));
    await lay(g, 'Herz Neun');
    await g.run(2600);
    assert.equal((await g.saved('mau')).round.owed, 0, 'die Gegner warten noch');
    assert.ok(await g.shown('mMau'));
    if (late) await g.press('mMau');
    await g.until(async () => (await g.saved('mau')).round.owed < 0);
    assert.equal((await hand(g)).length, late ? 1 : 2);
    if (!late) assert.match(await g.text('mMessage'), /^Mau vergessen/);
    await clean(g);
  }
});

test('Zu früh getippt passiert nichts und gilt später nicht', async () => {
  const g = await begin(save(['herz9', 'herz10', 'schellenK'], 'herzK'));
  await g.press('mMau');
  assert.equal(await g.page.evaluate(() => document.getElementById('mMau').ariaPressed), 'false');
  await lay(g, 'Herz Neun');
  await ready(g);
  assert.equal(await g.page.evaluate(() => document.getElementById('mMau').ariaPressed), 'false');
  await clean(g);
});

test('Auch Gegner vergessen Mau und ziehen', async () => {
  const g = await start({ size: phone, saves: save(['schellenK', 'schellenD'], 'herzK', { turn: 1, others: [['herz2', 'laub3'], ...dull.slice(1)] }) });
  // Zufall: Denkpause, Patzer nein, Mau vergessen
  await g.page.evaluate(() => { window.__next = [0.5, 0.9, 0]; });
  await g.open('mau');
  await g.until(async () => /Mau vergessen/.test(await g.text('mNote1')));
  assert.equal((await g.saved('mau')).round.hands[1].length, 2);
  await clean(g);
});

test('Auf die Sieben eine Sieben: Der Nächste zieht vier. Selbst ziehen, dann noch legen', async () => {
  const g = await begin(save(['herz7', 'herz9', 'schellenK'], 'schellen7', { due: 2 }));
  assert.equal(await g.text('mDraw'), '2 ziehen');
  assert.match(await g.text('mInfo'), /Zieh 2 oder leg eine Sieben/);
  assert.equal(await g.page.evaluate(() => document.querySelectorAll('#mCards .pick:not(:disabled)').length), 1);
  await lay(g, 'Herz Sieben');
  await g.until(async () => (await g.text('mNote1')) === 'Zieht 4');
  await clean(g);
  const b = await begin(save(['herz9', 'schellenK', 'laubK'], 'schellen7', { due: 2, last: ['herz2', 'herz3'] }));
  await b.press('mDraw');
  await ready(b);
  assert.deepEqual([await b.text('mDraw'), (await hand(b)).length, (await b.saved('mau')).round.due], ['Weiter', 5, 0]);
  await lay(b, 'Schellen König');
  await b.run(200);
  assert.equal((await hand(b)).length, 4);
  await clean(b);
});

test('Bube: Farbzeichen sitzen mittig und wie auf den Karten, in jedem Stil', async () => {
  const g = await begin(save(['herzB', 'herz9', 'schellenK'], 'laubK'));
  await tap(g, 'Herz Bube');
  const seen = new Set();
  for (let i = 0; i < 4; i++) {
    const signs = await g.page.evaluate(() => [...document.querySelectorAll('#mSuits .btn')].map((b) => {
      const c = b.querySelector('.pip');
      const { width: w, height: h } = c;
      const d = new Uint32Array(c.getContext('2d').getImageData(0, 0, w, h).data.buffer);
      let [l, t, r, u] = [w, h, 0, 0];
      d.forEach((v, k) => { if (v !== d[0]) { l = Math.min(l, k % w); r = Math.max(r, k % w); t = Math.min(t, Math.floor(k / w)); u = Math.max(u, Math.floor(k / w)); } });
      const [o, p] = [b.getBoundingClientRect(), c.getBoundingClientRect()];
      return { inside: [l - (w - 1 - r), t - (h - 1 - u)], across: Math.abs(p.left + p.right - o.left - o.right) / 2, look: c.toDataURL() };
    }));
    assert.equal(signs.length, 4);
    for (const s of signs) {
      assert.deepEqual(s.inside, [0, 0], `Stil ${i}`);
      assert.ok(s.across < 1, `Stil ${i}: ${s.across}`);
      seen.add(s.look);
    }
    await g.nextStyle();
    await g.run(100);
  }
  assert.equal(seen.size, 16);
  await clean(g);
});

test('Bube: Farbe wünschen oder Richtung wechseln', async () => {
  const g = await begin(save(['herzB', 'herz9', 'schellenK'], 'laubK'));
  await tap(g, 'Herz Bube');
  assert.deepEqual([await g.shown('mSuits'), await g.shown('mTurnRound'), await g.shown('mPlay')], [true, true, false]);
  await g.page.evaluate(() => document.querySelector('#mSuits [data-suit=eichel]').click());
  await g.until(async () => (await g.text('mInfo')) === 'Gewünscht: Eichel', 2000);
  let { round } = await g.saved('mau');
  assert.deepEqual([round.wish, round.dir, round.turn], ['eichel', 1, 1]);
  await clean(g);
  const b = await begin(save(['herzB', 'herz9', 'schellenK'], 'laubK'));
  await tap(b, 'Herz Bube');
  await b.press('mTurnRound');
  await b.until(async () => (await b.text('mInfo')) === 'Herz oder Bube', 2000);
  ({ round } = await b.saved('mau'));
  assert.deepEqual([round.wish, round.dir, round.turn], [null, -1, 4]);
  await clean(b);
});

test('Gewinnen mit zweimal Tippen: Serie und Rekord, der mit den meisten Punkten beginnt', async () => {
  const g = await begin(save(['herzB'], 'laubK'));
  await tap(g, 'Herz Bube');
  await tap(g, 'Herz Bube');
  await g.until(() => g.shown('mAfter'));
  assert.equal(await g.text('mMessage'), 'Mau Mau! Du gewinnst. Anselm und der Tod verlieren mit 19 Punkten. Neuer Rekord!');
  const s = await g.saved('mau');
  assert.deepEqual([s.streak, s.best, s.starter, s.round], [3, 3, 2, null]);
  await g.press('mNext');
  await ready(g);
  assert.equal((await g.saved('mau')).rounds, 4);
  await clean(g);
});

test('Menü, Neuladen und Drehen ändern keine Karte, auch nicht während Mau offen ist', async () => {
  const g = await start({ size: phone });
  await g.open('mau');
  for (let i = 0; i < 9; i++) {
    await ready(g);
    if (await g.shown('mAfter')) break;
    const before = (await g.saved('mau')).round;
    if (i % 3 === 0) { await g.press('menu'); await g.until(() => g.shown('title')); assert.equal(await g.text('play'), 'Weiterspielen'); await g.open('mau'); }
    if (i % 3 === 1) { await g.reload(); await g.open('mau'); }
    if (i % 3 === 2) for (const size of [{ width: 812, height: 402 }, phone]) { await g.page.setViewportSize(size); await g.run(1200); }
    await ready(g);
    assert.deepEqual((await g.saved('mau')).round, before);
    const free = await g.page.evaluate(() => { const b = document.querySelector('#mCards .pick:not(:disabled)'); if (b) b.click(); return !!b; });
    if (!free) await g.press('mDraw'); else if (await g.shown('mSuits')) await g.press('mTurnRound'); else await g.press('mPlay');
  }
  await clean(g);
  // Menü, während das Spiel auf dein Mau wartet: kein Nachteil. Neuladen: Die drei Sekunden laufen neu.
  const b = await begin(save(['herz9', 'schellenK'], 'herzK'));
  await lay(b, 'Herz Neun');
  await b.run(1500);
  await b.reload();
  await b.open('mau');
  await b.run(1000);
  assert.ok(await b.shown('mMau'));
  await b.press('menu');
  await b.until(() => b.shown('title'));
  const { round } = await b.saved('mau');
  assert.ok(!round || round.hands[0].includes('schellenK'));
  assert.equal(round.owed, -1);
  await clean(b);
});

test('Drehen mitten in der Bewegung, beim Austeilen und bei jedem Zug', async () => {
  const g = await start({ size: phone });
  await g.open('mau');
  const sizes = [{ width: 812, height: 402 }, phone];
  for (let i = 0; i < 40 && !(await g.shown('mAfter')); i++) {
    await g.page.setViewportSize(sizes[i % 2]);
    await g.run(170 + 37 * (i % 5));
    await g.page.evaluate(() => { const on = (e) => e && e.offsetWidth && !e.disabled; const b = [document.querySelector('#mCards .pick:not(:disabled)'), document.getElementById('mPlay'), document.getElementById('mTurnRound'), document.getElementById('mDraw')].filter(on); if (b.length) { b[0].click(); if (on(b[1])) b[1].click(); if (on(document.getElementById('mTurnRound'))) document.getElementById('mTurnRound').click(); } });
  }
  await ready(g);
  await clean(g);
});

test('Beschädigter Spielstand: Hinweis, Serie und Rekord bleiben', async () => {
  for (const bad of [{ starter: 9 }, { round: { phase: 'play' } }]) {
    const g = await start({ size: phone, saves: { mau: { ...save(['herz9'], 'herzK').mau, ...bad } } });
    await g.open('mau');
    await g.until(() => g.shown('sheet'));
    await g.press('sheetPrimary');
    await ready(g);
    const s = await g.saved('mau');
    assert.deepEqual([s.streak, s.best], [2, 2]);
    await clean(g);
  }
});

test('Zwanzig Karten auf der Hand passen in jedem Format nebeneinander', async () => {
  const many = deck.filter((c) => !dull.flat().includes(c)).slice(0, 20);
  for (const size of [{ width: 360, height: 640 }, { width: 874, height: 402 }]) {
    const g = await begin(save(many, 'eichelA'), { size, scale: 3 });
    const out = await g.page.evaluate(() => [...document.querySelectorAll('#mCards .pick')].filter((b) => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.width < 9; }).length);
    assert.equal(out, 0);
    await clean(g);
  }
});
