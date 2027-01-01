// Bedienung im echten Browser: schnelle Klicks, Menü, Neuladen, beide Stile, Hoch- und Querformat.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Broker } from '../vermittler.js';
import { start, close, number, computers } from './hilfe.js';

after(close);
const field = (g, n) => g.page.evaluate((name) => [...document.querySelectorAll('#board .field')].find((b) => b.firstChild.textContent === name).click(), String(n));
const chip = (g, value) => g.page.evaluate((v) => document.querySelector(`#chips [data-chip="${v}"]`).click(), String(value));
const clean = (g) => { assert.deepEqual(g.errors, []); assert.deepEqual(g.outside, []); };

// --- 01 und 02: Roulette ---
async function toPayout(g) {
  await g.open('roulette');
  await field(g, 0); // 10 auf Null
  await g.roll('rSpin', number(0));
  await g.until(async () => /gewinnst/.test(await g.text('rMessage')));
}
const roulette = { gold: 450, best: 450, last: [['0', 10]], history: [0], stack: [], spun: { number: 0, staked: 10, back: 360, record: true } };
async function lockedThenAllIn(g) {
  // Während der Auszahlung ist alles gesperrt, auch der Handler selbst.
  for (let i = 0; i < 3; i++) {
    assert.ok(await g.off('rNext') && await g.off('rAgain'), 'Knöpfe frei während der Auszahlung');
    for (const id of ['rNext', 'rAgain', 'rRepeat', 'rSpin']) await g.force(id);
    await chip(g, 'all');
    await field(g, 1);
    await g.run(60);
  }
  assert.equal(await g.text('rGold'), '450');
  await g.until(async () => !(await g.off('rNext')));
  assert.deepEqual((await g.saved('roulette')).history, [0]);
  await g.press('rNext');
  await chip(g, 'all');
  await field(g, 1);
  await g.run(6000);
  assert.deepEqual([await g.text('rGold'), await g.text('rStake')], ['0', 'Einsatz 450']);
  assert.equal(await g.shown('sheet'), false);
  await g.reload();
  await g.open('roulette');
  await g.run(3000);
  assert.deepEqual([await g.text('rGold'), await g.text('rStake')], ['0', 'Einsatz 450']);
  assert.equal(await g.shown('sheet'), false);
}
test('01 Gewinn auf Null: gesperrt bis zum Ende, danach bleiben 450 gesetzte Gold liegen', async () => {
  const g = await start();
  await toPayout(g);
  await lockedThenAllIn(g);
  clean(g);
  await g.done();
});
test('01 Dasselbe nach dem Laden eines gespeicherten Wurfs', async () => {
  const g = await start({ saves: { roulette } });
  await g.open('roulette');
  await lockedThenAllIn(g);
  clean(g);
  await g.done();
});
async function brokeOnce(g) {
  await g.page.evaluate(() => {
    window.__sheets = 0;
    new MutationObserver(() => { if (!document.getElementById('sheet').hidden) window.__sheets++; }).observe(document.getElementById('sheet'), { attributes: true, attributeFilter: ['hidden'] });
  });
  await g.until(async () => /verlierst/.test(await g.text('rMessage')));
  await g.nextStyle(); // zeichnet alles neu
  assert.ok(!(await g.shown('rAfter')), 'Weiter-Knöpfe bei Pleite sichtbar');
  for (let i = 0; i < 8; i++) { for (const id of ['rNext', 'rAgain', 'rSpin']) await g.force(id); await field(g, 1); await g.run(400); }
  assert.ok(await g.shown('sheet'));
  await g.nextStyle();
  assert.ok(!(await g.shown('rAfter')));
  await g.force('rNext');
  await g.run(5000);
  assert.equal(await g.page.evaluate(() => window.__sheets), 1);
  const s = await g.saved('roulette');
  assert.deepEqual([s.gold, s.stack, s.spun, s.history], [100, [], null, []]);
  await g.press('sheetPrimary');
  await g.run(500);
  assert.deepEqual([await g.text('rGold'), await g.shown('betting')], ['100', true]);
}
test('01 Echte Pleite: genau ein Neustart', async () => {
  const g = await start();
  await g.open('roulette');
  await chip(g, 'all');
  await field(g, 1);
  await g.roll('rSpin', number(2));
  await brokeOnce(g);
  clean(g);
  await g.done();
});
test('01 Echte Pleite nach dem Laden eines gespeicherten Wurfs', async () => {
  const g = await start({ saves: { roulette: { gold: 0, best: 100, last: [['1', 100]], history: [2], stack: [], spun: { number: 2, staked: 100, back: 0, record: false } } } });
  await g.open('roulette');
  await brokeOnce(g);
  clean(g);
  await g.done();
});
test('02 „Nochmal so“: Dauerklicken ergibt genau einen weiteren Wurf', async () => {
  const g = await start();
  await toPayout(g);
  for (let i = 0; i < 6; i++) { await g.force('rAgain'); await g.run(40); }
  assert.deepEqual((await g.saved('roulette')).history, [0]);
  await g.until(async () => !(await g.off('rAgain')));
  await g.roll('rAgain', number(5));
  for (let i = 0; i < 5; i++) { await g.force('rAgain'); await g.force('rSpin'); }
  await g.until(async () => /^5, Rot/.test(await g.text('rMessage')) && !(await g.off('rAgain')));
  const s = await g.saved('roulette');
  assert.deepEqual([s.history, s.gold, s.spun], [[5, 0], 440, null]);
  clean(g);
  await g.done();
});
test('02 Menü mitten im Wurf und in der Auszahlung: kein alter Ablauf wirkt nach', async () => {
  for (const delay of [100, 1500, 5400, 5700, 6000, 6300]) {
    const g = await start();
    await g.open('roulette');
    await field(g, 0);
    await g.roll('rSpin', number(0));
    await g.run(delay);
    await g.press('menu');
    await g.until(async () => g.shown('title'));
    await g.run(4000);
    const s = await g.saved('roulette');
    assert.deepEqual([s.gold, s.history, s.spun], [450, [0], null], `Menü nach ${delay} ms`);
    await g.open('roulette');
    await g.run(500);
    assert.deepEqual([await g.text('rGold'), await g.shown('betting')], ['450', true]);
    clean(g);
    await g.done();
  }
});

// --- 03 bis 05: Poker ---
const marks = (g) => g.page.evaluate(() => {
  const own = [...document.querySelectorAll('#pMarks i')].map((i) => [i.textContent, 0]);
  const rest = [1, 2, 3, 4].flatMap((s) => [...document.querySelectorAll(`#seat${s} i.mark`)].map((i) => [i.textContent, s]));
  return Object.fromEntries([...own, ...rest]);
});
// Offene Abrechnung: Platz 1 ist Geber und verliert seine letzten 2, Platz 0 gewinnt.
const seat = (total, cards, folded = false, stack = 0) => ({ stack, bet: total, total, folded, acted: true, actedAt: total, cards });
const nobody = { stack: 0, bet: 0, total: 0, folded: true, acted: false, actedAt: 0, cards: [] };
const deck = 'eichel2 eichel3 eichel4 eichel5 eichel6 eichel7'.split(' ');
const showdown = {
  phase: 'showdown', button: 1, hands: 4, unit: 1, turn: -1, bigBlind: 2, small: 2, big: 0, current: 2, minRaise: 2, raises: 0, deck,
  board: ['laub2', 'laub7', 'herz9', 'schellenB', 'eichelK'],
  players: [seat(2, ['herzA', 'laubA'], false, 248), seat(2, ['herz3', 'laub4']), seat(2, ['herz5', 'laub6'], false, 246), nobody, nobody],
};
const pokerSave = { stacks: [250, 2, 248, 0, 0], button: 0, hands: 3, unit: 1, table: 1, best: 250, round: showdown };
for (const reload of [false, true]) {
  test(`03 Geber scheidet aus, Markierungen im Duell${reload ? ' nach Neuladen' : ''}`, async () => {
    const g = await start({ saves: { poker: pokerSave } });
    await g.open('poker');
    await g.until(() => g.shown('pAfter'));
    if (reload) { await g.reload(); await g.open('poker'); } else await g.press('pNext');
    await g.run(600);
    assert.deepEqual(await marks(g), { D: 0, SB: 0, BB: 2 });
    await g.until(() => g.shown('pTurn')); // Der Geber handelt vor dem Flop zuerst
    assert.equal(await g.text('pCall'), 'Mitgehen 1');
    clean(g);
    await g.done();
  });
}
test('05 Alle passen: Rückgabe steht in der Meldung und wird nur einmal gebucht', async () => {
  // Du bist dran mit All-in 100, beide Blinds haben gepasst.
  const folded = (total, cards) => seat(total, cards, true, 100 - total);
  const round = { ...showdown, button: 0, small: 1, big: 2, board: [], current: 100, raises: 1, players: [seat(100, ['herzA', 'laubA']), folded(1, []), folded(2, []), nobody, nobody] };
  round.players[1].cards = ['herz3', 'laub4']; round.players[2].cards = ['herz5', 'laub6'];
  const g = await start({ saves: { poker: { stacks: [100, 100, 100, 0, 0], button: 2, hands: 3, unit: 1, table: 1, best: 100, round } } });
  await g.open('poker');
  await g.until(() => g.shown('pAfter'));
  const said = await g.text('pMessage');
  assert.match(said, /Topf mit 5 Gold/);
  assert.match(said, /98 Gold/);
  assert.equal(await g.text('pGold'), '103');
  assert.deepEqual((await g.saved('poker')).stacks, [103, 99, 98, 0, 0]);
  await g.done();
  // Gegenprobe: voll gedeckt
  const covered = await start({ saves: { poker: pokerSave } });
  await covered.open('poker');
  await covered.until(() => covered.shown('pAfter'));
  assert.doesNotMatch(await covered.text('pMessage'), /zurück/);
  await covered.done();
});

// --- 07: Blackjack ---
test('07 Gespeicherter Zug des Gegners mit zwei und drei Karten endet gleich', async () => {
  const cards = { hands: [{ cards: ['herz10', 'herz8'], doubled: false, bet: 10 }], active: 0, phase: 'dealer', gold: 90, playerHearts: 5, goldenHearts: 0, rivalHearts: 3 };
  const rest = ['eichel2', 'eichel3', 'eichel4'];
  const ends = [];
  for (const round of [{ ...cards, dealer: ['laub9', 'laub6'], deck: [...rest, 'schellen4'] }, { ...cards, dealer: ['laub9', 'laub6', 'schellen4'], deck: rest }]) {
    const g = await start({ saves: { blackjack: { rival: 0, rounds: 1, gold: 100, hearts: 5, golden: 0, rivalHearts: 3, lastBet: 10, best: 0, round, muted: true, style: 'mittelalter' } } });
    await g.open('blackjack');
    await g.until(() => g.shown('bets'));
    const s = await g.saved('blackjack');
    ends.push([await g.text('rivalTotal'), await g.text('gold'), s.gold, s.hearts, s.round]);
    clean(g);
    await g.done();
  }
  assert.deepEqual(ends, [['19', '90', 90, 4, null], ['19', '90', 90, 4, null]]);
});

// --- 09 bis 12: Schocken ---
const match = (more) => ({ lids: null, pile: 13, lost: [], begin: 0, rounds: 3, round: null, streak: 2, best: 5, ...more });
for (const lids of [[0, 0, 6, 7, 0], [6, 0, 7, 0, 0]]) {
  test(`09 Ungültiges Finale ${lids.join('-')}: Hinweis, neue Partie, Rekord und Serie unverändert`, { timeout: 20000 }, async () => {
    const g = await start({ saves: { schock: match({ lids, pile: 0, lost: [0, 1] }) } });
    await Promise.race([g.open('schock'), new Promise((_, no) => { setTimeout(() => no(new Error('Browser hängt')), 5000).unref(); })]);
    await g.run(500);
    assert.ok(await g.shown('sheet'));
    assert.match(await g.text('sheetText'), /Spielstand/);
    await g.press('sheetPrimary');
    await g.run(1000);
    const s = await g.saved('schock');
    assert.deepEqual([s.streak, s.best, s.lost, s.pile], [2, 5, [], 13]);
    assert.equal(await g.text('sHalf'), '1. Hälfte');
    await g.press('menu');
    await g.until(() => g.shown('title'));
    await g.open('schock');
    await g.run(300);
    assert.equal(await g.shown('sheet'), false); // Hinweis nur einmal
    clean(g);
    await g.done();
  });
}
test('09 Gültiges Finale geht weiter, nur Platz 0 und 1 spielen', async () => {
  const g = await start({ saves: { schock: match({ lids: [6, 7, 0, 0, 0], pile: 0, lost: [0, 1] }) } });
  await g.open('schock');
  await g.run(800);
  assert.equal(await g.shown('sheet'), false);
  assert.equal(await g.text('sHalf'), 'Finale');
  assert.deepEqual((await g.saved('schock')).round.order, [0, 1]);
  assert.deepEqual([await g.shown('sSeat1'), await g.shown('sSeat2')], [true, false]);
  clean(g);
  await g.done();
});
test('09 Unlesbarer Spielstand und beschädigte Runde: Hinweis statt Absturz', async () => {
  const lost = await start({ saves: { schock: '{kaputt' } });
  await lost.open('schock');
  await lost.run(300);
  assert.match(await lost.text('sheetText'), /Spielstand/);
  await lost.press('sheetPrimary');
  await lost.run(500);
  assert.ok(await lost.shown('sTurn') || (await lost.saved('schock')).round);
  clean(lost);
  await lost.done();
  // Deckel gültig, nur die laufende Runde nicht: Die Runde beginnt neu, die Deckel bleiben.
  const g = await start({ saves: { schock: match({ lids: [3, 2, 0, 0, 0], pile: 8, round: { phase: 'roll' } }) } });
  await g.open('schock');
  await g.run(300);
  assert.match(await g.text('sheetText'), /Runde/);
  await g.press('sheetPrimary');
  await g.run(500);
  const s = await g.saved('schock');
  assert.deepEqual([s.lids, s.pile, s.streak, s.best], [[3, 2, 0, 0, 0], 8, 2, 5]);
  clean(g);
  await g.done();
});
const idle = { dice: [], from: [], out: [], held: [], used: 0 };
const cup = (...dice) => ({ dice, from: [1, 1, 1], out: [], held: [false, false, false], used: 1 });
const mine = { phase: 'roll', turn: 0, order: [0, 1, 2, 3, 4], begin: 0, dark: false, limit: 3, players: [cup(6, 6, 1), idle, idle, idle, idle] };
test('10 „6 zur 1“ ist bis zum nächsten Wurf als vorläufig gekennzeichnet', async () => {
  const g = await start({ saves: { schock: match({ round: mine, lids: [0, 0, 0, 0, 0] }) } });
  await g.open('schock');
  await g.until(() => g.shown('sTurn'));
  assert.equal(await g.text('sHand'), '6-6-1');
  await g.press('sSix');
  assert.equal(await g.text('sHand'), '6 wird zur 1 erst mit dem nächsten Wurf');
  await g.press('sSix');
  assert.equal(await g.text('sHand'), '6-6-1');
  await g.press('sSix');
  await g.press('sStay');
  assert.equal(await g.text('sHand'), '6-6-1');
  assert.deepEqual((await g.saved('schock')).round.players[0].dice, [6, 6, 1]);
  clean(g);
  await g.done();
  const more = await start({ saves: { schock: match({ round: mine, lids: [0, 0, 0, 0, 0] }) } });
  await more.open('schock');
  await more.until(() => more.shown('sTurn'));
  await more.press('sSix');
  await more.roll('sRoll', 3.5 / 6);
  await more.until(async () => (await more.shown('sHand')) && (await more.text('sHand')) === 'Schock 4');
  clean(more);
  await more.done();
});
test('10 Der Hinweis verdeckt weder die Wurfzahl noch die Würfel', async () => {
  for (const size of [{ width: 1280, height: 800 }, { width: 844, height: 390 }, { width: 390, height: 780 }]) {
    const g = await start({ size, saves: { schock: match({ round: mine, lids: [0, 0, 0, 0, 0] }) } });
    await g.open('schock');
    await g.until(() => g.shown('sTurn'));
    await g.press('sSix');
    const hit = await g.page.evaluate(() => {
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      const a = box('sHand');
      return ['sPile', 'sDie0', 'sDie1', 'sDie2'].filter((id) => { const b = box(id); return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; });
    });
    assert.deepEqual(hit, [], `${size.width}x${size.height}`);
    await g.done();
  }
});
const halves = (g) => g.page.evaluate(() => document.querySelectorAll('#schockPage .mark.half').length);
const covered = (g) => g.page.evaluate(() => [...document.querySelectorAll('#sSeats .note')].filter((n) => n.textContent === 'Dunkel').length);
for (const [style, size] of [['mittelalter', { width: 1280, height: 800 }], ['casino', { width: 390, height: 780 }]]) {
  test(`11 Verlierermarke erst nach dem letzten Becher (${style})`, async () => {
    const round = { ...mine, phase: 'show', turn: -1, dark: true, limit: 1, players: [cup(6, 5, 4), cup(1, 1, 1), cup(2, 2, 1), cup(6, 5, 1), cup(6, 5, 2)] };
    const g = await start({ size, saves: { schock: match({ round, lids: [0, 0, 0, 0, 0] }), blackjack: { style } } });
    await g.open('schock');
    let steps = 0;
    while (await covered(g)) {
      assert.equal(await halves(g), 0, `Marke sichtbar, obwohl noch ${await covered(g)} Becher stehen`);
      await g.run(50);
      assert.ok(++steps < 400);
    }
    await g.until(() => g.shown('sAfter'));
    assert.equal(await halves(g), 1);
    assert.equal(await g.page.evaluate(() => document.querySelectorAll('#sSeat2 .mark.half').length), 1);
    clean(g);
    await g.done();
  });
}
test('12 Gegnerfinale: Serie steigt genau einmal. Mit dir im Finale wird gespielt', async () => {
  const round = { ...mine, phase: 'show', turn: -1, dark: true, limit: 1, players: [cup(6, 5, 4), cup(1, 1, 1), cup(2, 2, 1), cup(6, 5, 1), cup(6, 5, 2)] };
  const g = await start({ saves: { schock: match({ round, lids: [0, 0, 0, 0, 0], lost: [1] }) } });
  await g.open('schock');
  await g.until(() => g.shown('sheet'));
  assert.match(await g.text('sheetText'), /Finale unter sich aus/);
  await g.run(5000);
  assert.deepEqual([(await g.saved('schock')).streak, (await g.saved('schock')).best], [3, 5]);
  await g.reload();
  assert.equal((await g.saved('schock')).streak, 3);
  await g.done();
  const fin = await start({ saves: { schock: match({ round, lids: [0, 0, 0, 0, 0], lost: [0] }) } });
  await fin.open('schock');
  await fin.until(() => fin.shown('sAfter'));
  assert.equal(await fin.text('sNext'), 'Ins Finale');
  assert.equal((await fin.saved('schock')).streak, 2);
  await fin.press('sNext');
  await fin.run(600);
  assert.equal((await fin.saved('schock')).round.order.slice().sort().join(), '0,2');
  clean(fin);
  await fin.done();
});

// --- T1: Speicher ---
const notice = (g) => g.shown('unsaved');
const oldRoulette = { gold: 250, best: 300, last: [], history: [3], stack: [], spun: null };
test('T1 Schreiben scheitert: ein Hinweis, das Spiel läuft weiter, der alte Stand bleibt', async () => {
  const g = await start({ broken: 'write', saves: { roulette: oldRoulette } });
  await g.run(200);
  assert.ok(await notice(g));
  await g.page.click('#unsaved button');
  await g.open('roulette');
  for (let i = 0; i < 4; i++) await field(g, 7);
  await g.roll('rSpin', number(7));
  await g.until(async () => !(await g.off('rNext')));
  assert.equal(await notice(g), false); // nicht nach jedem Zug
  const gold = await g.text('rGold');
  assert.equal(gold, String(250 + 40 * 35));
  await g.press('menu');
  await g.run(300);
  await g.open('roulette');
  assert.equal(await g.text('rGold'), gold); // im Speicher erhalten
  await g.page.evaluate(() => { window.__storage = ''; });
  await g.reload();
  await g.open('roulette');
  assert.ok(['250', gold].includes(await g.text('rGold')));
  clean(g);
  await g.done();
});
test('T1 Speichern klappt wieder: Der Hinweis verschwindet von selbst', async () => {
  const g = await start({ broken: 'write' });
  await g.run(200);
  assert.ok(await notice(g));
  await g.page.evaluate(() => { window.__storage = ''; });
  await g.nextStyle();
  assert.equal(await notice(g), false);
  await g.done();
});
test('T1 Lesen scheitert: Hinweis, und der vorhandene Stand wird nicht überschrieben', async () => {
  const g = await start({ broken: 'read', saves: { roulette: oldRoulette } });
  await g.run(200);
  assert.ok(await notice(g));
  await g.page.click('#unsaved button');
  await g.open('roulette');
  await field(g, 7);
  await g.run(200);
  assert.equal(await g.text('rGold'), '90');
  assert.equal(await notice(g), false);
  assert.equal((await g.saved('roulette')).gold, 250);
  clean(g);
  await g.done();
});
test('T1 Funktioniert der Speicher, erscheint kein Hinweis', async () => {
  const g = await start({ saves: { roulette: oldRoulette } });
  await g.run(500);
  assert.equal(await notice(g), false);
  await g.open('roulette');
  assert.equal(await g.text('rGold'), '250');
  await g.done();
});

test('Jeder Stil bringt alles mit, was die Spiele brauchen, und nur gültige Farben', async () => {
  const g = await start();
  const { shapes, tones, known } = await g.page.evaluate(() => {
    // Aufbau eines Stils als Liste von Pfaden. Listen zählen nur als gefüllt oder leer.
    const paths = (o, at = '') => (Array.isArray(o) ? [`${at}[${o.length ? 'voll' : 'leer'}]`] : o && typeof o === 'object' ? Object.keys(o).flatMap((k) => paths(o[k], `${at}.${k}`)) : [at]);
    return {
      shapes: BJ.STYLES.map((s) => ({ id: s.id, music: typeof BJ.studio()[s.id], paths: ['text', 'arsch', 'mau', 'luegen', 'knack', 'schock', 'roulette'].flatMap((k) => paths(s[k], k)).concat(s.rivals.flatMap((r, i) => paths(r.lines, i))) })),
      known: BJ.RAMPS,
      tones: Object.entries(BJ.RAMPS).filter(([, r]) => r.length !== 6 || r.some((c) => !/^#[0-9a-f]{6}$/.test(c))).map(([k]) => k),
    };
  });
  for (const s of shapes) {
    assert.equal(s.music, 'function', `${s.id}: Musik fehlt`);
    assert.deepEqual(s.paths, shapes[0].paths, s.id);
    assert.ok(!s.paths.some((p) => p.endsWith('[leer]')), s.id);
  }
  assert.deepEqual(tones, []);
  // Die Farbreihen gelten für alle Stile. Derselbe Name in zwei Dateien färbt still den anderen Stil um.
  const files = ['../../js/shapes.js', '../../js/rivals.js', ...shapes.map((s) => `../../js/styles/${s.id}.js`)];
  const names = files.flatMap((f) => [...readFileSync(new URL(f, import.meta.url), 'utf8').matchAll(/^\s*(?:RAMPS\.)?(\w+)(?::| =) \['#\w{6}'(?:, '#\w{6}'){5}\]/gm)].map((m) => m[1]).filter((n) => n in known));
  assert.ok(names.length > 40);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
  await g.done();
});

// --- Abnahme: schnelle Klicks, Menü, Neuladen, alle Stile, alle Formate ---
const SIZES = { quer: { width: 1280, height: 800 }, hoch: { width: 390, height: 780 }, 'Handy quer': { width: 844, height: 390 } };
for (const style of ['mittelalter', 'casino', 'raumstation', 'piraten']) for (const [format, size] of Object.entries(SIZES)) {
  test(`Alle Spiele: Klickgewitter, Menü und Neuladen (${style}, ${format})`, async () => {
    const g = await start({ size, saves: { blackjack: { style } } });
    const buttons = {
      blackjack: ['hit', 'stand', 'double', 'split', 'sheetPrimary'],
      roulette: ['rSpin', 'rNext', 'rAgain', 'rUndo', 'sheetPrimary'],
      poker: ['pCall', 'pRaise', 'pFold', 'pNext', 'sheetPrimary'],
      schock: ['sRoll', 'sStay', 'sSix', 'sDark', 'sNext', 'sheetPrimary'],
      arsch: ['aPlay', 'aPass', 'aTake', 'aNext', 'sheetPrimary'],
      mau: ['mMau', 'mDraw', 'mPlay', 'mTurnRound', 'mNext', 'sheetPrimary'],
      knack: ['kSwap', 'kPush', 'kKeep', 'kNext', 'kAll', 'kOther', 'kClose', 'sheetPrimary'],
      luegen: ['lPlay', 'lDoubt', 'lAccept', 'lShed', 'lNext', 'sheetPrimary'],
    };
    for (const [game, ids] of Object.entries(buttons)) {
      await g.open(game);
      for (let i = 0; i < 90; i++) {
        // Nur was sichtbar und frei ist, dafür doppelt und dreifach
        await g.page.evaluate(([list, n]) => {
          // Setzfeld nur beim Roulette sichtbar
          const free = list.map((id) => document.getElementById(id)).concat([...document.querySelectorAll('#bets button')].slice(0, 1), [...document.querySelectorAll('#board .field')][n % 49], ...document.querySelectorAll('.pick')).filter((b) => b && b.offsetWidth && !b.disabled);
          const b = free[n % free.length];
          if (b) for (let k = 0; k < 3; k++) b.click();
        }, [ids, i * 7 + i]);
        await g.run(130);
        if (i === 30) await g.nextStyle();
        if (i === 31) await g.nextStyle();
        if (i === 40) { await g.press('menu'); await g.until(async () => (await g.shown('title')) || (await g.shown('sheet'))); if (await g.shown('sheet')) await g.press('sheetSecondary'); await g.open(game); }
        if (i === 60) { await g.reload(); await g.open(game); }
        if (i === 70) await g.page.setViewportSize({ width: size.height, height: size.width });
        if (i === 75) await g.page.setViewportSize(size);
        const s = await g.saved('schock');
        if (s && s.lids) assert.equal(s.lids.reduce((a, b) => a + b, s.pile), 13);
        const a = await g.saved('arsch');
        if (a && a.round) assert.equal(new Set([...a.round.hands.flat(), ...a.round.rest, ...a.round.gone, ...a.round.pile.flatMap((x) => x.cards)]).size, 32);
        const m = await g.saved('mau');
        if (m && m.round) assert.equal(new Set([...m.round.hands.flat(), ...m.round.stock, ...m.round.pile]).size, 52);
        const l = await g.saved('luegen');
        if (l && l.round) assert.equal(new Set([...l.round.hands.flat(), ...l.round.pile.flatMap((x) => x.cards)]).size, 52 - 4 * l.round.gone.length);
        const k = await g.saved('knack');
        if (k && k.round) assert.equal(new Set([...k.round.hands.flat(), ...k.round.middle, ...k.round.other, ...k.round.deck, ...k.round.gone]).size, 32);
        const p = await g.saved('poker');
        if (p && p.round) assert.equal(p.round.players.reduce((a, x) => a + x.stack + x.total, 0), p.stacks.reduce((a, b) => a + b, 0));
      }
      await g.press('menu');
      await g.until(async () => (await g.shown('title')) || (await g.shown('sheet')));
      if (await g.shown('sheet')) await g.press('sheetSecondary');
    }
    clean(g);
    await g.done();
  });
}

// --- Schocken: offene Würfe und wer dran ist (Max, 31.12.2026) ---
const note = (g, seat) => g.text(`sNote${seat}`);
test('Schocken: Der einzige Wurf eines Gegners liegt offen, wenn zwei erlaubt waren', async () => {
  const round = { phase: 'roll', turn: 0, order: [3, 4, 0, 1, 2], begin: 3, dark: false, limit: 2, players: [idle, idle, idle, { ...cup(6, 4, 2), from: [2, 2, 2], used: 2 }, cup(5, 5, 4)] };
  const g = await start({ saves: { schock: match({ round, begin: 3, lids: [0, 0, 0, 0, 0] }) } });
  await g.open('schock');
  await g.until(() => g.shown('sTurn'));
  assert.deepEqual([await note(g, 3), await note(g, 4)], ['6-4-2', '5-5-4']);
  clean(g);
  await g.done();
});
test('Schocken: Die Anzeige bleibt beim Werfer, bis sein letzter Wurf steht', async () => {
  // Nur ein Wurf erlaubt: Jeder Wurf ist der letzte, in der Partie ist danach sofort der Nächste dran.
  const round = { phase: 'roll', turn: 0, order: [3, 4, 0, 1, 2], begin: 3, dark: false, limit: 1, players: [idle, idle, idle, cup(6, 4, 2), cup(5, 5, 4)] };
  const g = await start({ saves: { schock: match({ round, begin: 3, lids: [0, 0, 0, 0, 0] }) } });
  await g.open('schock');
  await g.until(() => g.shown('sTurn'));
  await g.press('sRoll');
  const lit = [];
  for (let t = 0; t < 8000 && !(await g.shown('sAfter')); t += 50) {
    const on = await g.page.evaluate(() => [1, 2, 3, 4].filter((s) => document.getElementById(`sSeat${s}`).classList.contains('active')).join());
    for (const seat of [1, 2]) if (await note(g, seat) === '1. Wurf') assert.equal(on, String(seat));
    if (lit.at(-1) !== on) lit.push(on);
    if (t < 400) assert.equal(on, '', 'Du würfelst noch');
    await g.run(50);
  }
  assert.deepEqual(lit, ['', '1', '2', '']);
  clean(g);
  await g.done();
});

for (const [id, own, move] of [['schock', 'sTurn', 'sRoll'], ['poker', 'pTurn', 'pCall'], ['arsch', 'aTurn'], ['knack', 'kTurn', 'kPush']]) {
  test(`Menü und zurück, auch mit gemeinsamem Tisch dazwischen: Der eigene Zug geht weiter (${id})`, async () => {
    const wires = new Broker();
    const g = await start({ size: { width: 402, height: 812 }, wires });
    const view = () => g.page.evaluate(() => document.body.dataset.view);
    const mine = () => g.shown(own);
    await g.open(id);
    await g.until(mine);
    await g.press('menu');
    await g.until(async () => await view() === 'title');
    await g.open(id);
    await g.run(500);
    assert.ok(await mine(), 'nach dem Menü');
    await g.press('menu');
    await g.until(async () => await view() === 'title');

    await g.press('withFriends');
    await g.page.evaluate(() => { document.getElementById('fName').value = 'Max'; document.getElementById('fOpen').click(); });
    await g.until(async () => { await new Promise((r) => setTimeout(r, 4)); return /Verbunden/.test(await g.text('fState')); });
    await computers(g);
    await g.page.evaluate((game) => document.querySelector(`#fGames [data-id=${game}]`).click(), id);
    await g.press('fGo');
    await g.until(async () => { await new Promise((r) => setTimeout(r, 2)); return mine(); });
    await g.press('menu');
    await g.press('sheetSecondary');
    await g.until(async () => await view() === 'title');

    await g.open(id);
    await g.until(mine, 20000);
    if (id === 'arsch') {
      const cards = await g.page.evaluate(() => document.querySelectorAll('.pick').length);
      assert.equal(cards, (await g.saved('arsch')).round.hands[0].length);
      await g.page.evaluate(() => { [...document.querySelectorAll('.pick')].find((b) => !b.disabled)?.click(); });
      await g.press(await g.off('aPlay') ? 'aPass' : 'aPlay');
    } else await g.press(move);
    await g.until(async () => await mine() || await g.shown({ schock: 'sAfter', poker: 'pAfter', arsch: 'aAfter', knack: 'kAfter' }[id]));
    assert.deepEqual(g.errors, []);
    await g.done();
  });
}

test('Einladungslink im schon offenen Spiel öffnet das Fenster mit dem Code', async () => {
  const g = await start();
  await g.page.evaluate(() => { location.hash = '#tisch=ABCDE'; });
  await g.page.waitForFunction(() => document.getElementById('friends').open, null, { timeout: 3000, polling: 50 }).catch(() => {});
  assert.equal(await g.page.evaluate(() => document.getElementById('friends').open && document.getElementById('fCode').value), 'ABCDE');
  assert.deepEqual(g.errors, []);
  await g.done();
});

test('Regeln: Das X oben rechts bleibt beim Schieben stehen und schließt von überall', async () => {
  for (const size of [{ width: 360, height: 640 }, { width: 740, height: 360 }, { width: 1280, height: 800 }]) {
    const g = await start({ size });
    for (let style = 0; style < 4; style++) {
      const spots = [];
      for (const part of [0, 0.5, 1]) {
        await g.page.evaluate(() => document.querySelector('#title [data-rules]').click());
        const spot = await g.page.evaluate((p) => {
          const box = document.getElementById('rules');
          const text = document.getElementById('rulesText');
          text.scrollTop = p * (text.scrollHeight - text.clientHeight);
          const [b, x] = [box, box.querySelector('.close .btn')].map((e) => e.getBoundingClientRect());
          return { x: x.x + x.width / 2, y: x.y + x.height / 2, right: b.right - x.right, top: x.top - b.top, scrolls: text.scrollHeight > text.clientHeight };
        }, part);
        assert.ok(spot.scrolls && spot.right >= 0 && spot.right < 40 && spot.top >= 0 && spot.top < 40, JSON.stringify(spot));
        spots.push(Math.round(spot.y));
        await g.page.mouse.click(spot.x, spot.y); // echter Klick: Es liegt nichts darüber.
        assert.equal(await g.page.evaluate(() => document.getElementById('rules').open), false);
      }
      assert.ok(Math.max(...spots) - Math.min(...spots) <= 1, `X wandert: ${spots}`);
      await g.nextStyle();
    }
    clean(g);
    await g.done();
  }
});

test('Regeln: je Spiel ein Reiter, vorgewählt ist das Spiel, um das es gerade geht', async () => {
  const g = await start({ size: { width: 360, height: 640 } });
  const look = () => g.page.evaluate(() => {
    const on = [...document.querySelectorAll('#rulesTabs [aria-pressed=true]')].map((b) => b.textContent);
    const seen = [...document.querySelectorAll('#rulesText > [data-for]')].filter((p) => p.offsetHeight).map((p) => p.querySelector('h3').textContent);
    return { on, seen, top: document.getElementById('rulesText').scrollTop, height: document.getElementById('rules').offsetHeight };
  });
  const open = (from) => g.page.evaluate((q) => { document.getElementById('rules').close(); document.querySelector(`${q} [data-rules]`).click(); }, from);
  await open('#title');
  const first = await look();
  assert.deepEqual([first.on, first.seen], [['Blackjack'], ['Blackjack']]);
  const names = await g.page.evaluate(() => [...document.querySelectorAll('#rulesTabs button')].map((b) => b.textContent));
  const games = await g.page.evaluate(() => [...document.querySelectorAll('#games button')].map((b) => b.textContent));
  assert.deepEqual(names, [...games, 'Mit Freunden']);
  for (const name of names) {
    await g.page.evaluate(() => { document.getElementById('rulesText').scrollTop = 200; });
    await g.page.locator('#rulesTabs button', { hasText: name }).click();
    assert.deepEqual(await look(), { on: [name], seen: [name], top: 0, height: first.height });
  }
  // Im Hauptmenü zählt das gewählte Spiel, am Tisch das laufende.
  for (const [i, name] of games.entries()) {
    await g.page.evaluate((n) => { document.getElementById('rules').close(); document.querySelectorAll('#games button')[n].click(); }, i);
    await open('#title');
    assert.deepEqual((await look()).seen, [name]);
  }
  await g.page.evaluate(() => document.getElementById('rules').close());
  await g.open('poker');
  await open('nav');
  assert.deepEqual((await look()).seen, ['Poker']);
  clean(g);
  await g.done();
});
