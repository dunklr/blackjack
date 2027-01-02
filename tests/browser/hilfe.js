// Öffnet das Spiel wie per Doppelklick (file://) mit steuerbarer Uhr und steuerbarem Zufall.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('Für die Browsertests fehlt Playwright: npm install --no-save playwright && npx playwright install chromium');
  process.exit(1);
}
const root = process.env.SPIEL ? path.resolve(process.env.SPIEL) : fileURLToPath(new URL('../..', import.meta.url));
export const URL_GAME = pathToFileURL(path.join(root, 'index.html')).href;
export const KEYS = { look: 'siebzehn-und-vier-charakter', blackjack: 'siebzehn-und-vier', roulette: 'siebzehn-und-vier-roulette', poker: 'siebzehn-und-vier-poker', schock: 'siebzehn-und-vier-schocken', arsch: 'siebzehn-und-vier-arschloch', mau: 'siebzehn-und-vier-maumau', luegen: 'siebzehn-und-vier-luegen', knack: 'siebzehn-und-vier-knack' };

let browser;
export const close = async () => { if (browser) await browser.close(); browser = null; };

// touch: Handy mit Fingerbedienung.
// saves: Spielstände je Spiel. broken: 'read' oder 'write', dann scheitert der Speicher.
export async function start({ saves = {}, size = { width: 1280, height: 800 }, broken = '', scale = 1, wires = null, hash = '', touch = false } = {}) {
  browser ??= await chromium.launch();
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  // wires: Vermittler im Speicher statt der echten im Netz, siehe tests/vermittler.js
  if (wires) {
    await context.routeWebSocket(/^wss:/, (ws) => {
      if (wires.down) { ws.close(); return; }
      const wire = wires.link((b) => ws.send(b), () => { wire.gone(); ws.close(); });
      ws.onMessage((raw) => wire.data(raw));
      ws.onClose(() => wire.gone());
    });
  }
  const page = await context.newPage();
  const errors = [];
  const outside = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) outside.push(r.url()); });
  // Spielstände vorab über eine Nachbardatei setzen. Greift erst das Init-Skript auf den Speicher zu, verliert Chromium beim Neuladen manchmal Daten.
  await page.goto(new URL('css/style.css', URL_GAME).href);
  await page.evaluate((entries) => { for (const [key, value] of entries) localStorage.setItem(key, value); },
    Object.entries(saves).map(([game, value]) => [KEYS[game], typeof value === 'string' ? value : JSON.stringify(value)]));
  await page.clock.install({ time: new Date('2026-01-01T12:00:00') });
  await page.addInitScript((how) => {
    // Zufall: feste Folge, einzelne Werte lassen sich vorgeben
    let seed = 7;
    window.__next = [];
    Math.random = () => { if (window.__next.length) return window.__next.shift(); seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
    window.__storage = how;
    const { getItem, setItem } = Storage.prototype;
    window.__peek = (key) => JSON.parse(getItem.call(localStorage, key));
    window.__writes = 0;
    Storage.prototype.getItem = function get(key) { if (window.__storage.includes('read')) throw new DOMException('gesperrt', 'SecurityError'); return getItem.call(this, key); };
    Storage.prototype.setItem = function set(key, value) { if (window.__storage.includes('write')) throw new DOMException('voll', 'QuotaExceededError'); window.__writes++; return setItem.call(this, key, value); };
  }, broken);
  await page.goto(URL_GAME + hash);
  await page.clock.pauseAt(new Date('2026-01-01T12:01:00')); // Ab hier vergeht Zeit nur noch mit run()
  const g = {
    page, errors, outside,
    run: (ms) => page.clock.runFor(ms),
    // Klick direkt am Element, auch wenn es verdeckt oder gesperrt ist: So wird der Ereignishandler geprüft.
    press: (id) => page.evaluate((i) => document.getElementById(i).click(), id),
    // Startbild: Spiel im Auswahlmenü wählen und starten, mit fresh als neue Partie.
    open: (game, fresh = false) => page.evaluate(([id, neu]) => {
      document.getElementById('pickGame').click();
      document.querySelector(`#games [data-id=${id}]`).click();
      document.getElementById(neu ? 'restart' : 'play').click();
    }, [game, fresh]),
    // Wechselt über das Stilmenü zum jeweils nächsten Stil.
    nextStyle: () => page.evaluate(() => {
      document.getElementById(document.body.dataset.view === 'title' ? 'titleStyle' : 'showStyles').click();
      const all = [...document.getElementById('styles').children];
      all[(all.findIndex((b) => b.getAttribute('aria-pressed') === 'true') + 1) % all.length].click();
    }),
    // Wie press, aber der Handler wird auch bei disabled aufgerufen.
    force: (id) => page.evaluate((i) => document.getElementById(i).onclick(new MouseEvent('click')), id),
    roll: (id, ...values) => page.evaluate(([i, v]) => { window.__next = v; document.getElementById(i).click(); window.__next = []; }, [id, values]),
    text: (id) => page.evaluate((i) => document.getElementById(i).textContent, id),
    shown: (id) => page.evaluate((i) => { const b = document.getElementById(i).getBoundingClientRect(); return b.width > 0 && b.height > 0; }, id),
    off: (id) => page.evaluate((i) => { const e = document.getElementById(i); return e.disabled || !e.getBoundingClientRect().width; }, id),
    saved: (game) => page.evaluate((k) => window.__peek(k), KEYS[game]),
    // Läuft in kleinen Schritten, bis die Bedingung gilt.
    async until(check, max = 60000) {
      for (let t = 0; t < max; t += 50) { if (await check()) return t; await page.clock.runFor(50); }
      throw new Error('Zustand nicht erreicht: ' + check);
    },
    async reload() { await page.reload(); },
    done: () => context.close(),
  };
  return g;
}
export const number = (n) => (n + 0.5) / 37; // Zufallswert für eine Roulettezahl

// Gemeinsamer Tisch: Der Spielleiter setzt Computer auf diese Plätze, ohne Angabe auf alle freien.
export const computers = (g, seats = [1, 2, 3, 4]) => g.page.evaluate((list) => { for (const s of list) document.querySelector(`#fSeats [data-seat="${s}"]`)?.click(); }, seats);
