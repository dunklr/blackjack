// Lügen ohne Grafik: verteilen, verdeckt legen, ansagen, zweifeln. Dazu das Urteil der Gegner.
globalThis.BJ = globalThis.BJ || {};
{
  const SEATS = 5;
  const { SUITS, need, whole, allDifferent, packCards, readCards } = BJ;

  // Was sich an den Regeln ändern könnte, steht nur hier.
  const RULES = {
    order: ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K', 'A'],
    most: 4, // so viele Karten darf man auf einmal legen
    fatal: 'A', // Wer alle vier davon auf der Hand hat, verliert sofort. Ansagen darf man diesen Wert nicht.
  };
  const PER_RANK = SUITS.length;
  const ofRank = (cards, rank) => cards.filter((c) => c.rank === rank);
  const doomed = (hand, rules = RULES) => ofRank(hand, rules.fatal).length === PER_RANK;

  // Eine Runde. first: Wer anfängt. Fremde Karten bleiben hier drin: Gegner bekommen nur view().
  class Luegen {
    constructor(first = 0, rng = Math.random, rules = RULES, seats = [0, 1, 2, 3, 4]) { // seats: besetzte Plätze
      Object.assign(this, { first, seats: [...seats], rng, rules, phase: 'idle' }); // idle, play, done
      this.reset();
    }
    reset() {
      Object.assign(this, {
        hands: Array.from({ length: SEATS }, () => []),
        pile: [], // je Zug { seat, cards, sure }. sure: So viele davon hatte er sicher, weil sie vorher offen lagen.
        rank: null, // angesagter Wert, null: Der Nächste eröffnet
        gone: [], // offen abgelegte Werte
        shown: Array.from({ length: SEATS }, () => []), // Karten, die jemand sicher auf der Hand hat, weil alle sie gesehen haben
        turn: -1, winner: null, loser: null, // Am Ende steht genau eins von beiden fest: Jemand ist leer oder hat vier Asse.
      });
    }

    get deck() { return this.rules.order.flatMap((rank) => SUITS.map((suit) => ({ suit, rank }))); }
    sorted(cards) {
      const { order } = this.rules;
      return [...cards].sort((a, b) => order.indexOf(a.rank) - order.indexOf(b.rank) || SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit));
    }
    start() {
      if (this.phase === 'play') throw new Error('Runde läuft');
      do { // Vier Asse gleich beim Austeilen zählen nicht, dann wird neu gegeben.
        this.reset();
        const deck = this.deck;
        for (let i = deck.length - 1; i > 0; i--) {
          const j = Math.floor(this.rng() * (i + 1));
          [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        for (let s = this.first; deck.length; s = this.after(s)) this.hands[s].push(deck.shift());
      } while (this.hands.some((h) => doomed(h, this.rules)));
      this.hands = this.hands.map((h) => this.sorted(h));
      this.turn = this.first;
      this.phase = 'play';
    }

    after(seat) { return this.seats[(this.seats.indexOf(seat) + 1) % this.seats.length]; }
    get top() { return this.pile.at(-1) || null; }
    // Hat der Letzte alles gelegt? Dann gibt es nur noch glauben oder zweifeln.
    get last() { return !!this.top && !this.hands[this.top.seat].length; }
    // Werte, die man ansagen kann. Asse nur, wenn sonst nichts mehr im Spiel ist.
    get free() {
      const { order, fatal } = this.rules;
      const left = order.filter((r) => !this.gone.includes(r));
      return left.length > 1 ? left.filter((r) => r !== fatal) : left;
    }
    get quads() { return this.phase === 'play' && !this.last ? this.rules.order.filter((r) => ofRank(this.hands[this.turn], r).length === PER_RANK) : []; }
    honest(cards, rank = this.rank) { return cards.every((c) => c.rank === rank); }
    fits(cards, rank = this.rank) {
      return this.phase === 'play' && !this.last && whole(cards.length, 1, this.rules.most) && new Set(cards).size === cards.length
        && cards.every((c) => this.hands[this.turn].includes(c)) && (this.rank ? rank === this.rank : this.free.includes(rank));
    }

    // Verdeckt legen. rank sagt nur an, wer eröffnet.
    play(cards, rank = this.rank) {
      if (!this.fits(cards, rank)) throw new Error('Zug nicht erlaubt');
      const seat = this.turn;
      this.rank = rank;
      this.hands[seat] = this.hands[seat].filter((c) => !cards.includes(c));
      this.pile.push({ seat, cards: [...cards], sure: ofRank(this.shown[seat], rank).length });
      this.shown[seat] = []; // Ab jetzt weiß niemand mehr, welche er davon noch hat.
      this.turn = this.after(seat);
    }
    // Vier Gleiche offen ablegen, danach ist man weiter dran.
    shed(rank) {
      if (!this.quads.includes(rank)) throw new Error('Ablegen nicht erlaubt');
      const seat = this.turn;
      const cards = ofRank(this.hands[seat], rank);
      this.hands[seat] = this.hands[seat].filter((c) => c.rank !== rank);
      this.shown[seat] = this.shown[seat].filter((c) => c.rank !== rank);
      this.gone.push(rank);
      if (!this.hands[seat].length) this.win(seat);
      return cards;
    }
    // „Lüge!“: deckt den letzten Zug auf. Wer unrecht hatte, nimmt den Stapel, der andere fängt neu an.
    doubt() {
      if (this.phase !== 'play' || !this.top) throw new Error('Nichts anzuzweifeln');
      const by = this.turn;
      const { seat, cards } = this.top;
      const { rank } = this;
      const lie = !this.honest(cards);
      const taker = lie ? seat : by;
      const count = this.pile.reduce((n, p) => n + p.cards.length, 0);
      this.hands[taker] = this.sorted([...this.hands[taker], ...this.pile.flatMap((p) => p.cards)]);
      this.shown[taker] = [...this.shown[taker], ...cards];
      Object.assign(this, { pile: [], rank: null, turn: lie ? by : seat });
      if (!this.hands[seat].length) this.win(seat);
      else if (doomed(this.hands[taker], this.rules)) Object.assign(this, { phase: 'done', loser: taker, turn: -1 });
      return { lie, seat, by, taker, cards: [...cards], count, rank };
    }
    // Dem Letzten seine letzten Karten glauben
    accept() {
      if (this.phase !== 'play' || !this.last) throw new Error('Jetzt nicht');
      this.win(this.top.seat);
    }
    win(seat) { Object.assign(this, { phase: 'done', winner: seat, turn: -1 }); }

    // Was ein Platz wissen kann: eigene Karten (auch die, die er selbst gelegt hat), Ansagen, Offenes und wie viele Karten die anderen halten.
    view(seat) {
      const { rules, hands, pile, rank, gone, shown, last, free } = this;
      return {
        rules, seat, rank, last, free, gone: [...gone], hand: [...hands[seat]],
        quads: seat === this.turn ? this.quads : [],
        moves: pile.map((p) => ({ seat: p.seat, count: p.cards.length, sure: p.sure })),
        laid: pile.filter((p) => p.seat === seat).flatMap((p) => p.cards),
        others: [1, 2, 3, 4].map((n) => (seat + n) % SEATS).filter((s) => this.seats.includes(s)).map((s) => ({ seat: s, count: hands[s].length, shown: [...shown[s]] })),
      };
    }

    // --- Speichern ---
    pack() {
      const { first, phase, turn, rank, gone, hands, shown, pile } = this;
      return { first, phase, turn, rank, gone: [...gone], hands: hands.map(packCards), shown: shown.map(packCards), pile: pile.map(({ seat, cards, sure }) => ({ seat, cards: packCards(cards), sure })) };
    }
    // Setzt eine gespeicherte Runde fort. Gibt zurück, ob das ging.
    revive(saved) {
      try {
        const { order, most } = this.rules;
        const { first, turn, rank } = saved;
        const gone = [...saved.gone];
        need(saved.phase === 'play' && this.seats.includes(first) && this.seats.includes(turn));
        need(new Set(gone).size === gone.length && gone.every((r) => order.includes(r)));
        const hands = saved.hands.map((h) => this.sorted(readCards(h)));
        const pile = saved.pile.map(({ seat, cards, sure }) => { need(this.seats.includes(seat) && whole(sure, 0, PER_RANK) && whole(cards.length, 1, most)); return { seat, cards: readCards(cards), sure }; });
        const all = [...hands.flat(), ...pile.flatMap((p) => p.cards)];
        need(hands.length === SEATS && !hands.some((h) => doomed(h, this.rules)) && allDifferent(all) && all.length === (order.length - gone.length) * PER_RANK && all.every((c) => order.includes(c.rank) && !gone.includes(c.rank)));
        need(pile.length ? order.includes(rank) && this.after(pile.at(-1).seat) === turn : rank === null);
        need(hands.every((h, s) => !this.seats.includes(s) ? !h.length : h.length || (pile.length && s === pile.at(-1).seat)));
        // Bekannte Karten sind dieselben Objekte wie auf der Hand.
        need(saved.shown.length === SEATS);
        const shown = saved.shown.map((list, s) => readCards(list).map((x) => { const c = hands[s].find((y) => y.suit === x.suit && y.rank === x.rank); need(c); return c; }));
        Object.assign(this, { first, phase: 'play', turn, rank, gone, hands, shown, pile, winner: null, loser: null });
        return true;
      } catch { return false; }
    }
  }

  // --- Urteil der Gegner ---
  // Chance, dass unter h zufälligen von pool Karten mindestens k der n gesuchten sind
  function atLeast(pool, n, h, k) {
    if (k <= 0) return 1;
    if (k > n || k > h) return 0;
    if (h >= pool) return 1;
    let sum = 0;
    for (let i = k; i <= Math.min(n, h); i++) {
      if (h - i > pool - n) continue;
      let p = 1;
      for (let j = 0; j < i; j++) p *= ((n - j) / (j + 1)) * (h - j); // C(n,i) · h!/(h-i)!
      for (let j = 0; j < i; j++) p /= pool - j;
      for (let j = 0; j < n - i; j++) p *= (pool - h - j) / (pool - i - j);
      sum += p;
    }
    return Math.min(1, sum);
  }

  // doubt: wie gern er zweifelt. bluff: wie gern er lügt, obwohl er nicht muss. noise: wie ungenau er schätzt.
  // memory: wie oft er an aufgedeckte und schon angesagte Karten denkt. naive: wie oft er sogar die letzte Karte glaubt.
  const TEMPERS = [
    { doubt: -0.14, bluff: 0.16, noise: 0.16, memory: 0.25, naive: 0.3 },
    { doubt: 0, bluff: 0.04, noise: 0.1, memory: 0.6, naive: 0.12 },
    { doubt: 0.16, bluff: 0.3, noise: 0.14, memory: 0.5, naive: 0.03 },
    { doubt: 0.12, bluff: 0.2, noise: 0.02, memory: 1, naive: 0 },
  ];

  // Wie wahrscheinlich ist die letzte Ansage gelogen? 1 nur, wenn sie nicht stimmen kann.
  function suspicion(view, recall) {
    const { hand, laid, rank, moves, others, gone, rules } = view;
    const { seat, count, sure } = moves.at(-1);
    const him = others.find((o) => o.seat === seat);
    const rest = recall ? others.filter((o) => o !== him).flatMap((o) => o.shown) : [];
    const known = [...hand, ...laid, ...rest];
    const left = gone.includes(rank) ? 0 : PER_RANK - ofRank(known, rank).length;
    if (count > left) return 1;
    if (recall && sure >= count) return 0.04;
    // Was andere vorher angesagt haben, liegt vermutlich zum Teil wirklich im Stapel.
    const claimed = recall ? moves.slice(0, -1).filter((m) => m.seat !== view.seat).reduce((n, m) => n + m.count, 0) : 0;
    const likely = Math.max(count - 1, left - Math.round(claimed * 0.6));
    const pool = (rules.order.length - gone.length) * PER_RANK - known.length;
    const has = atLeast(pool, likely, him.count + count, count);
    // Wer eröffnet, sucht sich meist einen Wert aus, den er hat.
    const honest = moves.length === 1 ? [0, 0.88, 0.8, 0.55, 0.1][count] : 0.92 * has;
    return Math.min(0.97, 1 - honest);
  }

  // Zug eines Gegners: { kind: 'shed', rank }, { kind: 'doubt' }, { kind: 'accept' } oder { kind: 'play', cards, rank }
  function decideLuegen(view, temper, rng = Math.random) {
    const { hand, rank, moves, quads, last, free, others, rules } = view;
    if (quads.length) return { kind: 'shed', rank: quads[0] };
    const own = rank ? ofRank(hand, rank) : [];
    const edge = ofRank(hand, rules.fatal).length;
    const fear = [0, 0, 0.3, 0.6][edge]; // Ab zwei Assen wird es gefährlich: Er mogelt sie öfter unter.
    if (rank) {
      const lie = suspicion(view, rng() < temper.memory);
      if (lie === 1) return { kind: 'doubt' };
      if (last) return { kind: rng() < temper.naive ? 'accept' : 'doubt' }; // Glauben hieße verlieren.
      const him = others.find((o) => o.seat === moves.at(-1).seat);
      const risk = moves.reduce((n, m) => n + m.count, 0); // so viel kostet ein Irrtum
      const line = 0.6 - temper.doubt + Math.min(0.14, risk * 0.01) - (own.length ? 0 : 0.14) - (him.count <= 2 ? 0.12 : 0) + (edge === PER_RANK - 1 ? 0.1 : 0) + (rng() - 0.5) * 2 * temper.noise;
      if (lie > line) return { kind: 'doubt' };
    }
    const groups = new Map(rules.order.map((r) => [r, ofRank(hand, r)]));
    // Zum Loswerden zuerst gefährliche Asse, dann Werte, von denen er wenige hat
    const junk = (not) => hand.filter((c) => c.rank !== not).map((c) => ({ c, worth: c.rank === rules.fatal && edge > 1 ? 0 : groups.get(c.rank).length + rng() * 0.9 })).sort((a, b) => a.worth - b.worth).map((x) => x.c);
    const { most } = rules;
    if (rank) {
      if (!own.length) return { kind: 'play', cards: junk(rank).slice(0, rng() < temper.bluff && hand.length > 3 ? 2 : 1), rank };
      const extra = own.length < 3 && rng() < Math.max(temper.bluff * 0.6, fear) ? junk(rank).slice(0, 1) : [];
      return { kind: 'play', cards: [...own, ...extra].slice(0, most), rank };
    }
    // Eröffnen: am liebsten mit dem Wert, von dem er am meisten hat
    const best = free.map((r) => ({ r, worth: groups.get(r).length + rng() * 0.8 })).sort((a, b) => b.worth - a.worth)[0].r;
    const real = groups.get(best);
    const other = junk(best);
    if (other.length && (!real.length || rng() < temper.bluff * 0.5)) return { kind: 'play', cards: other.slice(0, 1 + Math.floor(rng() * 2)), rank: best };
    const extra = real.length < 3 && rng() < Math.max(temper.bluff, fear) ? other.slice(0, 1) : [];
    return { kind: 'play', cards: [...real, ...extra].slice(0, most), rank: best };
  }

  // „Ein König“, „Zwei Könige“
  const COUNTS = ['', '', 'Zwei', 'Drei', 'Vier'];
  const NAMES = { 2: ['Zwei', 'Zweien'], 3: ['Drei', 'Dreien'], 4: ['Vier', 'Vieren'], 5: ['Fünf', 'Fünfen'], 6: ['Sechs', 'Sechsen'], 7: ['Sieben', 'Siebenen'], 8: ['Acht', 'Achten'], 9: ['Neun', 'Neunen'], 10: ['Zehn', 'Zehnen'], B: ['Bube', 'Buben'], D: ['Dame', 'Damen'], K: ['König', 'Könige'], A: ['Ass', 'Asse'] };
  const claimWords = (rank, n) => (n === 1 ? `${['B', 'K', 'A'].includes(rank) ? 'Ein' : 'Eine'} ${NAMES[rank][0]}` : `${COUNTS[n]} ${NAMES[rank][1]}`);

  Object.assign(BJ, { Luegen, LUEGEN_RULES: RULES, LUEGEN_TEMPERS: TEMPERS, LUEGEN_NAMES: NAMES, decideLuegen, claimWords });
}
