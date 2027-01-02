// Feste Tische und Übergabe: Der Spielleiter legt den Spielstand verschlüsselt beim Server ab (server/worker.js).
// Ist er weg, holt ihn sich das erste andere Gerät am Tisch und leitet weiter. Wer wirklich dran ist, entscheidet allein der Server.
// Den Stand bekommt nur, wer übernimmt, denn darin stehen die verdeckten Karten aller.
globalThis.BJ = globalThis.BJ || {};
{
  const SEATS = 5;
  const HOLD = 10000; // so oft meldet sich der Spielleiter, auch wenn nichts passiert
  const QUICK = 800; // höchstens so oft geht ein neuer Stand hinaus
  const RETRY = 5000;
  const PATIENCE = 2000; // so lange wartet ein Gast nach dem Abriss, bevor er den Server fragt
  const SKIP = 1000; // Die letzten Schritte vor der Übergabe fehlen vielleicht im Stand, die Zählung muss trotzdem weiter sein.
  const utf = new TextEncoder();
  const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const sum = async (s) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', utf.encode(s))));
  const b64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  // --- Plätze drehen ---
  // Wer übernimmt, sitzt beim Rechnen auf Platz 0. Deshalb rückt im Stand jedes Spiels jeder Platz um k weiter.
  // Kommt in einem Spielstand ein Feld mit Plätzen dazu, gehört es hier hinein.
  const TURNS = {
    arsch: ({ list }) => ({ places: list }),
    mau: ({ seat }) => ({ starter: seat }),
    luegen: () => ({}),
    knack: ({ seat, list, by }) => ({ lives: by, returns: by, dealer: seat, asks: list, fallen: (groups) => groups && groups.map(list) }),
    schock: ({ seat, list, by }) => ({ lids: by, lost: list, begin: seat }),
    poker: ({ seat, by }) => ({ stacks: by, button: seat, big: seat }),
    jack: ({ by }) => ({ golds: by }), // gone nennt Geräte, keine Plätze
    roulette: ({ by }) => ({ golds: by }),
  };
  const ROUNDS = {
    arsch: ({ seat, list, by, pile }) => ({ turn: seat, top: seat, passed: list, out: list, aced: list, hands: by, pile }),
    mau: ({ seat, list, by }) => ({ turn: seat, owed: seat, out: list, hands: by }),
    luegen: ({ seat, by, pile }) => ({ first: seat, turn: seat, hands: by, shown: by, pile }),
    knack: ({ seat, list, by }) => ({ turn: seat, closer: seat, open: list, hands: by, known: by }),
    schock: ({ seat, list, by }) => ({ turn: seat, begin: seat, order: list, players: by }),
    poker: ({ seat, by }) => ({ turn: seat, button: seat, small: seat, big: seat, players: by }),
    jack: ({ seat, by }) => ({ turn: seat, first: seat, out: by, golds: by, bets: by, insured: by, hands: by }),
  };
  const mapped = (state, rules) => ({ ...state, ...Object.fromEntries(Object.entries(rules).filter(([k]) => k in state).map(([k, f]) => [k, f(state[k])])) });
  function turnState(game, state, k) {
    if (!state || !TURNS[game]) return null;
    const at = BJ.turner(k);
    const kit = { ...at, pile: (pile) => pile.map((p) => ({ ...p, seat: at.seat(p.seat) })) };
    const out = mapped(state, TURNS[game](kit));
    if (state.round && ROUNDS[game]) out.round = mapped(state.round, ROUNDS[game](kit));
    return out;
  }

  // Aus dem abgelegten Stand des alten Spielleiters wird der des neuen. own: Schlüsselpaar des Gastes, der übernimmt.
  function inherit(estate, { own, name, code, epoch, slot }) {
    const mine = estate.guests.find((g) => g.pub === own.pub);
    if (!mine) return null;
    const k = mine.seat;
    const { seat, list } = BJ.turner(k);
    const guests = estate.guests.filter((g) => g !== mine).map((g) => ({ ...g, seat: seat(g.seat) }));
    if (estate.me) guests.push({ ...estate.me, seat: seat(0), gone: true }); // Der alte Spielleiter behält seinen Platz und kommt als Gast wieder.
    return {
      host: true, code, name, own, epoch, slot, pair: estate.pair, game: estate.game, started: estate.started, n: estate.n + SKIP,
      bots: list(estate.bots), lineup: estate.lineup && list(estate.lineup).sort((a, b) => a - b), turn: (estate.turn + k) % SEATS, guests,
      states: Object.fromEntries(Object.entries(estate.states).map(([game, state]) => [game, turnState(game, state, k)])),
    };
  }

  // --- Server ---
  // Dieselbe Adresse wie für die Freundesliste. null, wo es ihn nicht gibt, etwa beim Öffnen als Datei.
  const reachable = () => !!BJ.POST && globalThis.location?.protocol?.startsWith('http') && top === self;
  async function post(body) {
    const stop = new AbortController();
    const limit = setTimeout(() => stop.abort(), 8000);
    try {
      const res = await fetch(BJ.POST, { method: 'POST', body: JSON.stringify(body), signal: stop.signal });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      return data;
    } finally { clearTimeout(limit); }
  }

  // Ein Gerät weist sich am Tisch mit einem Geheimnis aus, das nur für diesen Tisch gilt.
  async function passFor(own) {
    const secret = await sum(`siebzehn-und-vier-tisch ${own.secret.d}`);
    return { secret, mark: (await sum(secret)).slice(0, 32) };
  }

  // Wacht über einen Tisch. ask: fragt den Server. took(stand): Du leitest ab jetzt. lost(stand): Ein anderer leitet, du bist Gast.
  // free: Am festen Tisch meldet sich niemand, man darf es noch einmal versuchen.
  class Keeper {
    constructor({ ask = post, took, lost, free = () => {} }) {
      Object.assign(this, { ask, took, lost, free, dirty: true, known: false, busy: false, sent: 0, next: 0, since: 0, born: Date.now() });
    }
    saved() { this.dirty = true; }
    recheck() { Object.assign(this, { sent: 0, next: 0, dirty: true }); }
    // Beim Weglegen des Handys gleich noch hinaus, was noch nicht gesichert ist
    flush(room) { if (this.dirty && room.pass && (room.slot || room.guests.length)) this.hold(room); }
    async seal(room, estate) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, room.key, utf.encode(JSON.stringify(estate))));
      return b64(new Uint8Array([...iv, ...body]));
    }
    async open(room, data) {
      const bytes = unb64(data);
      return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, room.key, bytes.slice(12))));
    }
    // Alle 500 ms, solange der Tisch offen und zu sehen ist
    check(room) {
      const now = Date.now();
      if (this.busy || !room.pass || now < this.next || globalThis.document?.hidden) return;
      if (room.isHost) {
        // Allein an einem Tisch mit Code gibt es nichts zu übergeben.
        if (!room.slot && !room.guests.length && !this.known) return;
        if ((this.dirty && now - this.sent > QUICK) || now - this.sent > HOLD) this.hold(room);
        return;
      }
      if (room.me < 0) {
        if (room.slot && now - this.born > 8000) { this.next = now + 6000; this.free(room.slot); }
        return;
      }
      if (room.linked || !room.up) { this.since = 0; return; }
      this.since ||= now;
      if (room.left || now - this.since > PATIENCE) this.take(room);
    }
    async hold(room, how = {}, estate = room.estate()) {
      Object.assign(this, { dirty: false, sent: Date.now(), busy: true });
      try {
        const data = await this.seal(room, estate);
        const answer = await this.ask({ act: 'hold', secret: room.pass.secret, table: room.table, epoch: room.epoch, game: room.game, members: estate.guests.map((g) => g.mark).filter(Boolean), data, ...how });
        if (room.over) return true;
        this.known = true;
        if (answer.lost) { this.lost(room, answer.epoch); return false; }
        if (Number.isInteger(answer.slot) && answer.slot !== room.slot) { room.slot = answer.slot; room.reseated(); }
        return true;
      } catch {
        Object.assign(this, { dirty: true, next: Date.now() + RETRY });
        return false;
      } finally { this.busy = false; }
    }
    async take(room) {
      this.busy = true;
      this.next = Date.now() + RETRY;
      try {
        const answer = await this.ask({ act: 'take', secret: room.pass.secret, table: room.table });
        if (room.over || room.isHost) return;
        if (answer.wait) { this.next = Date.now() + Math.min(RETRY, answer.wait + 200); return; }
        // Hat sich der Spielleiter in der Zwischenzeit gemeldet, gilt trotzdem der Server: Du bist jetzt dran, er wird Gast.
        if (!answer.data) { this.next = Date.now() + RETRY * 2; return; }
        const stand = inherit(await this.open(room, answer.data), { own: room.own, name: room.name, code: room.code, epoch: answer.epoch, slot: answer.slot });
        if (stand && !room.over) this.took(room, stand);
      } catch { /* beim nächsten Mal wieder */ } finally { this.busy = false; }
    }
    // Der Spielleiter steht auf: Der Nächste darf sofort übernehmen. Gibt zurück, ob das klappt.
    async resign(room, estate) {
      const others = estate.guests.some((g) => g.mark);
      return await this.hold(room, others ? { gone: true } : { close: true }, { ...estate, me: null }) && others;
    }
  }

  // Die sechs festen Tische
  const rooms = { list: async () => (await post({ act: 'lobby', secret: '0'.repeat(64) })).tables, sit: (slot, { secret }, table, code) => post({ act: 'sit', secret, slot, table, code }) };

  Object.assign(BJ, { turnState, inherit, passFor, Keeper, rooms, reachable, SLOTS: 6 });
}
