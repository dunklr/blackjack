// Knack (Schwimmen, 31) ohne Grafik: verteilen, tauschen, zumachen, Leben. Dazu das Urteil der Gegner.
globalThis.BJ = globalThis.BJ || {};
{
  const SEATS = 5;
  const HAND = 3;
  const { SUITS, need, whole, allDifferent, packCards, readCards } = BJ;

  // Max' Regeln. Was sich ändern könnte, steht nur hier.
  const RULES = {
    values: { 7: 7, 8: 8, 9: 9, 10: 10, B: 10, D: 10, K: 10, A: 11 },
    lives: 3, // danach schwimmt man: Mit 0 Leben spielt man weiter, bis man noch einmal verliert
    back: { times: 1, lives: 1 }, // Mit Freunden: So oft darf ein Mensch je Partie wieder einsteigen, und mit so vielen Leben. Schwimmen kommt danach wieder dazu.
    same: 30.5, // drei Gleiche
    knack: 31,
    fire: 'A', // drei davon schlagen alles
    firstClose: false, // Darf man schon in seinem ersten Zug zumachen? Alle drei tauschen geht immer.
    allCloses: true, // Wer alle drei tauscht, macht damit zu, und die Karten liegen offen
    fireHitsAll: true, // Bei Feuer verlieren alle anderen, sonst nur der Schlechteste
  };
  const FIRE = 32; // Wert von Feuer beim Vergleichen, angezeigt wird das Wort

  // Was eine Hand zählt: die beste Farbe, oder drei Gleiche
  function score(rules, cards) {
    if (cards.every((c) => c.rank === cards[0].rank)) return cards[0].rank === rules.fire ? FIRE : rules.same;
    const sums = {};
    for (const c of cards) sums[c.suit] = (sums[c.suit] || 0) + rules.values[c.rank];
    return Math.max(...Object.values(sums));
  }
  const ALL = [0, 1, 2, 3, 4];
  const exchanged = (hand, own, card) => hand.map((c, i) => (i === own ? card : c));
  const after = (from, ok) => Array.from({ length: SEATS }, (_, n) => (from + 1 + n) % SEATS).find(ok);

  // Eine Runde. lives: Leben je Platz, -1 heißt ausgeschieden. dealer: wer zuletzt gegeben hat, -1 vor der ersten Runde.
  // fallen: wer ausgeschieden ist, in dieser Reihenfolge, zugleich Ausgeschiedene in einer Gruppe. returns: wie oft jeder wieder eingestiegen ist.
  // Fremde Karten bleiben hier drin: Gegner bekommen nur view().
  class Knack {
    // seats: besetzte Plätze, die anderen stehen in lives auch auf -1
    constructor({ lives = null, dealer = -1, fallen = [], returns = [], seats = ALL } = {}, rng = Math.random, rules = RULES) {
      Object.assign(this, { rng, rules, seats: [...seats], lives: lives ? [...lives] : ALL.map((s) => (seats.includes(s) ? rules.lives : -1)), dealer, phase: 'idle' }); // idle, choose, play, done
      this.returns = this.lives.map((_, s) => (whole(returns?.[s]) ? returns[s] : 0));
      const gone = seats.filter((s) => this.lives[s] < 0);
      const fits = Array.isArray(fallen) && fallen.every(Array.isArray) && String(fallen.flat().sort()) === String(gone);
      this.fallen = fits ? fallen.map((g) => [...g]) : [gone]; // Spielstände der vorigen Fassung kennen die Reihenfolge nicht.
      this.reset();
    }
    reset() {
      Object.assign(this, {
        hands: Array.from({ length: SEATS }, () => []), middle: [], other: [], deck: [], gone: [], // other: der zweite Stapel des Gebers
        known: Array.from({ length: SEATS }, () => []), // was jeder offen aus der Mitte genommen hat und noch hält
        open: [], // wessen Karten offen liegen
        turn: -1, pushes: 0, turns: 0, closer: -1, result: null,
      });
    }
    get active() { return this.lives.flatMap((n, s) => (n >= 0 ? [s] : [])); }
    get winner() { return this.active.length === 1 ? this.active[0] : -1; }
    // Der wievielte Platz es geworden ist, 0 für alle, die noch spielen. Wer zugleich ausscheidet, teilt sich den besseren Platz.
    place(seat) {
      if (!this.seats.includes(seat)) return 0;
      if (this.lives[seat] >= 0) return seat === this.winner ? 1 : 0;
      const at = this.fallen.findIndex((g) => g.includes(seat));
      return this.seats.length + 1 - this.fallen.slice(0, at + 1).flat().length;
    }
    // Neue Besetzung zwischen zwei Runden. Wer mitten in der Partie dazukommt, bekommt so viele Leben, wie der Schlechteste noch hat, mindestens eines.
    sit(seats) {
      const fresh = seats.filter((s) => !this.seats.includes(s));
      const least = Math.max(1, Math.min(this.rules.lives, ...this.active.filter((s) => seats.includes(s)).map((s) => this.lives[s])));
      this.lives = this.lives.map((n, s) => (!seats.includes(s) ? -1 : fresh.includes(s) ? least : n));
      for (const s of fresh) this.returns[s] = 0;
      this.fallen = this.fallen.map((g) => g.filter((s) => seats.includes(s) && !fresh.includes(s))).filter((g) => g.length);
      this.seats = [...seats];
    }
    // Darf er nach seinem Ausscheiden noch einmal einsteigen? Nur bis zum nächsten Verteilen.
    canReturn(seat) { return this.seats.includes(seat) && this.lives[seat] < 0 && this.returns[seat] < this.rules.back.times && ['idle', 'done'].includes(this.phase); }
    comeback(seat) {
      if (!this.canReturn(seat)) throw new Error('Kein Wiedereinstieg');
      this.lives[seat] = this.rules.back.lives;
      this.returns[seat]++;
      this.fallen = this.fallen.map((g) => g.filter((s) => s !== seat));
    }
    next(seat) { return after(seat, (s) => this.lives[s] >= 0); }
    shuffle(cards) {
      const deck = [...cards];
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      return deck;
    }

    start() {
      if (this.phase !== 'idle' && this.phase !== 'done') throw new Error('Runde läuft');
      if (this.active.length < 2) throw new Error('Die Partie ist vorbei');
      this.reset();
      this.dealer = this.next(this.dealer < 0 ? Math.floor(this.rng() * SEATS) : this.dealer);
      this.deck = this.shuffle(Object.keys(this.rules.values).flatMap((rank) => SUITS.map((suit) => ({ suit, rank }))));
      for (const s of this.active) this.hands[s] = this.deck.splice(-HAND);
      this.other = this.deck.splice(-HAND);
      Object.assign(this, { phase: 'choose', turn: this.dealer });
    }

    // Was geht gerade? act: { kind, own, mid }, own und mid sind Plätze von 0 bis 2.
    can(act) {
      const { phase, closer } = this;
      if (!act) return false;
      const { kind, own, mid } = act;
      if (phase === 'choose') return kind === 'keep' || kind === 'other';
      if (phase !== 'play') return false;
      if (kind === 'swap') return whole(own, 0, HAND - 1) && whole(mid, 0, HAND - 1);
      const first = this.turns < this.active.length; // Es geht reihum, also ist jeder einmal dran gewesen, wenn so viele Züge gemacht sind.
      return kind === 'all' || kind === 'push' || (kind === 'close' && closer < 0 && (!first || this.rules.firstClose));
    }
    // Führt den Zug aus. Gibt zurück, ob danach drei neue Karten in der Mitte liegen.
    act(act) {
      if (!this.can(act)) throw new Error('Zug nicht erlaubt');
      const { turn: seat, hands } = this;
      const { kind, own, mid } = act;
      if (kind === 'keep' || kind === 'other') {
        if (kind === 'keep') this.middle = this.other;
        else { this.middle = hands[seat]; hands[seat] = this.other; }
        Object.assign(this, { other: [], phase: 'play' });
        // Wer schon beim Verteilen Knack oder Feuer hat, deckt sofort auf.
        const best = this.active.reduce((a, b) => (this.score(b) > this.score(a) ? b : a));
        if (this.score(best) >= this.rules.knack) this.finish(best);
        else this.turn = this.next(seat);
        return false;
      }
      if (kind === 'swap') {
        const [given, taken] = [hands[seat][own], this.middle[mid]];
        hands[seat] = exchanged(hands[seat], own, taken);
        this.middle = exchanged(this.middle, mid, given);
        this.known[seat] = hands[seat].filter((c) => c === taken || this.known[seat].includes(c));
      } else if (kind === 'all') {
        [hands[seat], this.middle] = [this.middle, hands[seat]];
        this.known[seat] = [...hands[seat]];
        if (this.rules.allCloses) {
          this.open = [...this.open, seat];
          if (this.closer < 0) this.closer = seat;
        }
      } else if (kind === 'close') this.closer = seat;
      this.pushes = kind === 'push' ? this.pushes + 1 : 0;
      this.turns++;
      if (this.score(seat) >= this.rules.knack) { this.finish(seat); return false; }
      const next = this.next(seat);
      if (next === this.closer) { this.finish(-1); return false; }
      this.turn = next;
      // Nach dem Zumachen hat jeder nur noch einen Zug, da kommt nichts Neues mehr.
      if (this.closer >= 0 || this.pushes < this.active.length) return false;
      this.pushes = 0;
      this.gone.push(...this.middle);
      if (this.deck.length < HAND) { this.deck = this.shuffle([...this.deck, ...this.gone]); this.gone = []; }
      this.middle = this.deck.splice(-HAND);
      return true;
    }
    score(seat) { return score(this.rules, this.hands[seat]); }

    // seat: wer Knack oder Feuer hat, -1 nach dem Zumachen
    finish(seat) {
      const { active, rules } = this;
      const scores = this.hands.map((h) => (h.length ? score(rules, h) : 0));
      const kind = seat < 0 ? 'shown' : scores[seat] === FIRE ? 'fire' : 'knack';
      const low = Math.min(...active.map((s) => scores[s]));
      let losers = kind === 'fire' && rules.fireHitsAll ? active.filter((s) => s !== seat) : active.filter((s) => scores[s] === low);
      // Wären damit alle raus, zählt die Runde nicht.
      const draw = losers.length === active.length && losers.every((s) => this.lives[s] === 0);
      if (draw) losers = [];
      for (const s of losers) this.lives[s]--;
      const out = losers.filter((s) => this.lives[s] < 0);
      if (out.length) this.fallen.push(out);
      this.result = { kind, seat, scores, losers, out, swims: losers.filter((s) => this.lives[s] === 0), draw };
      Object.assign(this, { phase: 'done', turn: -1 });
    }

    // Was ein Platz sehen kann: eigene Karten, die Mitte und was andere offen genommen haben.
    view(seat) {
      const { rules, phase, hands, middle, gone, known, closer, turns, active, lives } = this;
      return {
        rules, phase, hand: [...hands[seat]], middle: [...middle], gone: [...gone], closed: closer >= 0, turns,
        mayClose: this.can({ kind: 'close' }),
        others: active.filter((s) => s !== seat).map((s) => ({ seat: s, known: [...known[s]], lives: lives[s], done: s === closer })),
      };
    }

    // --- Speichern ---
    pack() {
      const { phase, turn, pushes, turns, closer, open } = this;
      return { phase, turn, pushes, turns, closer, open: [...open], hands: this.hands.map(packCards), known: this.known.map(packCards), ...Object.fromEntries(['middle', 'other', 'deck', 'gone'].map((k) => [k, packCards(this[k])])) };
    }
    // Setzt eine gespeicherte Runde fort. Gibt zurück, ob das ging.
    revive(saved) {
      try {
        const { phase, turn, pushes, turns, closer, open = [] } = saved;
        const hands = saved.hands.map(readCards);
        const [middle, other, deck, gone] = ['middle', 'other', 'deck', 'gone'].map((k) => readCards(saved[k]));
        const all = [...hands.flat(), ...middle, ...other, ...deck, ...gone];
        const { active, rules } = this;
        need(['choose', 'play'].includes(phase) && active.length > 1 && active.includes(turn) && active.includes(this.dealer));
        need(all.length === SUITS.length * Object.keys(rules.values).length && allDifferent(all) && all.every((c) => c.rank in rules.values));
        need(hands.length === SEATS && hands.every((h, s) => h.length === (active.includes(s) ? HAND : 0)));
        need(phase === 'choose' ? turn === this.dealer && other.length === HAND && !middle.length : middle.length === HAND && !other.length);
        need(whole(pushes, 0, active.length - 1) && whole(turns) && (closer === -1 || (phase === 'play' && active.includes(closer) && closer !== turn)));
        need(saved.known.length === SEATS);
        const known = saved.known.map((list, s) => hands[s].filter((c) => list.includes(c.suit + c.rank)));
        need(Array.isArray(open) && open.length <= (closer < 0 ? 0 : SEATS) && open.every((s, i) => active.includes(s) && s !== turn && known[s].length === HAND && open.indexOf(s) === i));
        Object.assign(this, { phase, turn, pushes, turns, closer, open: [...open], hands, known, middle, other, deck, gone, result: null });
        return true;
      } catch { return false; }
    }
  }

  // --- Urteil der Gegner ---
  // risk: So wahrscheinlich darf er der Schlechteste sein und macht trotzdem zu. hope: wie viel ihm eine gute Aussicht zählt. slip: wie oft er den zweitbesten Tausch nimmt.
  const KNACK_TEMPERS = [{ risk: 0.14, hope: 0.45, slip: 0.1 }, { risk: 0.05, hope: 0.6, slip: 0.04 }, { risk: 0.18, hope: 0.4, slip: 0.05 }, { risk: 0.09, hope: 0.55, slip: 0 }];
  const SAMPLES = 60;

  const swaps = (hand, middle) => [
    ...hand.flatMap((_, own) => middle.map((card, mid) => ({ kind: 'swap', own, mid, hand: exchanged(hand, own, card) }))),
    { kind: 'all', hand: middle },
  ];
  // Karten, die er nirgends gesehen hat
  function unseen({ rules, hand, middle, gone, others }) {
    const seen = new Set(packCards([...hand, ...middle, ...gone, ...others.flatMap((o) => o.known)]));
    return Object.keys(rules.values).flatMap((rank) => SUITS.map((suit) => ({ suit, rank }))).filter((c) => !seen.has(c.suit + c.rank));
  }
  // Im Schnitt erreichbarer Wert, wenn noch eine unbekannte Karte zur Wahl kommt
  function outlook(rules, hand, pool) {
    const now = score(rules, hand);
    const sum = pool.reduce((all, card) => all + Math.max(now, ...hand.map((_, own) => score(rules, exchanged(hand, own, card)))), 0);
    return pool.length ? sum / pool.length : now;
  }
  // Wie wahrscheinlich ist er am Ende der Schlechteste, wenn alle anderen noch einmal tauschen dürfen?
  function danger(view, pool, rng) {
    const { rules, hand, middle, others, turns } = view;
    const mine = score(rules, hand);
    const spare = Math.min(2, Math.floor(turns / (others.length + 1))); // Wer schon oft dran war, hat sich verbessert.
    let bad = 0;
    for (let n = 0; n < SAMPLES; n++) {
      const deck = [...pool];
      const draw = () => deck.splice(Math.floor(rng() * deck.length), 1)[0];
      const lowest = others.every(({ known }) => {
        let cards = [...known];
        while (cards.length < HAND && deck.length) cards.push(draw());
        for (let i = 0; i < spare && deck.length; i++) {
          const card = draw();
          cards = [cards, ...cards.map((_, own) => exchanged(cards, own, card))].reduce((a, b) => (score(rules, b) > score(rules, a) ? b : a));
        }
        return Math.max(score(rules, cards), ...swaps(cards, middle).map((s) => score(rules, s.hand))) >= mine;
      });
      if (lowest) bad++;
    }
    return bad / SAMPLES;
  }

  // Zug eines Gegners. In der Phase choose kennt er nur den Stapel, den er angeschaut hat.
  function decideKnack(view, temper, rng = Math.random) {
    const { rules, phase, hand, middle, closed, turns, others, mayClose } = view;
    const pool = unseen(view);
    if (phase === 'choose') return { kind: score(rules, hand) + (rng() - 0.5) * 20 * temper.slip >= 18 ? 'keep' : 'other' }; // Ein fremder Stapel zählt im Schnitt gut 17.
    const rate = (cards) => {
      const now = score(rules, cards);
      return closed || now >= rules.knack ? now : now * (1 - temper.hope) + outlook(rules, cards, pool) * temper.hope;
    };
    const stay = rate(hand);
    const ends = rules.allCloses && !closed; // Nimmt er jetzt alle drei, ist seine Hand fertig und jeder andere noch einmal dran.
    const rated = swaps(hand, middle).filter((s) => !ends || s.kind === 'swap' || score(rules, s.hand) >= rules.knack).map((s) => ({ ...s, worth: rate(s.hand) })).sort((a, b) => b.worth - a.worth);
    const out = ({ kind, own, mid }) => (kind === 'swap' ? { kind, own, mid } : { kind });
    if (rated[0].worth >= rules.knack) return out(rated[0]);
    // Je länger die Runde dauert, desto eher macht jemand zu.
    const risk = temper.risk * (1 + turns / (others.length + 1) / 4);
    const gain = rated[0].worth - stay;
    const shut = [
      ...(mayClose && gain < 3 && score(rules, hand) >= 20 ? [{ kind: 'close', risk: danger(view, pool, rng) }] : []),
      ...(ends && Math.max(stay, rated[0].worth) - score(rules, middle) < 3 && score(rules, middle) >= 20 ? [{ kind: 'all', risk: danger({ ...view, hand: middle, middle: hand }, pool, rng) }] : []),
    ].sort((a, b) => a.risk - b.risk);
    if (shut.length && shut[0].risk <= risk) return { kind: shut[0].kind };
    const pick = rated[1].worth > stay && rng() < temper.slip ? rated[1] : rated[0];
    return pick.worth > stay + 0.01 ? out(pick) : { kind: 'push' };
  }

  // „Feuer“, „30,5“ oder die Zahl
  const scoreText = (n) => (n === FIRE ? 'Feuer' : String(n).replace('.', ','));

  Object.assign(BJ, { Knack, KNACK_RULES: RULES, KNACK_TEMPERS, knackScore: (cards) => score(RULES, cards), decideKnack, scoreText });
}
