// Zu jedem deutschen Text gibt es eine englische Fassung, und die Platzhalter stimmen überein.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import '../js/english.js';
import '../js/words.js';

const { ENGLISH, T, setLanguage } = globalThis.BJ;
const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const scripts = [...readdirSync(new URL('../js', import.meta.url)).map((f) => `js/${f}`), ...readdirSync(new URL('../js/styles', import.meta.url)).map((f) => `js/styles/${f}`)]
  .filter((f) => f.endsWith('.js') && !/english|words|net\.js|handover/.test(f));
const numbered = (s) => { let n = 0; return s.replace(/\d+/g, () => `{${n++}}`); };
const known = (s) => { const text = s.trim(); return !/[a-zäöü]{2}/i.test(text) || Object.hasOwn(ENGLISH, text) || Object.hasOwn(ENGLISH, numbered(text)); };

// Alle T`…` samt verschachtelten, als Schlüssel mit {0}, {1} …
function templates(code) {
  const found = [];
  function string(at) { // at steht hinter dem öffnenden `
    let [text, n, i] = ['', 0, at];
    while (code[i] !== '`') {
      if (code[i] === '$' && code[i + 1] === '{') { text += `{${n++}}`; i = inner(i + 2); } else { text += code[i]; i++; }
    }
    if (code[at - 2] === 'T' && !/[\w$]/.test(code[at - 3])) found.push(text);
    return i + 1;
  }
  function inner(at) { // bis zur schließenden Klammer des Werts
    let [depth, i] = [1, at];
    for (;;) {
      if (code[i] === '`') { i = string(i + 1); continue; }
      if (code[i] === "'") { i = code.indexOf("'", i + 1) + 1; continue; }
      if (code[i] === '{') depth++;
      if (code[i] === '}' && !--depth) return i + 1;
      i++;
    }
  }
  for (const m of code.matchAll(/\bT`/g)) string(m.index + 2);
  return found;
}

test('Texte im Code: jedes T und jede feste Meldung hat eine Übersetzung', () => {
  const missing = [];
  for (const file of scripts) {
    const code = read(file);
    const texts = [
      ...templates(code),
      ...[...code.matchAll(/\bT\('([^']+)'\)/g)].map((m) => m[1]),
      ...[...code.matchAll(/\bT\([^'()]*\? '([^']+)' : '([^']+)'\)/g)].flatMap((m) => [m[1], m[2]]),
      ...[...code.matchAll(/\blive\('\w+', '([^']+)'\)/g)].map((m) => m[1]),
      ...[...code.matchAll(/\b(?:title|primary|secondary|label|name|short): '([^']+)'/g)].map((m) => m[1]),
      ...[...code.matchAll(/\bnotes\[\w+\] = '([^']+)'/g)].map((m) => m[1]),
      ...(file.includes('styles/') ? [...code.matchAll(/^\s*(?:start|win|lose|push|spin|dark|caught): \[('.*')\],?$/gm)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])) : []),
      ...[...code.matchAll(/short: '([^']+)', der: true/g)].map((m) => `der ${m[1]}`),
    ];
    for (const text of texts) if (!known(text)) missing.push(`${file}: ${text}`);
  }
  assert.deepEqual(missing, []);
});

test('Feste Texte in index.html haben eine Übersetzung', () => {
  const html = read('index.html').replace(/<script[^]*?<\/script>|<!--[^]*?-->/g, '').replace(/&amp;/g, '&');
  const body = html.slice(html.indexOf('<body'));
  const texts = [...body.matchAll(/>([^<]+)</g), ...body.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1].replace(/\s+/g, ' ').trim());
  assert.ok(texts.length > 200);
  assert.deepEqual(texts.filter((t) => !known(t)), []);
});

test('Übersetzungen nennen dieselben Werte wie der deutsche Text', () => {
  const holes = (s) => [...s.matchAll(/\{\d\}/g)].map((m) => m[0]).sort().join();
  for (const [de, en] of Object.entries(ENGLISH)) if (typeof en === 'string') assert.equal(holes(en), holes(de), de);
});

test('T: Deutsch unverändert, Englisch mit Werten, Zahlen und Rand, sonst der deutsche Text', () => {
  Object.assign(globalThis, { document: { body: {}, head: { closest: () => null }, title: '', documentElement: {}, querySelectorAll: () => [], createTreeWalker: () => ({ nextNode: () => null }) }, NodeFilter: {} });
  assert.equal(T`Topf ${5}`, 'Topf 5');
  assert.equal(setLanguage('en'), 'en');
  assert.equal(T`Topf ${5}`, 'Pot 5');
  assert.equal(T(' Neuer Rekord!'), ' New record!');
  assert.equal(T('2. Wurf'), 'Throw 2');
  assert.equal(T('3. Dutzend'), '3rd 12');
  assert.equal(T.in('poker', 'Passt'), 'Folds');
  assert.equal(T('Passt'), 'Passes');
  assert.equal(T`Gibt es nicht ${1}`, 'Gibt es nicht 1');
  assert.equal(setLanguage('quatsch'), 'de');
  assert.equal(T('2. Wurf'), '2. Wurf');
});
