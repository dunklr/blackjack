// Freunde und Einladungen: zwei Geräte, der echte Server-Code, echter Service Worker. Nur der Push-Dienst dazwischen ist nachgestellt.
import test, { after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Broker } from '../vermittler.js';
import { mailbox, receiver } from '../briefkasten.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const POST = 'https://briefkasten.example/';
const shots = process.env.BILDER;
const real = globalThis.fetch;
let browser, server, url, box, wires, sent;

beforeEach(async () => {
  browser ??= await chromium.launch();
  [box, wires, sent] = [await mailbox(), new Broker(), []];
  globalThis.fetch = async (to, o) => { sent.push({ to, ...o }); return new Response(null, { status: 201 }); };
  server = http.createServer(async (req, res) => {
    const name = new URL(req.url, 'http://x').pathname.slice(1) || 'index.html';
    try { const body = await readFile(path.join(root, name)); res.writeHead(200, { 'content-type': TYPES[path.extname(name)] }); res.end(body); } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = `http://127.0.0.1:${server.address().port}/`;
});
afterEach(async () => { globalThis.fetch = real; for (const c of browser.contexts()) await c.close(); server.closeAllConnections(); server.close(); });
after(() => browser?.close());

// Ein Handy mit eigenem Speicher. permission: was es auf die Frage nach Mitteilungen antwortet.
async function phone(name, { permission = 'granted', size = { width: 402, height: 812 }, agent } = {}) {
  const context = await browser.newContext({ viewport: size, userAgent: agent, deviceScaleFactor: shots ? 2 : 1 });
  const inbox = await receiver(`https://web.push.apple.com/${name}`);
  await context.routeWebSocket(/^wss:/, (ws) => {
    const wire = wires.link((b) => ws.send(b), () => { wire.gone(); ws.close(); });
    ws.onMessage((raw) => wire.data(raw));
    ws.onClose(() => wire.gone());
  });
  await context.route(POST, async (route) => {
    const r = route.request();
    const res = await box.ask(r.postData(), new URL(url).origin);
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  await context.addInitScript(([post, answer, sub, called, lost]) => {
    globalThis.BJ = { POST: post };
    if (lost) { delete window.PushManager; return; }
    let now = localStorage.getItem('test-erlaubt') || 'default';
    Object.defineProperty(Notification, 'permission', { get: () => now });
    Notification.requestPermission = async () => { now = answer; localStorage.setItem('test-erlaubt', now); return now; };
    let mine = null;
    PushManager.prototype.getSubscription = async () => mine;
    PushManager.prototype.subscribe = async ({ applicationServerKey: k }) => (mine = { options: { applicationServerKey: k.buffer }, toJSON: () => sub, unsubscribe: async () => { mine = null; } });
    if (!localStorage.getItem('siebzehn-und-vier-name')) localStorage.setItem('siebzehn-und-vier-name', JSON.stringify({ name: called }));
  }, [POST, permission, inbox.sub, name, !!agent]);
  const g = { name, context, inbox, errors: [] };
  g.open = async (hash = '') => {
    g.page = await context.newPage();
    g.page.on('pageerror', (e) => g.errors.push(e.message));
    await g.page.goto(url + hash);
    await g.page.waitForFunction(() => BJ.started);
  };
  g.tap = (sel) => g.page.click(sel, { timeout: 8000 });
  g.text = (sel) => g.page.innerText(sel);
  g.sees = (sel, text) => g.page.locator(sel, { hasText: text }).first().waitFor({ timeout: 9000 });
  g.shot = (file) => shots && g.page.screenshot({ path: path.join(shots, `${file}.png`) });
  await g.open();
  return g;
}
const tableOf = async (g) => { await g.tap('#withFriends'); await g.tap('#fOpen'); await g.sees('#fState', 'Verbunden'); return g.text('#fShow'); };
async function befriend(max, eva) {
  const code = await tableOf(max);
  await eva.tap('#withFriends');
  await eva.page.fill('#fCode', code);
  await eva.tap('#fJoin');
  await eva.sees('#fSeats li', '+ Freund');
  await eva.shot('1-hinzufuegen');
  await eva.tap('#fSeats [data-pal]');
  await eva.sees('#fSeats li', 'angefragt');
  await max.sees('#fSeats li', 'Annehmen');
  await max.shot('2-annehmen');
  await max.tap('#fSeats [data-pal]');
  await max.sees('#fSeats li', 'Freund');
  await eva.page.waitForFunction(() => [...document.querySelectorAll('#fSeats span')].some((s) => s.textContent === 'Freund'));
  await eva.tap('#fLeave');
  await eva.tap('#fClose');
  await max.tap('#fLeave');
  await max.tap('#fClose');
}
async function inviteEva(max) {
  const code = await tableOf(max);
  await max.tap('#fShare');
  await max.shot('3-einladen');
  await max.tap('#palList .gold');
  return code;
}
const clean = (...all) => { for (const g of all) assert.deepEqual(g.errors, [], g.name); };

test('Freund werden, einladen, Mitteilung antippen, am Tisch sitzen', async () => {
  const [max, eva] = [await phone('Max'), await phone('Eva')];
  await befriend(max, eva);
  const code = await inviteEva(max);
  await max.sees('#palList li', 'eingeladen');
  await max.shot('4-eingeladen');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'https://web.push.apple.com/Eva');
  const note = await eva.inbox.read(sent[0].body);
  // Der Service Worker zeigt sie an und bringt Eva beim Antippen an den Tisch, auch mitten aus einem Spiel allein.
  await eva.tap('#play');
  // Chromium ohne Fenster zeigt keine Mitteilungen, deshalb merkt sich der Test hier nur, was angezeigt würde.
  const worker = eva.context.serviceWorkers()[0];
  await worker.evaluate(() => { registration.showNotification = async (title, options) => { self.shown = { title, ...options, close() {} }; }; });
  const cdp = await eva.context.newCDPSession(eva.page);
  const found = new Promise((ok) => cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations: [r] }) => r && ok(r.registrationId)));
  await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(url).origin, registrationId: await found, data: JSON.stringify(note) });
  // Mitten in der Runde geht kein Fenster auf, aber die Einladung liegt sofort im Postfach.
  await eva.page.waitForFunction(() => document.getElementById('withNew').textContent === ' (1)', null, { timeout: 3000 });
  assert.equal(await eva.page.isVisible('#sheet'), false);
  const shown = await worker.evaluate(async () => {
    for (let i = 0; i < 50 && !self.shown; i++) await new Promise((r) => setTimeout(r, 50));
    const tap = Object.assign(new Event('notificationclick'), { notification: self.shown, waitUntil() {} });
    dispatchEvent(tap);
    return [self.shown.title, self.shown.body];
  });
  assert.deepEqual(shown, ['Siebzehn & Vier', 'Max lädt dich an den Tisch ein.']);
  await eva.sees('#fState', 'Du sitzt am Tisch');
  assert.equal(await eva.text('#fShow'), code);
  await max.sees('#palList li', 'dabei');
  clean(max, eva);
});

test('Spiel war zu: Der Link aus der Mitteilung setzt gleich an den Tisch, ohne dass die Einladung noch einmal erscheint', async () => {
  const [max, eva] = [await phone('Max'), await phone('Eva')];
  await befriend(max, eva);
  await eva.page.close();
  const code = await inviteEva(max);
  await max.sees('#palList li', 'eingeladen');
  await eva.open(`#komm=${code}`);
  await eva.sees('#fState', 'Du sitzt am Tisch');
  assert.equal(await eva.page.isVisible('#sheet'), false);
  clean(max, eva);
});

test('Ohne Mitteilungen wartet die Einladung auf dem Startbild, entfernte Freunde kommen nicht mehr durch', async () => {
  const [max, eva] = [await phone('Max'), await phone('Eva', { permission: 'denied' })];
  await befriend(max, eva);
  await eva.page.close();
  const code = await inviteEva(max);
  await max.sees('#palNote', 'keine Mitteilungen');
  assert.equal(sent.length, 0);
  await eva.open();
  await eva.sees('#sheetText', 'Max lädt dich an den Tisch ein.');
  await eva.shot('5-startbild');
  await eva.tap('#sheetPrimary');
  await eva.sees('#fState', 'Du sitzt am Tisch');
  assert.equal(await eva.text('#fShow'), code);
  await eva.tap('#fLeave');
  await eva.tap('[data-tab=pals]');
  await eva.shot('6-liste');
  await eva.tap('#palList [aria-label="Max entfernen"]');
  await eva.tap('#palList button:has-text("Entfernen")');
  await eva.sees('#palNone', 'Noch keine Freunde');
  await max.page.waitForFunction(() => document.querySelector('#palList .gold'), null, { timeout: 25000 });
  await max.tap('#palList .gold');
  await max.sees('#palNote', 'hat dich nicht als Freund');
  clean(max, eva);
});

test('iPhone im Browser: keine Freundesliste, aber der Hinweis auf den Homescreen', async () => {
  const g = await phone('Tom', { agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1' });
  await g.tap('#withFriends');
  assert.equal(await g.page.isVisible('#fTabs'), false);
  assert.ok(await g.page.isVisible('#fHint'));
  await g.shot('7-safari');
  clean(g);
});

test('Lämpchen: grün, solange das Spiel beim Freund offen ist, und Tippen klappt trotz Auffrischen', async () => {
  const [max, eva] = [await phone('Max'), await phone('Eva')];
  await befriend(max, eva);
  await max.tap('#withFriends');
  await max.tap('[data-tab=pals]');
  const lamps = () => max.page.$$eval('#palList .lamp', (l) => l.map((i) => i.getAttribute('aria-label')).join());
  const wait = (want) => max.page.waitForFunction((w) => [...document.querySelectorAll('#palList .lamp')].map((i) => i.getAttribute('aria-label')).join() === w, want, { timeout: 20000 });
  await wait('online,online');
  await max.shot('8-online');
  // Eva legt das Handy weg: Die Seite meldet sich sofort ab.
  await eva.page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await wait('online,offline');
  await max.shot('9-offline');
  const node = await max.page.$('#palList button');
  await max.page.waitForTimeout(1500);
  assert.ok(await node.evaluate((n) => n.isConnected), await lamps());
  clean(max, eva);
});

const friends = async (g) => { await g.tap('#withFriends'); await g.tap('[data-tab=pals]'); await g.page.waitForFunction(() => /^\d{5}$/.test(document.getElementById('palId').textContent)); };
const askFor = async (g, code) => { await g.page.fill('#palCode', code); await g.tap('#palAsk'); };

test('Per Freundescode: anfragen, auf dem Startbild annehmen, danach stehen beide in der Liste', async () => {
  const [max, eva] = [await phone('Max'), await phone('Eva')];
  await friends(eva);
  const code = await eva.text('#palId');
  await eva.page.close();
  await friends(max);
  await askFor(max, '123');
  await max.sees('#palNote', 'fünf Ziffern');
  await askFor(max, await max.text('#palId'));
  await max.sees('#palNote', 'dein eigener Code');
  await askFor(max, code);
  await max.sees('#palNote', 'Anfrage ist raus');
  await max.tap('[data-tab=fPlay]'); // Die Zusage kommt auch an, wenn das Fenster zu ist.
  await max.tap('#fOpen');
  await max.tap('#fShare');
  await max.sees('#palNone', 'Noch keine Freunde');
  await max.tap('[data-tab=fPlay]');
  await eva.open();
  await eva.sees('#sheetText', 'Max möchte mit dir befreundet sein.');
  await eva.shot('11-anfrage');
  await eva.tap('#sheetPrimary');
  await max.page.waitForFunction(() => /Eva/.test(localStorage.getItem('siebzehn-und-vier-freunde')), null, { timeout: 70000 });
  await max.tap('#fShare');
  await max.sees('#palList li', 'Einladen');
  await friends(eva);
  await eva.sees('#palList li', 'Max');
  await eva.page.waitForFunction(() => document.querySelectorAll('#palList .lamp.on').length === 2, null, { timeout: 20000 });
  clean(max, eva);
});

test('Anfrage aus der Mitteilung: Der Link öffnet die Liste, Ablehnen macht sie weg', async () => {
  const [max, eva] = [await phone('Max'), await phone('Eva')];
  await friends(eva);
  const code = await eva.text('#palId');
  await eva.page.close();
  await friends(max);
  await askFor(max, code);
  await max.sees('#palNote', 'Anfrage ist raus');
  await eva.open('#freunde');
  await eva.sees('#mailAsks li', 'Max');
  await eva.shot('12-in-der-liste');
  await eva.tap('#mailAsks button:has-text("Ablehnen")');
  await eva.sees('#mailNone', 'Nichts Neues');
  assert.equal(box.DB.raw.prepare('SELECT COUNT(*) AS n FROM asks').get().n, 0);
  clean(max, eva);
});

test('Beim Öffnen der Fenster geht keine Tastatur auf, auch nicht beim Zurück', async () => {
  const g = await phone('Max');
  const focus = () => g.page.evaluate(() => document.activeElement.tagName);
  await g.tap('#withFriends');
  assert.notEqual(await focus(), 'INPUT');
  await g.page.focus('#fName');
  await g.page.evaluate(() => document.querySelector('[data-tab=pals]').click()); // Am iPhone nimmt ein Tipp auf einen Knopf dem Feld den Fokus nicht weg.
  assert.notEqual(await focus(), 'INPUT');
  await g.tap('[data-tab=fPlay]');
  assert.notEqual(await focus(), 'INPUT');
  clean(g);
});

test('Profil: Zahlen eines Freundes und die eigenen, allein und mit Freunden getrennt', async () => {
  const [max, eva] = [await phone('Max'), await phone('Eva')];
  await befriend(max, eva);
  const see = (g) => g.page.$$eval('#profileRows tr', (l) => l.map((tr) => [...tr.children].map((c) => c.textContent).join('|')));
  await friends(max);
  await max.tap('#palList [aria-label="Profil von Eva"]');
  await max.sees('#profileTitle', 'Eva');
  await max.sees('#profileText', 'noch nichts gespielt');
  await max.tap('#profileClose');
  // Eva hat inzwischen gespielt.
  await eva.page.evaluate(() => {
    localStorage.setItem('siebzehn-und-vier-profil', JSON.stringify({ friends: { poker: [14, 5, 340, 2], arsch: [9, 3, 4, 0], schock: [3, 2, 2, 0], blackjack: [21, 9, 185, 0] }, solo: { roulette: [12, 4, 0, 0] } }));
    localStorage.setItem('siebzehn-und-vier-knack', JSON.stringify({ streak: 2, best: 7 }));
  });
  await eva.page.reload();
  await eva.page.waitForFunction(() => /340/.test(JSON.parse(localStorage.getItem('siebzehn-und-vier-freunde')).told), null, { timeout: 20000 });
  await max.tap('#palList [aria-label="Profil von Eva"]');
  await max.sees('#profileRows tr', 'Poker');
  assert.deepEqual(await see(max), ['Blackjack|21|9|185 Gold', 'Poker|14|5|340 Gold', 'Schock|3|2|2 in Folge', 'Arschloch|9|3|4 in Folge']);
  assert.equal(await max.text('#profileTables'), 'Ganze Pokertische gewonnen: 2');
  assert.equal(await max.page.evaluate(() => { const b = document.getElementById('profile'); return b.scrollWidth > b.clientWidth; }), false);
  await max.shot('20-profil');
  await max.tap('#profile-solo');
  assert.deepEqual(await see(max), ['Roulette|12|4|–', 'Knack|0|0|7 in Folge']);
  await max.shot('21-profil-allein');
  await max.tap('#profileClose');
  await max.shot('22-liste');
  await max.tap('#palList [aria-label="Dein Profil"]');
  await max.sees('#profileTitle', 'Max');
  clean(max, eva);
});

test('Eingeladene stehen ausgegraut auf einem freien Platz, im Postfach lässt sich absagen oder mitspielen', async () => {
  const [max, eva] = [await phone('Max'), await phone('Eva')];
  await befriend(max, eva);
  await inviteEva(max);
  await max.sees('#palList li', 'eingeladen');
  await max.tap('[data-tab=fPlay]');
  await max.sees('#fSeats .free', 'Evaeingeladen, wartet auf Antwort');
  assert.ok(await max.page.isVisible('#fSeats .free:has-text("Eva") button')); // Der Platz bleibt frei für einen Computer.
  await max.shot('13-wartet');
  // „Später“ verliert nichts: Die Einladung liegt im Postfach.
  await eva.page.waitForFunction(() => /Max lädt dich/.test(document.getElementById('sheetText').textContent), null, { timeout: 25000 }); // kommt auch ohne Mitteilung von selbst
  await eva.tap('#sheetSecondary');
  await eva.sees('#withNew', '(1)');
  await eva.shot('14-startbild');
  await eva.tap('#withFriends');
  await eva.shot('15-spielen');
  await eva.tap('[data-tab=mail]');
  await eva.sees('#mailInvites li', 'Max');
  await eva.shot('16-postfach');
  await eva.tap('#mailInvites button:has-text("Absagen")');
  await eva.sees('#mailNone', 'Nichts Neues');
  await max.sees('#palNote', 'Eva hat abgesagt').catch(() => max.page.waitForFunction(() => /Eva hat abgesagt/.test(document.getElementById('palNote').textContent), null, { timeout: 15000 }));
  assert.equal(await max.page.locator('#fSeats li', { hasText: 'Eva' }).count(), 0);
  // Noch einmal, diesmal sagt sie zu.
  box.DB.raw.exec('DELETE FROM invites');
  await max.tap('[data-tab=pals]');
  await max.page.click('#palList .gold', { timeout: 25000 });
  await eva.page.waitForFunction(() => document.querySelector('#mailInvites li'), null, { timeout: 20000 });
  await eva.tap('#mailInvites .gold');
  await eva.sees('#fState', 'Du sitzt am Tisch');
  await max.tap('[data-tab=fPlay]');
  await max.sees('#fSeats li:not(.free)', 'Eva');
  assert.equal(await max.page.locator('#fSeats li', { hasText: 'eingeladen' }).count(), 0);
  await eva.page.waitForTimeout(300);
  assert.equal(box.DB.raw.prepare('SELECT COUNT(*) AS n FROM invites').get().n, 0);
  clean(max, eva);
});

test('Lange Freundesliste: Nur die Liste scrollt, wer da ist, steht oben, und voll heißt voll', async () => {
  const g = await phone('Max');
  await g.page.evaluate(() => {
    const key = 'siebzehn-und-vier-freunde';
    const me = JSON.parse(localStorage.getItem(key));
    me.list = Array.from({ length: 50 }, (_, i) => ({ id: i.toString(16).padStart(32, '0'), name: `Freund ${i}` }));
    localStorage.setItem(key, JSON.stringify(me));
  });
  const last = '31'.padStart(32, '0');
  box.DB.raw.prepare("INSERT INTO devices (id, friends, seen) SELECT ?, json_array(id), seen FROM devices").run(last);
  box.DB.raw.prepare('INSERT INTO presence (id, at) VALUES (?, ?)').run(last, Date.now());
  await g.page.reload();
  await g.tap('#withFriends');
  await g.tap('[data-tab=pals]');
  await g.page.waitForFunction(() => document.querySelectorAll('#palList li')[1]?.innerText.includes('Freund 49'), null, { timeout: 20000 });
  const fits = () => g.page.evaluate(() => { const [d, l] = ['friends', 'palList'].map((id) => document.getElementById(id)); return [d.scrollHeight <= d.clientHeight, l.scrollHeight > l.clientHeight]; });
  assert.deepEqual(await fits(), [true, true]);
  await g.shot('17-voll');
  await askFor(g, '12345');
  await g.sees('#palNote', 'Freundesliste ist voll');
  await g.page.setViewportSize({ width: 812, height: 375 });
  await g.shot('18-quer');
  // Schmalstes Handy, auf Englisch, mit Zahl am Postfach
  await g.page.setViewportSize({ width: 320, height: 568 });
  await g.page.evaluate(() => { document.querySelector('#langs [data-id=en]').click(); document.getElementById('mailNew').textContent = ' (12)'; });
  for (const tab of ['fPlay', 'pals', 'mail']) {
    await g.tap(`[data-tab=${tab}]`);
    await g.shot(`19-schmal-${tab}`);
    assert.deepEqual(await g.page.evaluate(() => [...document.querySelectorAll('#friends, #friends *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.id || e.tagName)), [], tab);
  }
  clean(g);
});
