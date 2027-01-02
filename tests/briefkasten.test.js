// Server für die Einladungen: wer darf wen einladen, und kommt an, was ankommen soll?
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mailbox, receiver } from './briefkasten.js';
import { seal, unb64, b64 } from '../server/worker.js';

const secretOf = (c) => c.repeat(64);
const idOf = (secret) => createHash('sha256').update(secret).digest('hex').slice(0, 32);
const [A, B, C] = ['a', 'b', 'c'].map(secretOf);
const real = globalThis.fetch;
let box, sent, status;
beforeEach(async () => {
  box = await mailbox();
  [sent, status] = [[], 201];
  globalThis.fetch = async (url, o) => { sent.push({ url, ...o }); return new Response(null, { status }); };
});
afterEach(() => { globalThis.fetch = real; });
const invite = (more) => box.say({ act: 'invite', secret: A, to: idOf(B), name: 'Max', code: 'ABCDE', ...more });

test('Verschlüsselung stimmt mit dem Beispiel aus RFC 8291 überein', async () => {
  const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
  const raw = unb64(pub);
  const jwk = { kty: 'EC', crv: 'P-256', x: b64(raw.slice(1, 33)), y: b64(raw.slice(33)) };
  const curve = { name: 'ECDH', namedCurve: 'P-256' };
  const pair = { publicKey: await crypto.subtle.importKey('jwk', jwk, curve, true, []), privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, curve, false, ['deriveBits']) };
  const out = await seal('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, { pair, salt: unb64('DGv6ra1nlYgDCS1FRnbzlw') });
  assert.equal(b64(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('Freund bekommt die Einladung als lesbare Nachricht mit gültigem Ausweis', async () => {
  const eva = await receiver();
  const { key } = await box.say({ act: 'sync', secret: B, sub: eva.sub, friends: [idOf(A)] });
  await box.say({ act: 'sync', secret: A, sub: null, friends: [idOf(B)] });
  assert.deepEqual(await invite(), { result: 'da', status: 201 });
  assert.equal(sent[0].url, eva.sub.endpoint);
  const { web_push: magic, notification: n } = await eva.read(sent[0].body);
  assert.equal(magic, 8030);
  assert.equal(n.body, 'Max lädt dich an den Tisch ein.');
  assert.equal(n.navigate, 'https://dunklr.github.io/blackjack/#komm=ABCDE');
  const [, t, k] = sent[0].headers.authorization.match(/^vapid t=(.+), k=(.+)$/);
  assert.equal(k, key);
  const [head, claims, sign] = t.split('.');
  const check = await crypto.subtle.importKey('raw', unb64(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, check, unb64(sign), new TextEncoder().encode(`${head}.${claims}`)));
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).aud, 'https://web.push.apple.com');
  // Und sie liegt im Briefkasten, bis Eva am Tisch sitzt.
  const again = { act: 'sync', secret: B, sub: eva.sub, friends: [idOf(A)], lang: 'en' };
  for (let i = 0; i < 2; i++) assert.deepEqual((await box.say(again)).invites, [{ id: idOf(A), name: 'Max', code: 'ABCDE' }]);
  await box.say({ act: 'reply', secret: B, code: 'ABCDE', yes: true });
  assert.deepEqual((await box.say(again)).invites, []);
  await invite();
  assert.equal((await eva.read(sent[1].body)).notification.body, 'Max invites you to the table.');
});

test('Wer nicht auf der Liste des anderen steht, kommt nicht durch', async () => {
  const eva = await receiver();
  await box.say({ act: 'sync', secret: A, friends: [idOf(B)] });
  assert.equal((await invite()).result, 'fremd'); // unbekannt
  await box.say({ act: 'sync', secret: B, sub: eva.sub, friends: [idOf(C)] });
  assert.equal((await invite()).result, 'fremd');
  await box.say({ act: 'sync', secret: B, sub: eva.sub, friends: [idOf(A)] });
  assert.equal((await invite()).result, 'da');
  await box.say({ act: 'sync', secret: B, sub: eva.sub, friends: [] }); // wieder entfernt
  assert.equal((await invite()).result, 'fremd');
  assert.equal(sent.length, 1);
});

test('Ohne oder mit abgelaufener Push-Adresse: stumm, die Einladung wartet trotzdem', async () => {
  const eva = await receiver();
  await box.say({ act: 'sync', secret: A, friends: [] });
  await box.say({ act: 'sync', secret: B, friends: [idOf(A)] });
  assert.equal((await invite()).result, 'stumm');
  assert.equal((await box.say({ act: 'sync', secret: B, sub: eva.sub, friends: [idOf(A)] })).invites[0].code, 'ABCDE');
  box.DB.raw.exec('DELETE FROM invites');
  status = 410;
  assert.equal((await invite()).result, 'stumm');
  assert.equal(box.DB.raw.prepare('SELECT sub FROM devices WHERE id = ?').get(idOf(B)).sub, null);
});

test('Bremse: nicht zweimal kurz hintereinander, höchstens 40 in der Stunde', async () => {
  await box.say({ act: 'sync', secret: A, friends: [] });
  await box.say({ act: 'sync', secret: B, friends: [idOf(A)] });
  assert.equal((await invite()).result, 'stumm');
  assert.equal((await invite()).result, 'langsam');
  box.DB.raw.exec('DELETE FROM invites');
  box.DB.raw.prepare('UPDATE devices SET sent = ?').run(JSON.stringify(Array(40).fill(Date.now())));
  assert.equal((await invite()).result, 'langsam');
  box.DB.raw.prepare('UPDATE devices SET sent = ?').run(JSON.stringify(Array(40).fill(Date.now() - 3700000)));
  assert.equal((await invite()).result, 'stumm');
});

test('Fremde Herkunft, fremde Push-Adressen und Unsinn werden abgewiesen', async () => {
  assert.equal((await box.ask({ act: 'sync', secret: A }, 'https://boese.example')).status, 403);
  for (const bad of ['', 'x', '{}', '[]', 'null', { act: 'sync' }, { act: 'constructor', secret: A }, { act: 'sync', secret: 'kurz' }, 'x'.repeat(9000)]) assert.equal((await box.ask(bad)).status, 400, JSON.stringify(bad));
  const { keys } = (await receiver()).sub;
  for (const endpoint of ['https://boese.example/x', 'http://web.push.apple.com/x', 'https://push.apple.com.boese.example/', 'https://web.push.apple.com:99/x']) {
    await box.say({ act: 'sync', secret: B, sub: { endpoint, keys }, friends: [] });
    assert.equal(box.DB.raw.prepare('SELECT sub FROM devices WHERE id = ?').get(idOf(B)).sub, null, endpoint);
  }
  assert.equal((await box.ask({ act: 'invite', secret: A, to: idOf(B), name: 'Max', code: 'zu lang' })).status, 400);
});

test('Online sieht nur, wer gegenseitig befreundet ist, und nur, solange das Spiel offen ist', async () => {
  const here = async (secret, more) => (await box.say({ act: 'here', secret, ...more })).online;
  assert.deepEqual(await here(A), []); // noch nicht angemeldet
  assert.equal(box.DB.raw.prepare('SELECT COUNT(*) AS n FROM presence').get().n, 0);
  await box.say({ act: 'sync', secret: A, friends: [idOf(B), idOf(C)] });
  await box.say({ act: 'sync', secret: B, friends: [idOf(A)] });
  await box.say({ act: 'sync', secret: C, friends: [] });
  assert.deepEqual(await here(A), []);
  assert.deepEqual(await here(B), [idOf(A)]);
  assert.deepEqual(await here(C), []);
  assert.deepEqual(await here(A), [idOf(B)]); // C hat A nicht eingetragen
  await here(B, { away: true });
  assert.deepEqual(await here(A), []);
  await here(B);
  box.DB.raw.prepare('UPDATE presence SET at = at - 110000 WHERE id = ?').run(idOf(B)); // ohne Abmeldung verschwunden
  assert.deepEqual(await here(A), []);
});

const join = async (secret, sub) => (await box.say({ act: 'sync', secret, sub, friends: [] })).code;
const ask = async (secret, code, name = 'Max') => (await box.say({ act: 'ask', secret, code, name })).result;

test('Freundescode: bleibt gleich, Anfrage, Annehmen, und beide wissen Bescheid', async () => {
  const eva = await receiver();
  const [codeA, codeB] = [await join(A), await join(B, eva.sub)];
  assert.match(codeA, /^\d{5}$/);
  assert.equal(await join(A), codeA);
  assert.equal(await ask(A, codeA), 'selbst');
  assert.equal(await ask(A, codeB), 'da');
  assert.equal(await ask(A, codeB), 'wartet');
  const { notification: n } = await eva.read(sent[0].body);
  assert.equal(n.body, 'Max möchte mit dir befreundet sein.');
  assert.ok(n.navigate.endsWith('#freunde'));
  assert.equal(await ask(B, codeA, 'Eva'), 'zurück');
  const { asks } = await box.say({ act: 'here', secret: B });
  assert.deepEqual(asks, [{ id: idOf(A), name: 'Max' }]);
  // C kann nicht für B antworten.
  await join(C);
  assert.equal((await box.say({ act: 'answer', secret: C, to: idOf(A), yes: true, name: 'X' })).result, 'weg');
  assert.equal((await box.say({ act: 'answer', secret: B, to: idOf(A), yes: true, name: 'Eva' })).result, 'da');
  assert.deepEqual((await box.say({ act: 'here', secret: B })).asks, []);
  assert.deepEqual((await box.say({ act: 'here', secret: A })).yes, [{ id: idOf(B), name: 'Eva' }]);
  // Erst wenn B auf der Liste steht, ist die Zusage erledigt und der Name weg.
  assert.deepEqual((await box.say({ act: 'sync', secret: A, friends: [idOf(B)] })).yes, []);
  assert.equal(box.DB.raw.prepare('SELECT COUNT(*) AS n FROM asks').get().n, 0);
});

test('Ablehnen bleibt still, und Durchprobieren wird gebremst', async () => {
  const [, codeB] = [await join(A), await join(B)];
  await ask(A, codeB);
  await box.say({ act: 'answer', secret: B, to: idOf(A), yes: false });
  const a = await box.say({ act: 'here', secret: A });
  assert.deepEqual([a.asks, a.yes], [[], []]);
  for (let i = 1; i < 10; i++) assert.equal(await ask(A, '00000'), 'unbekannt');
  assert.equal(await ask(A, codeB), 'langsam');
  assert.equal(await ask(B, '00000'), 'unbekannt'); // andere dürfen noch
  box.DB.raw.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200) INSERT INTO tries SELECT 'x', ${Date.now()} FROM n`);
  assert.equal(await ask(B, '00000'), 'langsam'); // alle zusammen waren zu viele
  box.DB.raw.exec('UPDATE tries SET at = at - 3700000');
  assert.equal(await ask(A, codeB), 'da');
  assert.equal((await box.ask({ act: 'ask', secret: A, code: 'ABCDE', name: 'Max' })).status, 400);
});

test('Mehrere Einladungen liegen nebeneinander, eine Absage erfährt der Absender, ein geschlossener Tisch nimmt seine zurück', async () => {
  const here = (secret) => box.say({ act: 'here', secret });
  await box.say({ act: 'sync', secret: A, friends: [idOf(B)] });
  await box.say({ act: 'sync', secret: C, friends: [idOf(B)] });
  await box.say({ act: 'sync', secret: B, friends: [idOf(A), idOf(C)] });
  await invite();
  await invite({ secret: C, name: 'Tom', code: 'FGHJK' });
  assert.deepEqual((await here(B)).invites.map((i) => i.code).sort(), ['ABCDE', 'FGHJK']);
  await box.say({ act: 'reply', secret: B, code: 'ABCDE', yes: false });
  assert.deepEqual((await here(B)).invites.map((i) => i.name), ['Tom']);
  assert.deepEqual((await here(A)).sent, [{ id: idOf(B), code: 'ABCDE', no: 1 }]);
  await box.say({ act: 'recall', secret: A, code: 'FGHJK' }); // fremder Tisch
  assert.deepEqual((await here(C)).sent, [{ id: idOf(B), code: 'FGHJK', no: 0 }]);
  await box.say({ act: 'recall', secret: C, code: 'FGHJK' });
  assert.deepEqual((await here(B)).invites, []);
  // Nach 15 Minuten ist sie weg, und wer nicht mehr befreundet ist, dessen Einladung auch.
  box.DB.raw.exec('DELETE FROM invites');
  await invite();
  box.DB.raw.exec('UPDATE invites SET at = at - 901000');
  assert.deepEqual([(await here(B)).invites, (await here(A)).sent], [[], []]);
  await invite();
  await box.say({ act: 'sync', secret: B, friends: [] });
  assert.deepEqual((await here(B)).invites, []);
});
