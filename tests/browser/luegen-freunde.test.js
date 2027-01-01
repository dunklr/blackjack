// Lügen am gemeinsamen Tisch: Alle sehen dasselbe Spiel, und verdeckte Karten verlassen das Gerät des Spielleiters nicht.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { start, close, computers } from './hilfe.js';
import { Broker } from '../vermittler.js';

after(close);
const phone = { width: 402, height: 812 };
async function until(all, check, max = 2500) {
  for (let i = 0; i < max; i++) {
    if (await check()) return;
    await Promise.all(all.map((g) => g.run(150)));
    await new Promise((r) => setTimeout(r, 3)); // Verschlüsseln läuft in echter Zeit
  }
  throw new Error(`Zustand nicht erreicht: ${check}\n${JSON.stringify(await Promise.all(all.map(look)))}`);
}
const look = (g) => g.page.evaluate(() => {
  const t = (id) => { const e = document.getElementById(id); return e.getBoundingClientRect().width ? e.textContent.trim() : null; };
  return { view: document.body.dataset.view, state: t('fState'), message: t('lMessage'), info: t('lInfo'), round: t('lRound'), next: !!t('lAfter'), turn: !!t('lTurn'), sheet: t('sheetTitle'), seats: [1, 2, 3, 4].map((s) => document.getElementById(`lSeat${s}`).innerText.replace(/\s+/g, ' ').trim()) };
});
const type = (g, id, text) => g.page.evaluate(([i, v]) => { document.getElementById(i).value = v; }, [id, text]);
// Merkt sich alles, was bei diesem Gast ankommt.
const listen = (g) => g.page.evaluate(() => {
  window.got = [];
  const { next } = BJ.Link.prototype;
  BJ.Link.prototype.next = async function heard() { const m = await next.call(this); if (m) window.got.push(JSON.parse(JSON.stringify(m))); return m; };
});
async function table(names, before = () => {}) {
  const wires = new Broker();
  const h = await start({ wires, size: phone });
  await h.press('withFriends');
  await type(h, 'fName', 'Max');
  await h.press('fOpen');
  await until([h], async () => /Verbunden/.test((await look(h)).state));
  await computers(h);
  const code = await h.text('fShow');
  const all = [h];
  for (const name of names) {
    const g = await start({ wires, size: phone, hash: `#tisch=${code}` });
    await listen(g);
    await type(g, 'fName', name);
    await g.press('fJoin');
    all.push(g);
    await until(all, async () => /Du sitzt/.test((await look(g)).state || ''));
  }
  await h.page.evaluate(() => document.querySelector('#fGames [data-id=luegen]').click());
  await before(h);
  await h.press('fGo');
  return all;
}
// Spielt, wer dran ist: vier Gleiche weg, manchmal zweifeln, sonst die erste oder zweite Spalte legen.
const step = (g, n) => g.page.evaluate((k) => {
  const on = (id) => { const e = document.getElementById(id); return e.getBoundingClientRect().width && !e.disabled; };
  const click = (id) => document.getElementById(id).click();
  if (!on('lTurn')) return;
  if (on('lShed')) { click('lShed'); return; }
  if (on('lAccept') || (on('lDoubt') && k % 3 === 0)) { click('lDoubt'); return; }
  const cols = document.querySelectorAll('#lCards .pick');
  cols[k % cols.length].click();
  if (document.getElementById('lPlay').disabled && on('lRank')) { click('lRank'); [...document.querySelectorAll('#lRanks .btn')].find((b) => !b.disabled).click(); }
  click('lPlay');
}, n);
const over = async (all) => { const [h, ...rest] = await Promise.all(all.map(look)); return h.next && rest.every((s) => /startet die nächste Runde/.test(s.message || '')); };
const KEY = /(?:eichel|laub|herz|schellen)(?:10|[2-9BDKA])/g;

test('Drei Leute spielen eine ganze Runde, niemand bekommt verdeckte Karten geschickt', async () => {
  const all = await table(['Eva', 'Tom']);
  const [h, a, b] = all;
  let n = 0;
  await until(all, async () => { for (const g of all) await step(g, n++); return over(all); });
  const [x, y, z] = await Promise.all(all.map(look));
  const winner = (s) => (/^Du hast/.test(s.message) ? 'ich' : s.message.split(' hat ')[0]);
  const names = [winner(x), winner(y), winner(z)].map((w, i) => (w === 'ich' ? ['Max', 'Eva', 'Tom'][i] : w));
  assert.equal(new Set(names).size, 1, names.join());
  assert.ok(y.seats[0].startsWith('Tom') && y.seats[3].startsWith('Max'), y.seats.join());
  for (const g of [a, b]) {
    const got = await g.page.evaluate(() => window.got);
    assert.ok(got.length > 10);
    for (const { view, ev } of got) {
      assert.ok(view.hands.slice(1).every(Number.isInteger));
      const own = new Set(view.hands[0]);
      for (const p of view.pile) if (p.seat) assert.ok(Number.isInteger(p.cards)); else p.cards.forEach((c) => own.add(c));
      if (ev && ev.what === 'play') for (const key of JSON.stringify({ view, ev }).match(KEY) || []) assert.ok(own.has(key), `${key} ist verdeckt`);
    }
  }
  assert.equal(await h.saved('luegen'), null, 'Der eigene Spielstand bleibt unberührt');
  await h.press('lNext');
  await until(all, async () => (await Promise.all(all.map(look))).every((s) => s.round === 'Runde 2'));
  for (const g of all) { assert.deepEqual(g.errors, []); await g.done(); }
});

test('Gast lädt mitten in der Runde neu und spielt weiter, unerlaubte Züge prallen ab', async () => {
  const all = await table(['Eva']);
  const [h, a] = all;
  let n = 1;
  let moves = 0;
  await until(all, async () => { for (const g of all) { if ((await look(g)).turn) moves++; await step(g, n++); } return moves > 5; });
  await a.reload();
  await a.press('withFriends');
  await a.press('fBack');
  await until(all, async () => (await look(a)).view === 'luegen');
  await until(all, async () => { await step(h, n++); return (await look(a)).turn; });
  const before = await h.page.evaluate(() => JSON.stringify(window.__peek('siebzehn-und-vier-tisch').states.luegen.round));
  await a.page.evaluate(() => {
    const { act } = BJ.Link.prototype;
    BJ.Link.prototype.act = function bad() { BJ.Link.prototype.act = act; act.call(this, { kind: 'play', cards: ['eichelX'], rank: 'K' }); };
  });
  await step(a, 1);
  await until(all, async () => (await look(a)).turn, 200);
  assert.equal(await h.page.evaluate(() => JSON.stringify(window.__peek('siebzehn-und-vier-tisch').states.luegen.round)), before);
  await until(all, async () => { for (const g of all) await step(g, n++); return over(all); });
  for (const g of all) { assert.deepEqual(g.errors, []); await g.done(); }
});

test('Vier Asse bei einem Gast: Alle sehen sie offen, niemand gewinnt, die nächste Runde startet', async () => {
  const all = await table(['Eva', 'Tom'], (h) => h.page.evaluate(() => {
    // Feste Karten nur für die erste Runde: Max hat ein Ass, Eva die drei anderen.
    const { start } = BJ.Luegen.prototype;
    BJ.Luegen.prototype.start = function fixed() {
      BJ.Luegen.prototype.start = start;
      start.call(this);
      const deck = this.hands.flat();
      const give = (seat, keys) => keys.map((key) => { const i = deck.findIndex((c) => c.suit + c.rank === key); return deck.splice(i, 1)[0]; }).forEach((c) => hands[seat].push(c));
      const hands = [[], [], [], [], []];
      give(0, ['schellenA']);
      give(1, ['eichel2', 'eichelA', 'laubA', 'herzA']);
      deck.forEach((c, i) => hands[this.seats.filter((s) => s !== 1)[i % (this.seats.length - 1)]].push(c));
      this.hands = hands.map((x) => this.sorted(x));
    };
  }));
  const [h, a, b] = all;
  const turn = (g) => until(all, async () => (await look(g)).turn);
  const pick = (g, name) => g.page.evaluate((n) => [...document.querySelectorAll('#lCards .pick')].find((x) => x.getAttribute('aria-label').includes(n)).click(), name);
  await turn(h);
  await pick(h, 'Ass');
  await h.press('lRank');
  await h.page.evaluate(() => document.querySelector('#lRanks [data-id=K]').click());
  await h.press('lPlay');
  await turn(a);
  await pick(a, 'Zwei');
  await a.press('lPlay');
  await turn(b);
  await b.press('lDoubt');
  await until(all, () => over(all));
  assert.deepEqual((await Promise.all(all.map(look))).map((s) => s.message.split('.')[0]), ['Eva hat vier Asse und verliert', 'Du hast vier Asse und verlierst', 'Eva hat vier Asse und verliert']);
  await h.press('lNext');
  await until(all, async () => (await Promise.all(all.map(look))).every((s) => s.round === 'Runde 2'));
  for (const g of all) { assert.deepEqual(g.errors, []); await g.done(); }
});
