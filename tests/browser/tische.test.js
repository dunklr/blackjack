// Feste Tische und Übergabe im Browser: mehrere Geräte, der echte Server-Code, alle acht Spiele.
import test, { after, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Broker } from '../vermittler.js';
import { mailbox } from '../briefkasten.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const POST = 'https://briefkasten.example/';
const shots = process.env.BILDER;
let browser, server, url, box, wires;

before(async () => {
  browser = await chromium.launch();
  server = http.createServer(async (req, res) => {
    const name = new URL(req.url, 'http://x').pathname.slice(1) || 'index.html';
    try { const body = await readFile(path.join(root, name)); res.writeHead(200, { 'content-type': TYPES[path.extname(name)] }); res.end(body); } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = `http://127.0.0.1:${server.address().port}/`;
});
beforeEach(async () => { [box, wires] = [await mailbox(), new Broker()]; });
afterEach(async () => { for (const c of browser.contexts()) await c.close(); });
after(async () => { await browser.close(); server.closeAllConnections(); server.close(); });

async function phone(name, size = { width: 402, height: 812 }) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
  await context.routeWebSocket(/^wss:/, (ws) => {
    const wire = wires.link((b) => ws.send(b), () => { wire.gone(); ws.close(); });
    ws.onMessage((raw) => wire.data(raw));
    ws.onClose(() => wire.gone());
  });
  const g = { name, errors: [], offline: false };
  await context.route(POST, async (route) => {
    if (g.offline) { await route.abort(); return; }
    const res = await box.ask(route.request().postData(), new URL(url).origin);
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  await context.addInitScript(([post, called]) => {
    globalThis.BJ = { POST: post };
    if (!localStorage.getItem('siebzehn-und-vier-name')) localStorage.setItem('siebzehn-und-vier-name', JSON.stringify({ name: called }));
  }, [POST, name]);
  g.open = async () => {
    g.page = await context.newPage();
    g.page.on('pageerror', (e) => g.errors.push(e.message));
    await g.page.goto(url);
    await g.page.waitForFunction(() => BJ.started);
  };
  g.tap = (sel) => g.page.click(sel, { timeout: 8000 });
  g.press = (id) => g.page.evaluate((i) => document.getElementById(i).click(), id);
  g.sees = (sel, text, timeout = 12000) => g.page.locator(sel, { hasText: text }).first().waitFor({ timeout });
  g.view = () => g.page.evaluate(() => document.body.dataset.view);
  g.shot = (file) => shots && g.page.screenshot({ path: path.join(shots, `${file}.png`) });
  await g.open();
  return g;
}
const until = async (ok, what, ms = 15000) => { for (let t = 0; t < ms; t += 50) { if (await ok()) return; await new Promise((r) => setTimeout(r, 50)); } throw new Error(`Nicht erreicht: ${what}`); };
const sit = async (g, slot) => { await g.tap('#withFriends'); await g.tap(`#fRoomList [data-slot="${slot}"]:enabled`); };
const members = () => JSON.parse(box.DB.raw.prepare('SELECT members FROM tables').get()?.members || '[]').length;
const PREFIX = { arsch: 'a', mau: 'm', luegen: 'l', knack: 'k', schock: 's', poker: 'p', jack: 'j', roulette: 'r' };
const ended = (g, game) => g.page.evaluate((id) => !!document.getElementById(id).getBoundingClientRect().width && !document.getElementById(id).disabled, `${PREFIX[game]}Next`);
// Tippt auf irgendetwas, was das Spiel gerade erlaubt. Gibt zurück, ob es etwas gab.
const anything = (g, game) => g.page.evaluate((view) => {
  const list = [...document.querySelectorAll('button')].filter((b) => b.closest(`#${view}Page`) && b.getBoundingClientRect().width && !b.disabled && !/Next|Again|Rank$|Info/.test(b.id));
  const best = list.filter((b) => /^(aPlay|mPlay|lPlay|lAccept|kClose|kPush|sStay|pFold|jStand|rReady|rSpin)$/.test(b.id));
  const from = best.length && Math.random() < 0.6 ? best : list;
  from[Math.floor(Math.random() * from.length)]?.click();
  return list.length;
}, game);

test('Übersicht: sechs Tische, der Erste leitet, der Nächste setzt sich ohne Code dazu', async () => {
  const [max, eva] = [await phone('Max'), await phone('Eva')];
  await max.tap('#withFriends');
  await max.sees('#fRoomNote', 'Setz dich');
  assert.equal(await max.page.locator('#fRoomList .room').count(), 6);
  await max.shot('uebersicht-leer');
  await max.tap('#fRoomList [data-slot="3"]');
  await max.sees('#fState', 'Verbunden');
  assert.equal(await max.page.innerText('#fShow'), '3');
  await eva.tap('#withFriends');
  await eva.sees('#fRoomList [data-slot="3"].busy', 'Tisch 3');
  await eva.shot('uebersicht');
  await eva.tap('#fRoomList [data-slot="3"]');
  await eva.sees('#fState', 'Du sitzt am Tisch');
  await max.sees('#fSeats', 'Eva');
  await max.shot('am-tisch');
  await until(() => members() === 1, 'Eva steht beim Server');
  const tom = await phone('Tom', { width: 812, height: 375 });
  await tom.tap('#withFriends');
  await until(async () => await tom.page.locator('[data-slot="3"] .on').count() === 2, 'zwei Plätze besetzt');
  const wide = await tom.page.evaluate(() => { const d = document.getElementById('friends'); return d.scrollWidth - d.clientWidth; });
  assert.ok(wide <= 0, 'nichts ragt seitlich heraus');
  await tom.shot('uebersicht-quer');
  // Beide stehen auf, der Tisch ist wieder frei.
  await max.press('fLeave');
  await eva.sees('#fNote', 'Du leitest jetzt den Tisch');
  await eva.press('fLeave');
  await until(async () => await tom.page.locator('[data-slot="3"] .on').count() === 0, 'Tisch wieder frei');
  for (const g of [max, eva, tom]) assert.deepEqual(g.errors, []);
});

for (const game of Object.keys(PREFIX)) test(`Übergabe mitten im Spiel: ${game}`, async () => {
  const [max, eva, tom] = await Promise.all([phone('Max'), phone('Eva'), phone('Tom', { width: 1280, height: 800 })]);
  await sit(max, 1);
  await max.sees('#fState', 'Verbunden');
  await sit(eva, 1);
  await max.sees('#fSeats', 'Eva');
  await sit(tom, 1);
  await max.sees('#fSeats', 'Tom');
  await max.page.evaluate((id) => { document.querySelector('#fSeats [data-seat="3"]').click(); document.querySelector(`#fGames [data-id="${id}"]`).click(); document.getElementById('fGo').click(); }, game);
  for (const g of [max, eva, tom]) await until(async () => await g.view() === game, `${g.name} spielt ${game}`);
  await until(() => members() === 2, 'beide könnten übernehmen');
  await new Promise((r) => setTimeout(r, 2500));
  // Max ist ohne Abschied weg.
  await max.page.close();
  box.DB.raw.exec('UPDATE tables SET at = at - 21000');
  const leads = (g) => g.page.evaluate(() => document.getElementById('link').textContent.includes('Du leitest jetzt'));
  let lead;
  await until(async () => { for (const g of [eva, tom]) if (await leads(g)) lead = g; return lead; }, 'jemand übernimmt', 30000);
  const other = lead === eva ? tom : eva;
  await lead.shot(`uebergabe-${game}`);
  for (const g of [lead, other]) await until(async () => await g.view() === game, `${g.name} spielt weiter`);
  await until(() => other.page.evaluate(() => document.getElementById('link').hidden || /leitet jetzt/.test(document.getElementById('link').textContent)), 'der andere ist verbunden');
  if (['mau', 'luegen'].includes(game)) {
    // Blind getippt dauern diese Runden ewig. Es reicht, dass beide immer wieder an die Reihe kommen.
    const turns = new Map([[eva, 0], [tom, 0]]);
    const was = new Map();
    await until(async () => {
      for (const g of turns.keys()) { const on = await anything(g, game) > 0; if (on && !was.get(g)) turns.set(g, turns.get(g) + 1); was.set(g, on); }
      return [...turns.values()].every((n) => n > 3);
    }, 'beide kommen mehrmals dran', 60000);
  } else {
    // Die Runde läuft weiter bis zum Ende, und die nächste beginnt.
    await until(async () => { for (const g of [eva, tom]) await anything(g, game); return await ended(eva, game) && await ended(tom, game); }, 'Runde zu Ende gespielt', 70000);
    await other.press(`${PREFIX[game]}Next`);
    await until(async () => !(await ended(eva, game)) && !(await ended(tom, game)), 'nächste Runde');
  }
  // Max kommt wieder und ist Gast.
  await max.open();
  await max.tap('#withFriends');
  await max.tap('#fBack');
  await until(async () => await max.view() === game, 'Max spielt wieder mit', 20000);
  await until(async () => members() === 2, 'Max ist Gast');
  assert.equal(await max.page.evaluate(() => { document.getElementById('showTable').click(); return document.getElementById('fPick').hidden; }), true);
  for (const g of [max, eva, tom]) assert.deepEqual(g.errors, []);
});

test('Ohne Server: Die Übersicht sagt es, mit Code geht es weiter', async () => {
  const max = await phone('Max');
  max.offline = true;
  await max.tap('#withFriends');
  await max.sees('#fRoomNote', 'nicht erreichbar');
  await max.tap('#fOpen');
  await max.sees('#fState', 'Verbunden');
  assert.deepEqual(max.errors, []);
});
