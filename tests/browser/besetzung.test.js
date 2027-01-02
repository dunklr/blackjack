// Besetzung am gemeinsamen Tisch: Computer einzeln dazu und weg, leere Plätze, Mitspieler mitten in der Runde, in allen Spielen.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close, computers } from './hilfe.js';
import { Broker } from '../vermittler.js';

after(close);
const phone = { width: 402, height: 812 };
// Anfang der Kennungen, Knopf für die nächste Runde, Text beim Gast und die Knöpfe, mit denen es immer weitergeht
const GAMES = {
  arsch: ['a', 'aSeat'], luegen: ['l', 'lSeat'], knack: ['k', 'kSeat', ['kKeep', 'kAll', 'kPush', 'kClose', 'kIn']], schock: ['s', 'sSeat', ['sSix', 'sStay', 'sRoll']],
  poker: ['p', 'seat', ['pRaise', 'pCall', 'pCall', 'pCall', 'pFold']], mau: ['m', 'mSeat'], jack: ['j', 'jSeat', ['jBack', 'jNo', 'jHit', 'jStand', 'jStand']],
};
const look = (g, game) => g.page.evaluate(([p, seat]) => {
  const on = (id) => document.getElementById(id).getBoundingClientRect().width > 0;
  const t = (id) => (on(id) ? document.getElementById(id).textContent.trim() : '');
  return {
    view: document.body.dataset.view, state: t('fState'), link: t('link'), message: t(`${p}Message`), next: on(`${p}Next`), off: document.getElementById(`${p}Next`).disabled,
    plates: [1, 2, 3, 4].filter((s) => on(`${seat}${s}`)), rows: [...document.querySelectorAll('#fSeats li')].map((li) => li.innerText.replace(/\s+/g, ' ').trim()),
  };
}, GAMES[game]);
// Macht den nächsten erlaubten Zug, falls dieses Gerät dran ist.
const tap = (g, game) => g.page.evaluate(([k, list]) => {
  const id = (i) => document.getElementById(i);
  const on = (e) => e && e.getBoundingClientRect().width && !e.disabled;
  const any = (l) => l[Math.floor(Math.random() * l.length)];
  if (k === 'arsch') {
    if (!on(id('aTurn'))) return;
    if (on(id('aTake'))) { id('aTake').click(); return; }
    const swap = id('aPlay').textContent === 'Ablegen';
    const free = [...document.querySelectorAll('.pick')].flatMap((b, i) => (b.disabled ? [] : [i]));
    for (const i of free.slice(0, swap ? 2 : 1)) document.querySelectorAll('.pick')[i].click();
    id(on(id('aPlay')) ? 'aPlay' : 'aPass').click();
  } else if (k === 'luegen') {
    if (!on(id('lTurn'))) return;
    if (on(id('lShed'))) { id('lShed').click(); return; }
    if (on(id('lAccept')) || (on(id('lDoubt')) && Math.random() < 0.2)) { id('lDoubt').click(); return; }
    // Ehrlich legen, wenn es geht, sonst eine Karte lügen. Nur so endet die Runde zügig.
    const cols = () => [...document.querySelectorAll('#lCards .pick')];
    const warn = () => id('lInfo').classList.contains('warn');
    const order = cols().map((_, i) => i).sort(() => Math.random() - 0.5);
    for (const i of order) {
      cols()[i].click();
      if (!warn() && on(id('lPlay'))) { for (let n = 0; n < 3; n++) { const had = cols()[i].getAttribute('aria-label'); cols()[i].click(); if (cols()[i].getAttribute('aria-pressed') === 'false') { cols()[i].click(); break; } if (had === cols()[i].getAttribute('aria-label')) break; } break; }
      while (cols()[i].getAttribute('aria-pressed') === 'true') cols()[i].click();
    }
    if (!on(id('lPlay'))) cols()[order[0]].click();
    if (!on(id('lPlay'))) [...id('lRanks').children].find((b) => !b.disabled)?.click(); // Asse lassen sich nicht ansagen
    if (on(id('lPlay'))) id('lPlay').click();
  } else if (k === 'mau') {
    if (!on(id('mMau'))) return;
    if (Math.random() < 0.6) id('mMau').click();
    const picks = [...document.querySelectorAll('#mCards .pick')].filter(on);
    if (!picks.length) { if (on(id('mDraw'))) id('mDraw').click(); return; }
    any(picks).click();
    const how = [...document.querySelectorAll('#mSuits .btn'), id('mTurnRound'), id('mPlay')].filter(on);
    if (how.length) any(how).click();
  } else {
    const bets = [...document.querySelectorAll('#jBets button')].filter(on);
    const live = bets.length ? bets : list.map(id).filter(on);
    if (live.length) any(live).click();
  }
}, [game, GAMES[game][2] || []]);
async function until(all, check, game = 'arsch', max = 6000) {
  for (let i = 0; i < max; i++) {
    if (await check()) return;
    await Promise.all(all.map((g) => g.run(150)));
    await new Promise((r) => setTimeout(r, 3)); // Verschlüsseln läuft in echter Zeit
  }
  throw new Error(`Zustand nicht erreicht: ${check}\n${JSON.stringify(await Promise.all(all.map((g) => look(g, game))), null, 1)}`);
}
async function open(wires, name = 'Max') {
  const h = await start({ wires, size: phone });
  await h.press('withFriends');
  await h.page.evaluate((n) => { document.getElementById('fName').value = n; }, name);
  await h.press('fOpen');
  await until([h], async () => /Verbunden/.test(await h.text('fState')));
  return h;
}
async function join(wires, all, name, size = phone) {
  const g = await start({ wires, size, hash: `#tisch=${await all[0].text('fShow')}` });
  await g.page.evaluate((n) => { document.getElementById('fName').value = n; }, name);
  await g.press('fJoin');
  await until([...all, g], async () => /Du sitzt/.test(await g.text('fState')) || await g.page.evaluate(() => document.body.dataset.view !== 'title'));
  return g;
}
const choose = (h, game) => h.page.evaluate((k) => document.querySelector(`#fGames [data-id=${k}]`).click(), game);
const clean = async (all) => { for (const g of all) { assert.deepEqual(g.errors, []); await g.done(); } };
const table = (h) => h.page.evaluate(() => window.__peek('siebzehn-und-vier-tisch'));

test('Neuer Tisch: nur der Spielleiter, Computer kommen einzeln dazu und gehen wieder', async () => {
  const wires = new Broker();
  const h = await open(wires);
  const rows = async () => (await look(h, 'arsch')).rows;
  const go = () => h.page.evaluate(() => !document.getElementById('fGo').disabled);
  assert.deepEqual(await rows(), ['Max Spielleiter', ...Array(4).fill('frei + Computer')].map((t, i) => (i ? t : 'Max du')));
  for (const [game, alone] of [['arsch', false], ['jack', true], ['roulette', true], ['poker', false], ['arsch', false]]) { await choose(h, game); assert.equal(await go(), alone, game); }
  assert.match(await h.text('fState'), /füg Computer hinzu/);
  await computers(h, [2]);
  assert.deepEqual(await rows(), ['Max du', 'frei + Computer', 'Anselm Computer ×', 'frei + Computer', 'frei + Computer']);
  assert.equal(await go(), true);
  // Der nächste Gast nimmt einen leeren Platz, der Computer bleibt. Nur der Spielleiter hat Knöpfe.
  const a = await join(wires, [h], 'Eva');
  await until([h, a], async () => (await look(a, 'arsch')).rows.length === 5);
  assert.deepEqual(await rows(), ['Max du', 'Eva dabei', 'Anselm Computer ×', 'frei + Computer', 'frei + Computer']);
  assert.deepEqual((await look(a, 'arsch')).rows, ['Max Spielleiter', 'Eva du', 'Anselm Computer', 'frei', 'frei']);
  await computers(h, [2]);
  assert.deepEqual((await rows())[2], 'frei + Computer');
  await clean([h, a]);
});

for (const game of Object.keys(GAMES)) {
  test(`${game}: zu zweit anfangen, dann wechselt die Besetzung mitten in den Runden`, async () => {
    const wires = new Broker();
    const h = await open(wires);
    const a = await join(wires, [h], 'Eva');
    let all = [h, a];
    await choose(h, game);
    await h.press('fGo');
    const ended = async (g) => (await look(g, game)).next;
    const wait = (check) => until(all, check, game);
    const round = () => wait(async () => { for (const g of all) await tap(g, game); return (await Promise.all(all.map(ended))).every(Boolean); });
    // Weiter darf jeder. Drücken mehrere zugleich, beginnt trotzdem nur eine Runde.
    const next = async (...who) => { for (const g of who) await g.press(`${GAMES[game][0]}Next`); await wait(async () => !(await Promise.all(all.map(ended))).some(Boolean) && !!(await table(h)).states[game].round); }; // Erst werden die alten Karten weggeräumt.
    // Wer auf welchem Platz zu sehen ist, aus der Sicht jedes Geräts. Beim Poker verschwindet, wer pleite ist.
    const sees = async (seats) => {
      const { lineup, states } = await table(h);
      assert.deepEqual(lineup, seats);
      const gone = game === 'poker' ? seats.filter((s) => s && !states.poker.stacks[s] && !states.poker.round?.players[s].cards.length) : [];
      const wrong = async () => {
        for (const [i, g] of all.entries()) {
          const { plates } = await look(g, game);
          const want = seats.filter((s) => s !== i).map((s) => (s - i + 5) % 5).sort();
          if (!plates.every((p) => want.includes(p)) || plates.length < want.length - gone.length) return `${game}, Gerät ${i}: ${plates} statt ${want}`;
        }
        return '';
      };
      await until(all, async () => !(await wrong()), game, 25).catch(() => {}); // die Anzeige folgt den Karten
      assert.equal(await wrong(), '');
    };
    await wait(async () => (await look(a, game)).view === game && (await look(a, game)).plates.length === 1);
    await sees([0, 1]);
    await computers(h, [3]); // gilt erst ab der nächsten Runde
    await h.run(300);
    await sees([0, 1]);
    await round();
    await next(a);
    await sees([0, 1, 3]);
    // Tom kommt mitten in der Runde auf einen leeren Platz und schaut zu.
    const b = await join(wires, all, 'Tom', { width: 1280, height: 800 });
    all = [h, a, b];
    await wait(async () => (await look(b, game)).view === game);
    if (!(await ended(h))) { await wait(async () => /ab der nächsten Runde dabei/.test((await look(b, game)).link)); await sees([0, 1, 3]); }
    await round();
    // Eva lädt neu, wenn die Runde schon vorbei ist, und darf danach weitermachen. Tom war bis eben nur Zuschauer.
    await a.reload();
    await a.press('withFriends');
    await a.press('fBack');
    await wait(() => ended(a));
    await next(a, b);
    await sees([0, 1, 2, 3]);
    await wait(async () => (await look(b, game)).link === '');
    // Der Computer geht mitten in der Runde, der Spielleiter lädt neu: Die Runde geht mit allen zu Ende.
    await computers(h, [3]);
    await h.reload();
    await h.press('withFriends');
    await h.press('fBack');
    await wait(async () => /fortsetzen/.test(await h.text('fGo')));
    await h.press('fGo');
    await wait(async () => (await look(h, game)).view === game);
    await round();
    const held = game === 'schock' ? (await table(h)).states.schock : null;
    await next(h, a, b);
    await sees(held && (held.lids[3] || held.lost.includes(3)) ? [0, 1, 2, 3] : [0, 1, 2]);
    await round();
    // Alle stehen auf: Allein geht es nur gegen die Bank weiter.
    for (const g of [a, b]) { await g.press('menu'); await g.press('sheetSecondary'); }
    await wait(async () => (await table(h)).guests.length === 0);
    await h.run(1500);
    const s = await look(h, game);
    assert.deepEqual([s.off, /Füg unter „Tisch“ einen Computer hinzu/.test(s.link)], game === 'jack' ? [false, false] : [true, true]);
    await computers(h, [4]);
    await h.run(300);
    assert.equal((await look(h, game)).off, false);
    all = [h];
    await next(h);
    await round();
    await clean([h, a, b]);
  });
}

test('Blackjack und Roulette gehen am gemeinsamen Tisch auch allein', async () => {
  const h = await open(new Broker());
  await choose(h, 'jack');
  await h.press('fGo');
  for (let i = 0; i < 2; i++) {
    await until([h], async () => { await tap(h, 'jack'); return h.shown('jNext'); }, 'jack');
    assert.deepEqual((await look(h, 'jack')).plates, []);
    await h.press('jNext');
  }
  await h.page.evaluate(() => { document.querySelector('#fGames [data-id=roulette]').click(); document.getElementById('fGo').click(); });
  await until([h], async () => (await look(h, 'jack')).view === 'roulette', 'jack');
  await clean([h]);
});
