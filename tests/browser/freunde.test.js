// Gemeinsamer Tisch per Raumcode: mehrere Browser spielen alle Spiele zusammen.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close, computers } from './hilfe.js';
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
// bots: auf welche Plätze der Spielleiter Computer setzt
async function host(wires, more, bots) {
  const g = await start({ wires, size: phone, ...more });
  await g.press('withFriends');
  await type(g, 'fName', 'Max');
  await g.press('fOpen');
  await until([g], async () => /Verbunden/.test((await look(g)).state));
  await computers(g, bots);
  return [g, (await look(g)).code];
}
async function guest(wires, code, name, others, more) {
  const g = await start({ wires, size: phone, hash: `#tisch=${code}`, ...more });
  await type(g, 'fName', name);
  await g.press('fJoin');
  await until([g, ...others], async () => { const s = await look(g); return /Du sitzt/.test(s.state || '') || ['arsch', 'mau', 'schock', 'poker', 'jack', 'roulette', 'knack'].includes(s.view); });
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
const over = async (all) => (await Promise.all(all.map(look))).every((s) => s.next); // Weiter darf jeder.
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
    const { states: { arsch: { places: real } } } = await h.page.evaluate(() => window.__peek('siebzehn-und-vier-tisch'));
    assert.deepEqual(seen, [0, 1, 2].map((s) => real.indexOf(s)));
    const [x, y, z] = await Promise.all(all.map(look));
    assert.ok(x.seats[0].startsWith('Eva') && x.seats[1].startsWith('Tom'), x.seats.join());
    assert.ok(y.seats[0].startsWith('Tom') && y.seats[3].startsWith('Max'), y.seats.join());
    assert.ok(z.seats[2].startsWith('Max') && z.seats[3].startsWith('Eva'), z.seats.join());
    assert.equal(x.round, `Runde ${round}`);
    assert.equal(y.round, `Runde ${round}`);
    if (round < 3) { await all[round].press('aNext'); await until(all, async () => !(await over(all))); }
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
  await a.open('arsch');
  await until([a], async () => { const s = await look(a); return s.turn && s.seats[0].startsWith('Wirt'); });
  await clean([h, a]);
});

// --- Die anderen Spiele: Alle Fenster spielen von selbst, bis die Runde aus ist ---
const PAGES = {
  knack: { label: 'Knack', play: ['kKeep', 'kOther', 'kAll', 'kPush', 'kClose'], next: 'kNext', message: 'kMessage' },
  schock: { label: 'Schock', next: 'sNext', message: 'sMessage', play: ['sSix', 'sStay', 'sRoll'] },
  poker: { label: 'Poker', next: 'pNext', message: 'pMessage', play: ['pRaise', 'pCall', 'pCall', 'pCall', 'pFold'] },
  mau: { label: 'Mau Mau', next: 'mNext', message: 'mMessage', play: ['mau'] },
  jack: { label: 'Blackjack', next: 'jNext', message: 'jMessage', play: ['jBack', 'jYes', 'jNo', 'jSplit', 'jDouble', 'jHit', 'jStand'] },
};
const tap = (g, ids) => g.page.evaluate((list) => {
  const on = (e) => e && e.getBoundingClientRect().width && !e.disabled;
  if (list[0] === 'mau') {
    const id = (i) => document.getElementById(i);
    if (!on(id('mMau'))) return;
    if (Math.random() < 0.6) id('mMau').click();
    const picks = [...document.querySelectorAll('#mCards .pick')].filter(on);
    if (!picks.length) { if (on(id('mDraw'))) id('mDraw').click(); return; }
    picks[Math.floor(Math.random() * picks.length)].click();
    const how = [...document.querySelectorAll('#mSuits .btn'), id('mTurnRound'), id('mPlay')].filter(on);
    if (how.length) how[Math.floor(Math.random() * how.length)].click();
    return;
  }
  const bets = [...document.querySelectorAll('#jBets button')].filter(on);
  if (bets.length) { bets[Math.floor(Math.random() * bets.length)].click(); return; }
  const live = list.map((i) => document.getElementById(i)).filter(on);
  if (live.length) live[Math.floor(Math.random() * live.length)].click();
}, ids);
const ended = (g, page) => g.shown(page.next);
const say = (g, page) => g.text(page.message);
const state = (h, game) => h.page.evaluate((k) => window.__peek('siebzehn-und-vier-tisch').states[k], game);
// Spiel wählen. Läuft schon eins, wechselt erst „… starten“.
const pickGame = (g, game) => g.page.evaluate((k) => {
  document.querySelector(`#fGames [data-id=${k}]`).click();
  if (!document.getElementById('showTable').hidden) document.getElementById('fGo').click();
}, game);

for (const [game, rounds] of [['schock', 7], ['poker', 5], ['jack', 5], ['mau', 4]]) {
  test(`${PAGES[game].label}: drei Leute spielen ${rounds} Runden, die Stände stimmen überein`, async () => {
    const page = PAGES[game];
    const wires = new Broker();
    const [h, code] = await host(wires);
    const a = await guest(wires, code, 'Eva', [h]);
    const b = await guest(wires, code, 'Tom', [h, a], { size: { width: 1280, height: 800 } });
    const all = [h, a, b];
    await pickGame(h, game);
    await h.press('fGo');
    for (let round = 1; round <= rounds; round++) {
      await until(all, async () => { for (const g of all) await tap(g, page.play); return (await Promise.all(all.map((g) => ended(g, page)))).every(Boolean); }, game === 'mau' ? 4000 : 1500); // Mau Mau wird ausgespielt, zu zweit kann das dauern.
      const s = await state(h, game);
      const own = { schock: 'sLids', poker: 'pGold', jack: 'jGold', mau: 'mStreak' }[game];
      const list = { schock: s.lids, poker: s.stacks, jack: s.golds, mau: Array(3).fill(`Tisch ${code}`) }[game];
      // Die Meldung steht schon da, bevor Münzen und Deckel angekommen sind.
      const real = [0, 1, 2].map((i) => String(list[i]));
      const seen = () => Promise.all(all.map((g) => g.text(own)));
      await until(all, async () => String(await seen()) === String(real), 60).catch(() => {});
      assert.deepEqual(await seen(), real, `Runde ${round}`);
      if (game === 'mau') {
        // Alle drei nennen dieselben Plätze.
        const places = await Promise.all(all.map((g) => g.page.evaluate(() => [0, 1, 2, 3, 4].map((x) => (x ? document.querySelector(`#mSeat${x} span`) : document.getElementById('mRole')).textContent))));
        assert.deepEqual([...places[0]].sort(), [1, 2, 3, 4, 5].map((n) => `${n}. Platz`));
        for (const i of [1, 2]) assert.deepEqual(places[i], places[0].map((_, x) => places[0][(x + i) % 5]), `Runde ${round}`);
        assert.equal(await a.text('mBest'), `Runde ${round}`);
      }
      if (game === 'schock') assert.equal(list.reduce((x, y) => x + y, s.pile), 13);
      if (game === 'poker') assert.equal(list.reduce((x, y) => x + y, 0), 500);
      // Jeder darf weitermachen: mal einer, mal alle zugleich. Gezählt wird immer nur eine Runde.
      assert.equal(game === 'poker' ? s.hands : s.rounds, round);
      for (const g of round % 4 ? [all[round % 4 - 1]] : all) await g.press(page.next);
      await until(all, async () => !(await Promise.all(all.map((g) => ended(g, page)))).some(Boolean));
    }
    // Mitten in der Runde lädt ein Gast neu, dann der Spielleiter.
    await a.reload();
    await a.press('withFriends');
    await a.press('fBack');
    await until(all, async () => (await look(a)).view === game);
    await h.reload();
    await h.press('withFriends');
    await h.press('fBack');
    await until(all, async () => /fortsetzen/.test(await h.text('fGo')));
    await h.press('fGo');
    await until(all, async () => { for (const g of all) await tap(g, page.play); return (await Promise.all(all.map((g) => ended(g, page)))).every(Boolean); }, 1500);
    await clean(all);
  });
}

test('Roulette: eine Zahl für alle, jeder mit eigener Kasse; Spielwechsel ohne neuen Code', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  const all = [h, a];
  await pickGame(h, 'roulette');
  await h.press('fGo');
  await until(all, async () => (await look(a)).view === 'roulette' && /Max dreht/.test(await a.text('rOthers')));
  const put = (g, label) => g.page.evaluate((l) => [...document.querySelectorAll('.field')].find((b) => b.firstChild.textContent === l).click(), label);
  await put(h, 'Rot'); await put(h, '0');
  await put(a, 'Schwarz'); await put(a, 'Gerade');
  await until(all, async () => /Eva 100 \(setzt noch\)/.test(await h.text('rOthers')));
  const locked = (g) => g.page.evaluate(() => document.getElementById('rSpin').disabled);
  assert.equal(await locked(h), true, 'Eva ist noch nicht fertig');
  assert.equal(await a.text('rReady'), 'Fertig');
  await a.press('rReady');
  await put(a, 'Rot'); // zählt nicht mehr
  assert.equal(await a.text('rStake'), 'Einsatz 20');
  await until(all, async () => /Eva 100 \(setzt 20\)/.test(await h.text('rOthers')));
  assert.equal(await locked(h), false);
  await a.press('rReady'); // doch noch ändern
  await until(all, async () => locked(h));
  await a.press('rReady');
  await until(all, async () => !(await locked(h)));
  await h.press('rSpin');
  await until(all, async () => (await h.shown('rNext')) && await a.shown('rNext') && !(await a.off('rNext')));
  const s = await state(h, 'roulette');
  assert.deepEqual([await h.text('rGold'), await a.text('rGold')], [String(s.golds[0]), String(s.golds[1])]);
  const [n] = s.history;
  assert.ok((await a.text('rMessage')).startsWith(n ? String(n) : 'Null'));
  const red = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  assert.equal(s.golds[0], 80 + (n === 0 ? 360 : red.has(n) ? 20 : 0));
  assert.equal(s.golds[1], 80 + (n && !red.has(n) ? 20 : 0) + (n && n % 2 === 0 ? 20 : 0));
  // Eva startet die nächste Setzrunde für alle, auch nach dem Neuladen.
  await a.reload();
  await a.press('withFriends');
  await a.press('fBack');
  await until(all, async () => await a.shown('rNext') && !(await a.off('rNext')));
  await a.press('rNext');
  assert.equal(await a.shown('rNext'), false);
  await until(all, async () => await h.shown('rSpin') && await a.shown('rReady'));
  assert.equal(await h.text('rGold'), String(s.golds[0]));
  // Wechsel zu Schocken und wieder zurück
  await h.press('showTable');
  await pickGame(h, 'schock');
  await until(all, async () => (await look(h)).view === 'schock' && (await look(a)).view === 'schock');
  await until(all, async () => { for (const g of all) await tap(g, PAGES.schock.play); return (await Promise.all(all.map((g) => ended(g, PAGES.schock)))).every(Boolean); });
  await h.press('showTable');
  await pickGame(h, 'roulette');
  await until(all, async () => (await look(a)).view === 'roulette' && await a.text('rGold') === '100');
  assert.equal(await h.text('rGold'), '100', 'Nach dem Wechsel fängt alles frisch an');
  assert.equal(await h.saved('roulette'), null, 'Die eigene Kasse bleibt unberührt');
  await clean(all);
});

const spy = (g) => g.page.evaluate(() => {
  window.got = [];
  const { next } = BJ.Link.prototype;
  BJ.Link.prototype.next = async function spied() { const m = await next.call(this); if (m) window.got.push(JSON.parse(JSON.stringify(m))); return m; };
});
const runRound = (all, game, more = game === 'mau' ? 4000 : 1500) => until(all, async () => { for (const g of all) await tap(g, PAGES[game].play); return (await Promise.all(all.map((g) => ended(g, PAGES[game])))).every(Boolean); }, more);

test('Knack: eine ganze Partie mit Neuladen, alle sehen dieselben Leben, fremde Karten bleiben verdeckt', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  const b = await guest(wires, code, 'Tom', [h, a], { size: { width: 1280, height: 800 } });
  const all = [h, a, b];
  await spy(a);
  await pickGame(h, 'knack');
  await h.press('fGo');
  const ends = async () => (await Promise.all(all.map((g) => ended(g, PAGES.knack)))).every(Boolean);
  const mine = (g) => g.page.evaluate(() => { const e = document.getElementById('kLives'); return e.textContent || String(e.querySelectorAll('.heart:not(.empty)').length); });
  let over = false;
  let rounds = 0;
  for (; rounds < 40 && !over; rounds++) {
    // Eva und Max steigen wieder ein, Tom schaut zu.
    await until(all, async () => { for (const g of all) await tap(g, g === b ? [...PAGES.knack.play, 'kWatch'] : [...PAGES.knack.play, 'kIn']); return ends(); }, 2500);
    over = await h.text('kNext') === 'Neue Partie';
    const { lives, fallen } = await state(h, 'knack');
    const place = (s) => 6 - fallen.slice(0, fallen.findIndex((l) => l.includes(s)) + 1).flat().length;
    if (!over) assert.deepEqual(await Promise.all(all.map(mine)), [0, 1, 2].map((s) => (lives[s] < 0 ? `${place(s)}. Platz` : lives[s] ? String(lives[s]) : 'schwimmt')));
    else assert.equal(lives, null);
    assert.equal(await a.text('kBest'), await h.text('kBest'));
    assert.equal(await a.text('kNext'), over ? 'Neue Partie' : 'Nächste Runde');
    if (over) break;
    await all[rounds % 3].press('kNext');
    await until(all, async () => !(await Promise.all(all.map((g) => ended(g, PAGES.knack)))).some(Boolean));
    if (rounds === 0) { await b.reload(); await b.press('withFriends'); await b.press('fBack'); await until(all, async () => (await look(b)).view === 'knack'); }
    if (rounds === 1) {
      await h.reload(); await h.press('withFriends'); await h.press('fBack');
      await until(all, async () => /fortsetzen/.test(await h.text('fGo')));
      await h.press('fGo');
    }
  }
  assert.ok(over && rounds > 2);
  await a.press('kNext');
  await until(all, async () => String(await Promise.all(all.map(mine))) === '3,3,3');
  const got = (await a.page.evaluate(() => window.got)).map((m) => m.view);
  assert.ok(got.length > 20);
  const offered = new Set();
  for (const v of got) {
    if (v.phase !== 'done') for (const hand of v.hands.slice(1)) assert.ok(hand.every((c) => c === '') || (v.closer >= 0 && offered.has(String(hand)))); // Offen liegt nur, was einer komplett aus der Mitte genommen hat.
    offered.add(String(v.middle));
    if (v.phase === 'choose') assert.deepEqual(v.middle, ['', '', '']);
    assert.equal(typeof v.stock, 'number');
  }
  assert.equal(await h.saved('knack'), null, 'Der eigene Spielstand bleibt unberührt');
  await clean(all);
});

test('Knack: Wer ausscheidet, wird einmal gefragt, ob er mit einem Herz wieder einsteigt', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  const b = await guest(wires, code, 'Tom', [h, a]);
  const all = [h, a, b];
  await pickGame(h, 'knack');
  await h.press('fGo');
  await until(all, async () => (await Promise.all(all.map(look))).every((s) => s.view === 'knack'));
  // Setzt beim Spielleiter eine Lage: Ein Computer hat zugemacht, alle anderen haben noch einen Zug.
  const deck = ['7', '8', '9', '10', 'B', 'D', 'K', 'A'].flatMap((r) => ['schellen', 'herz', 'laub', 'eichel'].map((s) => s + r));
  const back = async () => { await h.reload(); await h.press('withFriends'); await h.press('fBack'); await until(all, async () => /fortsetzen/.test(await h.text('fGo'))); await h.press('fGo'); };
  const craft = async (lives, hands, closer, returns = [0, 0, 0, 0, 0], turn = 0) => {
    const middle = ['schellen7', 'laub9', 'eichel8'];
    const full = hands.map((t) => (t ? t.split(' ') : []));
    const round = { phase: 'play', turn, pushes: 0, turns: 9, closer, open: [], hands: full, known: [[], [], [], [], []], middle, other: [], gone: [], deck: deck.filter((c) => !middle.includes(c) && !full.flat().includes(c)) };
    await h.page.evaluate((k) => {
      const t = window.__peek('siebzehn-und-vier-tisch');
      t.states.knack = k;
      localStorage.setItem('siebzehn-und-vier-tisch', JSON.stringify(t));
      Storage.prototype.setItem = () => {};
    }, { lives, dealer: lives.findLastIndex((n) => n >= 0), round, rounds: 5, fallen: [lives.flatMap((n, s) => (n < 0 ? [s] : []))], returns });
    await back();
  };
  const push = (done) => until(all, async () => { for (const g of all) await tap(g, ['kPush']); return done(); });
  const shown = async (g, text) => text.test(await say(g, PAGES.knack)) && g.shown('kMessage');
  const LAST = 'schellenA schellenK schellen9';

  // Max und Eva scheiden zugleich aus. Max steigt wieder ein, Eva nicht, Tom wird nicht gefragt.
  await craft([0, 0, 2, -1, 3], ['herz7 laub8 eichel9', 'herz9 laub7 eichel7', 'herzA herzK laub10', '', LAST], 4);
  await push(async () => await h.shown('kIn') && await a.shown('kIn'));
  assert.equal(await b.shown('kIn'), false);
  assert.match(await say(b, PAGES.knack), /überlegen noch, ob sie wieder einsteigen/);
  assert.equal(await h.shown('kAfter'), false, 'erst antworten alle');
  await a.press('kWatch');
  await until(all, () => shown(h, /wieder einsteigen\?$/));
  await back(); // Der Spielleiter lädt neu: Die offene Frage kommt wieder.
  await until(all, () => h.shown('kIn'));
  await until(all, async () => { if (await a.shown('kWatch')) await a.press('kWatch'); return !(await a.shown('kWatch')); });
  await h.press('kIn');
  await until(all, () => h.shown('kAfter'));
  await until(all, async () => await shown(a, /Max steigt mit einem Herz wieder ein\./) && await shown(b, /Max steigt/));
  assert.deepEqual((await state(h, 'knack')).lives, [1, -1, 2, -1, 3]);
  assert.deepEqual([await a.text('kLives'), await h.page.evaluate(() => document.querySelectorAll('#kLives .heart:not(.empty)').length)], ['4. Platz', 1]);

  // Nur Max bleibt übrig: Eva wird erst gefragt, dann geht es weiter.
  const two = ['herzA herzK laub10', 'herz9 laub7 eichel7', '', '', ''];
  await craft([3, 0, -1, -1, -1], two, 0, undefined, 1);
  await push(() => a.shown('kIn'));
  await until(all, () => shown(h, /Eva überlegt noch wegen des Wiedereinstiegs\.$/));
  assert.doesNotMatch(await say(h, PAGES.knack), /gewinn/);
  assert.equal(await a.shown('kAfter'), false, 'erst antworten, dann weiter');
  await a.press('kIn');
  await until(all, async () => await h.shown('kAfter') && await a.shown('kAfter'));
  assert.deepEqual([(await state(h, 'knack')).lives, await h.text('kNext')], [[3, 1, -1, -1, -1], 'Nächste Runde']);
  // Lehnt Eva ab oder war sie schon einmal wieder dabei, ist die Partie vorbei.
  for (const returns of [undefined, [0, 1, 0, 0, 0]]) {
    await craft([3, 0, -1, -1, -1], two, 0, returns, 1);
    await push(async () => await a.shown('kWatch') || await h.shown('kAfter'));
    assert.equal(await a.shown('kWatch'), !returns);
    if (!returns) await a.press('kWatch');
    await until(all, () => h.shown('kAfter'));
    await until(all, () => shown(a, /Max gewinnt die Partie! Du hast den 2\. Platz\.$/));
    assert.equal(await a.text('kNext'), 'Neue Partie');
    assert.match(await say(h, PAGES.knack), /Du gewinnst die Partie!$/);
    assert.deepEqual([(await state(h, 'knack')).lives, await h.text('kNext')], [null, 'Neue Partie']);
  }
  await clean(all);
});

test('Fünf Leute spielen der Reihe nach alle Spiele am selben Tisch, niemand bekommt Verdecktes', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const all = [h];
  for (const n of ['Eva', 'Tom', 'Ida', 'Ben']) all.push(await guest(wires, code, n, all));
  await spy(all[1]);
  await h.press('fGo');
  await playRound(all);
  for (const game of ['knack', 'schock', 'poker', 'jack', 'mau']) {
    await h.press('showTable');
    await pickGame(h, game);
    await until(all, async () => (await Promise.all(all.map(look))).every((s) => s.view === game));
    for (let i = 0; i < 2; i++) {
      await runRound(all, game, 2500);
      if (!i) { await h.press(PAGES[game].next); await until(all, async () => !(await Promise.all(all.map((g) => ended(g, PAGES[game])))).some(Boolean)); }
    }
  }
  // Jedes Handy hat fürs Profil dasselbe gezählt: gleich viele Runden, und je Runde höchstens einen Sieger.
  const counts = await Promise.all(all.map((g) => g.page.evaluate(() => window.__peek('siebzehn-und-vier-profil').friends)));
  const sum = (game, i) => counts.reduce((n, c) => n + (c[game]?.[i] || 0), 0);
  for (const [game, rounds] of Object.entries({ arsch: 1, mau: 2, blackjack: 2 })) assert.deepEqual(counts.map((c) => c[game]?.[0]), Array(5).fill(rounds), game);
  assert.deepEqual([sum('arsch', 1), sum('mau', 1)], [1, 2]);
  assert.equal(counts.filter((c) => c.arsch[2] === 1).length, 3, 'Vize-Arschloch und Arschloch haben keine Serie');
  assert.deepEqual([...new Set(counts.map((c) => c.poker?.[0]))], [2]);
  assert.ok(sum('poker', 1) >= 1 && sum('knack', 2) >= 1, JSON.stringify(counts));
  const got = await all[1].page.evaluate(() => window.got);
  const of = (g) => got.filter((m) => m.game === g).map((m) => m.view);
  assert.ok(of('schock').length > 9 && of('poker').length > 9 && of('jack').length > 9);
  assert.ok(of('mau').length > 9);
  for (const v of of('mau')) { assert.equal(typeof v.stock, 'number'); assert.ok(v.pile.length <= 4 && v.counts.every(Number.isInteger)); if (v.phase !== 'done') assert.equal(v.open, null); }
  for (const v of of('schock')) {
    if (v.phase === 'done') continue;
    // Den Wurf des Beginners haben alle offen gesehen, bevor feststand, dass es sein letzter ist.
    v.players.forEach((p, s) => { if (s !== v.begin && p.used && p.used >= v.limit) p.dice.forEach((d, i) => assert.ok(!d || p.held[i], JSON.stringify([v.limit, p]))); });
  }
  for (const v of of('poker')) if (v.phase !== 'done') v.players.slice(1).forEach((p) => { if (Array.isArray(p.cards)) assert.ok(v.players.filter((q) => (Array.isArray(q.cards) ? q.cards.length : q.cards) && !q.folded && q.stack).length <= 1); });
  for (const v of of('jack')) { assert.equal(v.deck, undefined); if (v.phase === 'play') assert.equal(v.bank.length, 1); if (v.phase === 'bet') assert.deepEqual(v.bets.slice(1), [0, 0, 0, 0]); }
  await clean(all);
});

for (const game of ['schock', 'poker', 'jack', 'mau']) {
  test(`${PAGES[game].label}: Gast friert ein, der Computer übernimmt; später dazugekommen spielt er wieder mit`, async () => {
    const wires = new Broker();
    const [h, code] = await host(wires);
    await pickGame(h, game);
    await h.press('fGo');
    const a = await guest(wires, code, 'Eva', [h]);
    await until([h, a], async () => (await look(a)).view === game);
    // Nur beim Spielleiter vergeht Zeit.
    await until([h], async () => { await tap(h, PAGES[game].play); return h.shown(PAGES[game].next); }, 2500);
    await until([h, a], async () => ended(a, PAGES[game]));
    await h.press(PAGES[game].next);
    await runRound([h, a], game);
    await clean([h, a]);
  });
}

test('Schock: Ein Gast startet die nächste Runde, auch nach dem Neuladen, als Zuschauer und bevor beim Spielleiter alles steht', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  await pickGame(h, 'schock');
  await h.press('fGo');
  const a = await guest(wires, code, 'Eva', [h]);
  let all = [h, a];
  const { next, play } = PAGES.schock;
  const rounds = async () => (await state(h, 'schock')).rounds;
  const running = async (n) => { await until(all, async () => (await state(h, 'schock')).round !== null); assert.equal(await rounds(), n); };
  const end = () => until(all, async () => { for (const g of all) await tap(g, play); return (await Promise.all(all.map((g) => g.shown(next)))).every(Boolean); }, 1500);
  await end();
  assert.equal(await a.text(next), await h.text(next));
  assert.doesNotMatch(await say(a, PAGES.schock), /macht weiter/);
  // Eva lädt neu und macht weiter.
  await a.reload();
  await a.press('withFriends');
  await a.press('fBack');
  await until(all, () => a.shown(next));
  await a.press(next);
  await running(1);
  // Bei Eva steht schon alles, beim Spielleiter läuft die Bewegung noch.
  await until(all, async () => { for (const g of all) await tap(g, play); return (await state(h, 'schock')).round === null; }, 1500);
  await until([a], () => a.shown(next));
  assert.equal(await h.shown(next), false);
  await a.press(next);
  assert.equal(await a.shown(next), false);
  await running(2);
  // Tom ist neu dabei. Legt Eva währenddessen das Handy weg, macht er weiter.
  const b = await guest(wires, code, 'Tom', all);
  all = [h, a, b];
  await end();
  await b.press(next);
  await running(3);
  await end();
  assert.equal(await rounds(), 4);
  await clean(all);
});

test('Blackjack: Wer dazukommt, während gesetzt wird, setzt selbst', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  await pickGame(h, 'jack');
  await h.press('fGo');
  await until([h], async () => h.shown('jBets'));
  const a = await start({ wires, size: phone, hash: `#tisch=${code}` });
  await type(a, 'fName', 'Eva');
  await a.press('fJoin');
  await until([h, a], async () => a.shown('jBets'));
  await a.page.evaluate(() => document.querySelector('#jBets [data-bet="50"]').click());
  await until([h, a], async () => (await state(h, 'jack')).round.bets[1] === 50);
  await runRound([h, a], 'jack');
  await clean([h, a]);
});

test('Spielleiter wechselt, während ein Gast am Zug ist', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  await pickGame(h, 'poker');
  await h.press('fGo');
  await until([h, a], async () => { await tap(h, ['pCall']); return a.shown('pTurn'); });
  await h.press('showTable');
  await pickGame(h, 'jack');
  await until([h, a], async () => (await look(h)).view === 'jack' && (await look(a)).view === 'jack');
  await h.press('showTable');
  await pickGame(h, 'poker');
  await until([h, a], async () => { await tap(h, ['pCall']); return (await look(h)).view === 'poker' && a.shown('pTurn'); });
  await runRound([h, a], 'poker');
  await clean([h, a]);
});

test('Blackjack: Zeigt die Bank ein Ass, entscheidet jeder selbst über die Versicherung', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  await pickGame(h, 'jack');
  // Die Bank beginnt mit einem Ass: Es kommt als sechste Karte vom Stapel.
  await h.page.evaluate(() => {
    const { deal } = BJ.Jack.prototype;
    BJ.Jack.prototype.deal = function rigged() {
      const { rng } = this;
      for (;;) {
        const before = { golds: [...this.golds], bets: [...this.bets] };
        deal.call(this);
        if (this.bank[0].rank === 'A') return;
        Object.assign(this, before, { phase: 'bet', hands: [[], [], [], [], []], bank: [], result: null, turn: -1, rng });
      }
    };
  });
  await h.press('fGo');
  await until([h, a], async () => await h.shown('jBets') && a.shown('jBets'));
  for (const g of [h, a]) await g.page.evaluate(() => document.querySelector('#jBets [data-bet="50"]').click());
  await until([h, a], async () => await h.shown('jInsure') && a.shown('jInsure'));
  assert.equal(await a.text('jYes'), 'Versichern 25');
  await a.press('jYes');
  assert.equal(await a.text('jGold'), '25');
  await until([h, a], async () => (await state(h, 'jack')).round.insured[1] === 25);
  // Der Spielleiter lädt neu, bevor er sich entschieden hat.
  await h.reload();
  await h.press('withFriends');
  await h.press('fBack');
  await until([h, a], async () => /fortsetzen/.test(await h.text('fGo')));
  await h.press('fGo');
  await until([h, a], async () => h.shown('jInsure'));
  await h.press('jNo');
  await runRound([h, a], 'jack');
  await until([h, a], async () => (await a.text('jGold')) === String((await state(h, 'jack')).golds[1]));
  await clean([h, a]);
});

test('Roulette: Drehen geht erst, wenn alle fertig sind oder passen, jede Runde neu; wer weg ist, zählt nicht', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  const b = await guest(wires, code, 'Tom', [h, a]);
  const all = [h, a, b];
  const locked = () => h.page.evaluate(() => document.getElementById('rSpin').disabled);
  const can = (g) => g.page.evaluate(() => { const e = document.getElementById('rReady'); return e.getBoundingClientRect().width > 0 && !e.disabled; }); // gesperrt, bis die Runde bei ihm angekommen ist
  await pickGame(h, 'roulette');
  await h.press('fGo');
  for (let round = 0; round < 2; round++) {
    await until(all, async () => await can(a) && await can(b) && /setzt noch.*setzt noch/.test(await h.text('rOthers')));
    assert.equal(await a.text('rReady'), 'Passen');
    assert.equal(await locked(), true);
    await a.press('rReady');
    await until(all, async () => /Eva 100 \(passt\)/.test(await h.text('rOthers')));
    assert.equal(await locked(), true, 'Tom fehlt noch');
    await b.press('rReady');
    await until(all, async () => !(await locked()));
    await h.press('rSpin');
    await until(all, async () => await h.shown('rNext') && /nichts gesetzt/.test(await a.text('rMessage') || ''));
    await h.press('rNext');
  }
  await until(all, async () => await can(a) && can(b));
  // Zurück ins selbe Spiel: Die alte Antwort gilt nicht mehr.
  await a.press('rReady');
  await b.press('rReady');
  await until(all, async () => !(await locked()));
  await h.press('showTable');
  await pickGame(h, 'poker');
  await until(all, async () => (await look(a)).view === 'poker' && (await look(b)).view === 'poker');
  await h.press('showTable');
  await pickGame(h, 'roulette');
  await until([h], async () => h.shown('rSpin'));
  assert.equal(await locked(), true);
  await until(all, async () => await can(a) && can(b));
  await b.press('rReady');
  await until(all, async () => /Tom 100 \(passt\)/.test(await h.text('rOthers')));
  assert.equal(await locked(), true);
  // Eva und Tom frieren ein. Ganz allein braucht der Spielleiter einen eigenen Einsatz.
  await until([h], async () => !/setzt noch|passt/.test(await h.text('rOthers')));
  assert.equal(await locked(), true);
  await h.page.evaluate(() => document.querySelectorAll('.field')[8].click());
  assert.equal(await locked(), false);
  await clean(all);
});

test('Beim Poker ausgeschieden: Nach dem Spielwechsel fangen alle frisch an, auch zurück beim Poker', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  const all = [h, a];
  // Der Spielleiter hat schon alles verloren.
  await h.page.evaluate(() => {
    const { start } = BJ.Poker.prototype;
    let once = false;
    BJ.Poker.prototype.start = function rigged() {
      if (!once) { once = true; this.players[0].stack = 0; this.players[2].stack += 100; }
      return start.call(this);
    };
  });
  await pickGame(h, 'poker');
  await h.press('fGo');
  await until(all, async () => a.shown('pTurn'));
  assert.equal(await h.text('pBet'), 'Du bist raus');
  await h.press('showTable');
  await pickGame(h, 'jack');
  await until(all, async () => await h.shown('jBets') && a.shown('jBets'));
  assert.deepEqual([await h.text('jGold'), await a.text('jGold')], ['100', '100']);
  // Alles gesetzt und mitten in der Runde gewechselt: Auch das zählt danach nicht mehr.
  await h.page.evaluate(() => document.querySelector('#jBets [data-bet="all"]').click());
  await until(all, async () => (await h.text('jGold')) === '0');
  await h.press('showTable');
  await pickGame(h, 'poker');
  await until(all, async () => (await look(h)).view === 'poker' && (await look(a)).view === 'poker');
  await runRound(all, 'poker');
  const { hands, stacks } = await state(h, 'poker');
  assert.equal(hands, 1);
  assert.equal(stacks.reduce((x, y) => x + y, 0), 500);
  await h.press('showTable');
  await pickGame(h, 'jack');
  await until(all, async () => await h.shown('jBets') && a.shown('jBets'));
  assert.deepEqual([await h.text('jGold'), await a.text('jGold'), await a.text('jRound')], ['100', '100', 'Runde 1']);
  await clean(all);
});

test('Spielwahl am Tisch: auswählen allein wechselt nichts, erst „starten“', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  const all = [h, a];
  const open = (g) => g.page.evaluate(() => document.getElementById('fGames').open);
  assert.ok(!(await a.shown('fPick')), 'Gäste wählen nicht');
  await h.page.click('#fPick');
  assert.ok(await open(h));
  await h.page.click('#fGames [data-id=poker]');
  assert.ok(!(await open(h)));
  assert.deepEqual([await h.text('fGame'), await h.text('fGo')], ['Poker', 'Poker starten']);
  await h.page.click('#fGo');
  await until(all, async () => (await look(h)).view === 'poker' && (await look(a)).view === 'poker');

  await h.press('showTable');
  assert.ok(!(await h.shown('fGo')));
  await h.page.click('#fPick');
  await h.page.click('#fGames [data-id=schock]');
  assert.equal(await h.text('fGo'), 'Schock starten');
  assert.match(await h.text('fState'), /endet das laufende Spiel/);
  for (let i = 0; i < 20; i++) for (const g of all) await g.run(100);
  assert.deepEqual([(await look(h)).view, (await look(a)).view], ['poker', 'poker']);
  await h.press('fClose'); // Weiterspielen verwirft die Auswahl
  await h.press('showTable');
  assert.equal(await h.text('fGame'), 'Poker');
  assert.ok(!(await h.shown('fGo')));
  await h.page.click('#fPick');
  await h.page.click('#fGames [data-id=schock]');
  await h.page.click('#fGo');
  await until(all, async () => (await look(h)).view === 'schock' && (await look(a)).view === 'schock');
  await clean(all);
});

test('Stil wechseln nach einem gemeinsamen Spiel: kein Fehler, alles wechselt mit', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  const all = [h, a];
  const view = (g) => g.page.evaluate(() => document.body.dataset.view);
  const pick = (game) => pickGame(h, game);
  const to = async (game) => { await h.press('showTable'); await pick(game); await until(all, async () => await view(h) === game && await view(a) === game); };
  await pick('roulette');
  await h.press('fGo');
  await until(all, async () => await view(a) === 'roulette' && !(await a.off('rReady')));
  for (const g of all) await g.page.evaluate(() => document.querySelector('#board .field').click());
  await a.press('rReady');
  await until(all, async () => !(await h.off('rSpin')));
  await h.press('rSpin');
  await until(all, async () => !(await h.off('rNext')));
  await to('jack');
  await to('roulette');
  for (const g of all) await g.nextStyle();
  assert.deepEqual([h.errors, a.errors], [[], []], 'Roulette');
  await to('jack');
  await until(all, async () => {
    for (const g of all) {
      if (await g.shown('jBets')) await g.page.evaluate(() => document.querySelector('#jBets .btn').click());
      if (await g.shown('jInsure')) await g.press('jNo');
      if (await g.shown('jMoves')) await g.press('jStand');
    }
    return h.shown('jAfter');
  });
  for (const g of all) {
    await g.press('menu');
    await g.press('sheetSecondary');
  }
  await until(all, async () => await view(h) === 'title' && await view(a) === 'title');
  for (const g of all) {
    const before = await g.page.evaluate(() => document.body.dataset.style);
    await g.nextStyle();
    assert.notEqual(await g.page.evaluate(() => document.body.dataset.style), before);
  }
  await clean(all);
});

test('Roulette: Spielleiter lädt neu, während er die Einsätze einsammelt; der Gast kann danach wieder setzen', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  const all = [h, a];
  await h.page.evaluate(() => document.querySelector('#fGames [data-id=roulette]').click());
  await h.press('fGo');
  await until(all, async () => !(await a.off('rReady')));
  await h.page.evaluate(() => document.querySelector('#board .field').click());
  await a.press('rReady');
  await until(all, async () => !(await h.off('rSpin')));
  await a.page.evaluate(() => { window.act = BJ.Room.prototype.act; BJ.Room.prototype.act = () => {}; }); // Der Einsatz des Gastes bleibt unterwegs hängen.
  await h.press('rSpin');
  await until(all, async () => /Nichts geht mehr/.test(await a.text('rOthers')));
  await h.reload();
  await h.press('withFriends');
  await h.press('fBack');
  await until(all, () => h.shown('fGo'));
  await a.page.evaluate(() => { BJ.Room.prototype.act = window.act; });
  await h.press('fGo');
  await until(all, async () => !(await a.off('rReady')), 200);
  await clean(all);
});

test('Jeder Gast hat die Hand der Figur, als die ihn die anderen sehen, in jedem Spiel und Stil', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const watch = (g) => g.page.evaluate(() => {
    const { render } = BJ.Scene.prototype;
    BJ.Scene.prototype.render = function spied(now) {
      render.call(this, now);
      const own = this.figure < 0 ? this.style.hand : this.style.rivals[this.figure].hand;
      const last = window.hand = { figure: this.figure, style: this.style.id, fits: this.kit.hand === this.kit.hands[this.figure], main: own.main, others: [...this.guests || [], ...this.heads].map((g) => g.index).filter((i) => i !== BJ.BANK).sort().join() };
      return last;
    };
  });
  const a = await guest(wires, code, 'Eva', [h]);
  const b = await guest(wires, code, 'Tom', [h, a]);
  const all = [h, a, b];
  for (const g of all) await watch(g);
  const figures = () => Promise.all(all.map((g) => g.page.evaluate(() => window.hand && window.hand.fits && window.hand.figure)));
  await h.press('fGo');
  for (const game of ['arsch', 'schock', 'poker', 'jack', 'roulette', 'luegen', 'mau', 'knack']) {
    if (game !== 'arsch') { await h.press('showTable'); await pickGame(h, game); }
    await until(all, async () => (await Promise.all(all.map(look))).every((s) => s.view === game));
    await until(all, async () => String(await figures()) === '-1,0,1', 30);
    // Die Gäste sehen den Gastgeber als seine eigene Figur, niemand sitzt doppelt da.
    if (game !== 'roulette') await until(all, async () => String(await Promise.all(all.map((g) => g.page.evaluate(() => window.hand.others.replaceAll(',', ''))))) === '0123,1235,0235', 30);
  }
  // Stilwechsel mitten im Spiel: dieselbe Figur, andere Hand
  await b.nextStyle();
  await until(all, async () => (await b.page.evaluate(() => window.hand.style)) !== 'mittelalter', 30);
  assert.deepEqual(await figures(), [-1, 0, 1]);
  // Zurück im Menü und allein ist es wieder die eigene.
  await a.press('menu');
  await a.press('sheetSecondary');
  await until(all, async () => (await look(a)).view === 'title');
  await a.open('poker');
  await until(all, async () => (await figures())[1] === -1, 60);
  await clean(all);
});

test('Blackjack: Die Bank sitzt oben in der Mitte, die Spieler im Halbkreis darum, nichts ragt aus dem Bild', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'WWWWWWWWWW', [h], { size: { width: 320, height: 568 } });
  const b = await guest(wires, code, 'Tom', [h, a], { size: { width: 812, height: 375 } });
  const all = [h, a, b];
  await pickGame(h, 'jack');
  await h.press('fGo');
  const check = async () => {
    for (const g of all) {
      const s = await g.page.evaluate(() => {
        const box = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.bottom, left: r.left, right: r.right, width: r.width }; };
        return { W: innerWidth, bank: box('jBank'), seats: [1, 2, 3, 4].map((n) => box(`jSeat${n}`)), notes: [1, 2, 3, 4].map((n) => box(`jNote${n}`)).filter((r) => r.width) };
      });
      assert.ok(Math.abs(s.bank.x - s.W / 2) < 6, 'Bank in der Mitte');
      const [lowL, upL, upR, lowR] = s.seats;
      assert.ok(s.bank.y < upL.y && upL.y < lowL.y && Math.abs(upL.y - upR.y) < 2 && Math.abs(lowL.y - lowR.y) < 2, 'Halbkreis');
      assert.ok(upL.x <= lowL.x + 12 && lowL.x < s.bank.x && s.bank.x < lowR.x && lowR.x <= upR.x + 12, 'links und rechts');
      for (const r of [...s.seats, ...s.notes]) assert.ok(r.left >= 0 && r.right <= s.W, `abgeschnitten: ${JSON.stringify(r)}`);
    }
  };
  await until(all, async () => (await Promise.all(all.map((g) => g.shown('jBets')))).every(Boolean));
  await check();
  await until(all, async () => { for (const g of all) await tap(g, PAGES.jack.play); return (await Promise.all(all.map((g) => ended(g, PAGES.jack)))).every(Boolean); }, 1500);
  await check();
  // Im Querformat liegen Meldung und Knöpfe rechts neben allen Karten.
  const [cards, text] = await b.page.evaluate(() => {
    const [seat, message] = ['jSeat4', 'jMessage'].map((id) => document.getElementById(id).getBoundingClientRect());
    return [seat.x + seat.width / 2 + 23 * parseFloat(document.documentElement.style.getPropertyValue('--u')), message.left]; // Die Karten reichen 23 Kunstpixel zur Seite.
  });
  assert.ok(text >= cards, 'Meldung rechts neben den Karten');
  await clean(all);
});

// Setzt 10 und hält, damit außer den Vorgaben niemand pleite geht.
const careful = (g) => g.page.evaluate(() => {
  for (const q of ['#jBets [data-bet="10"]', '#jNo', '#jStand']) { const e = document.querySelector(q); if (e.getBoundingClientRect().width) { e.click(); return; } }
});

test('Blackjack: Wer pleite ist, wird vor der nächsten Runde gefragt: mitspielen mit 100 oder zuschauen', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  const b = await guest(wires, code, 'Tom', [h, a], { size: { width: 812, height: 375 } });
  const all = [h, a, b];
  await pickGame(h, 'jack');
  // Wer in __broke steht, hat nach der Runde nichts mehr.
  const rig = () => h.page.evaluate(() => {
    const { settle } = BJ.Jack.prototype;
    window.__broke = [];
    BJ.Jack.prototype.settle = function rigged() { settle.call(this); for (const s of window.__broke) this.golds[s] = 0; };
  });
  const broke = (seats) => h.page.evaluate((l) => { window.__broke = l; }, seats);
  const finish = () => until(all, async () => { for (const g of all) await careful(g); return (await Promise.all(all.map((g) => ended(g, PAGES.jack)))).every(Boolean); }, 1500);
  await rig();
  await broke([0, 1, 2, 3]); // die drei und ein Computer
  await h.press('fGo');
  await finish();
  assert.match(await say(a, PAGES.jack), /(du|Du).* pleite\./);
  for (const g of all) assert.equal(await g.shown('jBroke'), false); // Gefragt wird erst, wenn es weitergeht.
  await h.press('jNext');
  await until(all, async () => (await Promise.all(all.map((g) => g.shown('jBroke')))).every(Boolean));
  for (const g of all) { assert.equal(await g.shown('jBets'), false); assert.match(await g.text('jInfo'), /mitspielen oder zuschauen/); }
  assert.equal((await state(h, 'jack')).golds[3], 100); // Der Computer steigt von selbst wieder ein.
  // Max und Tom spielen weiter, Eva schaut zu.
  await a.press('jWatch');
  await until(all, async () => /Du schaust zu/.test(await a.text('jBet')) && (await state(h, 'jack')).round.out[1]);
  await b.press('jBack');
  assert.equal(await b.text('jGold'), '100');
  assert.equal(await b.shown('jBets'), true);
  // Der Gastgeber lädt neu, bevor er sich entschieden hat: Er wird wieder gefragt, Evas Wahl bleibt.
  await h.reload();
  await rig();
  await h.press('withFriends');
  await h.press('fBack');
  await until(all, async () => /fortsetzen/.test(await h.text('fGo')));
  await h.press('fGo');
  await until(all, async () => h.shown('jBroke'));
  await h.press('jBack');
  await until(all, async () => b.shown('jBroke')); // Sein Einsatz lag noch nicht, also fragt es auch Tom noch einmal.
  await b.press('jBack');
  await broke([2]); // Tom geht ein zweites Mal pleite.
  await finish();
  assert.doesNotMatch(await say(a, PAGES.jack), /Du (gewinnst|verlierst|bist)|dein Einsatz/i);
  assert.match(await h.page.evaluate(() => document.getElementById('jSeat1').textContent), /schaut zu/);
  await h.press('jNext');
  await until(all, async () => await b.shown('jBroke') && h.shown('jBets')); // Er wird wieder gefragt, Eva nicht.
  assert.equal(await a.shown('jBroke'), false);
  assert.equal(await a.shown('jBets'), false);
  await b.press('jWatch');
  await broke([0]);
  await h.page.evaluate(() => document.querySelector('#jBets [data-bet="25"]').click());
  await finish();
  await h.press('jNext');
  await until(all, async () => h.shown('jBroke'));
  await h.press('jWatch');
  await finish();
  // Alle drei schauen zu: Der Gastgeber kann von vorn anfangen, dann sind alle wieder dabei.
  assert.equal(await h.text('jNext'), 'Neu anfangen');
  await broke([]);
  await h.press('jNext');
  await until(all, async () => (await Promise.all(all.map((g) => g.shown('jBets')))).every(Boolean));
  for (const g of all) assert.equal(await g.text('jGold'), '100');
  // Ein anderes Spiel holt Zuschauer ebenfalls zurück.
  await broke([1]);
  await finish();
  await h.press('jNext');
  await until(all, async () => a.shown('jBroke'));
  await a.press('jWatch');
  await until(all, async () => /schaust zu/.test(await a.text('jBet')));
  await h.press('showTable');
  await pickGame(h, 'poker');
  await until(all, async () => (await look(a)).view === 'poker');
  assert.match(await a.text('pGold'), /^(9[89]|100)$/);
  await clean(all);
});

test('Blackjack: Wer pleite ist und weggeht, für den steigt der Computer wieder ein', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  await pickGame(h, 'jack');
  await h.page.evaluate(() => { const { settle } = BJ.Jack.prototype; BJ.Jack.prototype.settle = function rigged() { settle.call(this); this.golds[1] = 0; }; });
  await h.press('fGo');
  await until([h, a], async () => { for (const g of [h, a]) await careful(g); return (await Promise.all([h, a].map((g) => ended(g, PAGES.jack)))).every(Boolean); }, 1500);
  await h.press('jNext');
  await until([h, a], async () => await a.shown('jBroke') && h.shown('jBets'));
  await h.page.evaluate(() => document.querySelector('#jBets [data-bet="25"]').click());
  await a.done();
  await until([h], async () => (await state(h, 'jack')).round?.hands[1].length > 0);
  assert.equal((await state(h, 'jack')).round.out[1], false);
  await clean([h]);
});

test('Der Name des Spiels steht oben in der Mitte, auch nach dem Wechsel und auf Englisch, allein nicht', async () => {
  const wires = new Broker();
  const [h, code] = await host(wires);
  const a = await guest(wires, code, 'Eva', [h]);
  const all = [h, a];
  const title = (g) => g.page.evaluate(() => { const e = document.getElementById('gameTitle'); const b = e.getBoundingClientRect(); return b.width ? { text: e.textContent, lit: e.classList.contains('new'), middle: Math.abs(b.left + b.right - innerWidth) < 3 } : null; });
  const named = (text) => until(all, async () => (await Promise.all(all.map(title))).every((t) => t && t.text === text && t.lit && t.middle));
  assert.equal(await title(h), null, 'vor dem Start noch nicht');
  await h.press('fGo');
  await named('Arschloch');
  await h.press('showTable');
  await h.page.evaluate(() => document.querySelector('#fGames [data-id=luegen]').click());
  assert.equal((await title(h)).text, 'Arschloch', 'erst beim Starten wechselt der Name');
  await h.press('fGo');
  await named('Lügen');
  await a.press('menu');
  await a.press('sheetSecondary');
  await until(all, async () => (await look(a)).view === 'title');
  assert.equal(await title(a), null, 'wer aufsteht, sieht ihn nicht mehr');
  await a.page.evaluate(() => document.querySelector('#langs [data-id=en]').click());
  await a.open('luegen');
  await a.run(500);
  assert.equal(await title(a), null, 'allein steht er nicht da');
  await clean(all);
});
