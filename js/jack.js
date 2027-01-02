// Blackjack am gemeinsamen Tisch ohne Grafik: bis zu fünf gegen die Bank wie im europäischen Kasino, jeder mit eigenem Gold. Herzen gibt es nur im Duell (engine.js).
globalThis.BJ = globalThis.BJ || {};
{
  const { newDeck, handValue, isBlackjack, START_GOLD, packCards, readCards, need, whole } = BJ;
  const SEATS = 5;
  const DECKS = 6;
  const total = (cards) => handValue(cards).total;

  class Jack {
    constructor(golds = Array(SEATS).fill(START_GOLD), rounds = 0, rng = Math.random) {
      Object.assign(this, { golds: [...golds], rounds, rng, phase: 'idle', out: Array(SEATS).fill(false) }); // out: wer nur noch zuschaut. phase: idle, bet, insure, play, bank, done
      this.clear();
    }
    clear() { Object.assign(this, { bets: Array(SEATS).fill(0), insured: Array(SEATS).fill(0), hands: Array.from({ length: SEATS }, () => []), bank: [], turn: -1, first: 0, active: 0, result: null, deck: [] }); } // first: Dieser Platz spielt zuerst, nach einer Übergabe nicht mehr 0.

    // Neue Runde. Wer pleite ist, fängt mit frischem Gold an. Wer in asks steht, entscheidet das vor dem Setzen selbst: back oder watch.
    start(out = this.out, asks = []) {
      if (this.phase !== 'idle' && this.phase !== 'done') throw new Error('Runde läuft');
      this.clear();
      this.out = [...out];
      this.golds = this.golds.map((n, s) => (out[s] ? 0 : n || (asks[s] ? 0 : START_GOLD)));
      this.rounds++;
      this.phase = 'bet';
    }
    // Pleite und noch nicht entschieden, ob es weitergeht?
    broke(seat) { return this.phase === 'bet' && !this.golds[seat] && !this.bets[seat] && !this.out[seat]; }
    back(seat) { if (!this.broke(seat)) throw new Error('Nicht pleite'); this.golds[seat] = START_GOLD; }
    watch(seat) { if (!this.broke(seat)) throw new Error('Nicht pleite'); this.out[seat] = true; }
    bet(seat, amount) {
      if (this.phase !== 'bet' || this.bets[seat] || !whole(amount, 1, this.golds[seat])) throw new Error('Einsatz nicht möglich');
      this.golds[seat] -= amount;
      this.bets[seat] = amount;
    }
    // Jede Runde sechs frisch gemischte Spiele. Die Bank nimmt nur eine Karte, die zweite zieht sie erst nach allen anderen.
    deal() {
      if (this.phase !== 'bet' || !this.bets.every((n, s) => n || this.out[s])) throw new Error('Es fehlen Einsätze');
      this.deck = Array.from({ length: DECKS }, () => newDeck(this.rng)).flat();
      for (let i = this.deck.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]]; }
      this.hands = this.bets.map((bet) => (bet ? [{ cards: [], bet, doubled: false }] : []));
      for (let i = 0; i < 2; i++) { for (const [h] of this.hands.filter((l) => l.length)) h.cards.push(this.deck.pop()); if (!i) this.bank.push(this.deck.pop()); }
      // Zeigt die Bank ein Ass, darf sich jeder dagegen versichern, dass sie Blackjack bekommt. null: noch nicht entschieden
      if (this.bank[0].rank === 'A') {
        this.insured = this.bets.map((_, s) => (this.premium(s) ? null : 0));
        if (this.insured.includes(null)) { this.phase = 'insure'; return; }
      }
      this.begin();
    }
    // Die Versicherung kostet den halben Einsatz. 0: nicht möglich
    premium(seat) { const n = Math.floor(this.bets[seat] / 2); return n <= this.golds[seat] ? n : 0; }
    insure(seat, yes) {
      if (this.phase !== 'insure' || this.insured[seat] !== null) throw new Error('Versicherung nicht möglich');
      this.insured[seat] = yes ? this.premium(seat) : 0;
      this.golds[seat] -= this.insured[seat];
    }
    // Wer sich nicht entschieden hat, ist nicht versichert.
    begin() {
      this.insured = this.insured.map((n) => n || 0);
      this.phase = 'play';
      this.turn = -1;
      this.nextSeat();
    }
    // Steht noch eine Hand, für die der Endwert der Bank zählt? Bei Blackjack zählt nur, ob sie auch einen hat.
    get open() { return this.hands.some((list) => list.some((h) => total(h.cards) <= 21 && !(list.length === 1 && isBlackjack(h.cards)))); }
    get chance() { return total(this.bank) >= 10 && this.bank.length === 1; } // Ass oder Zehn: Blackjack ist noch möglich
    get hand() { return this.hands[this.turn][this.active]; }
    // Weiter zur nächsten Hand oder zum nächsten Platz, der noch etwas entscheiden kann
    nextSeat() {
      for (let i = this.turn < 0 ? 0 : (this.turn - this.first + SEATS) % SEATS + 1; i < SEATS; i++) {
        Object.assign(this, { turn: (this.first + i) % SEATS, active: 0 });
        if (this.hand && total(this.hand.cards) < 21) return;
      }
      this.turn = -1;
      this.active = 0;
      // Die Bank zieht nur, wenn es noch auf sie ankommt.
      const natural = this.hands.some((list) => list.length === 1 && isBlackjack(list[0].cards));
      if (this.open || (this.chance && (natural || this.insured.some(Boolean)))) this.phase = 'bank';
      else this.settle();
    }
    nextHand() {
      while (++this.active < this.hands[this.turn].length) if (total(this.hand.cards) < 21) return;
      this.nextSeat();
    }
    get options() {
      const on = this.phase === 'play';
      const { cards, bet } = on ? this.hand : { cards: [], bet: 0 };
      const cover = on && cards.length === 2 && this.golds[this.turn] >= bet;
      return { hit: on, stand: on, double: cover, split: cover && this.hands[this.turn].length === 1 && total([cards[0]]) === total([cards[1]]) };
    }
    act(move) {
      if (!this.options[move]) throw new Error('Zug nicht möglich');
      const { hand, turn } = this;
      if (move === 'stand') { this.nextHand(); return; }
      if (move === 'split') {
        const [a, b] = hand.cards;
        this.golds[turn] -= hand.bet;
        this.hands[turn] = [a, b].map((c) => ({ cards: [c, this.deck.pop()], bet: hand.bet, doubled: false }));
        // Geteilte Asse bekommen nur je eine Karte.
        if (a.rank === 'A') this.nextSeat();
        else if (total(this.hand.cards) === 21) this.nextHand();
        return;
      }
      if (move === 'double') { this.golds[turn] -= hand.bet; hand.bet *= 2; hand.doubled = true; }
      hand.cards.push(this.deck.pop());
      if (move === 'double' || total(hand.cards) >= 21) this.nextHand();
    }
    // Die Bank zieht bis 16 und steht ab 17. Gibt zurück, ob sie eine Karte genommen hat.
    bankStep() {
      if (this.phase !== 'bank') throw new Error('Die Bank ist nicht dran');
      if (this.bank.length < 2 || (this.open && total(this.bank) < 17)) { this.bank.push(this.deck.pop()); return true; }
      this.settle();
      return false;
    }
    // Sieg zahlt 1:1, Blackjack 3:2 (aufgerundet), Gleichstand gibt den Einsatz zurück, wie im Duell.
    settle() {
      const d = total(this.bank);
      const bank = isBlackjack(this.bank);
      const nets = this.hands.map((list, s) => {
        let back = bank ? this.insured[s] * 3 : 0; // Die Versicherung zahlt 2:1.
        for (const { cards, bet } of list) {
          const p = total(cards);
          const own = list.length === 1 && isBlackjack(cards);
          if (p > 21 || (bank && !own)) continue;
          if (own && !bank) back += bet + Math.ceil(bet * 1.5);
          else if (d > 21 || p > d) back += bet * 2;
          else if (p === d) back += bet;
        }
        this.golds[s] += back;
        return back - list.reduce((sum, h) => sum + h.bet, this.insured[s]);
      });
      this.result = { nets, bank: d, natural: bank };
      this.phase = 'done';
      this.turn = -1;
    }

    pack() {
      const { golds, rounds, phase, bets, insured, hands, bank, turn, first, active, deck, out } = this;
      return { out: [...out], golds: [...golds], rounds, phase, bets: [...bets], insured: [...insured], hands: hands.map((l) => l.map((h) => ({ ...h, cards: packCards(h.cards) }))), bank: packCards(bank), turn, first, active, deck: packCards(deck) };
    }
    static revive(saved) {
      try {
        const { golds, rounds, phase, bets, insured, turn, first = 0, active, out = Array(SEATS).fill(false) } = saved;
        need(['bet', 'insure', 'play', 'bank'].includes(phase) && whole(rounds, 1) && golds.length === SEATS && bets.length === SEATS && [...golds, ...bets].every((n) => whole(n)));
        need(insured.length === SEATS && insured.every((n) => whole(n) || (n === null && phase === 'insure')));
        need(whole(first, 0, SEATS - 1) && out.length === SEATS && out.every((o) => typeof o === 'boolean'));
        const hands = saved.hands.map((l) => l.map((h) => ({ cards: readCards(h.cards), bet: h.bet, doubled: !!h.doubled })));
        const [bank, deck] = [saved.bank, saved.deck].map(readCards);
        need(hands.length === SEATS && (phase !== 'play' || hands[turn][active]) && (phase === 'bet' || (bank.length && deck.length && hands.every((l, s) => l.length || out[s]))));
        return Object.assign(new Jack(golds, rounds), { out: [...out], phase, bets, insured, hands, bank, turn, first, active, deck });
      } catch { return null; }
    }
  }

  // --- Mitspieler vom Computer: nur eigene Karten und die offene der Bank ---
  const JACK_BETS = [10, 5, 25, 10]; // je Gegner
  const betJack = (gold, seat) => Math.min(gold, JACK_BETS[(seat + 3) % 4]);
  function decideJack(cards, up, options) {
    const { total: sum, soft } = handValue(cards);
    const high = up.rank === 'A' || total([up]) >= 7;
    if (options.split && (cards[0].rank === 'A' || cards[0].rank === '8')) return 'split';
    if (options.double && !soft && (sum === 11 || (sum === 10 && total([up]) < 10 && up.rank !== 'A'))) return 'double';
    if (soft) return sum < 18 ? 'hit' : 'stand';
    return sum < 12 || (high && sum < 17) ? 'hit' : 'stand';
  }

  Object.assign(BJ, { Jack, betJack, decideJack });
}
