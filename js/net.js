// Verbindung zwischen den Handys, für alle Spiele gleich. Kennt keine Regeln und keine Anzeige.
// Alle Nachrichten laufen über öffentliche Vermittler (MQTT über WebSocket), mehrere zugleich, falls einer ausfällt.
// Die Vermittler sehen nur Verschlüsseltes. Der Wirt des Tisches (Platz 0) ist der Spielleiter und schickt jedem nur, was er sehen darf.
globalThis.BJ = globalThis.BJ || {};
{
  const VERSION = 14; // erhöhen, wenn alte und neue Fassungen sich nicht mehr verstehen
  const SEATS = 5;
  BJ.HOST = 5; // Figur des Spielleiters, nach den vier Gegnern und der Bank
  const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // ohne 0, O, 1, I und L
  const CODE = 5;
  const NAME = 10;
  const PING = 4000;
  const LOST = 15000; // so lange kein Lebenszeichen: weg
  const RESEND = 3000;
  const GAP = 700; // so lange wartet ein Gast auf eine fehlende Nachricht, dann fragt er nach
  BJ.RELAYS ||= ['wss://test.mosquitto.org:8081/', 'wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

  const utf = new TextEncoder();
  const text = new TextDecoder();
  const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const bytesOf = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
  const random = (n) => crypto.getRandomValues(new Uint8Array(n));
  const join = (...parts) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  };

  // --- Ein Vermittler: das Nötigste von MQTT 3.1.1, ohne Bestätigungen ---
  class Relay {
    constructor(url, topic, onmessage, onstate) {
      Object.assign(this, { url, topic, onmessage, onstate, up: false, over: false, tries: 0 });
      this.open();
    }
    open() {
      if (this.over) return;
      clearTimeout(this.again);
      this.rest = new Uint8Array(0);
      let ws;
      try { ws = new (BJ.Socket || WebSocket)(this.url, 'mqtt'); } catch { this.retry(); return; }
      this.ws = ws;
      ws.binaryType = 'arraybuffer';
      this.limit = setTimeout(() => this.drop(ws), 10000); // Ein Vermittler, der nicht antwortet, hält sonst ewig hin.
      ws.onopen = () => this.packet(0x10, Relay.str('MQTT'), [4, 2, 0, 30], Relay.str(`sv${hex(random(9))}`));
      ws.onmessage = (e) => { if (ws === this.ws) this.read(new Uint8Array(e.data)); };
      ws.onclose = ws.onerror = () => this.drop(ws);
    }
    static str(s) { const b = utf.encode(s); return join([b.length >> 8, b.length & 255], b); }
    packet(type, ...parts) {
      const body = join(...parts);
      const size = [];
      let n = body.length;
      do { size.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n);
      try { this.ws.send(join([type], size, body)); } catch { this.drop(this.ws); }
    }
    read(chunk) {
      let buf = join(this.rest, chunk);
      for (;;) {
        let size = 0;
        let at = 1;
        let more = true;
        for (; more && at < buf.length && at < 5; at++) { size += (buf[at] & 127) * 128 ** (at - 1); more = buf[at] > 127; }
        if (more || buf.length < at + size) break;
        const [type, body] = [buf[0], buf.slice(at, at + size)];
        buf = buf.slice(at + size);
        this.got(type, body);
      }
      this.rest = buf;
    }
    got(type, body) {
      this.heard = Date.now();
      if (type >> 4 === 2) { // angenommen?
        if (body[1]) { this.drop(this.ws); return; }
        this.packet(0x82, [0, 1], Relay.str(this.topic), [0]);
      } else if (type >> 4 === 9) {
        clearTimeout(this.limit);
        if (body[2] === 128) { this.drop(this.ws); return; }
        Object.assign(this, { up: true, tries: 0 });
        clearInterval(this.beat);
        this.beat = setInterval(() => {
          if (Date.now() - this.heard > 45000) this.drop(this.ws);
          else this.packet(0xc0);
        }, 15000);
        this.onstate();
      } else if (type >> 4 === 3) {
        const skip = 2 + body[0] * 256 + body[1] + ((type >> 1) & 3 ? 2 : 0);
        this.onmessage(body.slice(skip));
      }
    }
    publish(topic, data) { if (this.up) this.packet(0x30, Relay.str(topic), data); }
    drop(ws) {
      if (ws !== this.ws || !ws) return;
      this.ws = null;
      ws.onclose = ws.onerror = ws.onmessage = ws.onopen = null;
      try { ws.close(); } catch { /* war schon zu */ }
      this.retry();
    }
    retry() {
      const was = this.up;
      this.up = false;
      clearTimeout(this.limit);
      clearInterval(this.beat);
      if (!this.over) this.again = setTimeout(() => this.open(), Math.min(15000, 1000 * 2 ** this.tries++));
      if (was) this.onstate();
    }
    // Nach dem Aufwachen des Handys nicht erst auf den nächsten Versuch warten
    wake() { if (!this.ws) { this.tries = 0; this.open(); } else if (this.up && Date.now() - this.heard > 20000) this.drop(this.ws); }
    close() {
      this.over = true;
      clearTimeout(this.again);
      if (this.up) this.packet(0xe0);
      this.drop(this.ws);
    }
  }

  // --- Schlüssel ---
  // Aus dem Raumcode entstehen der Name des Kanals und der Schlüssel für die Begrüßung.
  // Alles Weitere verschlüsseln Spielleiter und Gast mit einem eigenen Schlüssel, den die anderen Gäste nicht haben.
  async function roomKeys(code) {
    const base = await crypto.subtle.importKey('raw', utf.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf.encode('siebzehn-und-vier'), iterations: 200000 }, base, 384));
    return { topic: `siebzehnundvier/${hex(bits.slice(32))}`, key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']) };
  }
  const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
  async function newPair() {
    const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveKey']);
    return { secret: await crypto.subtle.exportKey('jwk', pair.privateKey), pub: hex(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))) };
  }
  const shared = async (secret, pub) => crypto.subtle.deriveKey(
    { name: 'ECDH', public: await crypto.subtle.importKey('raw', bytesOf(pub), CURVE, false, []) },
    await crypto.subtle.importKey('jwk', secret, CURVE, false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const idOf = async (pub) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytesOf(pub))).slice(0, 8));

  const newCode = () => {
    let code = '';
    while (code.length < CODE) { const [n] = random(1); if (n < 248) code += LETTERS[n % 31]; } // 248 = 8 mal 31, so sind alle Zeichen gleich wahrscheinlich
    return code;
  };
  // Für einen festen Tisch: Code, Name beim Server und eigenes Schlüsselpaar müssen schon vor dem Öffnen feststehen.
  async function draft() {
    const code = newCode();
    return { code, table: (await roomKeys(code)).topic.split('/')[1], own: await newPair() };
  }
  const isPal = (s) => typeof s === 'string' && /^[0-9a-f]{32}$/.test(s);
  const cleanCode = (s) => [...String(s).toUpperCase()].filter((c) => LETTERS.includes(c)).join('').slice(0, CODE);
  const cleanName = (s) => String(s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, NAME).trim();

  // --- Der Tisch im Netz ---
  // saved: was keep() zuletzt bekam, um nach dem Schließen am selben Tisch weiterzumachen.
  // onchange: Mitspieler oder Verbindung haben sich geändert.
  // keeper: sichert den Stand beim Server und regelt die Übergabe (js/handover.js), null ohne Server. slot: fester Tisch 1 bis 6, sonst 0.
  // pal(kennungen): deine Kennung für die Freundesliste (js/pals.js) und asks, wen von diesen du als Freund hast. called: Namen, die du eingeladen hast und die noch nicht da sind. Ohne Kennung bleibt es leer.
  class Room {
    constructor({ host, code, name, saved = null, game = '', keep = () => {}, onchange = () => {}, pal = () => ({}), keeper = null, slot = 0 }) {
      Object.assign(this, {
        isHost: host, code: cleanCode(code || newCode()), name: cleanName(name), game: saved?.game || game, keep, onchange, pal,
        keeper, slot: saved?.slot || slot,
        own: saved?.own || null, // dein eigenes Schlüsselpaar. Beim Gast dasselbe wie pair, beim Spielleiter gehört pair dem Tisch und geht bei der Übergabe mit.
        epoch: saved?.epoch || 1, turn: saved?.turn || 0, // epoch: der wievielte Spielleiter. turn: So weit sind die Plätze seit dem Öffnen gerückt.
        pair: saved?.pair || null, hostPub: saved?.hostPub || null, states: (saved?.bots && saved.states) || {}, // ohne bots: eine Fassung, in der noch alle Plätze besetzt waren
        n: saved ? (saved.n || 0) + 1 : 0, started: !!saved?.started,
        bots: saved?.bots || [], lineup: saved?.lineup || null, // bots: Plätze, auf die der Spielleiter einen Computer gesetzt hat. lineup: Plätze, die in der laufenden Runde mitspielen, null heißt alle.
        me: host ? 0 : -1, guests: [], players: [], relays: [], timers: [], heard: 0, over: false, why: '',
        seen: new Set(), queue: [], last: -1, open: null, waiting: new Map(), acting: null, info: null, snapshot: null, link: null, tail: Promise.resolve(), inbox: Promise.resolve(),
      });
      this.ready = this.start(saved);
      this.ready.catch(() => this.end('fehler'));
    }
    get up() { return this.relays.some((r) => r.up); }
    // Hat der Gast den Spielleiter gerade am Draht?
    get linked() { return this.up && (this.isHost || (this.me > 0 && Date.now() - this.heard < LOST)); }

    async start(saved) {
      this.returning = saved?.guests; // Bis die Gäste wieder eingetragen sind, bleiben sie so im Spielstand.
      const { topic, key } = await roomKeys(this.code);
      this.pair ||= await newPair();
      this.own ||= this.isHost ? await newPair() : this.pair;
      Object.assign(this, { topic, key, table: topic.split('/')[1], id: await idOf(this.pair.pub), ownId: await idOf(this.own.pub), pass: this.keeper && await BJ.passFor(this.own) });
      if (this.isHost) for (const g of saved?.guests || []) this.guests.push({ ...g, id: await idOf(g.pub), key: await shared(this.pair.secret, g.pub), heard: Date.now() - (g.gone ? LOST : 0) }); // Schonfrist, bis sie sich melden
      else if (this.hostPub) this.pairKey = await shared(this.pair.secret, this.hostPub);
      this.returning = null;
      if (this.over) return;
      const mine = this.isHost ? `${topic}/h` : `${topic}/${this.id}`;
      const got = (data) => { this.inbox = this.inbox.then(() => this.receive(data)).catch(() => { /* fremd oder beschädigt */ }); };
      this.relays = BJ.RELAYS.map((url) => new Relay(url, mine, got, () => { this.beat(); this.changed(); }));
      this.timers.push(setInterval(() => this.beat(), PING), setInterval(() => this.check(), 500));
      this.changed();
    }
    // Der Spielstand des Tisches, damit er das Schließen der Seite übersteht
    save() {
      if (this.over) return;
      const { code, name, pair, hostPub, states, n, started, game, isHost, bots, lineup, own, epoch, slot, turn } = this;
      this.keep({ host: isHost, code, name, pair, hostPub, states, n, started, game, bots, lineup, own, epoch, slot, turn, guests: this.company, at: Date.now() });
      this.keeper?.saved();
    }
    get company() { return this.returning || this.guests.map(({ pub, name, seat, mark }) => ({ pub, name, seat, mark })); }
    // Alles, was ein Nachfolger braucht. me: So kommt der jetzige Spielleiter als Gast wieder.
    estate() {
      const { pair, states, n, started, game, bots, lineup, turn, name, own, pass } = this;
      return { pair, states, n, started, game, bots, lineup, turn, guests: this.company, me: { pub: own.pub, name, mark: pass.mark } };
    }
    changed() { this.onchange(this); }

    // --- Senden und Empfangen ---
    // Umschlag: Art (0 Raumcode, 1 eigener Schlüssel), Absender, Zufall, Verschlüsseltes
    send(topic, kind, key, data) {
      const job = this.tail.then(async () => {
        const iv = random(12);
        const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, utf.encode(JSON.stringify(data))));
        const packet = join([kind], bytesOf(this.id), iv, body);
        for (const r of this.relays) r.publish(topic, packet);
      });
      this.tail = job.catch(() => {});
      return this.tail;
    }
    toHost(data) { if (this.pairKey) this.send(`${this.topic}/h`, 1, this.pairKey, data); }
    toGuest(g, data) { this.send(`${this.topic}/${g.id}`, 1, g.key, { ...data, e: this.epoch, turn: this.turn, seat: g.seat }); }

    async receive(packet) {
      if (this.over || packet.length < 38 || packet.length > 20000) return;
      const mark = hex(packet.slice(9, 21)); // Dieselbe Nachricht kommt über jeden Vermittler einmal.
      if (this.seen.has(mark)) return;
      const [kind, from] = [packet[0], hex(packet.slice(1, 9))];
      const guest = this.guests.find((g) => g.id === from);
      const key = kind === 0 ? this.key : this.isHost ? guest?.key : this.pairKey;
      if (!key) return;
      const data = JSON.parse(text.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: packet.slice(9, 21) }, key, packet.slice(21))));
      this.seen.add(mark);
      if (this.seen.size > 600) this.seen.delete(this.seen.values().next().value);
      if (this.over) return;
      if (!this.isHost) await this.fromHost(kind, data);
      else if (kind === 0) await this.greet(data, from);
      else this.fromGuest(guest, data);
    }

    // Wer sitzt am Tisch? Plätze ohne Eintrag sind leer.
    get roster() {
      if (!this.isHost) return this.players;
      return [{ seat: 0, name: this.name, on: true, ...this.pal(this.guests.map((g) => g.pal?.pal)) }, ...(this.returning || this.guests).map((g) => ({ seat: g.seat, name: g.name, on: !!this.returning || this.human(g.seat), ...g.pal })), ...this.bots.map((seat) => ({ seat, name: '', on: true, bot: true }))];
    }
    // Plätze, die ab der nächsten Runde mitspielen
    get seats() { return this.roster.map((p) => p.seat).sort((a, b) => a - b); }
    // Der Spielleiter setzt einen Computer auf einen leeren Platz oder macht einen Platz frei, auch den eines Mitspielers, der weg ist.
    fill(seat) { if (this.isHost && seat > 0 && seat < SEATS && !this.seats.includes(seat)) { this.bots = [...this.bots, seat]; this.reseated(); } }
    clear(seat) {
      if (!this.isHost || this.human(seat)) return;
      this.bots = this.bots.filter((s) => s !== seat);
      this.guests = this.guests.filter((g) => g.seat !== seat);
      this.reseated();
    }
    reseated() { this.save(); this.beat(); this.changed(); }
    get hostName() { return this.roster.find((p) => !p.seat)?.name || (BJ.T || String)('Der Spielleiter'); }
    // Figur auf einem Platz. Sie bleibt dieselbe, auch wenn die Plätze bei einer Übergabe rücken. Wer den Tisch geöffnet hat, ist HOST, nur er selbst hat -1, die Hand des Stils.
    figure(seat) { const at = (seat + this.turn) % SEATS; return at ? at - 1 : seat === Math.max(0, this.me) ? -1 : BJ.HOST; }
    // local: Platz aus deiner Sicht, du bist 0. Jeder Platz hat seine feste Figur, alle sehen dieselbe.
    who(local) {
      const me = Math.max(0, this.me);
      const seat = (local + me) % SEATS;
      const p = this.roster.find((x) => x.seat === seat);
      // Wer gerade erst dazukam, gehört noch nicht zur Runde. Wer aufsteht, dessen Karten spielt der Computer zu Ende.
      return { figure: this.figure(seat), name: p?.name || '', away: !!p && !p.on, empty: this.lineup ? !this.lineup.includes(seat) : !p };
    }

    // --- Spielleiter ---
    async greet({ t, v, pub, name }, from) {
      if (t !== 'hello' || typeof pub !== 'string' || !/^04[0-9a-f]{128}$/.test(pub) || await idOf(pub) !== from) return;
      const answer = (data) => this.send(`${this.topic}/${from}`, 0, this.key, { t: 'welcome', v: VERSION, pub: this.pair.pub, e: this.epoch, turn: this.turn, ...data });
      if (v !== VERSION) { answer({ no: 'fassung' }); return; }
      let g = this.guests.find((x) => x.id === from);
      if (!g) {
        const now = Date.now();
        // Zuerst ein leerer Platz, am liebsten einer, der in dieser Runde noch mitspielt. Ist keiner leer, macht ein Computer Platz.
        const free = [1, 2, 3, 4].filter((s) => !this.seats.includes(s));
        let seat = free.find((s) => this.lineup?.includes(s)) || free[0] || Math.min(...this.bots);
        this.bots = this.bots.filter((s) => s !== seat);
        if (!Number.isFinite(seat)) { // Wer lange weg ist, macht einem Neuen Platz.
          const gone = this.guests.filter((x) => now - x.heard > 60000)[0];
          if (!gone) { answer({ no: 'voll' }); return; }
          seat = gone.seat;
          this.guests = this.guests.filter((x) => x !== gone);
        }
        g = { id: from, pub, seat, key: await shared(this.pair.secret, pub) };
        this.guests.push(g);
      }
      Object.assign(g, { name: this.unique(cleanName(name) || 'Gast', g), heard: Date.now() });
      answer({ seat: g.seat });
      this.save();
      this.beat();
      this.sync(g);
      this.changed();
    }
    // Zwei gleiche Namen am Tisch wären nicht zu unterscheiden.
    unique(name, self) {
      const taken = [this.name, ...this.guests.filter((g) => g !== self).map((g) => g.name)];
      let out = name;
      for (let i = 2; taken.includes(out); i++) out = `${name.slice(0, NAME - 2)} ${i}`;
      return out;
    }
    fromGuest(g, { t, n, act, info, pal, asks, called, mark }) {
      const back = !this.human(g.seat);
      if (t === 'ping' && isPal(mark) && mark !== g.mark) { g.mark = mark; this.save(); }
      g.heard = Date.now(); // Auch wer kurz das Fenster wechselt, hat noch LOST Zeit, dann spielt der Computer.
      if (t === 'bye') { this.guests = this.guests.filter((x) => x !== g); this.save(); }
      if (t === 'sync') this.sync(g);
      if (t === 'act' && act === 'next') {
        // Jemand möchte weiter. Der Erste zählt, wer zu spät drückt, bekommt nur die Bestätigung.
        this.toGuest(g, { t: 'ok', n });
        if (n !== this.n) return;
        this.pressed = n;
        this.goOn();
      } else if (t === 'act') {
        const done = n === this.n && this.waiting.get(g.seat);
        if (done) { this.waiting.delete(g.seat); g.did = n; done(act); } else if (n === this.n && g.did !== n && g.early?.n !== n) g.early = { n, act }; // Hier läuft noch die Bewegung, wait holt ihn gleich ab.
        else if (g.did !== this.n) { g.early = null; this.sync(g); }
        if (g.did === n) this.toGuest(g, { t: 'ok', n });
      }
      if (t === 'ping' && JSON.stringify(info) !== JSON.stringify(g.info)) { g.info = info; this.changed(); }
      if (t === 'ping' && isPal(pal)) {
        const next = { pal, asks: (Array.isArray(asks) ? asks : []).filter(isPal).slice(0, SEATS), called: (Array.isArray(called) ? called : []).slice(0, SEATS - 1).map(cleanName).filter(Boolean) };
        if (JSON.stringify(next) !== JSON.stringify(g.pal)) { g.pal = next; this.beat(); this.changed(); }
      }
      if (back !== !this.human(g.seat)) { this.beat(); this.changed(); }
    }
    // Sitzt dort ein Mensch, der gerade da ist?
    // War die Seite selbst eingefroren, zählt diese Zeit nicht als Schweigen der anderen.
    awake() {
      const now = Date.now();
      const slept = now - (this.looked || now) - 3000;
      this.looked = now;
      if (slept <= 0) return;
      if (this.heard) this.heard += slept;
      for (const g of this.guests) if (g.heard) g.heard += slept;
    }
    human(seat) { this.awake(); return this.guests.some((g) => g.seat === seat && Date.now() - g.heard < LOST); }
    // Wartet auf den Zug eines Gastes. null heißt: Er ist weg, der Computer soll für ihn spielen.
    // Auf mehrere zugleich zu warten geht auch. ms: höchstens so lange.
    wait(seat, ms = 0) {
      return new Promise((done) => {
        const g = this.guests.find((x) => x.seat === seat);
        const early = g?.early;
        if (early) g.early = null;
        if (early?.n === this.n) { g.did = this.n; this.toGuest(g, { t: 'ok', n: this.n }); done(early.act); return; }
        this.waiting.set(seat, done);
        if (ms) setTimeout(() => { if (this.waiting.get(seat) === done) { this.waiting.delete(seat); done(null); } }, ms);
        this.check();
      });
    }
    stopWaiting(ok = () => true) {
      for (const [seat, done] of [...this.waiting]) if (ok(seat)) { this.waiting.delete(seat); done(null); }
    }
    // Nach einer Runde darf jeder die nächste starten: go läuft, sobald der erste Mitspieler drückt, höchstens einmal.
    // Hat er schon gedrückt, während hier noch die Bewegung lief, geht es gleich weiter.
    anyone(go) { this.go = go; this.goOn(); }
    goOn() {
      const { go } = this;
      if (!go || this.pressed !== this.n) return;
      this.go = null;
      go();
    }
    // Ein Schritt im Spiel. make(platz) baut für jeden Gast seine eigene Sicht.
    tell(make) {
      this.n++;
      this.go = null;
      this.started = true;
      for (const g of this.guests) this.toGuest(g, { t: 'state', n: this.n, game: this.game, lineup: this.lineup, ...make(g.seat) });
    }
    // Der ganze Stand für einen, der dazukommt oder etwas verpasst hat
    sync(g) { if (this.started && this.snapshot) this.toGuest(g, { t: 'state', n: this.n, game: this.game, lineup: this.lineup, snap: true, ...this.snapshot(g.seat) }); }

    refuse(seat) { const g = this.guests.find((x) => x.seat === seat); if (g) { g.did = -1; this.sync(g); } }

    // --- Gast ---
    async fromHost(kind, data) {
      const { t, n } = data;
      if (kind === 0) {
        if (t !== 'welcome' || (this.hostPub && this.hostPub !== data.pub)) return;
        if (data.e < this.epoch) return; // ein früherer Spielleiter, der es noch nicht weiß
        if (data.no) { this.end(data.no); return; } // auch wer schon saß: Sein Platz ist inzwischen vergeben
        if (!(data.seat > 0 && data.seat < SEATS)) return;
        if (!this.hostPub) Object.assign(this, { hostPub: data.pub, pairKey: await shared(this.pair.secret, data.pub) });
        const first = this.me < 0;
        this.arrange(data);
        this.heard = Date.now();
        this.save();
        if (first) this.beat(); // Mit dem ersten Lebenszeichen erfährt der Spielleiter, wer übernehmen könnte.
        this.changed();
        return;
      }
      if (data.e < this.epoch) return;
      const moved = this.arrange(data);
      Object.assign(this, { heard: Date.now(), left: false });
      if (moved) { this.save(); this.changed(); }
      if (t === 'left') { Object.assign(this, { heard: 0, left: true }); this.keeper?.check(this); this.changed(); return; } // Er ist aufgestanden, der Nächste übernimmt.
      if (t === 'closed') { this.end('zu'); return; }
      if (t === 'away') { this.heard = 0; this.changed(); }
      if (t === 'ping') {
        const old = JSON.stringify([this.players, this.game, this.started]);
        Object.assign(this, { players: data.players, game: data.game, started: data.started, newest: n, slot: data.slot || 0 });
        if (old !== JSON.stringify([this.players, this.game, this.started])) this.changed();
      }
      if (t === 'ok' && this.acting?.n === n) this.acting = null;
      if (t === 'state') {
        if (this.fresh) { this.fresh = false; data.snap = true; } // Der erste Stand vom neuen Spielleiter gilt, wie er ist.
        if (n < this.last || (n === this.last && !data.snap)) return;
        if (data.snap) this.queue = this.queue.filter((m) => m.n > n);
        if (!this.queue.some((m) => m.n === n)) this.queue.push(data);
        this.queue.sort((a, b) => a.n - b.n);
        this.newest = Math.max(n, this.newest || 0);
        this.deliver();
      }
    }
    // Wechselt der Spielleiter, rücken die Plätze so, dass er auf 0 sitzt. Aus deiner Sicht bleibt jeder, wo er war.
    arrange({ e, seat, turn }) {
      const moved = e > this.epoch;
      const at = turner((turn - this.turn + SEATS) % SEATS);
      if (turn !== this.turn) Object.assign(this, { players: this.players.map((p) => ({ ...p, seat: at.seat(p.seat) })), lineup: at.list(this.lineup) });
      if (moved) Object.assign(this, { queue: [], acting: null, fresh: this.last >= 0 });
      Object.assign(this, { epoch: e, turn, me: seat });
      return moved;
    }
    // Nächster Schritt für die Anzeige, immer der Reihe nach. null, wenn der Tisch zu ist.
    next() {
      return new Promise((done) => { this.open = done; if (this.over) this.deliver(null); else this.deliver(); });
    }
    deliver(end) {
      const { open } = this;
      if (!open) return;
      if (end === null) { this.open = null; open(null); return; }
      // Zu weit zurück, etwa nach einer Pause: gleich zum neuesten Stand springen
      if (this.queue.length > 3) { this.queue = this.queue.slice(-1); this.queue[0].snap = true; }
      const [first] = this.queue;
      if (!first || !(first.snap || first.n === this.last + 1)) return;
      // Der Spielleiter hat das Spiel gewechselt. Erst muss der alte Tisch weg, dann holt der neue die Nachricht ab.
      if (this.link && first.game !== this.link.game) { this.open = null; this.link.closed = true; open(null); this.changed(); return; }
      this.queue.shift();
      Object.assign(this, { open: null, last: first.n, acting: null, lineup: first.lineup });
      open(first);
    }
    // Ein Zug des Gastes. Er wird wiederholt, bis der Spielleiter einen neuen Stand schickt.
    act(act) {
      this.acting = { t: 'act', n: this.last, act, at: Date.now() };
      this.toHost(this.acting);
    }

    // --- Lebenszeichen ---
    beat() {
      if (this.over || globalThis.document?.hidden) return; // Ein weggelegtes Handy gilt als weg.
      if (!this.isHost) {
        if (this.me < 0 || Date.now() - this.heard > LOST) this.send(`${this.topic}/h`, 0, this.key, { t: 'hello', v: VERSION, pub: this.pair.pub, name: this.name });
        else this.toHost({ t: 'ping', info: this.info, mark: this.pass?.mark, ...this.pal(this.players.map((p) => p.pal)) });
        return;
      }
      this.players = this.roster;
      for (const g of this.guests) this.toGuest(g, { t: 'ping', n: this.n, players: this.players, game: this.game, started: this.started, slot: this.slot });
    }
    check() {
      this.awake();
      this.keeper?.check(this);
      const now = Date.now();
      if (this.isHost) {
        this.stopWaiting((seat) => !this.human(seat));
        const on = JSON.stringify(this.guests.map((g) => this.human(g.seat)));
        if (on !== this.was) { this.was = on; this.beat(); this.changed(); }
        return;
      }
      if (this.linked !== this.was) { this.was = this.linked; if (!this.was) this.beat(); this.changed(); }
      // Fehlt etwas?
      const behind = this.me > 0 && this.started && (this.queue.length ? this.queue[0].n > this.last + 1 && !this.queue[0].snap : (this.newest || 0) > this.last || this.last < 0);
      if (!behind) this.since = 0;
      else if (!this.since) this.since = now;
      else if (now - this.since > GAP) { this.since = now + 1500; this.toHost({ t: 'sync' }); }
      if (this.acting && now - this.acting.at > RESEND) { this.acting.at = now; this.toHost(this.acting); }
    }
    // Seite verdeckt oder wieder da
    visible(hidden) {
      if (this.over || !this.key) return;
      if (hidden) { if (this.isHost) this.keeper?.flush(this); for (const g of this.guests) this.toGuest(g, { t: 'away' }); return; }
      for (const r of this.relays) r.wake();
      if (this.isHost) this.keeper?.recheck(); // Vielleicht leitet inzwischen ein anderer.
      this.beat();
    }
    end(why) {
      if (this.over) return;
      Object.assign(this, { over: true, why });
      this.timers.forEach(clearInterval);
      this.stopWaiting();
      this.deliver(null);
      const { relays } = this;
      (this.farewell || this.tail).then(() => { for (const r of relays) r.close(); });
      if (why !== 'pause') this.keep(null);
      this.changed();
    }
    // Sitzt noch jemand da, der übernehmen kann?
    get heirs() { return this.isHost && !!this.keeper && this.guests.some((g) => g.mark && this.human(g.seat)); }
    // Aufstehen: Ein Gast gibt seinen Platz frei, der Spielleiter gibt auch die Leitung ab. Ist niemand mehr da, ist der Tisch zu.
    leave() {
      if (this.over) return;
      if (this.isHost) {
        const { guests } = this;
        this.passed = this.heirs; // Der Tisch geht ohne dich weiter.
        const given = this.keeper && (this.slot || guests.length) ? this.ready.then(() => this.keeper.resign(this, this.estate())).catch(() => false) : Promise.resolve(false);
        this.farewell = given.then((ok) => { for (const g of guests) this.toGuest(g, { t: ok ? 'left' : 'closed' }); return this.tail; });
      } else this.toHost({ t: 'bye' });
      this.end('selbst');
    }
  }

  // Was ein Spiel vom Tisch im Netz braucht, solange es läuft. Wechselt der Spielleiter das Spiel, ist nur der Link zu.
  class Link {
    constructor(room, game) {
      Object.assign(this, { room, game, closed: false });
      room.link = this;
      room.snapshot = null;
    }
    get over() { return this.closed || this.room.over; }
    get ready() { return this.room.ready; } // Nach dem Neuladen: bis die Gäste wieder eingetragen sind
    get isHost() { return this.room.isHost; }
    get code() { return this.room.slot || this.room.code; } // so heißt der Tisch in der Anzeige
    get hostName() { return this.room.hostName; }
    // Stand dieses Spiels am Tisch, nur beim Spielleiter
    get state() { return this.room.states[this.game] || null; }
    keep(state) { if (this.over) return; this.room.states[this.game] = state; this.room.save(); }
    set snapshot(make) { this.room.snapshot = make; }
    human(seat) { return !this.over && this.room.human(seat); }
    // Plätze der laufenden Runde, null heißt alle
    get seats() { return this.room.lineup; }
    // Vor jeder neuen Runde: Ab jetzt gilt, wer gerade am Tisch sitzt. hold: Plätze, die trotzdem noch gebraucht werden.
    // joined: Wer neu dabei ist, bei der ersten Runde alle.
    seat(hold = []) {
      const { room } = this;
      const old = room.lineup || [];
      room.lineup = [...new Set([...room.seats, ...hold])].sort((a, b) => a - b);
      return { seats: room.lineup, joined: room.lineup.filter((s) => !old.includes(s)) };
    }
    get enough() { return this.room.seats.length > 1; }
    seated(seat) { return !this.over && this.room.guests.some((g) => g.seat === seat); }
    // Wer dort sitzt, auch wenn er gerade weg ist. Nur beim Spielleiter, leer heißt: der Computer.
    id(seat) { return seat ? this.room.guests.find((g) => g.seat === seat)?.id || '' : this.room.ownId; }
    info(seat) { return this.room.guests.find((g) => g.seat === seat)?.info; }
    tellHost(info) { this.room.info = info; this.room.beat(); }
    wait(seat, ms) { return this.over ? Promise.resolve(null) : this.room.wait(seat, ms); }
    refuse(seat) { if (!this.over) this.room.refuse(seat); }
    anyone(go) { if (!this.over) this.room.anyone(go); }
    tell(make) { if (!this.over) this.room.tell(make); }
    act(act) { if (!this.over) this.room.act(act); }
    next() { return this.over ? Promise.resolve(null) : this.room.next(); }
    close() { this.closed = true; this.room.go = null; this.room.stopWaiting(); }
  }

  // Dreht Plätze so, dass me auf Platz 0 sitzt. seat: ein Platz, list: Liste von Plätzen, by: Liste mit einem Eintrag je Platz.
  const turner = (me) => {
    const seat = (s) => (Number.isInteger(s) && s >= 0 ? (s - me + SEATS) % SEATS : s);
    return { seat, list: (l) => l && l.map(seat), by: (l) => l && l.map((_, s) => l[(s + me) % SEATS]) };
  };

  Object.assign(BJ, { Link, turner, Room, Relay, newCode, draft, cleanCode, cleanName, CODE_LENGTH: CODE, NAME_LENGTH: NAME });
}
