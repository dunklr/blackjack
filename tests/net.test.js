// Verbindung zwischen den Handys: Platzvergabe, Reihenfolge, Verluste, Geheimhaltung, Wiederkommen.
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Broker, socketFor } from './vermittler.js';

const brokers = { a: new Broker(), b: new Broker() };
globalThis.BJ = { RELAYS: ['a', 'b'], Socket: socketFor(brokers) };
await import('../js/net.js');
const { Room, Link, turner, cleanCode, cleanName, newCode } = globalThis.BJ;

const rooms = [];
const room = (o) => { const r = new Room(o); rooms.push(r); return r; };
afterEach(() => { for (const r of rooms.splice(0)) r.end('pause'); for (const b of Object.values(brokers)) Object.assign(b, { lose: () => false, down: false, log: [] }); });
const until = async (ok, ms = 6000) => { for (let t = 0; t < ms; t += 10) { if (ok()) return; await new Promise((r) => setTimeout(r, 10)); } throw new Error(`Zustand nicht erreicht: ${ok}`); };
const table = async (names = ['Eva']) => {
  const host = room({ host: true, name: 'Max', game: 'arsch' });
  await host.ready;
  const guests = [];
  for (const name of names) { const g = room({ host: false, code: host.code, name }); guests.push(g); await until(() => g.me > 0); }
  return [host, ...guests];
};
const read = async (r, count) => { const out = []; while (out.length < count) out.push(await r.next()); return out; };

test('Raumcode und Namen werden bereinigt', () => {
  assert.match(newCode(), /^[A-HJKMNP-Z2-9]{5}$/);
  assert.equal(cleanCode(' ab-c 2x9'), 'ABC2X');
  assert.equal(cleanName('  Der\n lange   Johannes '), 'Der lange');
});

test('Gäste bekommen der Reihe nach Plätze, der fünfte Gast passt nicht mehr hin', async () => {
  const [host, a, b, c, d] = await table(['Eva', 'Eva', '', 'Tom']);
  assert.deepEqual([a.me, b.me, c.me, d.me], [1, 2, 3, 4]);
  await until(() => d.players.length === 5);
  assert.deepEqual(d.players.map((p) => p.name), ['Max', 'Eva', 'Eva 2', 'Gast', 'Tom']);
  const late = room({ host: false, code: host.code, name: 'Zu spät' });
  await until(() => late.over);
  assert.equal(late.why, 'voll');
});

test('Jeder Platz hat eine feste Figur, alle sehen für dieselbe Person dieselbe', async () => {
  const all = await table(['Eva', 'Tom', 'Ida']);
  await until(() => all.every((r) => r.roster.length === 4));
  const wanted = { Max: BJ.HOST, Eva: 0, Tom: 1, Ida: 2, '': 3 };
  for (const r of all) {
    for (const local of [1, 2, 3, 4]) { const { name, figure } = r.who(local); assert.equal(figure, wanted[name], `${r.name} sieht ${name}`); }
    assert.equal(r.who(0).figure, r.isHost ? -1 : wanted[r.name], 'eigene Hand');
  }
});

test('Jeder Gast bekommt nur seine Sicht, die Vermittler sehen keinen Klartext', async () => {
  const [host, a, b] = await table(['Eva', 'Tom']);
  host.snapshot = (seat) => ({ view: `geheim${seat}` });
  host.tell((seat) => ({ view: `geheim${seat}` }));
  const [x] = await read(a, 1);
  const [y] = await read(b, 1);
  assert.deepEqual([x.view, y.view], ['geheim1', 'geheim2']);
  for (const { data } of brokers.a.log) assert.ok(!/geheim|Eva|Max/.test(data.toString('latin1')) && !data.includes(host.code));
  // Ein Gast kann nicht entschlüsseln, was an einen anderen geht.
  const topic = `${host.topic}/${b.id}`;
  const { data } = brokers.a.log.findLast((m) => m.topic === topic);
  const packet = new Uint8Array(data.subarray(data.indexOf(topic) + topic.length));
  for (const key of [a.key, a.pairKey]) await assert.rejects(crypto.subtle.decrypt({ name: 'AES-GCM', iv: packet.slice(9, 21) }, key, packet.slice(21)));
});

test('Alle Schritte kommen genau einmal und in der Reihenfolge an, auch wenn viel verloren geht', async () => {
  const [host, a] = await table();
  let now = 0;
  host.snapshot = () => ({ view: now });
  let i = 0;
  const drop = () => i++ % 3 !== 0; // zwei von drei Nachrichten verschwinden
  for (const b of Object.values(brokers)) b.lose = drop;
  const got = [];
  const reading = (async () => { while (got.at(-1) !== 12) got.push((await a.next()).view); })();
  for (now = 1; now <= 12; now++) { host.tell(() => ({ view: now })); await new Promise((r) => setTimeout(r, 40)); if (now === 12) break; }
  await Promise.race([reading, new Promise((_, no) => setTimeout(() => no(new Error(`hängt bei ${got}`)), 15000).unref())]);
  assert.deepEqual(got, [...new Set(got)].sort((x, y) => x - y));
});

test('Ein Zug wird wiederholt, bis er ankommt, zählt aber nur einmal, und nur vom Richtigen', async () => {
  const [host, a, b] = await table(['Eva', 'Tom']);
  host.snapshot = () => ({ view: 0 });
  host.snapshot = () => ({ view: 1 });
  host.tell(() => ({ view: 1 }));
  await a.next(); await b.next();
  let lost = 2;
  for (const x of Object.values(brokers)) x.lose = (topic) => topic.endsWith('/h') && lost-- > 0;
  const move = host.wait(1);
  a.act('zug');
  b.act('falsch');
  assert.equal(await move, 'zug');
  let more = 0;
  const second = host.wait(1).then((x) => { if (x) more++; });
  host.tell(() => ({ view: 2 }));
  assert.equal((await a.next()).view, 2);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(more, 0);
  a.leave();
  await second; // Ist der Gast weg, geht es ohne ihn weiter.
  assert.equal(host.human(1), false);
});

test('Fällt ein Vermittler aus, merkt niemand etwas; fallen beide aus, geht es danach weiter', async () => {
  const [host, a] = await table();
  let view = 1;
  host.snapshot = () => ({ view });
  host.tell(() => ({ view }));
  assert.equal((await a.next()).view, 1);
  brokers.a.down = true;
  brokers.a.cut();
  view = 2;
  host.tell(() => ({ view }));
  assert.equal((await a.next()).view, 2);
  brokers.b.cut();
  view = 3;
  host.tell(() => ({ view }));
  assert.equal((await a.next()).view, 3);
});

test('Nach dem Neuladen sitzen beide wieder am selben Platz', async () => {
  const kept = {};
  const host = room({ host: true, name: 'Max', keep: (s) => { kept.host = structuredClone(s); } });
  await host.ready;
  const first = room({ host: false, code: host.code, name: 'Eva' });
  const a = room({ host: false, code: host.code, name: 'Tom', keep: (s) => { kept.a = structuredClone(s); } });
  await until(() => a.me > 0 && first.me > 0);
  const { me } = a;
  host.snapshot = () => ({ view: 'x' });
  host.tell(() => ({ view: 'x' }));
  host.save();
  await a.next();
  a.end('pause');
  host.end('pause');
  const again = room({ ...kept.host, host: true, saved: kept.host });
  await again.ready;
  again.snapshot = () => ({ view: 'y' });
  const back = room({ ...kept.a, host: false, saved: kept.a });
  await until(() => back.me > 0);
  assert.deepEqual([again.code, back.me, again.guests.length], [host.code, me, 2]);
  assert.equal((await back.next()).view, 'y');
});

test('Schließt der Spielleiter den Tisch, erfahren es die Gäste', async () => {
  const [host, a] = await table();
  const end = a.next();
  host.leave();
  assert.equal(await end, null);
  assert.equal(a.why, 'zu');
});

test('Auf mehrere zugleich warten: Jeder Zug kommt beim Richtigen an, Doppeltes löst nichts aus', async () => {
  const [host, a, b] = await table(['Eva', 'Tom']);
  const link = new Link(host, 'jack');
  let syncs = 0;
  link.snapshot = () => { syncs++; return { view: 0 }; };
  link.tell(() => ({ view: 1 }));
  await read(a, 1); await read(b, 1);
  syncs = 0;
  const both = Promise.all([link.wait(1), link.wait(2)]);
  b.act('tom');
  await until(() => b.acting === null); // bestätigt, obwohl Eva noch überlegt
  a.act('eva');
  assert.deepEqual(await both, ['eva', 'tom']);
  assert.equal(await link.wait(1, 50), null, 'höchstens so lange');
  assert.equal(syncs, 0);
});

test('Spielwechsel: Der alte Tisch geht beim Gast zu, die erste Nachricht bekommt der neue', async () => {
  const [host, a] = await table();
  const h1 = new Link(host, 'arsch');
  h1.snapshot = () => ({ view: 'alt' });
  h1.keep({ x: 1 });
  h1.tell(() => ({ view: 'alt' }));
  const g1 = new Link(a, 'arsch');
  assert.equal((await g1.next()).view, 'alt');
  const nothing = g1.next();
  const open = h1.wait(1);
  h1.close();
  assert.equal(await open, null);
  host.game = 'poker';
  const h2 = new Link(host, 'poker');
  h2.snapshot = () => ({ view: 'neu' });
  h2.tell(() => ({ view: 'neu' }));
  h1.tell(() => ({ view: 'Nachzügler' }));
  h1.keep({ x: 2 });
  assert.equal(await nothing, null);
  assert.equal(g1.closed, true);
  assert.equal(await g1.next(), null);
  const g2 = new Link(a, 'poker');
  assert.equal((await g2.next()).view, 'neu');
  assert.deepEqual([host.states.arsch, h2.state], [{ x: 1 }, null]);
});

test('Ein Zug, der vor dem Warten des Spielleiters ankommt, geht nicht verloren und zählt nur für diesen Schritt', async () => {
  const [host, a] = await table();
  let syncs = 0;
  host.snapshot = () => { syncs++; return { view: 0 }; };
  host.snapshot = () => ({ view: 1 });
  host.tell(() => ({ view: 1 }));
  await a.next();
  syncs = 0;
  a.act('schnell');
  await until(() => host.guests[0].early);
  assert.equal(await host.wait(1), 'schnell');
  await until(() => a.acting === null);
  assert.equal(syncs, 0);
  host.tell(() => ({ view: 2 }));
  await a.next();
  a.act('veraltet');
  await until(() => host.guests[0].early);
  host.tell(() => ({ view: 3 }));
  assert.equal(await host.wait(1, 50), null);
});

test('Ist der Platz inzwischen vergeben, erfährt es der Zurückgekehrte', async () => {
  const kept = {};
  const host = room({ host: true, name: 'Max' });
  await host.ready;
  const a = room({ host: false, code: host.code, name: 'Eva', keep: (s) => { kept.a = structuredClone(s); } });
  await until(() => a.me > 0);
  a.end('pause');
  for (const name of ['B', 'C', 'D']) { const g = room({ host: false, code: host.code, name }); await until(() => g.me > 0); }
  host.guests[0].heard -= 61000;
  const late = room({ host: false, code: host.code, name: 'E' });
  await until(() => late.me > 0);
  const back = room({ ...kept.a, host: false, saved: kept.a });
  back.me = 1; // saß schon, war nur weg
  await until(() => back.over);
  assert.equal(back.why, 'voll');
});

test('Plätze drehen: Jeder sitzt bei sich auf Platz 0', () => {
  const at = turner(2);
  assert.deepEqual([0, 1, 2, 3, 4, -1, null].map(at.seat), [3, 4, 0, 1, 2, -1, null]);
  assert.deepEqual(at.by(['a', 'b', 'c', 'd', 'e']), ['c', 'd', 'e', 'a', 'b']);
  assert.deepEqual(at.list([2, 0]), [0, 3]);
});

test('Ein neuer Tisch ist leer, der Spielleiter setzt Computer dazu und nimmt sie wieder weg', async () => {
  const [host, a] = await table(['Eva']);
  const link = new Link(host);
  assert.deepEqual(host.seats, [0, 1]);
  assert.equal(link.enough, true);
  host.fill(3); host.fill(4); host.fill(1); host.fill(0);
  assert.deepEqual(host.seats, [0, 1, 3, 4]);
  await until(() => a.players.filter((p) => p.bot).length === 2);
  a.fill(2); a.clear(3); // darf nur der Spielleiter
  host.clear(4); host.clear(1); // Eva ist da und bleibt sitzen
  assert.deepEqual(host.seats, [0, 1, 3]);
  // Eine Runde beginnt: Erst jetzt gilt die Besetzung, und wer neu ist, steht in joined.
  assert.deepEqual(link.seat(), { seats: [0, 1, 3], joined: [0, 1, 3] });
  host.fill(2);
  host.clear(3);
  assert.deepEqual([1, 2, 3, 4].map((s) => host.who(s).empty), [false, true, false, true]);
  assert.deepEqual(link.seat([3]), { seats: [0, 1, 2, 3], joined: [2] });
  assert.deepEqual(link.seat(), { seats: [0, 1, 2], joined: [] });
  // Der Gast erfährt die Besetzung mit dem nächsten Schritt und dreht sie auf sich.
  host.snapshot = () => ({ view: 1 });
  host.tell(() => ({ view: 1 }));
  await read(a, 1);
  assert.deepEqual([0, 1, 2, 3, 4].map((s) => a.who(s).empty), [false, false, true, true, false]);
});

test('Wer dazukommt, nimmt zuerst einen leeren Platz, sonst den eines Computers', async () => {
  const [host] = await table([]);
  const join = async (name) => { const g = room({ host: false, code: host.code, name }); await until(() => g.me > 0 || g.over); return g.me; };
  for (const s of [1, 3, 4]) host.fill(s);
  assert.equal(await join('Eva'), 2);
  assert.equal(await join('Tom'), 1);
  assert.deepEqual(host.bots, [3, 4]);
  // Ein frei gewordener Platz, der in dieser Runde noch mitspielt, geht vor.
  new Link(host).seat();
  host.clear(4);
  assert.equal(await join('Ida'), 4);
  assert.equal(await join('Ben'), 3);
  assert.deepEqual([host.bots, host.seats], [[], [0, 1, 2, 3, 4]]);
  assert.equal(await join('Zu spät'), -1);
});

test('Weiter darf jeder: Der Erste zählt, Spätere und zu frühe lösen nichts doppelt aus', async () => {
  const [host, a, b] = await table(['Eva', 'Tom']);
  const link = new Link(host);
  let view = 0;
  host.snapshot = () => ({ view });
  const step = async () => { view++; link.tell(() => ({ view })); await Promise.all([read(a, 1), read(b, 1)]); };
  let count = 0;
  const go = () => { count++; view++; link.tell(() => ({ view })); };
  await step();
  // Beide drücken, bevor der Spielleiter so weit ist.
  a.act('next'); b.act('next');
  await until(() => !a.acting && !b.acting);
  assert.equal(count, 0);
  link.anyone(go);
  assert.equal(count, 1);
  await Promise.all([read(a, 1), read(b, 1)]);
  // Beide zugleich, während er schon wartet
  link.anyone(go);
  a.act('next'); b.act('next');
  await until(() => count === 2);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(count, 2);
  await Promise.all([read(a, 1), read(b, 1)]);
  // Der Spielleiter war schneller: Der alte Druck gilt nicht für die nächste Runde.
  link.anyone(go);
  await step();
  link.anyone(go);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(count, 2);
});

test('Limit: zehn in 20 Sekunden, dann 5 Sekunden Pause, danach zählt es von vorn', () => {
  const { Limit } = globalThis.BJ;
  const l = new Limit(10, 20000, 5000);
  for (let i = 0; i < 10; i++) assert.ok(l.pass(1000 + i));
  assert.equal(l.pass(1010), false);
  assert.equal(l.left(2009), 4000);
  for (let i = 0; i < 10; i++) assert.ok(l.pass(6009 + i));
  assert.equal(l.pass(6019), false);
  const slow = new Limit(10, 20000, 5000);
  for (let i = 0; i < 50; i++) assert.ok(slow.pass(i * 2300), 'langsam geht es endlos');
});

test('Emotes: alle außer dem Absender bekommen sie, Platz aus eigener Sicht, Unsinn und Dauerfeuer bleiben hängen', async () => {
  const all = await table(['Eva', 'Tom']);
  const [host, a, b] = all;
  const got = all.map((r) => { const list = []; r.onemote = (...x) => list.push(x); return list; });
  a.emote('joy');
  await until(() => got[0].length && got[2].length);
  host.emote('knack');
  await until(() => got[1].length && got[2].length === 2);
  assert.deepEqual(got, [[[1, 'joy']], [[4, 'knack']], [[4, 'joy'], [3, 'knack']]]);
  b.emote('<b>');
  b.emote({});
  for (let i = 0; i < 40; i++) b.emote('cry');
  await until(() => got[0].length === 31);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(got[0].length, 31);
});
