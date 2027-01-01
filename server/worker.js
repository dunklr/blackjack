// Briefkasten für Einladungen: läuft als Cloudflare Worker mit einer D1-Datenbank (Bindung DB).
// Der Browser darf Push-Nachrichten nicht selbst verschicken, deshalb gibt es diesen kleinen Server.
// Gespeichert wird je Gerät: Kennung, Push-Adresse, Sprache, Kennungen der Freunde kurz die letzte Einladung und wann das Spiel zuletzt offen war. Keine Namenslisten, keine Spielzüge.
// Die Kennung ist der Anfang der Prüfsumme eines Geheimnisses, das nur das Gerät hat. So braucht es kein Konto.
// Tabellen und Schlüssel legt er beim ersten Aufruf selbst an, es gibt nichts von Hand einzutragen.
const GAME = 'https://dunklr.github.io/blackjack/';
const ORIGINS = /^(https:\/\/dunklr\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
// Nur die Push-Dienste der Browser, sonst ließe sich der Server auf beliebige Adressen ansetzen.
const SERVICES = /^(fcm\.googleapis\.com|([\w-]+\.)+push\.apple\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)+notify\.windows\.com)$/;
const DAY = 86400000;
const FRESH = 15 * 60000; // so lange gilt eine Einladung
const PAUSE = 15000; // zwischen zwei Einladungen an dasselbe Gerät
const HOURLY = 40; // Einladungen je Absender und Stunde
const KEPT = 200 * DAY; // ungenutzte Geräte fliegen danach raus
const DEVICES = 5000;
const OPEN = 100000; // so lange nach der letzten Meldung gilt ein Spiel noch als offen, js/pals.js meldet sich jede Minute

const utf = new TextEncoder();
export const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts) => new Uint8Array(parts.flatMap((p) => [...p]));
const isId = (s) => typeof s === 'string' && /^[0-9a-f]{32}$/.test(s);

async function hkdf(secret, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
// Verschlüsselt für genau ein Gerät, RFC 8291 und RFC 8188. fixed: nur für den Test mit dem Beispiel aus dem RFC.
export async function seal(text, { p256dh, auth }, fixed) {
  const pair = fixed?.pair || await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  const salt = fixed?.salt || crypto.getRandomValues(new Uint8Array(16));
  const theirs = unb64(p256dh);
  const mine = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const pub = await crypto.subtle.importKey('raw', theirs, CURVE, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, pair.privateKey, 256));
  const ikm = await hkdf(shared, unb64(auth), join(utf.encode('WebPush: info\0'), theirs, mine), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(ikm, salt, utf.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(ikm, salt, utf.encode('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(utf.encode(text), [2])));
  return join(salt, [0, 0, 16, 0, mine.length], mine, body);
}

// Der Server weist sich beim Push-Dienst mit einem eigenen Schlüsselpaar aus (VAPID).
async function keys(db) {
  const row = () => db.prepare("SELECT value FROM settings WHERE name = 'vapid'").first();
  let found = await row();
  if (!found) {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const value = JSON.stringify({ pub: b64(await crypto.subtle.exportKey('raw', pair.publicKey)), secret: await crypto.subtle.exportKey('jwk', pair.privateKey) });
    await db.prepare("INSERT OR IGNORE INTO settings (name, value) VALUES ('vapid', ?)").bind(value).run();
    found = await row(); // Waren zwei Aufrufe zugleich die ersten, gilt für beide derselbe Schlüssel.
  }
  return JSON.parse(found.value);
}
async function pass(endpoint, { pub, secret }, now) {
  const part = (o) => b64(utf.encode(JSON.stringify(o)));
  const head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: GAME })}`;
  const key = await crypto.subtle.importKey('jwk', secret, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return `vapid t=${head}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf.encode(head)))}, k=${pub}`;
}

async function prepare(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL)'),
    db.prepare("CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, sub TEXT, lang TEXT, friends TEXT NOT NULL DEFAULT '[]', seen INTEGER NOT NULL, invite TEXT, sent TEXT NOT NULL DEFAULT '[]')"),
    db.prepare('CREATE TABLE IF NOT EXISTS presence (id TEXT PRIMARY KEY, at INTEGER NOT NULL)'),
  ]);
}
const cleanSub = (sub) => {
  try {
    const { endpoint, keys: { p256dh, auth } } = sub;
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.port || !SERVICES.test(url.hostname) || endpoint.length > 1000) return null;
    return unb64(p256dh).length === 65 && unb64(auth).length === 16 ? { endpoint, keys: { p256dh, auth } } : null;
  } catch { return null; }
};
const device = (db, id) => db.prepare('SELECT * FROM devices WHERE id = ?').bind(id).first();

const acts = {
  // Ein Gerät meldet sich: aktuelle Push-Adresse und Freunde. Zurück kommt eine Einladung, die noch wartet.
  async sync(db, id, { sub, lang, friends }, now) {
    const { pub } = await keys(db);
    const old = await device(db, id);
    if (!old) {
      await db.prepare('DELETE FROM devices WHERE seen < ?').bind(now - KEPT).run();
      await db.prepare('DELETE FROM presence WHERE at < ?').bind(now - DAY).run();
      if ((await db.prepare('SELECT COUNT(*) AS n FROM devices').first()).n >= DEVICES) return { error: 'voll' };
    }
    const list = JSON.stringify([...new Set(Array.isArray(friends) ? friends.filter(isId) : [])].slice(0, 100));
    const address = cleanSub(sub);
    await db.prepare('INSERT INTO devices (id, sub, lang, friends, seen) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (id) DO UPDATE SET sub = ?2, lang = ?3, friends = ?4, seen = ?5, invite = NULL')
      .bind(id, address && JSON.stringify(address), lang === 'en' ? 'en' : 'de', list, now).run();
    const invite = old?.invite && JSON.parse(old.invite);
    return { key: pub, invite: invite && now - invite.at < FRESH && JSON.parse(list).includes(invite.from) ? { name: invite.name, code: invite.code } : null };
  },
  // Das Spiel ist offen oder wird weggelegt. Zurück kommen die Freunde, deren Spiel auch offen ist, aber nur gegenseitige.
  async here(db, id, { away }, now) {
    if (away) { await db.prepare('DELETE FROM presence WHERE id = ?').bind(id).run(); return { online: [] }; }
    await db.prepare('INSERT INTO presence (id, at) SELECT id, ?2 FROM devices WHERE id = ?1 ON CONFLICT (id) DO UPDATE SET at = ?2').bind(id, now).run();
    const { results } = await db.prepare('SELECT d.id FROM json_each((SELECT friends FROM devices WHERE id = ?1)) AS f JOIN devices AS d ON d.id = f.value JOIN presence AS p ON p.id = d.id WHERE instr(d.friends, ?1) > 0 AND p.at > ?2').bind(id, now - OPEN).all();
    return { online: results.map((r) => r.id) };
  },
  // Einladen darf nur, wen der andere selbst als Freund hat.
  async invite(db, id, { to, name, code }, now) {
    const called = String(name ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 10).trim();
    if (!isId(to) || !called || !/^[A-Z2-9]{5}$/.test(code)) return { error: 'falsch' };
    const me = await device(db, id);
    const friend = await device(db, to);
    if (!me || !friend || !JSON.parse(friend.friends).includes(id)) return { result: 'fremd' };
    const sent = JSON.parse(me.sent).filter((t) => now - t < 3600000);
    const last = friend.invite && JSON.parse(friend.invite);
    if (sent.length >= HOURLY || (last && last.from === id && now - last.at < PAUSE)) return { result: 'langsam' };
    await db.batch([
      db.prepare('UPDATE devices SET sent = ? WHERE id = ?').bind(JSON.stringify([...sent, now]), id),
      db.prepare('UPDATE devices SET invite = ? WHERE id = ?').bind(JSON.stringify({ from: id, name: called, code, at: now }), to),
    ]);
    if (!friend.sub) return { result: 'stumm' };
    const { endpoint, keys: theirs } = JSON.parse(friend.sub);
    const en = friend.lang === 'en';
    // Diese Form versteht neueres iOS ohne Zutun des Spiels (Declarative Web Push), für alle anderen zeigt offline.js sie an.
    const note = {
      web_push: 8030,
      notification: {
        title: en ? 'Seventeen & Four' : 'Siebzehn & Vier', body: en ? `${called} invites you to the table.` : `${called} lädt dich an den Tisch ein.`,
        lang: en ? 'en' : 'de', tag: 'tisch', navigate: `${GAME}#komm=${code}`,
      },
    };
    const res = await fetch(endpoint, {
      method: 'POST', redirect: 'manual', body: await seal(JSON.stringify(note), theirs),
      headers: { authorization: await pass(endpoint, await keys(db), now), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(FRESH / 1000), urgency: 'high' },
    });
    if (res.status === 404 || res.status === 410) { // abgemeldet oder Spiel gelöscht
      await db.prepare('UPDATE devices SET sub = NULL WHERE id = ? AND sub = ?').bind(to, friend.sub).run();
      return { result: 'stumm' };
    }
    return { result: res.ok ? 'da' : 'fehler', status: res.status };
  },
};

let ready = null;
export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin') || '';
    const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'origin' };
    if (ORIGINS.test(origin)) headers['access-control-allow-origin'] = origin;
    const answer = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
    if (request.method !== 'POST') return answer({ game: GAME });
    if (!ORIGINS.test(origin)) return answer({ error: 'herkunft' }, 403);
    try {
      const raw = await request.text();
      if (raw.length > 8000) return answer({ error: 'falsch' }, 400);
      let body;
      try { body = JSON.parse(raw); } catch { body = null; }
      const act = body && Object.hasOwn(acts, body.act) && acts[body.act];
      if (!act || typeof body.secret !== 'string' || !/^[0-9a-f]{64}$/.test(body.secret)) return answer({ error: 'falsch' }, 400);
      await (ready ||= prepare(env.DB).catch((e) => { ready = null; throw e; }));
      const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', utf.encode(body.secret)));
      const id = [...sum.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
      const data = await act(env.DB, id, body, Date.now());
      return answer(data, data.error ? 400 : 200);
    } catch (e) {
      console.error(e.message); // ohne Inhalte
      return answer({ error: 'server' }, 500);
    }
  },
};
