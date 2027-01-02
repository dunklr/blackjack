// Ohne Internet: Das Spiel startet vom Gerät, und eine neue Fassung kommt immer als Ganzes an.
import test, { after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { cp, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };

// Eigener Webserver mit einer Kopie des Spiels. down: kein Netz. rules: je Datei eine Störung.
async function serve() {
  const dir = await mkdtemp(path.join(tmpdir(), 'offline-'));
  for (const name of ['index.html', 'offline.js', 'icon.png', 'css', 'js', 'fonts']) {
    await cp(path.join(root, name), path.join(dir, name), { recursive: true }).catch((e) => { if (e.code !== 'ENOENT') throw e; });
  }
  const s = { dir, down: false, rules: {}, hits: [] };
  const server = http.createServer(async (req, res) => {
    if (s.down) { req.socket.destroy(); return; }
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/spiel\//, '') || 'index.html';
    s.hits.push(name);
    if (s.rules[name] && await s.rules[name](req, res)) return;
    try {
      const body = await readFile(path.join(dir, name));
      res.writeHead(200, { 'content-type': TYPES[path.extname(name)], 'cache-control': 'max-age=600' }); // wie GitHub Pages
      res.end(body);
    } catch { res.writeHead(404); res.end('fehlt'); }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  s.url = `http://127.0.0.1:${server.address().port}/spiel/`;
  s.edit = async (name, change) => { const f = path.join(dir, name); await writeFile(f, change(await readFile(f, 'utf8'))); };
  // Neue Fassung: Startseite und Skript tragen dieselbe Nummer. Passen sie nicht zusammen, ist die Fassung gemischt.
  s.release = async (n) => {
    await s.edit('index.html', (t) => t.replace(/<html lang="de"[^>]*>/, `<html lang="de" data-v="${n}">`));
    await s.edit('js/main.js', (t) => `window.__v = '${n}';\n` + t.replace(/^window\.__v = .*\n/, ''));
  };
  s.close = async () => { server.closeAllConnections(); server.close(); await rm(dir, { recursive: true, force: true }); };
  return s;
}

let browser, s, context;
beforeEach(async () => { browser ??= await chromium.launch(); s = await serve(); await s.release('1'); context = await browser.newContext({ viewport: { width: 402, height: 812 } }); await context.addInitScript(() => { globalThis.BJ = { POST: '' }; }); });
afterEach(async () => { await context.close(); await s.close(); });
after(() => browser?.close());

// Öffnet das Spiel wie ein neuer Start und wartet, bis es läuft.
async function open(url = s.url) {
  const page = await context.newPage();
  page.failed = [];
  page.on('pageerror', (e) => page.failed.push(e.message));
  page.on('requestfailed', (r) => { if (!r.url().startsWith('wss:')) page.failed.push(r.url()); });
  await page.goto(url);
  await page.waitForFunction(() => window.BJ?.started, null, { timeout: 10000 });
  return page;
}
const version = (page) => page.evaluate(() => `${document.documentElement.dataset.v}/${window.__v}`);
// Erster Besuch mit Internet, bis alles auf dem Gerät liegt.
async function first() {
  const page = await open();
  await page.evaluate(async () => { if (!await navigator.serviceWorker.getRegistration()) throw new Error('Kein Offline-Speicher angemeldet'); await navigator.serviceWorker.ready; });
  await page.close();
}
// Startet, lässt die Suche nach einer neuen Fassung zu Ende laufen und gibt die Fassung zurück, die lief.
async function visit() {
  const page = await open();
  const v = await version(page);
  let n;
  do { n = s.hits.length; await page.waitForTimeout(400); } while (s.hits.length !== n);
  assert.deepEqual(page.failed, []);
  await page.close();
  return v;
}

test('Nach einem Besuch starten ohne Internet alle Spiele in allen Stilen', async () => {
  await first();
  s.down = true;
  const page = await open();
  for (const id of ['blackjack', 'roulette', 'poker', 'schock', 'arsch', 'mau', 'luegen', 'knack']) {
    await page.click('#pickGame');
    await page.click(`#games [data-id=${id}]`);
    await page.click('#play');
    await page.waitForFunction(() => document.body.dataset.view !== 'title');
    await page.evaluate(() => document.getElementById('menu').click());
    await page.waitForFunction(() => document.body.dataset.view === 'title', null, { timeout: 15000 });
  }
  const styles = await page.evaluate(() => { document.getElementById('titleStyle').click(); return document.getElementById('styles').children.length; });
  for (let i = 0; i < styles; i++) {
    await page.evaluate((n) => { const box = document.getElementById('styles'); if (!box.open) document.getElementById('titleStyle').click(); box.children[n].click(); }, i);
    await page.evaluate(() => document.fonts.ready);
  }
  assert.equal(await page.evaluate(async () => (await Promise.all([...document.fonts].map((f) => f.load()))).length), 3);
  assert.deepEqual(page.failed, []);
});

test('Der Einladungslink startet ohne Internet ebenfalls', async () => {
  await first();
  s.down = true;
  const link = await open(s.url + 'index.html?von=chat');
  assert.equal(await version(link), '1/1');
});

test('Eine neue Fassung gilt ab dem nächsten Start, auch ohne Internet, der Spielstand bleibt', async () => {
  await first();
  const page = await open();
  await page.evaluate(() => localStorage.setItem('probe', 'bleibt'));
  await page.close();
  await s.release('2');
  await s.edit('index.html', (t) => t.replace('<script src="js/main.js">', '<script src="js/neu.js"></script>\n  <script src="js/main.js">'));
  await writeFile(path.join(s.dir, 'js/neu.js'), 'window.__neu = true;');
  assert.equal(await visit(), '1/1');
  s.down = true;
  const next = await open();
  assert.equal(await version(next), '2/2');
  assert.equal(await next.evaluate(() => window.__neu), true);
  assert.equal(await next.evaluate(() => localStorage.getItem('probe')), 'bleibt');
});

test('Zehn Fassungen nacheinander: immer genau einen Start später, ohne alte Reste', async () => {
  await first();
  for (let n = 2; n <= 11; n++) {
    await s.release(String(n));
    assert.equal(await visit(), `${n - 1}/${n - 1}`);
  }
  assert.equal(await visit(), '11/11');
  const page = await open();
  const texts = await page.evaluate(async () => {
    const all = [];
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) if (r.url.endsWith('main.js')) all.push((await (await caches.match(r, { cacheName: name })).text()).split('\n')[0]);
    return all;
  });
  assert.deepEqual(texts, ["window.__v = '11';"]);
});

test('Bricht das Laden der neuen Fassung ab, bleibt die alte ganz, und der nächste Versuch gelingt', async () => {
  await first();
  await s.release('2');
  s.rules['js/main.js'] = (req) => { req.socket.destroy(); return true; };
  assert.equal(await visit(), '1/1');
  s.rules['js/main.js'] = (req, res) => { res.writeHead(503); res.end(); return true; };
  assert.equal(await visit(), '1/1');
  s.rules = {};
  assert.equal(await visit(), '1/1');
  assert.equal(await visit(), '2/2');
});

test('Wird mitten im Laden eine neue Fassung online gestellt, entsteht kein Gemisch', async () => {
  await first();
  await s.release('2');
  let once = true;
  s.rules['js/sound.js'] = async () => { if (once) { once = false; await new Promise((ok) => setTimeout(ok, 300)); await s.release('3'); } return false; };
  // main.js kommt noch alt an, der Rest danach neu
  const seen = new Set();
  for (let i = 0; i < 4; i++) seen.add(await visit());
  for (const v of seen) { const [a, b] = v.split('/'); assert.equal(a, b, `gemischt: ${v}`); }
  assert.equal(await visit(), '3/3');
});

test('Liegt die neue Fassung schon bereit, bekommt das laufende Spiel weiter Dateien der alten', async () => {
  await first();
  const page = await open();
  await s.release('2');
  const other = await open(); // sucht und findet Fassung 2
  await other.waitForTimeout(1500);
  const text = (p) => p.evaluate(async () => (await (await fetch('js/main.js')).text()).split('\n')[0]);
  assert.equal(await text(page), "window.__v = '1';");
  await other.close();
});

test('Neuladen im selben Fenster mischt alte und neue Dateien nicht', async () => {
  await first();
  const page = await open();
  await s.release('2');
  for (const want of ['1/1', '2/2']) {
    await page.reload();
    await page.waitForFunction(() => window.BJ?.started);
    assert.equal(await version(page), want);
    await page.waitForTimeout(1500); // Suche nach der neuen Fassung
  }
});

test('Auch eine geänderte offline.js kommt an und lässt die Dateien heil', async () => {
  await first();
  await s.release('2');
  await s.edit('offline.js', (t) => t + '\n// neue Fassung\n');
  assert.equal(await visit(), '1/1');
  assert.equal(await visit(), '2/2');
  s.down = true;
  assert.equal(await version(await open()), '2/2');
});

test('Startet eine fehlerhafte Fassung nicht, holt „Neu laden“ sofort die reparierte', async () => {
  await first();
  await s.edit('js/main.js', () => 'kaputt(;');
  await visit();
  await s.release('3');
  await cp(path.join(root, 'js/main.js'), path.join(s.dir, 'js/main.js'));
  await s.release('3');
  const page = await context.newPage();
  await page.goto(s.url);
  await page.waitForSelector('#oops:not([hidden])');
  await page.click('#oops button');
  await page.waitForFunction(() => window.BJ?.started, null, { timeout: 10000 });
  assert.equal(await version(page), '3/3');
});

test('„Neu laden“ ohne Internet wirft das gespeicherte Spiel nicht weg', async () => {
  await first();
  s.down = true;
  const page = await open();
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => document.querySelector('#oops button').click())]);
  await page.waitForFunction(() => window.BJ?.started, null, { timeout: 10000 });
  assert.equal(await version(page), '1/1');
});

test('„Mit Freunden“ sagt ohne Internet sofort, woran es liegt', async () => {
  await first();
  s.down = true;
  const page = await open();
  await context.setOffline(true);
  await page.click('#withFriends');
  await page.fill('#fName', 'Test');
  await page.click('#fOpen');
  await page.waitForFunction(() => /kein Internet/i.test(document.getElementById('friends').innerText), null, { timeout: 3000 });
});

// --- Hinweis auf eine neue Fassung ---
const hint = (page, where = '#title') => page.locator(`${where} .fresh`);
// Das Spiel lag eine Weile im Hintergrund und kommt wieder nach vorn.
const comeBack = (page) => page.evaluate(() => { const now = Date.now.bind(Date); Date.now = () => now() + 3600e3; document.dispatchEvent(new Event('visibilitychange')); });
const settled = async (page) => { let n; do { n = s.hits.length; await page.waitForTimeout(400); } while (s.hits.length !== n); };

test('Beim Start meldet das Hauptmenü eine neue Fassung, „Jetzt neu starten“ lädt sie sofort', async () => {
  await first();
  await s.release('2');
  const page = await open();
  assert.equal(await version(page), '1/1');
  await hint(page).waitFor({ timeout: 5000 });
  await Promise.all([page.waitForEvent('load'), hint(page).getByRole('button', { name: 'Jetzt neu starten' }).click()]);
  await page.waitForFunction(() => window.BJ?.started);
  assert.equal(await version(page), '2/2');
  await settled(page);
  assert.equal(await hint(page).isVisible(), false);
});

test('Ohne neue Fassung kommt kein Hinweis', async () => {
  const page = await open(); // allererster Besuch
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await comeBack(page);
  await settled(page);
  assert.equal(await hint(page).isVisible(), false);
  const again = await open();
  await settled(again);
  assert.equal(await hint(again).isVisible(), false);
});

test('Auch beim Zurückkehren ins offene Spiel kommt der Hinweis, schon beim ersten Besuch', async () => {
  const page = await open();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await settled(page);
  await s.release('2');
  await comeBack(page);
  await hint(page).waitFor({ timeout: 5000 });
});

test('Mitten in einer Partie stört nichts, der Hinweis wartet im Hauptmenü', async () => {
  await first();
  const page = await open();
  await settled(page);
  await page.click('#play');
  await s.release('2');
  await comeBack(page);
  await settled(page);
  assert.equal(await page.locator('.fresh:visible').count(), 0);
  await page.evaluate(() => document.getElementById('menu').click());
  await hint(page).waitFor({ timeout: 15000 });
});

test('„Mit Freunden“ zeigt den Hinweis vor dem Hinsetzen, und der Code übersteht den Neustart', async () => {
  await first();
  await s.release('2');
  const page = await open(s.url + '#tisch=ABCDEF');
  await hint(page, '#friends').waitFor({ timeout: 5000 });
  const code = await page.inputValue('#fCode');
  assert.ok(code);
  await Promise.all([page.waitForEvent('load'), hint(page, '#friends').getByRole('button').click()]);
  await page.waitForFunction(() => window.BJ?.started);
  assert.equal(await version(page), '2/2');
  assert.equal(await page.inputValue('#fCode'), code);
  // Am offenen Tisch ist der Hinweis weg, sonst risse ein Tipp alle aus der Runde.
  await page.evaluate(() => { for (const f of document.querySelectorAll('.fresh')) f.hidden = false; });
  await page.fill('#fCode', '');
  await page.fill('#fName', 'Test');
  await page.click('#fOpen');
  await page.waitForSelector('#fTable:not([hidden])');
  assert.equal(await page.locator('#friends .fresh').isVisible(), false);
});
