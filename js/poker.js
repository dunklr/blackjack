// Pokerregeln ohne Grafik: Texas Hold'em ohne Limit, Platz 0 bist du, 1 bis 4 sind die Gegner.
globalThis.BJ = globalThis.BJ || {};
{
  const { newDeck, RANKS, packCards, readCards, need, whole, allDifferent } = BJ;
  const POKER_START = 100;
  const HANDS = ['Höchste Karte', 'Paar', 'Zwei Paare', 'Drilling', 'Straße', 'Flush', 'Full House', 'Vierling', 'Straight Flush', 'Royal Flush'];
  const SUIT_NO = { eichel: 0, laub: 1, herz: 2, schellen: 3 };
  const VALUE = Object.fromEntries(RANKS.map((r, i) => [r, i === 0 ? 14 : i + 1]));

  // --- Blattwert ---
  // Karte als Zahl: Wert mal vier plus Farbe
  const code = (c) => VALUE[c.rank] * 4 + SUIT_NO[c.suit];
  function straightTop(mask) {
    const m = mask & (1 << 14) ? mask | 2 : mask; // Das Ass zählt auch als Eins
    for (let top = 14; top >= 5; top--) if (((m >> (top - 4)) & 31) === 31) return top;
    return 0;
  }
  const pack = (kind, values) => {
    let n = kind;
    for (let i = 0; i < 5; i++) n = n * 16 + (values[i] || 0);
    return n;
  };
  const count = new Uint8Array(15);
  const suits = [0, 0, 0, 0];
  const suited = [0, 0, 0, 0];
  // Bestes Blatt aus fünf bis sieben Karten als vergleichbare Zahl
  function score(codes) {
    count.fill(0);
    suits.fill(0);
    suited.fill(0);
    let mask = 0;
    for (const c of codes) {
      const v = c >> 2;
      count[v]++;
      mask |= 1 << v;
      suits[c & 3] |= 1 << v;
      suited[c & 3]++;
    }
    const flush = suited.findIndex((n) => n >= 5);
    if (flush >= 0) {
      const top = straightTop(suits[flush]);
      if (top) return pack(top === 14 ? 9 : 8, [top]);
    }
    const by = [[], [], [], [], []];
    for (let v = 14; v >= 2; v--) by[count[v]].push(v);
    const [, ones, pairs, trips, quads] = by;
    const high = (skip, n) => {
      const out = [];
      for (let v = 14; v >= 2 && out.length < n; v--) if (count[v] && !skip.includes(v)) out.push(v);
      return out;
    };
    if (quads.length) return pack(7, [quads[0], ...high([quads[0]], 1)]);
    if (trips.length && (trips.length > 1 || pairs.length)) return pack(6, [trips[0], Math.max(trips[1] || 0, pairs[0] || 0)]);
    if (flush >= 0) {
      const out = [];
      for (let v = 14; v >= 2 && out.length < 5; v--) if (suits[flush] & (1 << v)) out.push(v);
      return pack(5, out);
    }
    const top = straightTop(mask);
    if (top) return pack(4, [top]);
    if (trips.length) return pack(3, [trips[0], ...high([trips[0]], 2)]);
    if (pairs.length > 1) return pack(2, [pairs[0], pairs[1], ...high(pairs.slice(0, 2), 1)]);
    if (pairs.length) return pack(1, [pairs[0], ...high([pairs[0]], 3)]);
    return pack(0, ones.slice(0, 5));
  }

  // Name, Wert und die fünf Karten, die zählen. Vor dem Flop gibt es nur Paar oder höchste Karte.
  function bestHand(cards) {
    const value = score(cards.map(code));
    const name = HANDS[Math.floor(value / 16 ** 5)];
    let five = cards;
    if (cards.length > 5) {
      const pickFive = (from, chosen) => {
        if (chosen.length === 5) return score(chosen.map(code)) === value ? chosen : null;
        for (let i = from; i < cards.length; i++) {
          const hit = pickFive(i + 1, [...chosen, cards[i]]);
          if (hit) return hit;
        }
        return null;
      };
      five = pickFive(0, []);
    }
    return { value, name, five };
  }

  // Beispiele für die Übersicht, das stärkste zuerst: Name, Karten, wie viele davon das Blatt ausmachen, Erklärung
  const EXAMPLES = [
    ['Royal Flush', 'herzA herzK herzD herzB herz10', 5, 'Zehn bis Ass in einer Farbe'],
    ['Straight Flush', 'laub9 laub8 laub7 laub6 laub5', 5, 'Straße in einer Farbe'],
    ['Vierling', 'eichelD laubD herzD schellenD eichel4', 4, 'Vier gleiche Werte'],
    ['Full House', 'eichelK herzK schellenK laub7 herz7', 5, 'Drilling und Paar'],
    ['Flush', 'schellenA schellenB schellen8 schellen6 schellen3', 5, 'Fünf Karten einer Farbe'],
    ['Straße', 'eichel8 herz7 laub6 schellen5 herz4', 5, 'Fünf in Folge, Ass auch als Eins'],
    ['Drilling', 'laub9 herz9 schellen9 eichelK herz2', 3, 'Drei gleiche Werte'],
    ['Zwei Paare', 'eichelB herzB laub5 schellen5 herzA', 4, 'Zweimal zwei gleiche Werte'],
    ['Paar', 'herz10 laub10 eichelA schellen7 laub3', 2, 'Zwei gleiche Werte'],
    ['Höchste Karte', 'eichelA herzD laub9 schellen6 herz3', 1, 'Wenn sonst nichts passt'],
  ].map(([name, cards, counts, text]) => ({ name, counts, text, cards: cards.split(' ').map((c) => { const [, suit, rank] = /^([a-z]+)(.+)$/.exec(c); return { suit, rank }; }) }));

  // --- Blinds: steigen alle sechs Runden, damit der Tisch ein Ende findet ---
  const LEVELS = [2, 4, 6, 10, 16, 24, 40, 60, 100, 150, 200];
  const LEVEL_HANDS = 6;

  class Poker {
    // stacks: Gold je Platz. unit: Maßstab der Blinds, 1 bei Gegnern mit 100 Gold.
    // big: wer in der Runde davor den großen Blind gezahlt hat, -1 wenn unbekannt.
    constructor({ stacks = Array(5).fill(POKER_START), button = -1, big = -1, hands = 0, unit = 1 } = {}, rng = Math.random) {
      this.rng = rng;
      this.unit = unit;
      this.hands = hands;
      this.players = stacks.map((stack) => ({ stack, bet: 0, total: 0, cards: [], folded: true, acted: false, actedAt: 0 }));
      this.button = button < 0 ? Math.floor(rng() * stacks.length) : button;
      this.big = big;
      this.board = [];
      this.phase = 'idle'; // idle | bet | deal | done
      this.turn = -1;
      this.result = null;
    }

    // Die laufende Runde zum Speichern. Ist sie schon abgerechnet, der Stand kurz davor, siehe Duel.pack.
    pack(phase = this.phase) {
      if (phase === 'done') return this.eve;
      const { button, hands, unit, turn, bigBlind, small, big, current, minRaise, raises } = this;
      return {
        phase, button, hands, unit, turn, bigBlind, small, big, current, minRaise, raises,
        deck: packCards(this.deck), board: packCards(this.board),
        players: this.players.map(({ cards, ...p }) => ({ ...p, cards: packCards(cards) })),
      };
    }

    // Setzt eine gespeicherte Runde fort. gold: So viel liegt am ganzen Tisch. Gibt null zurück, wenn etwas nicht stimmt.
    static revive(saved, gold, rng = Math.random) {
      try {
        const { phase, button, hands, unit, turn, bigBlind, small, big, current, minRaise, raises } = saved;
        const deck = readCards(saved.deck);
        const board = readCards(saved.board);
        const players = saved.players.map(({ stack, bet, total, folded, acted, actedAt, cards }) => ({ stack, bet, total, folded: !!folded, acted: !!acted, actedAt, cards: readCards(cards) }));
        need(players.length === 5 && [button, small, big].every((s) => whole(s, 0, 4) && players[s].cards.length));
        need(whole(hands, 1) && whole(unit, 1) && whole(bigBlind, 2) && whole(current) && whole(minRaise, 1) && whole(raises));
        need(players.every((p) => [p.stack, p.bet, p.total, p.actedAt].every((n) => whole(n)) && p.bet <= p.total && (p.cards.length === 2 || (p.folded && !p.cards.length && !p.total))));
        need(players.reduce((sum, p) => sum + p.stack + p.total, 0) === gold);
        need([0, 3, 4, 5].includes(board.length) && allDifferent([...deck, ...board, ...players.flatMap((p) => p.cards)]) && deck.length >= 5 - board.length);
        const live = players.filter((p) => !p.folded).length;
        need(phase === 'bet' ? whole(turn, 0, 4) && !players[turn].folded && players[turn].stack && live > 1
          : phase === 'deal' ? board.length < 5 && live > 1 : phase === 'showdown' && live && (live === 1 || board.length === 5));
        const table = new Poker({ stacks: players.map((p) => p.stack), button, hands, unit }, rng);
        Object.assign(table, { players, deck, board, phase, turn, bigBlind, small, big, current, minRaise, raises });
        if (phase === 'showdown') table.finish();
        return table;
      } catch { return null; }
    }

    // Neue Besetzung zwischen zwei Runden: Wer dazukommt, bringt sein Startgold mit, wer geht, nimmt seines mit.
    sit(seats, joined) {
      this.players.forEach((p, s) => {
        if (!seats.includes(s)) Object.assign(p, { stack: 0, bet: 0, total: 0, cards: [], folded: true });
        else if (joined.includes(s)) Object.assign(p, { stack: POKER_START, cards: [] });
      });
    }

    get blind() { return LEVELS[Math.min(LEVELS.length - 1, Math.floor(this.hands / LEVEL_HANDS))] * this.unit; }

    get pot() { return this.players.reduce((sum, p) => sum + p.total, 0); }

    // Nächster Platz nach from, auf den ok zutrifft, sonst -1
    after(from, ok) {
      const n = this.players.length;
      for (let i = 1; i <= n; i++) if (ok(this.players[(from + i) % n], (from + i) % n)) return (from + i) % n;
      return -1;
    }

    pay(p, amount) {
      const paid = Math.min(amount, p.stack);
      p.stack -= paid;
      p.bet += paid;
      p.total += paid;
    }

    start() {
      if (this.phase !== 'idle' && this.phase !== 'done') throw new Error('Die Runde läuft noch');
      const has = (p) => p.stack > 0;
      if (this.players.filter(has).length < 2) throw new Error('Niemand mehr da');
      // Zu zweit geht der große Blind an den Nächsten nach dem vorigen, der andere gibt. Sonst zahlte ihn jemand
      // zweimal hintereinander, wenn der Geber ausscheidet.
      const pair = this.players.filter(has).length === 2 && this.big >= 0;
      this.button = pair ? this.after(this.after(this.big, has), has) : this.after(this.button, has);
      this.bigBlind = this.blind;
      this.hands++;
      const deck = newDeck(this.rng);
      for (const p of this.players) Object.assign(p, { bet: 0, total: 0, cards: [], folded: !has(p), acted: false, actedAt: 0 });
      const seated = this.players.filter((p) => !p.folded).length;
      // Zu zweit zahlt der Geber den kleinen Blind.
      this.small = seated === 2 ? this.button : this.after(this.button, has);
      this.big = this.after(this.small, has);
      for (let r = 0; r < 2; r++) for (const p of this.players) if (!p.folded) p.cards.push(deck.pop());
      this.deck = deck;
      this.board = [];
      this.result = null;
      this.pay(this.players[this.small], this.bigBlind / 2);
      this.pay(this.players[this.big], this.bigBlind);
      this.current = this.bigBlind; // höchster Einsatz dieser Setzrunde
      this.minRaise = this.bigBlind;
      this.raises = 0;
      this.turn = this.big;
      this.advance();
    }

    // So viel kann der reichste Mitspieler in dieser Setzrunde höchstens halten. Mehr muss niemand ausgleichen,
    // wichtig etwa, wenn der große Blind nur noch einen Teil zahlen konnte.
    reach(p) { return Math.max(0, ...this.players.filter((o) => o !== p && !o.folded).map((o) => o.bet + o.stack)); }

    // Einsatz, den p ausgleichen muss
    due(p) { return Math.min(this.current, this.reach(p)); }

    // Wer muss noch handeln?
    mustAct(p) {
      if (p.folded || p.stack === 0) return false;
      if (p.bet < this.due(p)) return true;
      return !p.acted && this.players.some((o) => o !== p && !o.folded && o.stack > 0);
    }

    advance() {
      if (this.players.filter((p) => !p.folded).length === 1) { this.finish(); return; }
      this.turn = this.after(this.turn, (p) => this.mustAct(p));
      if (this.turn >= 0) this.phase = 'bet';
      else if (this.board.length < 5) this.phase = 'deal';
      else this.finish();
    }

    // Deckt Flop, Turn oder River auf und gibt die neuen Karten zurück.
    deal() {
      if (this.phase !== 'deal') throw new Error('Es wird noch gesetzt');
      const cards = Array.from({ length: this.board.length ? 1 : 3 }, () => this.deck.pop());
      this.board.push(...cards);
      for (const p of this.players) Object.assign(p, { bet: 0, acted: false, actedAt: 0 });
      this.current = 0;
      this.minRaise = this.bigBlind;
      this.raises = 0;
      this.turn = this.button;
      this.advance();
      return cards;
    }

    // Was der Platz am Zug tun darf. min und max sind Einsätze dieser Setzrunde ("erhöhen auf").
    get options() {
      const p = this.players[this.turn];
      const toCall = Math.max(0, Math.min(p.stack, this.due(p) - p.bet));
      const max = p.bet + p.stack;
      // Wer schon dran war, darf erst wieder erhöhen, wenn inzwischen mindestens eine volle Erhöhung dazukam.
      const open = !p.acted || this.current - p.actedAt >= this.minRaise;
      return { toCall, max, min: Math.min(max, this.current + this.minRaise), canRaise: open && max > this.current && this.reach(p) > this.current };
    }

    // move: 'fold' | 'call' (auch Schieben) | 'raise' mit to
    act(move, to = 0) {
      if (this.phase !== 'bet') throw new Error('Niemand ist am Zug');
      const p = this.players[this.turn];
      const { toCall, min, max, canRaise } = this.options;
      if (move === 'fold') p.folded = true;
      else if (move === 'call') this.pay(p, toCall);
      else if (move === 'raise') {
        if (!canRaise || !Number.isInteger(to) || to < min || to > max) throw new Error('Erhöhung nicht möglich');
        const by = to - this.current;
        this.pay(p, to - p.bet);
        this.minRaise = Math.max(this.minRaise, by); // Ein kleineres All-in ändert die Mindesterhöhung nicht
        this.current = to;
        this.raises++;
      } else throw new Error('Unbekannter Zug');
      p.acted = true;
      p.actedAt = this.current;
      this.advance();
    }

    // Abrechnung mit Nebentöpfen: Jeder gewinnt von jedem höchstens so viel, wie er selbst gesetzt hat.
    finish() {
      this.eve = this.pack('showdown');
      const { players } = this;
      const live = players.filter((p) => !p.folded);
      const spent = players.map((p) => p.total);
      const won = players.map(() => 0);
      // Was niemand mitgegangen ist, kommt zurück und zählt nicht als Gewinn.
      const [top, second] = [...spent].sort((a, b) => b - a);
      const lone = spent.indexOf(top);
      if (top > second) { players[lone].stack += top - second; players[lone].total = second; }
      const back = { seat: lone, amount: top - second };
      const pots = []; // Haupttopf zuerst, dann Nebentöpfe mit anderen Gewinnern
      const pot = this.pot;
      const shown = live.length > 1;
      const best = players.map((p) => (shown && !p.folded ? bestHand([...p.cards, ...this.board]) : null));
      let floor = 0;
      for (const level of [...new Set(live.map((p) => p.total))].sort((a, b) => a - b)) {
        const share = players.reduce((sum, p) => sum + Math.max(0, Math.min(p.total, level) - floor), 0);
        const able = players.map((_, i) => i).filter((i) => !players[i].folded && players[i].total >= level);
        const value = shown ? Math.max(...able.map((i) => best[i].value)) : 0;
        const winners = able.filter((i) => !shown || best[i].value === value);
        // Unteilbares Gold geht an den ersten Gewinner links vom Geber.
        const n = players.length;
        winners.sort((a, b) => ((a - this.button - 1 + n) % n) - ((b - this.button - 1 + n) % n));
        winners.forEach((i, k) => { won[i] += Math.floor(share / winners.length) + (k < share % winners.length ? 1 : 0); });
        const last = pots.at(-1);
        if (last && last.winners.join() === winners.join()) last.amount += share;
        else pots.push({ amount: share, winners });
        floor = level;
      }
      // Von Ausgestiegenen kann mehr im Topf liegen als vom letzten Verbliebenen.
      const rest = pot - won.reduce((a, b) => a + b, 0);
      if (rest) { won[pots.at(-1).winners[0]] += rest; pots.at(-1).amount += rest; }
      players.forEach((p, i) => { p.stack += won[i]; });
      this.result = { won, pot, pots, back, shown, best, net: players.map((p, i) => won[i] - p.total) };
      for (const p of players) p.total = 0;
      this.finalPot = pot;
      this.turn = -1;
      this.phase = 'done';
    }

    // Alles, was ein Platz wissen darf: eigene und offene Karten, Einsätze. Keine fremden Karten, kein Stapel.
    view(seat) {
      const p = this.players[seat];
      return {
        cards: [...p.cards],
        board: [...this.board],
        pot: this.pot,
        stack: p.stack,
        bet: p.bet,
        current: this.current,
        blind: this.bigBlind,
        raises: this.raises,
        opponents: this.players.filter((o) => o !== p && !o.folded).length,
        ...this.options,
      };
    }
  }

  // --- Gegner ---
  // loose: wie schwache Karten reichen · push: wie oft bei guten Karten erhöht wird · bluff: wie oft ohne gute Karten
  const TEMPERS = [
    { loose: 0.07, push: 0.35, bluff: 0.03 }, // geht gern mit
    { loose: -0.03, push: 0.5, bluff: 0.02 }, // wartet auf gute Karten
    { loose: 0.03, push: 0.85, bluff: 0.12 }, // greift an
    { loose: 0, push: 0.7, bluff: 0.07 }, // rechnet
  ];

  // Gewinnchance gegen zufällige fremde Karten, geschätzt durch Auslosen
  function equity({ cards, board, opponents }, rng, rounds = 260) {
    const mine = cards.map(code);
    const open = board.map(code);
    const known = new Set([...mine, ...open]);
    const pool = [];
    for (let c = 8; c < 60; c++) if (!known.has(c)) pool.push(c);
    const need = 5 - open.length;
    let sum = 0;
    for (let r = 0; r < rounds; r++) {
      for (let i = 0; i < need + opponents * 2; i++) {
        const j = i + Math.floor(rng() * (pool.length - i));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const table = [...open, ...pool.slice(0, need)];
      const me = score([...mine, ...table]);
      let ties = 1;
      for (let o = 0; o < opponents && ties; o++) {
        const other = score([pool[need + o * 2], pool[need + o * 2 + 1], ...table]);
        if (other > me) ties = 0;
        else if (other === me) ties++;
      }
      if (ties) sum += 1 / ties;
    }
    return sum / rounds;
  }

  // Entscheidet nur nach dem, was view() liefert.
  function decide(view, temper, rng = Math.random) {
    const { board, pot, stack, bet, current, blind, raises, opponents, toCall, min, max, canRaise } = view;
    const raise = (to) => {
      if (!canRaise) return { move: 'call' };
      let target = Math.max(min, Math.min(max, Math.round(to)));
      if (target - bet > stack * 0.6) target = max; // halbe Sachen lohnen nicht mehr
      return { move: 'raise', to: target };
    };
    const size = 0.5 + rng() * 0.4;
    if (!board.length) {
      const e = equity({ ...view, opponents: 1 }, rng);
      const pressure = toCall / (stack + bet);
      const need = 0.4 + Math.min(opponents, 4) * 0.028 - temper.loose + pressure * 0.2 + Math.min(raises, 3) * 0.025;
      const strong = need + 0.1 + raises * 0.05;
      const short = stack + bet < blind * 10; // Mit wenig Gold wird nicht mehr lange gewartet
      const to = short ? max : raises ? current * 2.6 : blind * (2.3 + size) + Math.max(0, pot - blind * 1.5);
      if (e > strong && rng() < temper.push) return raise(to);
      if (toCall === 0) return rng() < temper.bluff ? raise(to) : { move: 'call' };
      if (e > need) return { move: 'call' };
      return raises === 0 && rng() < temper.bluff ? raise(to) : { move: 'fold' };
    }
    const e = equity(view, rng);
    const fair = 1 / (opponents + 1);
    const value = fair + (1 - fair) * 0.42 + raises * 0.07;
    if (toCall === 0) {
      if (e > value && rng() < temper.push) return raise(pot * size);
      return rng() < temper.bluff * (2 / (opponents + 1)) ? raise(pot * size) : { move: 'call' };
    }
    const odds = toCall / (pot + toCall);
    const need = odds + 0.05 + Math.min(0.12, (toCall / pot) * 0.1) + (raises - 1) * 0.04 - temper.loose;
    if (e > value + 0.1 && rng() < temper.push) return raise(current + (pot + toCall) * size);
    if (e > need) return { move: 'call' };
    return raises < 2 && rng() < temper.bluff * 0.5 ? raise(current + (pot + toCall) * size) : { move: 'fold' };
  }

  Object.assign(BJ, { Poker, POKER_START, bestHand, decide, equity, TEMPERS, POKER_EXAMPLES: EXAMPLES });
}
