// Briefkasten für Einladungen: läuft als Cloudflare Worker mit einer D1-Datenbank (Bindung DB).
// Der Browser darf Push-Nachrichten nicht selbst verschicken, deshalb gibt es diesen kleinen Server.
// Gespeichert wird je Gerät: Kennung, Push-Adresse, Sprache, Kennungen der Freunde, Freundescode, Einladungen für 15 Minuten und wann das Spiel zuletzt offen war.
// Anfragen und Einladungen tragen den Namen des Absenders, bis sie erledigt oder abgelaufen sind. Keine Namenslisten.
// Dazu je gemeinsamem Tisch der Spielstand, damit ein anderer weiterleiten kann, wenn der Spielleiter weg ist. Er ist mit dem Tischcode verschlüsselt
// und wird nach dem Aufstehen gelöscht, spätestens nach zwölf Stunden. Nur an den festen Tischen kennt der Server den Code, da darf jeder dazu.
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
const TRIES = 10; // Freundescodes, die ein Gerät je Stunde eingeben darf
const TRIES_ALL = 200; // und alle Geräte zusammen, denn ein neues Gerät ist schnell erfunden
const WAITING = 20; // offene Anfragen je Gerät
const ASKED = 30 * DAY; // so lange bleibt eine Anfrage liegen
const OPEN = 100000; // so lange nach der letzten Meldung gilt ein Spiel noch als offen, js/pals.js meldet sich alle 20 Sekunden

const SLOTS = 6; // feste Tische
const SILENT = 20000; // meldet sich der Spielleiter so lange nicht, darf ein anderer übernehmen. js/handover.js meldet sich alle 10 Sekunden.
const VACANT = 30000; // danach gilt ein fester Tisch als leer
const LEFT = 12 * 3600000; // so lange bleibt ein verlassener Spielstand liegen
const TABLES = 2000;

const utf = new TextEncoder();
export const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts) => new Uint8Array(parts.flatMap((p) => [...p]));
const cleanName = (s) => String(s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 10).trim();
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
    db.prepare("CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, sub TEXT, lang TEXT, friends TEXT NOT NULL DEFAULT '[]', seen INTEGER NOT NULL, sent TEXT NOT NULL DEFAULT '[]')"),
    db.prepare('CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE)'),
    // yes 0: Anfrage wartet auf Antwort. yes 1: angenommen, der Absender weiß es noch nicht. name gehört immer zu sender.
    db.prepare('CREATE TABLE IF NOT EXISTS asks (sender TEXT NOT NULL, target TEXT NOT NULL, name TEXT NOT NULL, yes INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (sender, target))'),
    // no 1: abgesagt, das soll der Absender noch erfahren. Je Paar gilt nur die neueste Einladung.
    db.prepare('CREATE TABLE IF NOT EXISTS invites (sender TEXT NOT NULL, target TEXT NOT NULL, name TEXT NOT NULL, code TEXT NOT NULL, no INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (sender, target))'),
    db.prepare('CREATE TABLE IF NOT EXISTS tries (id TEXT NOT NULL, at INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS presence (id TEXT PRIMARY KEY, at INTEGER NOT NULL)'),
    // Ein Tisch: host leitet ihn gerade (leer: aufgestanden), members dürfen übernehmen, data ist der verschlüsselte Spielstand.
    // slot 1 bis 6: fester Tisch, sonst NULL. Nur dort steht auch der Code, denn da darf jeder dazu.
    db.prepare("CREATE TABLE IF NOT EXISTS tables (id TEXT PRIMARY KEY, host TEXT NOT NULL, epoch INTEGER NOT NULL, at INTEGER NOT NULL, game TEXT NOT NULL DEFAULT '', members TEXT NOT NULL DEFAULT '[]', data TEXT, slot INTEGER UNIQUE, code TEXT)"),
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

// Der feste Freundescode des Geräts: nur Ziffern, damit ihn niemand mit dem Code eines Tisches verwechselt.
async function codeOf(db, id) {
  const mine = () => db.prepare('SELECT code FROM codes WHERE id = ?').bind(id).first();
  let found = await mine();
  for (let i = 0; !found && i < 20; i++) {
    const code = String(10000 + crypto.getRandomValues(new Uint32Array(1))[0] % 90000);
    await db.prepare('INSERT OR IGNORE INTO codes (code, id) VALUES (?, ?)').bind(code, id).run(); // vergeben: nächster Versuch
    found = await mine();
  }
  return found?.code || '';
}
// Was auf das Gerät wartet. asks: Anfragen an dich. yes: Wer deine angenommen hat.
// invites: Einladungen von Freunden. sent: deine eigenen und ob jemand abgesagt hat.
async function waiting(db, id, now) {
  const { results } = await db.prepare('SELECT sender AS id, name, yes FROM asks WHERE target = ? AND at > ? ORDER BY at').bind(id, now - ASKED).all();
  const pick = (yes) => results.filter((r) => r.yes === yes).map(({ id: from, name }) => ({ id: from, name }));
  const invites = await db.prepare('SELECT sender AS id, name, code FROM invites WHERE target = ?1 AND no = 0 AND at > ?2 AND sender IN (SELECT value FROM json_each((SELECT friends FROM devices WHERE id = ?1))) ORDER BY at').bind(id, now - FRESH).all();
  const sent = await db.prepare('SELECT target AS id, code, no FROM invites WHERE sender = ? AND at > ?').bind(id, now - FRESH).all();
  return { asks: pick(0), yes: pick(1), invites: invites.results, sent: sent.results };
}
// Schickt eine Mitteilung. en, de: der Text. Zurück kommt, was daraus wurde.
async function notify(db, to, friend, { en, de }, hash, tag, now) {
  if (!friend.sub) return { result: 'stumm' };
  const { endpoint, keys: theirs } = JSON.parse(friend.sub);
  const english = friend.lang === 'en';
  // Diese Form versteht neueres iOS ohne Zutun des Spiels (Declarative Web Push), für alle anderen zeigt offline.js sie an.
  const note = { web_push: 8030, notification: { title: english ? 'Seventeen & Four' : 'Siebzehn & Vier', body: english ? en : de, lang: english ? 'en' : 'de', tag, navigate: `${GAME}#${hash}` } };
  const res = await fetch(endpoint, {
    method: 'POST', redirect: 'manual', body: await seal(JSON.stringify(note), theirs),
    headers: { authorization: await pass(endpoint, await keys(db), now), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String((tag === 'tisch' ? FRESH : DAY) / 1000), urgency: 'high' },
  });
  if (res.status === 404 || res.status === 410) { // abgemeldet oder Spiel gelöscht
    await db.prepare('UPDATE devices SET sub = NULL WHERE id = ? AND sub = ?').bind(to, friend.sub).run();
    return { result: 'stumm' };
  }
  return { result: res.ok ? 'da' : 'fehler', status: res.status };
}

const seatOf = (db, table) => db.prepare('SELECT * FROM tables WHERE id = ?').bind(table).first();
// Räumt verlassene Tische weg und sagt, ob noch einer Platz hat.
async function room(db, now) {
  await db.prepare('DELETE FROM tables WHERE at < ?').bind(now - LEFT).run();
  return (await db.prepare('SELECT COUNT(*) AS n FROM tables').first()).n < TABLES;
}

const acts = {
  // Ein Gerät meldet sich: aktuelle Push-Adresse und Freunde. Zurück kommt, was auf es wartet.
  async sync(db, id, { sub, lang, friends }, now) {
    const { pub } = await keys(db);
    const old = await device(db, id);
    if (!old) {
      await db.prepare('DELETE FROM devices WHERE seen < ?').bind(now - KEPT).run();
      await db.prepare('DELETE FROM presence WHERE at < ?').bind(now - DAY).run();
      await db.prepare('DELETE FROM codes WHERE id NOT IN (SELECT id FROM devices)').run();
      if ((await db.prepare('SELECT COUNT(*) AS n FROM devices').first()).n >= DEVICES) return { error: 'voll' };
    }
    const list = JSON.stringify([...new Set(Array.isArray(friends) ? friends.filter(isId) : [])].slice(0, 100));
    const address = cleanSub(sub);
    await db.prepare('INSERT INTO devices (id, sub, lang, friends, seen) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (id) DO UPDATE SET sub = ?2, lang = ?3, friends = ?4, seen = ?5')
      .bind(id, address && JSON.stringify(address), lang === 'en' ? 'en' : 'de', list, now).run();
    // Wer schon auf der Liste steht, dessen Zusage ist angekommen.
    await db.prepare('DELETE FROM asks WHERE at < ?1 OR (target = ?2 AND yes = 1 AND sender IN (SELECT value FROM json_each(?3)))').bind(now - ASKED, id, list).run();
    const wait = await waiting(db, id, now);
    return { key: pub, code: await codeOf(db, id), ...wait, invite: wait.invites.at(-1) || null }; // invite: für Spiele von vor dem Postfach
  },
  // Das Spiel ist offen oder wird weggelegt. Zurück kommen die Freunde, deren Spiel auch offen ist, aber nur gegenseitige.
  async here(db, id, { away }, now) {
    if (away) { await db.prepare('DELETE FROM presence WHERE id = ?').bind(id).run(); return { online: [] }; }
    await db.prepare('INSERT INTO presence (id, at) SELECT id, ?2 FROM devices WHERE id = ?1 ON CONFLICT (id) DO UPDATE SET at = ?2').bind(id, now).run();
    const { results } = await db.prepare('SELECT d.id FROM json_each((SELECT friends FROM devices WHERE id = ?1)) AS f JOIN devices AS d ON d.id = f.value JOIN presence AS p ON p.id = d.id WHERE instr(d.friends, ?1) > 0 AND p.at > ?2').bind(id, now - OPEN).all();
    return { online: results.map((r) => r.id), ...await waiting(db, id, now) };
  },
  // Freundschaft per Code anfragen. Jeder Versuch zählt, sonst ließen sich die Codes durchprobieren.
  async ask(db, id, { code, name }, now) {
    const called = cleanName(name);
    if (!called || !/^\d{5}$/.test(code)) return { error: 'falsch' };
    if (!await device(db, id)) return { result: 'fehler' };
    await db.prepare('DELETE FROM tries WHERE at < ?').bind(now - 3600000).run();
    const { mine, every } = await db.prepare('SELECT COUNT(*) AS every, COALESCE(SUM(id = ?), 0) AS mine FROM tries').bind(id).first();
    if (mine >= TRIES || every >= TRIES_ALL) return { result: 'langsam' };
    await db.prepare('INSERT INTO tries (id, at) VALUES (?, ?)').bind(id, now).run();
    const to = (await db.prepare('SELECT id FROM codes WHERE code = ?').bind(code).first())?.id;
    const target = to && await device(db, to);
    if (!target) return { result: 'unbekannt' };
    if (to === id) return { result: 'selbst' };
    const row = (sender, other) => db.prepare('SELECT yes FROM asks WHERE sender = ? AND target = ?').bind(sender, other).first();
    if ((await row(to, id))?.yes === 0) return { result: 'zurück' }; // Er hat selbst schon gefragt.
    if ((await row(id, to))?.yes === 0) return { result: 'wartet' };
    if ((await db.prepare('SELECT COUNT(*) AS n FROM asks WHERE target = ? AND yes = 0').bind(to).first()).n >= WAITING) return { result: 'langsam' };
    await db.prepare('INSERT INTO asks (sender, target, name, yes, at) VALUES (?1, ?2, ?3, 0, ?4) ON CONFLICT (sender, target) DO UPDATE SET name = ?3, yes = 0, at = ?4').bind(id, to, called, now).run();
    await notify(db, to, target, { en: `${called} wants to be your friend.`, de: `${called} möchte mit dir befreundet sein.` }, 'freunde', 'freunde', now).catch(() => {}); // Die Anfrage liegt auch ohne Mitteilung bereit.
    return { result: 'da' };
  },
  // Antwort auf eine Anfrage. Ein Nein erfährt der andere nicht.
  async answer(db, id, { to, yes, name }, now) {
    if (!isId(to)) return { error: 'falsch' };
    const open = await db.prepare('SELECT yes FROM asks WHERE sender = ? AND target = ?').bind(to, id).first();
    if (open?.yes !== 0) return { result: 'weg' };
    await db.prepare('DELETE FROM asks WHERE sender = ? AND target = ?').bind(to, id).run();
    const friend = yes && await device(db, to);
    if (!friend) return { result: 'da' };
    const called = cleanName(name) || (friend.lang === 'en' ? 'Friend' : 'Freund');
    await db.prepare('INSERT INTO asks (sender, target, name, yes, at) VALUES (?1, ?2, ?3, 1, ?4) ON CONFLICT (sender, target) DO UPDATE SET name = ?3, yes = 1, at = ?4').bind(id, to, called, now).run();
    await notify(db, to, friend, { en: `${called} accepted your friend request.`, de: `${called} hat deine Anfrage angenommen.` }, 'freunde', 'freunde', now).catch(() => {});
    return { result: 'da' };
  },
  // Einladen darf nur, wen der andere selbst als Freund hat.
  async invite(db, id, { to, name, code }, now) {
    const called = cleanName(name);
    if (!isId(to) || !called || !/^[A-Z2-9]{5}$/.test(code)) return { error: 'falsch' };
    const me = await device(db, id);
    const friend = await device(db, to);
    if (!me || !friend || !JSON.parse(friend.friends).includes(id)) return { result: 'fremd' };
    const sent = JSON.parse(me.sent).filter((t) => now - t < 3600000);
    await db.prepare('DELETE FROM invites WHERE at < ?').bind(now - FRESH).run();
    const last = await db.prepare('SELECT at FROM invites WHERE sender = ? AND target = ?').bind(id, to).first();
    if (sent.length >= HOURLY || (last && now - last.at < PAUSE)) return { result: 'langsam' };
    await db.batch([
      db.prepare('UPDATE devices SET sent = ? WHERE id = ?').bind(JSON.stringify([...sent, now]), id),
      db.prepare('INSERT INTO invites (sender, target, name, code, no, at) VALUES (?1, ?2, ?3, ?4, 0, ?5) ON CONFLICT (sender, target) DO UPDATE SET name = ?3, code = ?4, no = 0, at = ?5').bind(id, to, called, code, now),
    ]);
    return notify(db, to, friend, { en: `${called} invites you to the table.`, de: `${called} lädt dich an den Tisch ein.` }, `komm=${code}`, 'tisch', now);
  },
  // --- Tische ---
  // Der Spielleiter meldet sich und legt den Stand ab. lost: Inzwischen leitet ein anderer.
  // gone: Er steht auf, der Nächste darf sofort. close: Niemand mehr da.
  async hold(db, id, { table, epoch, game, members, data, gone, close }, now) {
    if (!isId(table) || !Number.isInteger(epoch) || epoch < 1 || typeof data !== 'string' || data.length > 30000 || !/^[a-z]{1,12}$/.test(game)) return { error: 'falsch' };
    const list = JSON.stringify((Array.isArray(members) ? members.filter(isId) : []).slice(0, 4));
    const row = await seatOf(db, table);
    if (!row) {
      if (close || !await room(db, now)) return {};
      await db.prepare('INSERT OR IGNORE INTO tables (id, host, epoch, at, game, members, data) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(table, gone ? '' : id, epoch, now, game, list, data).run();
      return { epoch, slot: 0 };
    }
    if (row.host !== id) return { lost: true, epoch: row.epoch };
    // Die Bedingung auf host steht auch hier: Zwischen Lesen und Schreiben kann jemand übernommen haben.
    if (close) { await db.prepare('DELETE FROM tables WHERE id = ? AND host = ?').bind(table, id).run(); return {}; }
    await db.prepare('UPDATE tables SET host = ?, at = ?, game = ?, members = ?, data = ? WHERE id = ? AND host = ?').bind(gone ? '' : id, now, game, list, data, table, id).run();
    return { epoch: row.epoch, slot: row.slot || 0 };
  },
  // Ein Gast möchte übernehmen. wait: Der Spielleiter war eben noch da, so viele ms muss er noch schweigen.
  async take(db, id, { table }, now) {
    if (!isId(table)) return { error: 'falsch' };
    const row = await seatOf(db, table);
    if (!row || !row.data) return {};
    if (row.host !== id) {
      if (!JSON.parse(row.members).includes(id)) return {};
      if (row.host && now - row.at < SILENT) return { wait: SILENT - (now - row.at) };
      const won = await db.prepare('UPDATE tables SET host = ?, epoch = epoch + 1, at = ? WHERE id = ? AND epoch = ? AND host = ? AND at = ? RETURNING epoch').bind(id, now, table, row.epoch, row.host, row.at).first();
      if (!won) return { wait: 3000 }; // Ein anderer war schneller.
      row.epoch = won.epoch;
    }
    return { epoch: row.epoch, data: row.data, slot: row.slot || 0 };
  },
  // Was an den festen Tischen los ist. Ohne Namen, die sieht erst, wer sich setzt.
  async lobby(db, id, body, now) {
    const { results } = await db.prepare('SELECT slot, game, members FROM tables WHERE slot IS NOT NULL AND at > ?').bind(now - VACANT).all();
    return { tables: Array.from({ length: SLOTS }, (_, i) => {
      const row = results.find((r) => r.slot === i + 1);
      return { slot: i + 1, game: row ? row.game : '', people: row ? JSON.parse(row.members).length + 1 : 0 };
    }) };
  },
  // An einen festen Tisch setzen. Ist er leer, gehört er dir: table und code hast du mitgebracht. Sonst bekommst du den Code, der dort gilt.
  async sit(db, id, { slot, table, code }, now) {
    if (!Number.isInteger(slot) || slot < 1 || slot > SLOTS || !isId(table) || !/^[A-Z2-9]{5}$/.test(code)) return { error: 'falsch' };
    await db.prepare('UPDATE tables SET slot = NULL WHERE slot = ? AND at <= ?').bind(slot, now - VACANT).run();
    if (!await room(db, now)) return { error: 'voll' };
    await db.prepare('INSERT OR IGNORE INTO tables (id, host, epoch, at, slot, code) VALUES (?, ?, 1, ?, ?, ?)').bind(table, id, now, slot, code).run();
    const row = await db.prepare('SELECT id, code FROM tables WHERE slot = ?').bind(slot).first();
    return row && row.id !== table ? { code: row.code } : { host: !!row };
  },
  // Antwort auf die Einladungen an einen Tisch: Wer dort sitzt, braucht sie nicht mehr. Eine Absage sieht, wer eingeladen hat.
  async reply(db, id, { code, yes }) {
    await db.prepare(yes ? 'DELETE FROM invites WHERE target = ? AND code = ?' : 'UPDATE invites SET no = 1 WHERE target = ? AND code = ?').bind(id, String(code)).run();
    return { result: 'da' };
  },
  // Der Tisch ist zu: Wer noch eingeladen ist, soll nicht ins Leere laufen.
  async recall(db, id, { code }) {
    await db.prepare('DELETE FROM invites WHERE sender = ? AND code = ?').bind(id, String(code)).run();
    return { result: 'da' };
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
      if (raw.length > 32000) return answer({ error: 'falsch' }, 400);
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
