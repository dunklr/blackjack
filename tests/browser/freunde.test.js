// Gemeinsamer Tisch per Raumcode: mehrere Browser spielen Arschloch zusammen.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';
import { Broker } from '../vermittler.js';

after(close);
const phone = { width: 402, height: 812 };
// Lässt die Zeit in allen Fenstern gemeinsam laufen, bis die Bedingung gilt.
async function until(all, check, max = 900) {
  for (let i = 0; i < max; i++) {
    if (await check()) return;
    await Promise.all(all.map((g) => g.run(100)));
    await new Promise((r) => setTimeout(r, 4)); // Verschlüsseln läuft in echter Zeit
  }
  throw new Error(`Zustand nicht erreicht: ${check}\n${JSON.stringify(await Promise.all(all.map(look)))}`);
}
const look = (g) => g.page.evaluate(() => {
  const t = (id) => { const e = document.getElementById(id); const b = e.getBoundingClientRect(); return b.width ? e.textContent.trim() : null; };
  return { view: document.body.dataset.view, state: t('fState'), note: t('fNote'), link: t('link'), code: t('fShow'), info: t('aInfo'), message: t('aMessage'), role: t('aRole'), round: t('aBest'), turn: !!document.getElementById('aTurn').getBoundingClientRect().width, next: !!document.getElementById('aAfter').getBoundingClientRect().width, picks: document.querySelectorAll('.pick').length, seats: [1, 2, 3, 4].map((s) => document.getElementById(`aSeat${s}`).innerText.replace(/\s+/g, ' ').trim()), sheet: t('sheetTitle') };
});
const type = (g, id, text) => g.page.evaluate(([i, v]) => { document.getElementById(i).value = v; }, [id, text]);
async function host(wires, more) {
  const g = await start({ wires, size: phone, ...more });
  await g.press('withFriends');
  await type(g, 'fName', 'Max');
  await g.press('fOpen');
  await until([g], async () => /Verbunden/.test((await look(g)).state));
  return [g, (await look(g)).code];
}
async function guest(wires, code, name, others, more) {
  const g = await start({ wires, size: phone, hash: `#tisch=${code}`, ...more });
  await type(g, 'fName', name);
  await g.press('fJoin');
  await until([g, ...others], async () => { const s = await look(g); return /Du sitzt/.test(s.state || '') || s.view === 'arsch'; });
  return g;
}
// Spielt, wer dran ist: die niedrigste passende Karte oder Passen.
async function step(g) {
  await g.page.evaluate(() => {
    const on = (id) => { const e = document.getElementById(id); return e.getBoundingClientRect().width && !e.disabled; };
    const click = (id) => document.getElementById(id).click();
    if (!on('aTurn')) return;
    if (on('aTake')) { click('aTake'); return; }
    const swap = document.getElementById('aPlay').textContent === 'Ablegen';
    const free = [...document.querySelectorAll('.pick')].flatMap((b, i) => (b.disabled ? [] : [i]));
    for (const i of free.slice(0, swap ? 2 : 1)) document.querySelectorAll('.pick')[i].click();
    if (on('aPlay')) click('aPlay'); else click('aPass');
  });
}
const over = async (all) => { const [h, ...rest] = await Promise.all(all.map(look)); return h.next && rest.every((s) => /startet die nächste Runde/.test(s.message || '')); };
async function playRound(all, each = async () => {}) {
  await until(all, async () => { for (const g of all) await step(g); await each(); return over(all); });
}
const clean = async (all) => { for (const g of all) { assert.deepEqual(g.errors, []); await g.done(); } };
const ROLES = ['König', 'Vizekönig', 'Mittelmann', 'Vize-Arschloch', 'Arschloch'];
const places = async (all) => (await Promise.all(all.map(look))).map((s) => ROLES.indexOf(s.role));

for (const go of [1, 2]) test(`Drei Leute und zwei Gegner spielen drei Runden mit Tausch, Durchgang ${go}, alle sehen dasselbe Ergebnis`, async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  const b = await guest(wires, code, 'Tom', [h, a], { size: { width: 1280, height: 800 } });
  const all = [h, a, b];
  for (const g of all) await g.page.evaluate((n) => { for (let i = 0; i < n * 7; i++) Math.random(); }, go);
  await h.press('fGo');
  for (let round = 1; round <= 3; round++) {
    await playRound(all);
    const seen = await places(all);
    assert.equal(new Set(seen).size, 3, `Plätze ${seen}`);
    const { state: { places: real } } = await h.page.evaluate(() => window.__peek('siebzehn-und-vier-tisch'));
    assert.deepEqual(seen, [0, 1, 2].map((s) => real.indexOf(s)));
    const [x, y, z] = await Promise.all(all.map(look));
    assert.ok(x.seats[0].startsWith('Eva') && x.seats[1].startsWith('Tom'), x.seats.join());
    assert.ok(y.seats[0].startsWith('Tom') && y.seats[3].startsWith('Max'), y.seats.join());
    assert.ok(z.seats[2].startsWith('Max') && z.seats[3].startsWith('Eva'), z.seats.join());
    assert.equal(x.round, `Runde ${round}`);
    assert.equal(y.round, `Runde ${round}`);
    if (round < 3) { await h.press('aNext'); await until(all, async () => !(await over(all))); }
  }
  assert.equal(await h.saved('arsch'), null, 'Der eigene Spielstand bleibt unberührt');
  await clean(all);
});

test('Gast kennt keine fremden Karten', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await start({ wires, size: phone, hash: `#tisch=${code}` });
  await a.page.evaluate(() => {
    window.got = [];
    const { next } = BJ.Room.prototype;
    BJ.Room.prototype.next = async function spy() { const m = await next.call(this); if (m) window.got.push(m); return m; };
  });
  await type(a, 'fName', 'Eva');
  await a.press('fJoin');
  await until([h, a], async () => /Du sitzt/.test((await look(a)).state || ''));
  await h.press('fGo');
  await playRound([h, a]);
  const got = await a.page.evaluate(() => window.got);
  assert.ok(got.length > 5);
  for (const { view } of got) {
    assert.equal(typeof view.rest, 'number');
    if (view.phase !== 'done') for (const hand of view.hands.slice(1)) assert.equal(typeof hand, 'number');
  }
  await clean([h, a]);
});

test('Gast lädt neu, Gast geht, Spielleiter lädt neu: Die Runde läuft weiter', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  const all = [h, a];
  await h.press('fGo');
  const turnOf = (g) => until(all, async () => { for (const x of all) if (x !== g) await step(x); const s = await look(g); return s.turn || s.next || /startet/.test(s.message || ''); });
  await turnOf(a);
  const before = (await look(a)).picks;
  await a.reload();
  await a.press('withFriends');
  assert.equal(await a.text('fBack'), `Zurück an Tisch ${code}`);
  await a.press('fBack');
  await until(all, async () => (await look(a)).turn);
  assert.equal((await look(a)).picks, before);
  await step(a);
  // Spielleiter
  await until(all, async () => { await step(a); return (await look(h)).turn; });
  const own = (await look(h)).picks;
  await h.reload();
  await until([a], async () => /wartet/.test((await look(a)).link || ''));
  await h.press('withFriends');
  await h.press('fBack');
  await until(all, async () => /Verbunden|fortsetzen/.test(`${(await look(h)).state}${await h.text('fGo')}`));
  await h.press('fGo');
  await until(all, async () => (await look(h)).turn);
  assert.equal((await look(h)).picks, own);
  await until(all, async () => (await look(a)).link === null);
  await playRound(all);
  // Der Gast steht auf, der Computer spielt für ihn.
  await h.press('aNext');
  await a.press('menu');
  assert.equal(await a.text('sheetTitle'), 'Aufstehen?');
  await a.press('sheetSecondary');
  await until(all, async () => (await look(a)).view === 'title');
  await until([h], async () => { await step(h); return (await look(h)).next; });
  assert.doesNotMatch((await look(h)).seats[0], /Eva/);
  await clean(all);
});

test('Gast verschwindet mitten im Zug: Der Computer übernimmt, später ist er wieder dabei', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  await h.press('fGo');
  await until([h, a], async () => { await step(h); return (await look(a)).turn; });
  // Nur beim Spielleiter vergeht Zeit, das Handy des Gastes ist eingefroren.
  await until([h], async () => { const s = await look(h); await step(h); return /weg/.test(s.seats[0]); });
  await until([h], async () => { await step(h); return (await look(h)).next; }, 1500);
  await until([h, a], async () => over([h, a]));
  await h.press('aNext');
  await playRound([h, a]);
  assert.doesNotMatch((await look(h)).seats[0], /weg/);
  await clean([h, a]);
});

test('Spielleiter schließt den Tisch, falscher Code, leere Eingaben', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  await h.press('fGo');
  await until([h, a], async () => (await look(a)).view === 'arsch');
  await h.press('menu');
  await h.press('sheetSecondary');
  await until([h, a], async () => (await look(a)).sheet === 'Tisch geschlossen' && (await look(h)).view === 'title');
  await a.press('sheetPrimary');
  assert.equal((await look(a)).view, 'title');
  await a.press('withFriends');
  await type(a, 'fCode', 'AB');
  await a.press('fJoin');
  assert.match((await look(a)).note, /5 Zeichen/);
  await type(a, 'fCode', 'ABCDE');
  await a.press('fJoin');
  await until([a], async () => /meldet sich niemand/.test((await look(a)).state));
  await a.press('fLeave');
  await type(a, 'fName', ' ');
  await a.press('fOpen');
  assert.match((await look(a)).note, /Wie heißt du/);
  // Danach ist das Spiel allein wie vorher.
  await a.page.evaluate(() => document.getElementById('friends').close());
  await a.press('arsch');
  await until([a], async () => { const s = await look(a); return s.turn && s.seats[0].startsWith('Wirt'); });
  await clean([h, a]);
});
