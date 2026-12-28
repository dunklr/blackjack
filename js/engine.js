// Spielregeln ohne Grafik. Kein Einsatz, kein Geld: Wer eine Runde verliert, verliert Herzen.
// Klassisches Skript statt Modul, damit index.html auch per Doppelklick (file://) läuft.
globalThis.BJ = globalThis.BJ || {};
{
  const SUITS = ['eichel', 'laub', 'herz', 'schellen'];
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K'];

  const PLAYER_HEARTS = 5;
  const RIVALS = [
    { id: 'wirt', name: 'Wirt Kunibert', short: 'Wirt', hearts: 3 },
    { id: 'moench', name: 'Bruder Anselm', short: 'Anselm', hearts: 3 },
    { id: 'ritter', name: 'Der Schwarze Ritter', short: 'Ritter', hearts: 4 },
    { id: 'tod', name: 'Gevatter Tod', short: 'Tod', hearts: 5 },
  ];

  function newDeck(rng = Math.random) {
    const deck = SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank })));
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function handValue(cards) {
    let total = 0;
    let aces = 0;
    for (const { rank } of cards) {
      if (rank === 'A') { aces++; total += 1; }
      else total += 'BDK'.includes(rank) ? 10 : Number(rank);
    }
    const soft = aces > 0 && total + 10 <= 21;
    return { total: soft ? total + 10 : total, soft };
  }

  const isBlackjack = (cards) => cards.length === 2 && handValue(cards).total === 21;

  // Ein Duell gegen einen Gegner. phase: 'idle' | 'player' | 'dealer' | 'settled'
  class Duel {
    constructor(rivalIndex, rng = Math.random) {
      this.rng = rng;
      this.rival = RIVALS[rivalIndex];
      this.playerHearts = PLAYER_HEARTS;
      this.rivalHearts = this.rival.hearts;
      this.deck = newDeck(rng);
      this.player = [];
      this.dealer = [];
      this.doubled = false;
      this.phase = 'idle';
      this.result = null;
    }

    get over() { return this.playerHearts === 0 || this.rivalHearts === 0; }

    draw(hand) {
      const card = this.deck.pop();
      hand.push(card);
      return card;
    }

    // Teilt aus und gibt zurück, ob neu gemischt wurde.
    deal() {
      if (this.over || (this.phase !== 'idle' && this.phase !== 'settled')) throw new Error('Austeilen nicht möglich');
      const reshuffled = this.deck.length < 20;
      if (reshuffled) this.deck = newDeck(this.rng);
      this.player = [];
      this.dealer = [];
      this.doubled = false;
      this.result = null;
      for (let i = 0; i < 2; i++) { this.draw(this.player); this.draw(this.dealer); }
      this.phase = 'player';
      if (isBlackjack(this.player) || isBlackjack(this.dealer)) this.settle();
      return reshuffled;
    }

    hit() {
      this.requirePlayer();
      const card = this.draw(this.player);
      const { total } = handValue(this.player);
      if (total > 21) this.settle();
      else if (total === 21) this.phase = 'dealer';
      return card;
    }

    stand() {
      this.requirePlayer();
      this.phase = 'dealer';
    }

    get canDouble() { return this.phase === 'player' && this.player.length === 2; }

    // Doppelschlag: genau eine Karte, danach zählt die Runde zwei Herzen.
    double() {
      if (!this.canDouble) throw new Error('Doppelschlag nicht möglich');
      this.doubled = true;
      const card = this.draw(this.player);
      if (handValue(this.player).total > 21) this.settle();
      else this.phase = 'dealer';
      return card;
    }

    // Der Gegner zieht bis 16 und steht ab 17. Gibt die gezogene Karte zurück, sonst null.
    dealerStep() {
      if (this.phase !== 'dealer') throw new Error('Gegner ist nicht am Zug');
      if (handValue(this.dealer).total < 17) return this.draw(this.dealer);
      this.settle();
      return null;
    }

    requirePlayer() {
      if (this.phase !== 'player') throw new Error('Du bist nicht am Zug');
    }

    settle() {
      const p = handValue(this.player).total;
      const d = handValue(this.dealer).total;
      const pbj = isBlackjack(this.player);
      const dbj = isBlackjack(this.dealer);
      const stake = this.doubled ? 2 : 1;
      let r;
      if (pbj && dbj) r = { winner: null, reason: 'both-blackjack', damage: 0 };
      else if (pbj) r = { winner: 'player', reason: 'blackjack', damage: 2 };
      else if (dbj) r = { winner: 'rival', reason: 'blackjack', damage: 1 };
      else if (p > 21) r = { winner: 'rival', reason: 'bust', damage: stake };
      else if (d > 21) r = { winner: 'player', reason: 'bust', damage: stake };
      else if (p === d) r = { winner: null, reason: 'push', damage: 0 };
      else r = { winner: p > d ? 'player' : 'rival', reason: 'higher', damage: stake };
      if (r.winner === 'player') this.rivalHearts = Math.max(0, this.rivalHearts - r.damage);
      if (r.winner === 'rival') this.playerHearts = Math.max(0, this.playerHearts - r.damage);
      this.result = r;
      this.phase = 'settled';
    }
  }

  Object.assign(BJ, { SUITS, RANKS, PLAYER_HEARTS, RIVALS, newDeck, handValue, isBlackjack, Duel });
}
