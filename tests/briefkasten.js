// Der Server aus server/worker.js mit einer Datenbank im Speicher. Spricht von D1 nur, was der Worker benutzt.
import { DatabaseSync } from 'node:sqlite';

export function database() {
  const db = new DatabaseSync(':memory:');
  const prepare = (sql, values = []) => ({
    bind: (...v) => prepare(sql, v),
    first: async () => db.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...values) }),
    run: async () => { db.prepare(sql).run(...values); },
  });
  return { raw: db, prepare, batch: async (list) => { for (const s of list) await s.run(); } };
}
// Jede Datenbank braucht einen frischen Worker, weil er sich merkt, dass die Tabellen stehen.
let n = 0;
export async function mailbox() {
  const { default: worker } = await import(`../server/worker.js?${n++}`);
  const DB = database();
  const ask = (body, origin = 'https://dunklr.github.io') => worker.fetch(new Request('https://post.example/', { method: 'POST', headers: { origin }, body: typeof body === 'string' ? body : JSON.stringify(body) }), { DB });
  return { DB, worker, ask, say: async (body) => (await ask(body)).json() };
}
// Empfänger wie ein Browser: eigenes Schlüsselpaar, kann lesen, was der Server schickt.
const { subtle } = crypto;
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
const b64 = (b) => Buffer.from(b).toString('base64url');
export async function receiver(endpoint = 'https://web.push.apple.com/abc') {
  const pair = await subtle.generateKey(CURVE, true, ['deriveBits']);
  const pub = Buffer.from(await subtle.exportKey('raw', pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const derive = async (secret, salt, info, length) => subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']), length * 8);
  return {
    sub: { endpoint, keys: { p256dh: b64(pub), auth: b64(auth) } },
    async read(body) {
      const buf = Buffer.from(body);
      const salt = buf.subarray(0, 16);
      const from = buf.subarray(21, 21 + buf[20]);
      const shared = await subtle.deriveBits({ name: 'ECDH', public: await subtle.importKey('raw', from, CURVE, false, []) }, pair.privateKey, 256);
      const ikm = await derive(shared, auth, Buffer.concat([Buffer.from('WebPush: info\0'), pub, from]), 32);
      const key = await subtle.importKey('raw', await derive(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
      const iv = await derive(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
      const text = Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv }, key, buf.subarray(21 + buf[20])));
      return JSON.parse(text.subarray(0, text.lastIndexOf(2)).toString());
    },
  };
}
