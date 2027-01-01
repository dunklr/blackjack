// Sprache: umschalten, merken, und beim Spielen auf Englisch taucht kein deutsches Wort auf.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close, computers } from './hilfe.js';
import { Broker } from '../vermittler.js';

after(close);
const choose = (g, id) => g.page.evaluate((lang) => { document.getElementById('titleLang').click(); document.querySelector(`#langs [data-id=${lang}]`).click(); }, id);

// Deutsche Wörter, die auf keiner englischen Seite des Wörterbuchs stehen, in allem, was gerade zu sehen ist
const german = (g) => g.page.evaluate(() => {
  const words = (s) => s.toLowerCase().match(/[a-zäöüß]{3,}/g) || [];
  const fine = new Set(Object.values(BJ.ENGLISH).flatMap((v) => words(String(v))));
  const bad = new Set(Object.keys(BJ.ENGLISH).flatMap(words).filter((w) => !fine.has(w)));
  const out = [];
  const look = (s) => { if (words(s).some((w) => bad.has(w) || /[äöüß]/.test(w) && !fine.has(w))) out.push(s.trim()); };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const e = walk.currentNode.parentElement; if (e.getClientRects().length && !e.closest('script')) look(walk.currentNode.data); }
  for (const e of document.querySelectorAll('[aria-label], [title]')) if (e.getClientRects().length) look(`${e.getAttribute('aria-label') || ''} ${e.title}`);
  return out;
});

test('Umschalten schreibt alles um, bleibt gemerkt und geht zurück', async () => {
  const g = await start();
  const all = () => g.page.evaluate(() => [document.title, document.documentElement.lang, document.querySelector('main').innerText, ...[...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')), document.getElementById('rules').textContent].join('\n'));
  const before = await all();
  assert.ok((await german(g)).length > 3); // Die Suche findet deutsche Wörter
  await choose(g, 'en');
  assert.equal(await g.text('play'), 'Play');
  assert.match(await all(), /^Seventeen & Four\nen\n/);
  assert.deepEqual(await german(g), []);
  await g.reload();
  assert.equal(await g.text('langName'), 'English');
  assert.equal((await g.saved('blackjack')).lang, 'en');
  await choose(g, 'de');
  assert.equal(await all(), before);
  assert.deepEqual(g.errors, []);
  await g.done();
});

test('Mitten in der Runde ins Menü, Sprache wechseln, weiterspielen', async () => {
  const g = await start();
  await g.open('blackjack');
  await g.run(3000);
  await g.page.evaluate(() => document.querySelector('#bets button').click());
  await g.until(async () => !(await g.off('hit')) || !(await g.page.evaluate(() => document.getElementById('bets').hidden)));
  await g.press('menu');
  await g.run(500);
  await choose(g, 'en');
  await g.press('play');
  await g.run(4000);
  assert.deepEqual(await german(g), []);
  await g.done();
});

for (const mode of ['blackjack', 'roulette', 'poker', 'schock', 'arsch', 'mau', 'knack', 'luegen']) {
  test(`Auf Englisch gespielt, kein deutsches Wort: ${mode}`, async () => {
    const g = await start({ saves: { blackjack: { lang: 'en' } } });
    const seen = new Set();
    await g.open(mode);
    for (let i = 0; i < 220; i++) {
      await g.run(i % 4 ? 250 : 1500);
      for (const s of await german(g)) seen.add(s);
      if (i % 45 === 44) await g.nextStyle();
      // Irgendein Knopf im Spiel oder auf der Tafel, nur nicht Menü und Leiste
      await g.page.evaluate((n) => {
        const all = [...document.querySelectorAll('main .btn, main .field, main .pick, main .die')].filter((b) => b.getClientRects().length && !b.disabled && !b.closest('#title') && b.id !== 'sheetSecondary');
        const sheet = document.getElementById('sheetPrimary');
        if (sheet.getClientRects().length) sheet.click(); else if (all.length) all[(n * 7) % all.length].click();
      }, i);
    }
    assert.deepEqual([...seen], []);
    assert.deepEqual(g.errors, []);
    await g.done();
  });
}

test('Am gemeinsamen Tisch hat jeder seine eigene Sprache', async () => {
  const wires = new Broker();
  const host = await start({ wires, saves: { blackjack: { lang: 'en' } } });
  const guest = await start({ wires });
  const both = async (check) => { for (let i = 0; i < 400; i++) { if (await check()) return; await Promise.all([host.run(100), guest.run(100)]); await new Promise((r) => setTimeout(r, 4)); } throw new Error(`Zustand nicht erreicht: ${check}`); };
  await host.press('withFriends');
  await host.page.evaluate(() => { document.getElementById('fName').value = 'Ada'; document.getElementById('fOpen').click(); });
  await both(async () => /Connected/.test(await host.text('fState')));
  assert.deepEqual(await german(host), []);
  await computers(host);
  assert.deepEqual(await german(host), []);
  const code = await host.text('fShow');
  await guest.press('withFriends');
  await guest.page.evaluate((c) => { document.getElementById('fName').value = 'Ben'; document.getElementById('fCode').value = c; document.getElementById('fJoin').click(); }, code);
  await both(async () => /Du sitzt am Tisch/.test(await guest.text('fState')));
  await host.press('fGo');
  await both(async () => await guest.page.evaluate(() => document.body.dataset.view) === 'arsch' && /\d cards/.test(await host.text('aSeat2')) && /\d Karten/.test(await guest.text('aSeat2')));
  assert.deepEqual(await german(host), []);
  assert.deepEqual([...host.errors, ...guest.errors], []);
  await host.done();
  await guest.done();
});
