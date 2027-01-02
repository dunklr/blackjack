// Spielerprofil: zählt richtig, und der Server gibt die Zahlen nur gegenseitigen Freunden.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mailbox } from './briefkasten.js';
import '../js/profile.js';

const { tally, cleanProfile } = globalThis.BJ;
const table = (...others) => ({ room: { me: 0, roster: [{ seat: 0 }, ...others] } });
const eva = table({ seat: 1 });
function fresh(start) {
  const disk = { data: start };
  return { disk, ...tally({ load: () => disk.data, keep: (_, d) => { disk.data = JSON.parse(JSON.stringify(d)); } }) };
}

test('Allein und mit Freunden getrennt, gegen Computer am gemeinsamen Tisch zählt nichts', () => {
  const t = fresh();
  t.count('poker', null, { won: true, gold: 300, table: true });
  t.count('poker', eva, { gold: 140 });
  t.count('poker', eva, { won: true, gold: 120 });
  t.count('poker', table({ seat: 1, bot: true }), { won: true, gold: 900 });
  assert.deepEqual(t.get({ poker: 300, knack: 4, mau: 0 }), { friends: { poker: [2, 1, 140, 0] }, solo: { poker: [1, 1, 300, 1], knack: [0, 0, 4, 0] } });
});

test('Serie mit Freunden: verlängern, stehen lassen, beenden, und sie übersteht das Neuladen', () => {
  const t = fresh();
  for (const streak of [true, true, undefined, true, false, true]) t.count('luegen', eva, { streak });
  assert.equal(t.get().friends.luegen[2], 3);
  const again = fresh(t.disk.data);
  for (let i = 0; i < 3; i++) again.count('luegen', eva, { streak: true });
  assert.equal(again.get().friends.luegen[2], 4);
  assert.equal(again.get().friends.luegen[0], 9);
});

test('Beschädigte oder fremde Zahlen werden verworfen', () => {
  for (const bad of [null, [], 'x', { friends: 5, solo: [1] }]) assert.deepEqual(cleanProfile(bad), { friends: {}, solo: {} });
  assert.deepEqual(cleanProfile({ friends: { poker: ['<b>', -3, 1.5, 7, 9], '<i>': [1] }, mehr: 1, look: '0213114<' }), { friends: { poker: [0, 0, 0, 7] }, solo: {} });
});

test('Server: nur gegenseitige Freunde bekommen das Profil', async () => {
  const box = await mailbox();
  const [A, B, C] = ['a', 'b', 'c'].map((c) => c.repeat(64));
  const idOf = (s) => createHash('sha256').update(s).digest('hex').slice(0, 32);
  const sync = (secret, ...friends) => box.say({ act: 'sync', secret, friends: friends.map(idOf) });
  const see = (secret, of) => box.say({ act: 'profile', secret, of: idOf(of) });
  await box.say({ act: 'publish', secret: B, profile: { friends: { mau: [1] } } }); // noch nicht gemeldet
  await sync(A, B); await sync(B, A); await sync(C, B);
  assert.deepEqual(await see(A, B), { profile: null });
  await box.say({ act: 'publish', secret: B, profile: { look: '02131140', friends: { mau: [3, 1, 2, 0], x: 'y' }, solo: { poker: [1, 1, 300, 1] }, name: 'Eva' } });
  assert.deepEqual(await see(A, B), { profile: { look: '02131140', friends: { mau: [3, 1, 2, 0] }, solo: { poker: [1, 1, 300, 1] } } });
  assert.deepEqual(await see(C, B), { profile: null }, 'Eva hat C nicht auf der Liste');
  await sync(A);
  assert.deepEqual(await see(A, B), { profile: null }, 'Max hat Eva entfernt');
  assert.equal((await box.ask({ act: 'profile', secret: A, of: 'x' })).status, 400);
});
