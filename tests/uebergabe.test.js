// Feste Tische und Übergabe der Spielleitung: gedrehte Spielstände, der echte Server-Code und Geräte, die verschwinden und wiederkommen.
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Broker, socketFor } from './vermittler.js';
import { mailbox } from './briefkasten.js';

const broker = new Broker();
globalThis.BJ = { RELAYS: ['a'], Socket: socketFor({ a: broker }) };
for (const f of ['engine', 'roulette', 'poker', 'jack', 'schock', 'arsch', 'maumau', 'luegen', 'knack', 'net', 'handover']) await import(`../js/${f}.js`);
const { Room, Keeper, draft, passFor, inherit, turnState, Arsch, Mau, Luegen, Knack, Schock, Poker, Jack, decideArsch, ARSCH_RULES } = BJ;

// --- Gedrehte Spielstände ---
const copy = (x) => JSON.parse(JSON.stringify(x));
const turned = (seat, k) => (seat - k + 5) % 5;
const games = {
  arsch: {
    make() { const t = new Arsch([3, 1, 4, 0, 2]); t.start(); if (t.phase === 'swap') { t.take?.(); } return [t, { places: t.places }]; },
    again: (s) => { const t = new Arsch(s.places); return t.revive(s.round) && t; },
  },
  mau: { make() { const t = new Mau(2); t.start(); return [t, { starter: t.starter }]; }, again: (s) => { const t = new Mau(s.starter); return t.revive(s.round) && t; } },
  luegen: { make() { let t; do { t = new Luegen(1); t.start(); } while (t.phase !== 'play'); return [t, {}]; }, again: (s) => { const t = new Luegen(0); return t.revive(s.round) && t; } },
  knack: {
    make() { const t = new Knack({ lives: [2, -1, 3, 1, 3], dealer: 2, fallen: [[1]], returns: [0, 1, 0, 0, 0] }); t.start(); return [t, { lives: t.lives, dealer: t.dealer, fallen: t.fallen, returns: t.returns }]; },
    again: (s) => { const t = new Knack(s); return t.revive(s.round) && t; },
  },
  schock: {
    make() { const t = new Schock({ lids: [0, 3, 0, 2, 0], pile: 8, lost: [3], begin: 3 }); t.start(); t.call(false); return [t, { lids: t.lids, pile: t.pile, lost: t.lost, begin: t.begin }]; },
    again: (s) => { const t = new Schock(s); return t.revive(s.round, true) && t; },
  },
  poker: { make() { const t = new Poker({ button: 3 }); t.start(); return [t, { stacks: t.players.map((p) => p.stack), button: t.button, big: t.big, gold: 500 }]; }, again: (s) => Poker.revive(s.round, s.gold) },
  jack: { make() { let t; do { t = new Jack([100, 90, 80, 70, 60]); t.start(); for (let s = 0; s < 5; s++) t.bet(s, 10); t.deal(); } while (t.phase !== 'play'); return [t, { golds: t.golds }]; }, again: (s) => Jack.revive(s.round) },
};
for (const [name, { make, again }] of Object.entries(games)) test(`Übergabe dreht den Stand richtig: ${name}`, () => {
  for (let k = 1; k < 5; k++) {
    const [t, extra] = make();
    const state = copy({ ...extra, rounds: 3, round: t.pack() });
    const next = copy(turnState(name, state, k));
    const u = again(next);
    assert.ok(u, `um ${k} gedreht lässt sich die Runde fortsetzen`);
    assert.equal(u.turn, turned(t.turn, k));
    if (Array.isArray(t.hands) && name !== 'jack') for (let s = 0; s < 5; s++) assert.deepEqual(copy(u.hands[turned(s, k)]), copy(t.hands[s]), 'jeder behält seine Karten');
    assert.deepEqual(copy(turnState(name, next, 5 - k)), state, 'einmal herum ist alles wie vorher');
  }
});
test('Blackjack: Nach der Übergabe kommt jeder genau einmal dran', () => {
  for (let k = 1; k < 5; k++) for (let played = 1; played < 5; played++) {
    let t;
    do { t = new Jack(); t.start(); for (let s = 0; s < 5; s++) t.bet(s, 10); t.deal(); } while (t.phase !== 'play' || t.hands.some((l) => BJ.handValue(l[0].cards).total === 21));
    for (let i = 0; i < played; i++) t.act('stand');
    const u = Jack.revive(copy(turnState('jack', copy({ golds: t.golds, round: t.pack() }), k)).round);
    const seen = [];
    while (u.phase === 'play') { seen.push((u.turn + k) % 5); u.act('stand'); }
    assert.deepEqual(seen, [0, 1, 2, 3, 4].slice(played));
  }
});

// --- Server ---
const ids = async () => passFor((await draft()).own);
const held = (o) => ({ act: 'hold', epoch: 1, game: 'arsch', members: [], data: 'x', ...o });
test('Server: nur ein Mitglied darf übernehmen, erst nach dem Schweigen, und nur eines', async () => {
  const { say, DB } = await mailbox();
  const [max, eva, tom, fremd] = await Promise.all([1, 2, 3, 4].map(ids));
  const table = 'ab'.repeat(16);
  const take = (who) => say({ act: 'take', table, secret: who.secret });
  assert.deepEqual(await say(held({ table, secret: max.secret, members: [eva.mark, tom.mark] })), { epoch: 1, slot: 0 });
  assert.ok((await take(eva)).wait > 19000);
  assert.deepEqual(await take(fremd), {});
  DB.raw.exec('UPDATE tables SET at = at - 21000');
  assert.deepEqual(await take(fremd), {}, 'Fremde bekommen den Stand nie');
  const both = await Promise.all([take(eva), take(tom)]);
  assert.equal(both.filter((r) => r.data).length, 1);
  assert.equal(both.find((r) => r.data).epoch, 2);
  assert.deepEqual(await say(held({ table, secret: max.secret })), { lost: true, epoch: 2 });
  const winner = both[0].data ? eva : tom;
  await say(held({ table, secret: winner.secret, epoch: 2, members: [max.mark], gone: true }));
  assert.equal((await take(max)).epoch, 3, 'nach dem Aufstehen geht es sofort');
  await say(held({ table, secret: max.secret, epoch: 3, close: true }));
  assert.equal(DB.raw.prepare('SELECT COUNT(*) AS n FROM tables').get().n, 0);
});
test('Server: sechs feste Tische, der Erste leitet, ein verlassener wird wieder frei', async () => {
  const { say, DB } = await mailbox();
  const [max, eva] = await Promise.all([ids(), ids()]);
  const lobby = async () => (await say({ act: 'lobby', secret: max.secret })).tables;
  assert.deepEqual((await lobby()).map((t) => t.people), [0, 0, 0, 0, 0, 0]);
  const sit = (who, table, code, slot = 3) => say({ act: 'sit', slot, secret: who.secret, table: table.repeat(16), code });
  const both = await Promise.all([sit(max, 'aa', 'AAAAA'), sit(eva, 'bb', 'BBBBB')]);
  assert.equal(both.filter((r) => r.host).length, 1);
  assert.equal(both.filter((r) => r.code).length, 1);
  await say(held({ table: 'aa'.repeat(16), secret: max.secret, game: 'poker', members: [eva.mark] }));
  assert.deepEqual((await lobby())[2], { slot: 3, game: 'poker', people: 2 });
  DB.raw.exec('UPDATE tables SET at = at - 31000');
  assert.equal((await lobby())[2].people, 0);
  assert.deepEqual(await sit(eva, 'cc', 'CCCCC'), { host: true });
  assert.equal((await say(held({ table: 'aa'.repeat(16), secret: max.secret }))).slot, 0, 'der alte Tisch spielt ohne festen Platz weiter');
  for (const slot of [0, 7, '1', null]) assert.ok((await sit(eva, 'dd', 'DDDDD', slot)).error);
});

// --- Geräte am Tisch ---
const rooms = [];
afterEach(() => { for (const r of rooms.splice(0)) r.end('pause'); });
const until = async (ok, ms = 8000) => { for (let t = 0; t < ms; t += 10) { if (await ok()) return; await new Promise((r) => setTimeout(r, 10)); } throw new Error(`Zustand nicht erreicht: ${ok}`); };
// Ein Gerät, das wie js/together.js die Rolle wechselt
function person(box, name, options) {
  const p = { name, log: [] };
  const open = (o) => {
    const keeper = new Keeper({
      ask: box.say,
      took: (was, saved) => { p.log.push('leitet'); open({ host: true, code: saved.code, saved }); was.end('pause'); },
      lost: (was, epoch) => { p.log.push('Gast'); open({ host: false, code: was.code, saved: { pair: was.own, hostPub: was.pair.pub, epoch, bots: [] } }); was.end('pause'); },
    });
    p.room = new Room({ name, game: 'arsch', ...o, keeper });
    rooms.push(p.room);
  };
  open(options);
  return p;
}
async function company(box) {
  const max = person(box, 'Max', { host: true });
  await max.room.ready;
  const eva = person(box, 'Eva', { host: false, code: max.room.code });
  await until(() => eva.room.me > 0);
  const tom = person(box, 'Tom', { host: false, code: max.room.code });
  await until(() => tom.room.me > 0);
  const { room } = max;
  room.fill(3);
  room.lineup = [0, 1, 2, 3];
  const t = new Arsch([0, 1, 2, 3], undefined, ARSCH_RULES, [0, 1, 2, 3]);
  t.start();
  room.states.arsch = { rounds: 4, places: t.places, round: t.pack() };
  room.snapshot = (seat) => ({ view: seat });
  room.tell(room.snapshot);
  room.save();
  await Promise.all([eva.room.next(), tom.room.next()]);
  await until(() => JSON.parse(box.DB.raw.prepare('SELECT members FROM tables').get()?.members || '[]').length === 2);
  return { max, eva, tom, t };
}
const faces = (r) => Object.fromEntries([0, 1, 2, 3, 4].map((s) => r.who(s)).filter((w) => !w.empty).map((w) => [w.name || 'Computer', w.figure]));

test('Spielleiter steht auf: Der Nächste leitet sofort weiter, alle behalten Platz, Figur und Karten', async () => {
  const box = await mailbox();
  const { max, eva, tom, t } = await company(box);
  await until(() => tom.room.roster.length === 4 && eva.room.roster.length === 4);
  const before = { Eva: [1, 2, 3].map((s) => eva.room.who(s).figure), Tom: [1, 2, 3, 4].map((s) => tom.room.who(s).figure) };
  max.room.leave();
  await until(() => eva.room.isHost || tom.room.isHost);
  const [host, guest] = eva.room.isHost ? [eva, tom] : [tom, eva];
  await until(() => guest.room.linked && guest.room.epoch === 2 && guest.room.hostName === host.name);
  assert.deepEqual([host.log, guest.log], [['leitet'], []]);
  const k = host === eva ? 1 : 2;
  assert.deepEqual(host.room.states.arsch.round.hands[0], t.pack().hands[k], 'eigene Karten liegen auf Platz 0');
  assert.deepEqual([1, 2, 3, 4].map((s) => guest.room.who(s).figure).slice(0, before[guest.name].length), before[guest.name]);
  host.room.tell((seat) => ({ view: `neu ${seat}` }));
  const msg = await guest.room.next();
  assert.equal(msg.view, `neu ${guest.room.me}`);
  assert.equal(msg.snap, true);
  assert.equal(max.room.why, 'selbst');
  assert.ok(!host.room.roster.some((p) => p.name === 'Max'));
});

test('Spielleiter verschwindet und kommt wieder: Er ist dann Gast auf seinem alten Platz', async () => {
  const box = await mailbox();
  const { max, eva, tom } = await company(box);
  // Max ist weg: Seine Leitung steht, der Server hört nichts mehr von ihm, für die anderen läuft die Zeit ab.
  const { room } = max;
  const { relays } = room;
  room.relays = [];
  room.keeper.next = Infinity;
  for (const p of [eva, tom]) p.room.heard = 0;
  box.DB.raw.exec('UPDATE tables SET at = at - 21000');
  await until(() => eva.room.isHost || tom.room.isHost);
  const [host, guest] = eva.room.isHost ? [eva, tom] : [tom, eva];
  await until(() => guest.room.linked && guest.room.epoch === 2);
  const old = host.room.roster.find((p) => p.name === 'Max');
  assert.equal(old.on, false);
  assert.equal(host.room.figure(old.seat), BJ.HOST);
  // Er wacht auf und hält sich noch für den Spielleiter.
  room.relays = relays;
  room.tell(() => ({ view: 'veraltet' }));
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(!guest.room.queue.some((m) => m.view === 'veraltet'));
  room.keeper.next = 0;
  room.visible(false);
  await until(() => max.room !== room && max.room.me > 0);
  assert.deepEqual(max.log, ['Gast']);
  assert.equal(max.room.me, old.seat);
  await until(() => host.room.human(old.seat) && max.room.players.length === 4);
  assert.deepEqual(faces(max.room)[host.name], faces(guest.room)[host.name], 'alle sehen dieselbe Figur');
  assert.equal(max.room.who(0).figure, -1);
});

test('Ohne Nachfolger ist der Tisch zu, und ohne Server schließt der Spielleiter wie früher', async () => {
  const box = await mailbox();
  const max = person(box, 'Max', { host: true });
  await max.room.ready;
  const eva = person({ say: async () => { throw new Error('aus'); } }, 'Eva', { host: false, code: max.room.code });
  await until(() => eva.room.me > 0);
  max.room.keeper.ask = async () => { throw new Error('aus'); };
  max.room.leave();
  await until(() => eva.room.over);
  assert.equal(eva.room.why, 'zu');
});
