// Blackjack am gemeinsamen Tisch ohne Grafik: bis zu fünf gegen die Bank, jeder mit eigenem Gold. Herzen gibt es nur im Duell (engine.js).
globalThis.BJ = globalThis.BJ || {};
{
  const { newDeck, handValue, isBlackjack, START_GOLD, packCards, readCards, need, whole } = BJ;
  const SEATS = 5;
  const total = (cards) => handValue(cards).total;

  class Jack {
    constructor(golds = Array(SEATS).fill(START_GOLD), rounds = 0, rng = Math.random) {
      Object.assign(this, { golds: [...golds], rounds, rng, phase: 'idle' }); // idle, bet, play, bank, done
      this.clear();
    }
    clear() { Object.assign(this, { bets: Array(SEATS).fill(0), hands: Array.from({ length: SEATS }, () => []), bank: [], turn: -1, active: 0, result: null, deck: [] }); }

    // Neue Runde. Wer pleite ist, fängt mit frischem Gold an.
    start() {
      if (this.phase !== 'idle' && this.phase !== 'done') throw new Error('Runde läuft');
      this.clear();
      this.golds = this.golds.map((n) => n || START_GOLD);
      this.rounds++;
      this.phase = 'bet';
    }
    bet(seat, amount) {
      if (this.phase !== 'bet' || this.bets[seat] || !whole(amount, 1, this.golds[seat])) throw new Error('Einsatz nicht möglich');
      this.golds[seat] -= amount;
      this.bets[seat] = amount;
    }
    // Zwei gemischte Spiele, damit die Karten auch bei fünf Leuten reichen
    deal() {
      if (this.phase !== 'bet' || !this.bets.every(Boolean)) throw new Error('Es fehlen Einsätze');
      this.deck = [...newDeck(this.rng), ...newDeck(this.rng)];
      for (let i = this.deck.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]]; }
      this.hands = this.bets.map((bet) => [{ cards: [], bet, doubled: false }]);
      for (let i = 0; i < 2; i++) { for (const [h] of this.hands) h.cards.push(this.deck.pop()); this.bank.push(this.deck.pop()); }
      this.phase = 'play';
      if (isBlackjack(this.bank)) { this.settle(); return; }
      this.turn = -1;
      this.nextSeat();
    }
    get hand() { return this.hands[this.turn][this.active]; }
    // Weiter zur nächsten Hand oder zum nächsten Platz, der noch etwas entscheiden kann
    nextSeat() {
      while (++this.turn < SEATS) { this.active = 0; if (total(this.hand.cards) < 21) return; }
      this.turn = -1;
      this.active = 0;
      // Die Bank zieht nur, wenn noch jemand gegen sie steht.
      if (this.hands.some((list) => list.some((h) => total(h.cards) <= 21 && !(list.length === 1 && isBlackjack(h.cards))))) this.phase = 'bank';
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
        if (total(this.hand.cards) === 21) this.nextHand();
        return;
      }
      if (move === 'double') { this.golds[turn] -= hand.bet; hand.bet *= 2; hand.doubled = true; }
      hand.cards.push(this.deck.pop());
      if (move === 'double' || total(hand.cards) >= 21) this.nextHand();
    }
    // Die Bank zieht bis 16 und steht ab 17. Gibt zurück, ob sie eine Karte genommen hat.
    bankStep() {
      if (this.phase !== 'bank') throw new Error('Die Bank ist nicht dran');
      if (total(this.bank) < 17) { this.bank.push(this.deck.pop()); return true; }
      this.settle();
      return false;
    }
    // Sieg zahlt 1:1, Blackjack 3:2 (aufgerundet), Gleichstand gibt den Einsatz zurück, wie im Duell.
    settle() {
      const d = total(this.bank);
      const bank = isBlackjack(this.bank);
      const nets = this.hands.map((list, s) => {
        let back = 0;
        for (const { cards, bet } of list) {
          const p = total(cards);
          const own = list.length === 1 && isBlackjack(cards);
          if (p > 21 || (bank && !own)) continue;
          if (own && !bank) back += bet + Math.ceil(bet * 1.5);
          else if (d > 21 || p > d) back += bet * 2;
          else if (p === d) back += bet;
        }
        this.golds[s] += back;
        return back - list.reduce((sum, h) => sum + h.bet, 0);
      });
      this.result = { nets, bank: d, natural: bank };
      this.phase = 'done';
      this.turn = -1;
    }

    pack() {
      const { golds, rounds, phase, bets, hands, bank, turn, active, deck } = this;
      return { golds: [...golds], rounds, phase, bets: [...bets], hands: hands.map((l) => l.map((h) => ({ ...h, cards: packCards(h.cards) }))), bank: packCards(bank), turn, active, deck: packCards(deck) };
    }
    static revive(saved) {
      try {
        const { golds, rounds, phase, bets, turn, active } = saved;
        need(['bet', 'play', 'bank'].includes(phase) && whole(rounds, 1) && golds.length === SEATS && bets.length === SEATS && [...golds, ...bets].every((n) => whole(n)));
        const hands = saved.hands.map((l) => l.map((h) => ({ cards: readCards(h.cards), bet: h.bet, doubled: !!h.doubled })));
        const [bank, deck] = [saved.bank, saved.deck].map(readCards);
        need(hands.length === SEATS && (phase !== 'play' || hands[turn][active]) && (phase === 'bet' || (bank.length > 1 && deck.length && hands.every((l) => l.length))));
        return Object.assign(new Jack(golds, rounds), { phase, bets, hands, bank, turn, active, deck });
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
