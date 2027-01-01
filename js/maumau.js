// Mau Mau ohne Grafik: verteilen, legen, ziehen, Mau sagen, wer wann fertig ist. Dazu das Urteil der Gegner.
globalThis.BJ = globalThis.BJ || {};
{
  const SEATS = 5;
  const { SUITS, need, whole, allDifferent, packCards, readCards } = BJ;

  // Max' Hausregeln. Was sich ändern könnte, steht nur hier.
  const RULES = {
    order: ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K', 'A'], // 52 Karten: Mit 32 wäre der Stapel bei fünf Spielern ständig leer.
    suits: ['schellen', 'herz', 'laub', 'eichel'],
    each: 5, // Karten beim Austeilen
    two: '7', // Der Nächste zieht zwei, außer er legt selbst eine drauf. Dann zieht der Übernächste vier und so weiter.
    skip: '8', // Der Nächste setzt aus.
    wild: 'B', // Passt immer, außer auf offene Siebenen. Farbwunsch oder Richtungswechsel.
  };

  const sorted = (rules, cards) => [...cards].sort((a, b) => rules.suits.indexOf(a.suit) - rules.suits.indexOf(b.suit) || rules.order.indexOf(a.rank) - rules.order.indexOf(b.rank));
  // on: { top, wish, due }, das, worauf gelegt wird
  function fits(rules, card, { top, wish, due }) {
    if (due) return card.rank === rules.two;
    return card.rank === rules.wild || card.suit === (wish || top.suit) || (!wish && card.rank === top.rank);
  }

  // Eine Runde. Wer keine Karten mehr hat, ist fertig, die anderen spielen weiter, bis nur noch einer welche hat. Der verliert. starter: Wer anfängt, sonst lost der Zufall.
  // Fremde Karten bleiben hier drin: Gegner bekommen nur view().
  class Mau {
    constructor(starter = -1, rng = Math.random, rules = RULES, seats = [0, 1, 2, 3, 4]) { // seats: besetzte Plätze
      Object.assign(this, { starter, seats: [...seats], rng, rules, phase: 'idle' }); // idle, play, done
      this.reset();
    }
    reset() {
      Object.assign(this, {
        hands: Array.from({ length: SEATS }, () => []), stock: [], pile: [], // pile: die oberste Karte liegt hinten
        turn: -1, dir: 1, wish: null, due: 0, drew: false, // due: so viele muss der Nächste ziehen. drew: Wer dran ist, hat schon gezogen.
        owed: -1, // hat die vorletzte Karte gelegt, ohne Mau zu sagen
        out: [], // wer fertig ist, in dieser Reihenfolge
        result: null,
      });
    }

    get deck() { return this.rules.order.flatMap((rank) => SUITS.map((suit) => ({ suit, rank }))); }
    get top() { return this.pile.at(-1); }
    get suit() { return this.wish || this.top.suit; }
    // Wer noch Karten hat
    get left() { return this.hands.filter((h) => h.length).length; }
    // Der n-te nach seat, der noch mitspielt. Zu zweit ist der Übernächste man selbst.
    after(seat, n = 1, dir = this.dir) {
      let at = seat;
      for (let i = n; i > 0;) { at = (at + dir + SEATS) % SEATS; if (this.hands[at].length) i--; }
      return at;
    }
    shuffle(list) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    }

    start() {
      if (this.phase === 'play') throw new Error('Runde läuft');
      if (this.phase === 'done') this.starter = this.result.last;
      this.reset();
      this.stock = this.shuffle(this.deck);
      const { each } = this.rules;
      for (const s of this.seats) this.hands[s] = sorted(this.rules, this.stock.splice(-each));
      this.pile = [this.stock.pop()]; // Die erste offene Karte gibt nur Farbe und Wert vor, sonst nichts.
      this.turn = this.starter < 0 ? this.seats[Math.floor(this.rng() * this.seats.length)] : this.seats.includes(this.starter) ? this.starter : this.after(this.starter);
      this.phase = 'play';
    }

    fits(card) { return fits(this.rules, card, this); }
    get options() { return this.phase === 'play' ? this.hands[this.turn].filter((c) => this.fits(c)) : []; }
    // Muss man beim Legen dieser Karte etwas wählen? Nur bei der allerletzten der Runde ist es egal.
    asks(card) { return card.rank === this.rules.wild && (this.hands[this.turn].length > 1 || this.left > 2); }
    // Ist dieser Zug erlaubt? how: beim Buben { wish: Farbe } oder { turn: true }
    allows(card, how = {}) {
      if (this.phase !== 'play' || this.owed >= 0 || !this.hands[this.turn].includes(card) || !this.fits(card)) return false;
      if (!this.asks(card)) return true;
      return how.turn === true ? !how.wish : this.rules.suits.includes(how.wish);
    }

    // Legen. mau: Hat er es schon gesagt? Gibt zurück, wer aussetzen muss, sonst -1.
    play(card, how = {}, mau = false) {
      if (!this.allows(card, how)) throw new Error('Zug nicht erlaubt');
      const { rules, turn: seat } = this;
      const asked = this.asks(card);
      this.hands[seat] = this.hands[seat].filter((c) => c !== card);
      this.pile.push(card);
      Object.assign(this, { wish: null, drew: false });
      if (card.rank === rules.two) this.due += 2;
      if (asked && how.turn) this.dir = -this.dir; // Dann zählt die Farbe des Buben.
      else if (asked) this.wish = how.wish;
      const { length } = this.hands[seat];
      if (!length) {
        this.out.push(seat);
        if (this.left === 1) { this.finish(); return -1; }
      }
      if (length === 1 && !mau) this.owed = seat;
      const skipped = card.rank === rules.skip ? this.after(seat) : -1;
      this.turn = this.after(seat, skipped < 0 ? 1 : 2);
      return skipped;
    }
    // Ziehen: eine, oder alle aus den Siebenen. Was danach passt, darf man noch legen.
    // Der Zug endet erst mit pass(), auch wenn nichts passt: Sonst wüssten die anderen, dass man nicht legen kann.
    draw() {
      if (this.phase !== 'play' || this.owed >= 0 || this.drew) throw new Error('Ziehen nicht möglich');
      const { turn: seat, due } = this;
      const got = this.take(seat, due || 1);
      Object.assign(this, { due: 0, drew: true });
      return { ...got, forced: due > 0 };
    }
    // Gezogen, aber nichts gelegt
    pass() {
      if (this.phase !== 'play' || this.owed >= 0 || !this.drew) throw new Error('Erst ziehen');
      this.advance();
    }
    advance() { this.drew = false; this.turn = this.after(this.turn); }
    // Ist der Stapel leer, werden die abgelegten Karten bis auf die oberste neu gemischt.
    take(seat, n) {
      const cards = [];
      let mixed = false;
      while (cards.length < n) {
        if (!this.stock.length) {
          if (this.pile.length < 2) break;
          this.stock = this.shuffle(this.pile.splice(0, this.pile.length - 1));
          mixed = true;
        }
        cards.push(this.stock.pop());
      }
      this.hands[seat] = sorted(this.rules, [...this.hands[seat], ...cards]);
      return { n: cards.length, mixed };
    }
    // Mau gerade noch gesagt
    say() {
      if (this.owed < 0) throw new Error('Kein Mau offen');
      this.owed = -1;
    }
    // Mau vergessen: eine Karte ziehen
    forget() {
      if (this.owed < 0) throw new Error('Kein Mau offen');
      const got = this.take(this.owed, 1);
      this.owed = -1;
      return got;
    }
    finish() {
      this.result = { winner: this.out[0], last: this.hands.findIndex((h) => h.length) };
      Object.assign(this, { phase: 'done', turn: -1, due: 0 });
    }

    // Was ein Platz sehen kann: eigene Karten, den offenen Stapel und wie viele Karten die anderen halten.
    view(seat) {
      const { rules, hands, top, wish, due, drew } = this;
      return { rules, hand: [...hands[seat]], top, wish, due, drew, next: hands[this.after(seat)].length, before: hands[this.after(seat, 1, -this.dir)].length };
    }

    // --- Speichern ---
    pack() {
      const { phase, turn, dir, wish, due, drew, owed, out, hands, stock, pile } = this;
      return { phase, turn, dir, wish, due, drew, owed, out: [...out], hands: hands.map(packCards), stock: packCards(stock), pile: packCards(pile) };
    }
    // Setzt eine gespeicherte Runde fort. Gibt zurück, ob das ging.
    revive(saved) {
      try {
        const { rules } = this;
        const { phase, turn, dir, wish, due, drew, owed, out = [] } = saved; // Ältere Spielstände kennen out nicht, da hatten noch alle Karten.
        const hands = saved.hands.map((h) => sorted(rules, readCards(h)));
        const [stock, pile] = [saved.stock, saved.pile].map(readCards);
        const all = [...hands.flat(), ...stock, ...pile];
        need(phase === 'play' && hands.length === SEATS && pile.length > 0);
        const empty = hands.flatMap((h, s) => (h.length || !this.seats.includes(s) ? [] : [s]));
        need(hands.every((h, s) => !h.length || this.seats.includes(s)));
        need(Array.isArray(out) && empty.length <= this.seats.length - 2 && String([...out].sort()) === String(empty));
        need(all.length === this.deck.length && allDifferent(all) && all.every((c) => rules.order.includes(c.rank)));
        need(whole(turn, 0, SEATS - 1) && hands[turn].length && (dir === 1 || dir === -1) && typeof drew === 'boolean' && whole(owed, -1, SEATS - 1));
        need(wish === null || (rules.suits.includes(wish) && pile.at(-1).rank === rules.wild));
        need(whole(due, 0, SUITS.length * 2) && due % 2 === 0 && (!due || (pile.at(-1).rank === rules.two && !drew)));
        need(owed < 0 || (hands[owed].length === 1 && (owed !== turn || (empty.length === this.seats.length - 2 && pile.at(-1).rank === rules.skip)) && !drew));
        Object.assign(this, { phase, turn, dir, wish, due, drew, owed, out: [...out], hands, stock, pile, result: null });
        return true;
      } catch { return false; }
    }
  }

  // --- Urteil der Gegner ---
  // forget: wie oft er Mau vergisst. slip: wie oft er irgendeine passende Karte nimmt. mean: wie gern er dem Nächsten eins auswischt.
  const MAU_TEMPERS = [{ forget: 0.14, slip: 0.12, mean: 0.5 }, { forget: 0.07, slip: 0.05, mean: 0.3 }, { forget: 0.1, slip: 0.06, mean: 1.1 }, { forget: 0.03, slip: 0, mean: 0.8 }];

  // Zug eines Gegners: { card, how } oder null fürs Ziehen und Passen
  function decideMau(view, temper, rng = Math.random) {
    const { rules, hand, next, before } = view;
    const options = hand.filter((c) => fits(rules, c, view));
    if (!options.length) return null;
    const left = (card) => hand.filter((c) => c !== card);
    const many = (cards, suit) => cards.filter((c) => c.suit === suit && c.rank !== rules.wild).length;
    const danger = next <= 1 ? 2 : next <= 3 ? 1 : 0.3; // Gleich ist der Nächste fertig.
    const rate = (card) => {
      const rest = left(card);
      let worth = 0;
      if (card.rank === rules.wild) worth -= hand.length > 2 ? 1.5 : 0; // Den Buben hebt man sich auf.
      else worth += 0.35 * many(rest, card.suit) + 0.25 * rest.filter((c) => c.rank === card.rank).length;
      if (card.rank === rules.two || card.rank === rules.skip) worth += temper.mean * danger - 0.2;
      return worth;
    };
    const card = rng() < temper.slip ? options[Math.floor(rng() * options.length)] : options.map((c) => [c, rate(c)]).sort((a, b) => b[1] - a[1])[0][0];
    if (card.rank !== rules.wild) return { card, how: {} };
    const rest = left(card);
    const best = rules.suits.map((suit) => [suit, many(rest, suit) + rng() * 0.5]).sort((a, b) => b[1] - a[1])[0][0];
    // Richtung wechseln lohnt sich, wenn der Nächste fast fertig ist, der davor nicht, und die Farbe des Buben einem selbst nicht schadet.
    const turn = next < before && next <= 2 && many(rest, card.suit) >= Math.min(1, many(rest, best));
    return { card, how: turn ? { turn: true } : { wish: best } };
  }

  Object.assign(BJ, { Mau, MAU_RULES: RULES, MAU_TEMPERS, decideMau, mauFits: fits });
}
