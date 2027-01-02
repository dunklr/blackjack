// Service Worker: legt das ganze Spiel auf dem Gerät ab, damit es ohne Internet startet.
// Jeder Start kommt sofort vom Gerät. Danach wird im Hintergrund jede Datei mit dem Netz verglichen. Hat sich etwas
// geändert, liegt die neue Fassung als Ganzes bereit und gilt ab dem nächsten Start. Hier gibt es keine Versionsnummer
// und keine Dateiliste zu pflegen: Was zum Spiel gehört, steht in index.html und in den Stylesheets.
const PREFIX = 'siebzehn-und-vier:';
const STATE = PREFIX + 'stand'; // merkt sich unter „jetzt“ und „bereit“, welcher Speicher gilt
const HOME = './';

const recall = async (key) => {
  const name = await (await (await caches.open(STATE)).match(key))?.text();
  return name && await caches.has(name) ? name : null;
};
const remember = async (key, name) => (await caches.open(STATE)).put(key, new Response(name));

// Holt alle Dateien. no-cache: fragt immer nach, Unverändertes wird dabei nicht noch einmal übertragen.
async function download() {
  const files = new Map();
  const get = async (url) => {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok || res.redirected) throw new Error(`${url}: ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    files.set(url, { type: res.headers.get('content-type'), bytes });
    return new TextDecoder().decode(bytes);
  };
  const here = new URL(HOME, location).href;
  const html = await get(here);
  const parts = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map((m) => new URL(m[1], here).href);
  if (!parts.length) throw new Error('Das ist nicht das Spiel');
  await Promise.all([...new Set(parts)].map(async (url) => {
    const text = await get(url);
    if (!url.endsWith('.css')) return;
    await Promise.all([...new Set([...text.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => new URL(m[1], url).href))].map(get));
  }));
  return files;
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const equal = (a, b) => a.size === b.size && [...a].every(([url, { bytes }]) => b.has(url) && same(bytes, b.get(url).bytes));

async function stored(name) {
  const files = new Map();
  if (!name) return files;
  const cache = await caches.open(name);
  for (const req of await cache.keys()) files.set(req.url, { bytes: new Uint8Array(await (await cache.match(req)).arrayBuffer()) });
  return files;
}

// Legt die Fassung aus dem Netz bereit, falls sie neu ist. Bricht etwas ab, bleibt alles beim Alten.
async function update() {
  const now = await recall('jetzt');
  const ready = await recall('bereit');
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && ![STATE, now, ready].includes(name)) await caches.delete(name);
  let files = await download();
  if (equal(files, await stored(ready))) return;
  // Zweimal hintereinander dasselbe, sonst wird gerade eine Fassung online gestellt und die Dateien passen nicht zusammen.
  const again = await download();
  if (!equal(files, again)) throw new Error('Die Fassung ändert sich gerade');
  files = again;
  const name = PREFIX + Date.now();
  const cache = await caches.open(name);
  // no-store: Sonst nimmt der Browser beim Neuladen Dateien der alten Fassung aus seinem eigenen Zwischenspeicher.
  const headers = (type) => ({ 'content-type': type, 'cache-control': 'no-store' });
  for (const [url, { type, bytes }] of files) await cache.put(url, new Response(bytes, { headers: headers(type) }));
  await remember('bereit', name);
}
let running = null;
const check = () => running ||= update().finally(() => { running = null; });

// Startseite: Erst hier wechselt das Spiel auf die bereitliegende Fassung, damit nie zwei Fassungen gemischt laufen.
async function home(request) {
  try {
    const ready = await recall('bereit');
    if (ready && ready !== await recall('jetzt')) await remember('jetzt', ready);
    return await file(request, HOME);
  } catch { return fetch(request); }
}
async function file(request, key = request) {
  const now = await recall('jetzt').catch(() => null);
  return (now && await (await caches.open(now)).match(key, { ignoreSearch: true })) || fetch(request);
}

addEventListener('install', (e) => {
  skipWaiting();
  e.waitUntil((async () => {
    if (await recall('bereit')) return;
    await check();
    await remember('jetzt', await recall('bereit')); // Der erste Besuch läuft schon mit dieser Fassung.
  })());
});
addEventListener('activate', (e) => e.waitUntil(clients.claim()));
addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const base = new URL(HOME, location);
  if (e.request.method !== 'GET' || url.origin !== base.origin) return;
  if (e.request.mode !== 'navigate') { e.respondWith(file(e.request)); return; }
  if (![base.pathname, base.pathname + 'index.html'].includes(url.pathname)) return;
  const answer = home(e.request);
  e.respondWith(answer);
  e.waitUntil(answer.then(check).catch(() => {})); // ohne Netz: nächstes Mal wieder
});
// Das Spiel bittet um eine Suche: Das Hauptmenü zeigt bei „neu“ seinen Hinweis, „Neu laden“ auf der Fehlerseite wartet nur auf die Antwort.
addEventListener('message', (e) => e.waitUntil((async () => {
  await check().catch(() => {}); // ohne Netz zählt, was schon bereitliegt
  const ready = await recall('bereit').catch(() => null);
  e.ports[0]?.postMessage(ready && ready !== await recall('jetzt') ? 'neu' : 'fertig');
})()));

// --- Einladungen von Freunden (js/pals.js, verschickt von server/worker.js) ---
addEventListener('push', (e) => {
  if (e.notification) return; // Neueres iOS zeigt sie selbst an und öffnet beim Antippen das Spiel.
  let note = null;
  try { note = e.data.json().notification; } catch { /* unten steht ein Ersatz, denn jede Nachricht muss etwas zeigen */ }
  const { title = 'Siebzehn & Vier', body = '', lang = 'de', tag = 'tisch', navigate = '' } = note || {};
  e.waitUntil(registration.showNotification(title, { body, lang, tag, renotify: true, icon: 'icon.png', data: { hash: navigate.split('#')[1] || '' } }));
});
addEventListener('notificationclick', (e) => {
  e.notification.close();
  const hash = e.notification.data?.hash || '';
  e.waitUntil((async () => {
    const home = new URL(HOME, location).href;
    const open = (await clients.matchAll({ type: 'window' })).find((c) => c.url.startsWith(home));
    if (!open) { await clients.openWindow(hash ? `${home}#${hash}` : home); return; }
    await open.focus().catch(() => {});
    if (hash) open.postMessage({ hash });
  })());
});
