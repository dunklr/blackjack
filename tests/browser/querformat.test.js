// Im Querformat stehen die Knöpfe neben den Karten und Würfeln, nicht darauf, in jedem Stil und mit Rand fürs iPhone.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';

after(close);
// Was sichtbare Knöpfe verdecken. Die eigenen Karten und Würfel liegen auf der Bühne, ihr Platz kommt von den Klickflächen oder aus der Szene.
const covered = (g, island) => g.page.evaluate((isle) => {
  const box = (e) => e.getBoundingClientRect();
  const all = (q) => [...document.querySelectorAll(q)].filter((e) => box(e).width > 0);
  const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const found = [];
  const buttons = all('footer .btn');
  for (const b of buttons) {
    const r = box(b);
    if (r.left < innerWidth / 2 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) found.push(`${b.id} steht falsch`);
    for (const e of all('.pick, .die, .note, .total, .message, .seat, #aInfo, #lInfo, #kInfo, #sPile, #pPot, nav .small')) if (hit(r, box(e))) found.push(`${b.id || b.textContent} auf ${e.id || e.className}`);
    for (const o of buttons) if (o !== b && hit(r, box(o))) found.push(`${b.id} auf ${o.id}`);
  }
  // Die Kamerainsel am iPhone, mit laufender Musik verlängert, aus einem Bild von Max' Gerät gemessen. Sie kann links oder rechts sitzen.
  if (isle) for (const [left, right] of [[14, 51], [innerWidth - 51, innerWidth - 14]]) {
    for (const e of all('button, output, .message, .note, .seat, .fighter span, .fighter b, #speech, dialog[open] li, dialog[open] p')) if (hit({ left, right, top: 108, bottom: 294 }, box(e))) found.push(`Insel auf ${e.id || e.textContent}`);
  }
  return found;
}, island);
// Ein Bube und neun weitere Karten auf deiner Hand
const deck = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K', 'A'].flatMap((r) => ['schellen', 'herz', 'laub', 'eichel'].map((s) => s + r));
const mauHands = [['laubB', ...deck.slice(0, 9)], deck.slice(9, 14), deck.slice(14, 16), deck.slice(16, 17), deck.slice(17, 25)];
const mauRound = { starter: 0, rounds: 1, streak: 0, best: 2, round: { phase: 'play', turn: 0, dir: 1, wish: null, due: 0, drew: false, owed: -1, hands: mauHands, stock: deck.slice(25).filter((c) => !['laubB', 'herzA'].includes(c)), pile: ['herzA'] } };
const sizes = { iPhone: { size: { width: 874, height: 402 }, touch: true, insets: { left: 59, right: 59, bottom: 21 } }, 'kleines Handy': { size: { width: 667, height: 375 }, touch: true }, PC: {}, 'Full HD': { size: { width: 1920, height: 1080 } }, 'fast quadratisch': { size: { width: 1024, height: 768 } } };

for (const [format, { insets, ...options }] of Object.entries(sizes)) {
  test(`Knöpfe verdecken nichts (${format})`, async () => {
    const g = await start({ ...options, saves: { arsch: { places: [1, 2, 0, 3, 4], rounds: 2, streak: 1, best: 3 }, knack: { lives: [2, 0, 3, -1, 1], dealer: 4, streak: 1, best: 3, round: null }, mau: mauRound } });
    if (insets) await (await g.page.context().newCDPSession(g.page)).send('Emulation.setSafeAreaInsetsOverride', { insets });
    const styles = await g.page.evaluate(() => document.getElementById('styles').children.length);
    const any = (...ids) => g.until(async () => { for (const id of ids) if (await g.shown(id)) return true; return false; });
    // Prüft denselben Moment in allen Stilen.
    const check = async (what) => {
      for (let i = 0; i < styles; i++) { assert.deepEqual(await covered(g, !!insets), [], `${what}, Stil ${i}`); await g.nextStyle(); await g.press('showStyles'); await g.run(50); }
    };
    assert.deepEqual(await covered(g, !!insets), [], 'Hauptmenü');
    await g.open('roulette');
    await g.run(500);
    await check('Roulette');
    await g.press('menu');
    await g.open('blackjack');
    await any('bets');
    await check('Einsatz');
    await g.page.evaluate(() => document.querySelector('#bets .btn').click());
    await any('moves');
    await g.page.evaluate(() => { document.getElementById('split').hidden = false; });
    await check('Blackjack mit Teilen');
    await g.press('menu');
    await g.open('poker');
    await any('pTurn');
    await check('Poker');
    const [less, more, raise] = await g.page.evaluate(() => ['pLess', 'pMore', 'pRaise'].map((id) => document.getElementById(id).getBoundingClientRect().toJSON()));
    assert.ok(less.top === more.top && less.right < more.left && more.right < raise.left && Math.abs(more.top - raise.top) < 2, '− und + nebeneinander, direkt neben „Erhöhen“');
    await g.press('showRanks');
    assert.deepEqual(await covered(g, !!insets), [], 'Pokerblätter');
    await g.page.evaluate(() => document.getElementById('ranks').close());
    await g.until(async () => { if (await g.shown('pTurn')) await g.press('pCall'); return g.shown('pAfter'); });
    await check('Poker, Ende');
    await g.press('menu');
    await g.open('schock');
    await any('sTurn');
    await g.page.evaluate(() => { document.getElementById('sDark').hidden = true; for (const id of ['sSix', 'sStay', 'sRoll']) document.getElementById(id).hidden = false; }); // mehr als drei kommen nie zusammen vor
    await check('Schocken');
    await g.until(async () => { if (await g.shown('sTurn')) await g.press((await g.off('sStay')) ? 'sRoll' : 'sStay'); return g.shown('sAfter'); });
    await check('Schocken, Ende');
    await g.press('menu');
    await g.open('arsch');
    await any('aTurn');
    await check('Arschloch, Aufnehmen');
    await g.press('aTake');
    await any('aTurn');
    await check('Arschloch mit acht Karten');
    await g.press('menu');
    await g.open('luegen');
    await any('lTurn');
    await g.page.evaluate(() => { document.querySelector('#lCards .pick').click(); });
    await g.page.evaluate(() => { const b = document.getElementById('lShed'); b.hidden = false; b.textContent = '4 Siebenen weg'; });
    await check('Lügen, Eröffnen');
    await g.page.evaluate(() => document.querySelector('#lCards .pick').click());
    await g.press('lPlay');
    await any('lTurn', 'lAfter');
    await check('Lügen, Zweifeln');
    await g.press('menu');
    await g.open('knack');
    await any('kTurn');
    await check('Knack, zwei Stapel');
    await g.until(async () => { for (const id of ['kKeep', 'kNext']) if (await g.shown(id)) await g.press(id); return g.shown('kSwap'); }); // Ein Knack beim Verteilen beendet die Runde sofort.
    await check('Knack, am Zug');
    await g.until(async () => { if (await g.shown('kSwap')) await g.press((await g.shown('kClose')) && !(await g.off('kClose')) ? 'kClose' : 'kPush'); return g.shown('kAfter'); });
    await check('Knack, Ende');
    await g.press('menu');
    await g.until(() => g.shown('title'));
    await g.open('mau');
    await g.until(async () => !(await g.off('mDraw')));
    await check('Mau Mau');
    await g.page.evaluate(() => [...document.querySelectorAll('#mCards .pick')].find((b) => /Bube/.test(b.ariaLabel)).click());
    await check('Mau Mau mit Farbwunsch');
    assert.deepEqual(g.errors, []);
    await g.done();
  });
}
