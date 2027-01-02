// Fenster: In jedem Stil und jeder Größe passt der Inhalt in die Breite, nichts ragt über den Rand.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close, computers } from './hilfe.js';
import { Broker } from '../vermittler.js';

after(close);
const SIZES = [[3840, 2000], [2560, 1300], [1920, 950], [1920, 600], [1536, 730], [1366, 650], [1280, 800], [1024, 768], [900, 1200], [844, 390], [667, 375], [390, 780], [320, 568]];

// Misst jedes offene Fenster: Texte und Bedienelemente müssen innerhalb des Innenabstands liegen.
const measure = (g, id) => g.page.evaluate((name) => {
  const box = document.getElementById(name);
  const wasOpen = box.open || box.id === 'sheet';
  if (box.id === 'sheet') box.hidden = false;
  if (!wasOpen) box.showModal();
  const r = box.getBoundingClientRect();
  const out = [];
  if (r.left < 0 || r.right > innerWidth) out.push(`Fenster ${r.left} bis ${r.right}`);
  if (box.scrollWidth > box.clientWidth && getComputedStyle(box).overflowX !== 'hidden') out.push(`Inhalt ${box.scrollWidth} statt ${box.clientWidth}`);
  const pad = parseFloat(getComputedStyle(box).paddingLeft) / 2;
  const look = (what, rects) => { for (const q of rects) if (q.width && (q.left < r.left + pad || q.right > r.left + box.clientWidth - pad)) out.push(`${what}: ${Math.round(q.left - r.left)} bis ${Math.round(q.right - r.left)} von ${box.clientWidth}`); };
  for (const e of box.querySelectorAll('button, input, canvas, li')) if (!e.closest('.close')) look(e.id || e.tagName, [e.getBoundingClientRect()]);
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    if (!walk.currentNode.data.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(walk.currentNode);
    look(walk.currentNode.data.trim().slice(0, 30), range.getClientRects());
    const b = walk.currentNode.parentElement.closest('button, input');
    if (b && b.scrollWidth > b.clientWidth + 1) out.push(`Schrift ragt aus Knopf ${b.id}`);
  }
  if (!wasOpen) box.close();
  if (box.id === 'sheet') box.hidden = true;
  return out;
}, id);

const everywhere = async (g, ids, label, prepare = () => {}) => {
  const bad = [];
  for (let s = 0; s < 4; s++) {
    for (const [width, height] of SIZES) {
      await g.page.setViewportSize({ width, height });
      await g.run(300);
      await prepare();
      for (const id of ids) for (const m of await measure(g, id)) bad.push(`${label} #${id} ${await g.page.evaluate(() => document.body.dataset.style)} ${width}x${height}: ${m}`);
    }
    await g.page.evaluate(() => { const all = [...document.getElementById('styles').children]; all[(all.findIndex((b) => b.getAttribute('aria-pressed') === 'true') + 1) % all.length].click(); });
  }
  assert.deepEqual(bad, []);
  assert.deepEqual(g.errors, []);
};

test('Regeln, Kartenwerte, Stil und Rückfrage passen in die Breite', async () => {
  const g = await start();
  await everywhere(g, ['rules', 'ranks', 'styles', 'langs', 'games', 'unsaved'], 'Menü');
  const tabs = await g.page.evaluate(() => document.querySelectorAll('#rulesTabs button').length);
  for (let i = 1; i < tabs; i++) await everywhere(g, ['rules'], `Regeln, Reiter ${i + 1}`, () => g.page.evaluate((n) => document.querySelectorAll('#rulesTabs button')[n].click(), i));
  await g.done();
});

test('Auf Englisch passen alle Fenster in die Breite', async () => {
  const g = await start({ saves: { blackjack: { lang: 'en' } } });
  await everywhere(g, ['rules', 'ranks', 'styles', 'langs', 'games', 'friends', 'looks', 'unsaved'], 'Englisch');
  const tabs = await g.page.evaluate(() => document.querySelectorAll('#rulesTabs button').length);
  for (let i = 1; i < tabs; i++) await everywhere(g, ['rules'], `Englisch, Regeln, Reiter ${i + 1}`, () => g.page.evaluate((n) => document.querySelectorAll('#rulesTabs button')[n].click(), i));
  await g.done();
});

test('Tafeln am Ende eines Spiels passen in die Breite', async () => {
  const g = await start();
  for (const [title, primary, secondary] of [['Spielstand beschädigt', 'Weiterspielen', 'Hauptmenü'], ['Tisch leer gespielt!', 'Weiterspielen', 'Hauptmenü'], ['Tisch geschlossen', 'Weiterspielen', 'Aufstehen']]) {
    await g.page.evaluate((texts) => ['sheetTitle', 'sheetPrimary', 'sheetSecondary'].forEach((id, i) => { const e = document.getElementById(id); e.hidden = false; e.textContent = texts[i]; }), [title, primary, secondary]);
    await everywhere(g, ['sheet'], title);
  }
  await g.done();
});

test('Mit Freunden: Anmeldung passt in die Breite, auch mit Rückkehr und Hinweis', async () => {
  const g = await start();
  await g.press('withFriends');
  await everywhere(g, ['friends'], 'Anmeldung');
  await everywhere(g, ['friends'], 'mit Hinweis', () => g.page.evaluate(() => {
    for (const [id, text] of [['fBack', 'Zurück an Tisch WWWWW'], ['fNote', 'Die Verbindung lässt sich hier nicht verschlüsseln. Öffne das Spiel über die Internetadresse oder nimm einen neueren Browser.']]) { const e = document.getElementById(id); e.hidden = false; e.textContent = text; }
  }));
  await g.done();
});

test('Mit Freunden: Der offene Tisch passt in die Breite', async () => {
  const g = await start({ wires: new Broker() });
  await g.press('withFriends');
  await g.page.evaluate(() => { document.getElementById('fName').value = 'WWWWWWWWWW'; });
  await g.press('fOpen');
  await g.until(async () => { await new Promise((r) => setTimeout(r, 4)); return /Verbunden/.test(await g.text('fState')); });
  await everywhere(g, ['friends', 'fGames'], 'Tisch');
  await computers(g, [1, 2, 4]);
  await everywhere(g, ['friends'], 'Tisch mit Computern');
  await g.done();
});

test('Dein Charakter: Jede Auswahl passt in die Breite, Wischen und Blättern ändern die Figur', async () => {
  const g = await start({ saves: { look: { look: '00213101' } }, size: { width: 390, height: 780 } });
  await g.press('withFriends');
  await g.press('fLook');
  const name = () => g.text('lookName');
  assert.equal(await name(), 'Burgwache');
  const at = await g.page.evaluate(() => { const r = document.getElementById('lookStage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await g.page.mouse.move(at.x + 60, at.y); await g.page.mouse.down(); await g.page.mouse.move(at.x - 60, at.y); await g.page.mouse.up();
  assert.equal(await name(), 'Blechdiener');
  await g.press('lookBack');
  // Jedes Teil einmal ganz durchblättern, für jede Rasse
  const all = await g.page.evaluate(() => {
    const names = [];
    const next = (id) => document.querySelector(`#lookParts [data-part=${id}] button:last-child`).click();
    for (let race = 0; race < 5; race++) {
      for (const { id, list } of BJ.LOOK_PARTS.slice(1)) for (let i = 0; i < list({ race }).length; i++) { next(id); names.push(document.querySelector(`#lookParts [data-part=${id}] b`).textContent); }
      next('race');
    }
    return names;
  });
  assert.ok(all.length > 200 && all.every(Boolean));
  await everywhere(g, ['looks'], 'Charakter');
  await g.press('lookDice');
  await g.press('lookDone');
  const saved = (await g.saved('look')).look;
  assert.match(saved, /^\d{8}$/);
  await g.reload();
  await g.run(300);
  assert.equal((await g.saved('look')).look, saved);
  await g.done();
});
