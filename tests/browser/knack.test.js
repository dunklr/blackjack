// Knack im echten Browser: Geber, Tauschen, Schieben, Zumachen, Leben, Menü, Neuladen, Drehen.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close } from './hilfe.js';

after(close);
const clean = async (g) => { assert.deepEqual(g.errors, []); assert.deepEqual(g.outside, []); await g.done(); };
const ready = (g) => g.until(async () => (await g.shown('kTurn')) || (await g.shown('kAfter')));
const tap = (g, i) => g.page.evaluate((n) => document.querySelectorAll('.pick')[n].click(), i);
const all = ['7', '8', '9', '10', 'B', 'D', 'K', 'A'].flatMap((r) => ['schellen', 'herz', 'laub', 'eichel'].map((s) => s + r));
const LOW = [['herz7', 'laub8', 'eichel9'], ['herz8', 'laub9', 'eichel10'], ['herz9', 'laub10', 'eichelB'], ['herz10', 'laubB', 'eichelD'], ['herzB', 'laubD', 'eichelK']];
// Spielstand mit einer Lage von Hand, du bist dran
function save(more = {}, round = {}) {
  const lives = more.lives || [3, 3, 3, 3, 3];
  const r = { phase: 'play', turn: 0, pushes: 0, turns: 5, closer: -1, hands: LOW.map((h, s) => (lives[s] < 0 ? [] : h)), middle: ['schellen7', 'schellen8', 'schellenK'], other: [], gone: [], known: [[], [], [], [], []], ...round };
  const used = [...r.hands.flat(), ...r.middle, ...r.other];
  return { knack: { lives, dealer: 4, streak: 2, best: 2, ...more, round: { ...r, deck: all.filter((c) => !used.includes(c)) } } };
}

test('Geber: beide Wahlen legen den richtigen Stapel in die Mitte', async () => {
  for (const id of ['kKeep', 'kOther']) {
    const g = await start({ saves: { knack: { lives: [3, 3, 3, 3, 3], dealer: 4, streak: 0, best: 0, round: null } } });
    await g.open('knack');
    await ready(g);
    assert.deepEqual([await g.shown('kSwap'), await g.shown('kCards'), await g.text('kMarks')], [false, false, 'G']);
    const { round: { hands: [hand], other } } = await g.saved('knack');
    await g.press(id);
    const { round } = await g.saved('knack');
    if (round) assert.deepEqual([round.hands[0], round.middle], id === 'kKeep' ? [hand, other] : [other, hand]);
    await ready(g);
    await clean(g);
  }
});

test('Eine Karte tauschen: erst mit eigener und mittlerer Karte, alle 32 Karten bleiben da', async () => {
  const g = await start({ saves: save(), size: { width: 402, height: 812 }, touch: true });
  await g.open('knack');
  await ready(g);
  assert.equal(await g.text('kSum'), '9');
  assert.ok(await g.off('kSwap'));
  await tap(g, 2);
  assert.ok(await g.off('kSwap'));
  await tap(g, 3);
  assert.ok(!(await g.off('kSwap')));
  await tap(g, 3); // noch einmal antippen nimmt die Wahl zurück
  assert.ok(await g.off('kSwap'));
  await tap(g, 4);
  await g.press('kSwap');
  const { round } = await g.saved('knack');
  assert.deepEqual([round.hands[0], round.middle], [['herz7', 'schellenK', 'eichel9'], ['schellen7', 'schellen8', 'laub8']]);
  await g.run(900);
  assert.equal(await g.text('kSum'), '10');
  await ready(g);
  await clean(g);
});

test('Alle drei, Zumachen und Aufdecken: Serie, Meldung und Leben stimmen', async () => {
  const g = await start({ saves: save() });
  await g.open('knack');
  await ready(g);
  await g.press('kAll');
  assert.deepEqual((await g.saved('knack')).round.hands[0], ['schellen7', 'schellen8', 'schellenK']);
  assert.equal((await g.saved('knack')).round.closer, 0, 'Alle drei zu tauschen macht zu');
  assert.ok(!(await g.shown('kTurn')));
  await g.until(async () => { if (await g.shown('kTurn')) { await g.press((await g.shown('kClose')) ? 'kClose' : 'kPush'); } return g.shown('kAfter'); });
  const s = await g.saved('knack');
  assert.equal(s.round, null);
  const lost = s.lives.map((n) => 3 - n);
  assert.ok(lost.some((n) => n === 1));
  assert.deepEqual([s.streak, s.best], lost[0] ? [0, 2] : [3, 3]);
  assert.match(await g.text('kMessage'), /verl(ier|or)/);
  assert.equal(await g.text('kNext'), 'Nächste Runde');
  await g.nextStyle(); // Die Meldung wird mit den neuen Namen gebaut.
  assert.match(await g.text('kMessage'), /verlier/);
  await g.press('kNext');
  await ready(g);
  assert.equal((await g.saved('knack')).dealer, 0, 'Der Geber wechselt reihum');
  await clean(g);
});

test('Knack und Feuer decken sofort auf', async () => {
  for (const [hand, middle, text, lives] of [
    [['herzA', 'herzK', 'laub7'], ['schellen7', 'schellen8', 'herzD'], /^Knack! Du hast 31\. Der Wirt hat mit 10 am wenigsten und verliert ein Leben\./, [3, 2, 3, 3, 3]],
    [['herzA', 'laubA', 'eichel7'], ['schellen7', 'schellen8', 'schellenA'], /^Feuer! Du hast drei Asse\. Alle anderen verlieren ein Leben\./, [3, 2, 2, 2, 2]],
  ]) {
    const g = await start({ saves: save({}, { hands: [hand, ['herz7', 'laub8', 'eichel10'], ['laub9', 'laubB', 'herz9'], ['eichel9', 'eichelB', 'herz8'], ['schellen9', 'schellenB', 'laub10']], middle }) });
    await g.open('knack');
    await ready(g);
    await tap(g, 2);
    await tap(g, 5);
    await g.press('kSwap');
    await g.until(() => g.shown('kAfter'));
    assert.match(await g.text('kMessage'), text);
    assert.deepEqual((await g.saved('knack')).lives, lives);
    await clean(g);
  }
});

test('Wer schwimmt und verliert, ist raus: Die Gegner spielen weiter bis zum Ende, dann stehen die Plätze da', async () => {
  const g = await start({ saves: save({ lives: [0, 3, -1, 2, 1] }, { closer: 1, turn: 0, hands: [['herz7', 'laub8', 'eichel7'], ['herzA', 'herzK', 'herz9'], [], ['laubA', 'laubK', 'laub9'], ['eichelA', 'eichelK', 'eichel9']], middle: ['schellen9', 'herz8', 'laub10'] }) });
  await g.open('knack');
  await ready(g);
  assert.equal(await g.text('kLives'), 'schwimmt');
  assert.equal(await g.shown('kClose'), false, 'schon zugemacht');
  await g.press('kPush');
  await g.until(() => g.shown('kAfter'));
  assert.match(await g.text('kMessage'), /^Du hast mit 8 am wenigsten und bist raus\.$/);
  assert.deepEqual([await g.text('kNext'), await g.text('kLives'), await g.shown('kEnd')], ['Nächste Runde', '4. Platz', true]);
  assert.deepEqual((await g.saved('knack')).lives, [-1, 3, -1, 2, 1]);
  await g.press('kNext');
  await g.until(() => g.shown('kSkip'));
  await g.run(400);
  await g.press('menu'); // Mitten im Zuschauen ins Menü und zurück
  await g.until(() => g.shown('title'));
  await g.reload();
  await g.open('knack');
  // Die nächsten Runden kommen von selbst.
  await g.until(() => g.shown('kAfter'));
  assert.match(await g.text('kMessage'), /gewinnt die Partie! Du hast den 4\. Platz\.$/);
  const plates = await g.page.evaluate(() => document.getElementById('kSeats').textContent);
  assert.ok(['1. Platz', '2. Platz'].every((p) => plates.includes(p)) || plates.split('2. Platz').length > 2, plates);
  assert.equal(await g.text('kNext'), 'Neue Partie');
  const s = await g.saved('knack');
  assert.deepEqual([s.lives, s.streak, s.best], [null, 0, 2]);
  await g.press('kNext');
  await ready(g);
  assert.deepEqual((await g.saved('knack')).lives, [3, 3, 3, 3, 3]);
  await clean(g);
});

test('Zum Ergebnis: kürzt ab, vor der nächsten Runde und mitten im Zuschauen', async () => {
  for (const id of ['kEnd', 'kSkip']) {
    const g = await start({ saves: save({ lives: [0, 3, 3, 3, 3] }, { closer: 1, turn: 0, hands: [['herz7', 'laub8', 'eichel7'], ['herzA', 'herzK', 'herz9'], ['schellenA', 'schellen10', 'schellenB'].slice(0, 2).concat('eichel8'), ['laubA', 'laubK', 'laub9'], ['eichelA', 'eichelK', 'eichel9']], middle: ['schellen9', 'herz8', 'laub10'] }) });
    await g.open('knack');
    await ready(g);
    await g.press('kPush');
    await g.until(() => g.shown('kAfter'));
    if (id === 'kSkip') { await g.press('kNext'); await g.until(() => g.shown('kSkip')); await g.run(300); }
    await g.press(id);
    await g.run(4000);
    assert.ok(await g.shown('kAfter'));
    assert.match(await g.text('kMessage'), /gewinnt die Partie! Du hast den 5\. Platz\.$/);
    const s = await g.saved('knack');
    assert.deepEqual([s.lives, s.streak, s.best], [null, 0, 2]);
    await g.press('kNext');
    await ready(g);
    assert.deepEqual((await g.saved('knack')).lives, [3, 3, 3, 3, 3]);
    await clean(g);
  }
});

test('Partie gewinnen', async () => {
  const g = await start({ saves: save({ lives: [1, 0, -1, -1, -1], dealer: 1 }, { hands: [['herzA', 'herzK', 'laub7'], ['laub8', 'eichel7', 'schellen9'], [], [], []], middle: ['schellen7', 'schellen8', 'herzD'] }) });
  await g.open('knack');
  await ready(g);
  await tap(g, 2); await tap(g, 5);
  await g.press('kSwap');
  await g.until(() => g.shown('kAfter'));
  assert.match(await g.text('kMessage'), /ist raus\. Du gewinnst die Partie! Neuer Rekord!$/);
  await clean(g);
});

test('Im ersten Zug ist Zumachen ausgegraut, der Tisch sagt warum; alle drei tauschen macht trotzdem zu', async () => {
  const g = await start({ saves: save({}, { turns: 0 }), size: { width: 320, height: 568 }, touch: true });
  const text = 'Zumachen erst ab dem zweiten Zug';
  await g.open('knack');
  await ready(g);
  assert.deepEqual([await g.off('kClose'), await g.off('kAll'), await g.text('kInfo')], [true, false, text]);
  await tap(g, 0);
  assert.equal(await g.text('kInfo'), text, 'bleibt auch beim Auswählen stehen');
  await g.press('kAll');
  assert.equal((await g.saved('knack')).round.closer, 0);
  await clean(g);
});

test('Ein Gegner hat alle drei getauscht: Seine Karten liegen offen, du bist noch einmal dran', async () => {
  const hands = LOW.map((h) => [...h]);
  hands[3] = ['schellenA', 'schellen10', 'schellen9'];
  const g = await start({ saves: save({}, { hands, closer: 3, open: [3], known: [[], [], [], hands[3], []] }), size: { width: 402, height: 812 } });
  await g.open('knack');
  await ready(g);
  assert.match(await g.text('kInfo'), /hat zugemacht, dein letzter Zug$/);
  assert.equal(await g.shown('kClose'), false);
  await clean(g);
});

test('Menü, Neuladen und Drehen mitten in der Runde ändern keine Karte', async () => {
  const g = await start({ size: { width: 402, height: 812 } });
  await g.open('knack');
  for (let i = 0; i < 9; i++) {
    await ready(g);
    if (await g.shown('kAfter')) { await g.press('kNext'); continue; }
    const before = await g.saved('knack');
    if (i % 3 === 0) { await g.press('menu'); await g.until(() => g.shown('title')); assert.equal(await g.text('play'), 'Weiterspielen'); await g.open('knack'); }
    if (i % 3 === 1) { await g.reload(); await g.open('knack'); }
    if (i % 3 === 2) { await g.page.setViewportSize({ width: 812, height: 402 }); await g.run(1500); await g.page.setViewportSize({ width: 402, height: 812 }); await g.run(1500); }
    await ready(g);
    assert.deepEqual(await g.saved('knack'), before);
    await g.press((await g.shown('kKeep')) ? 'kKeep' : 'kPush');
    // Mitten in der Bewegung ins Menü: Die Runde ist sauber gespeichert.
    if (i === 4) { await g.run(200); await g.press('menu'); await g.until(() => g.shown('title')); await g.open('knack'); }
  }
  await clean(g);
});

test('Beschädigter Spielstand: Hinweis, Serie und Rekord bleiben', async () => {
  for (const bad of [{ lives: [3, 3] }, { lives: [9, 1, 1, 1, 1] }, { round: { phase: 'play' } }]) {
    const g = await start({ saves: { knack: { lives: [3, 3, 3, 3, 3], dealer: 2, streak: 1, best: 3, round: null, ...bad } } });
    await g.open('knack');
    await g.until(() => g.shown('sheet'));
    assert.equal(await g.text('sheetTitle'), 'Spielstand beschädigt');
    await g.press('sheetPrimary');
    await ready(g);
    const s = await g.saved('knack');
    assert.equal(s.best, 3);
    await clean(g);
  }
});
