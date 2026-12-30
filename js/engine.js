// Spielregeln ohne Grafik. Herzen entscheiden das Duell, gesetzt wird Spielgold ohne Bezug zu echtem Geld.
// Klassisches Skript statt Modul, damit index.html auch per Doppelklick (file://) läuft.
globalThis.BJ = globalThis.BJ || {};
{
  const SUITS = ['eichel', 'laub', 'herz', 'schellen'];
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K'];

  const PLAYER_HEARTS = 5;
  // Namen und Aussehen der Gegner stehen in den Stilen (js/styles).
  const RIVALS = [
    { hearts: 3, prize: 50 },
    { hearts: 3, prize: 75 },
    { hearts: 4, prize: 100 },
    { hearts: 5, prize: 150 },
  ];

  const START_GOLD = 100;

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

  // --- Laufende Runde speichern: Karten als „herzA“, beim Lesen wird alles geprüft ---
  const packCards = (cards) => cards.map((c) => c.suit + c.rank);
  const CARD = new RegExp(`^(${SUITS.join('|')})(${RANKS.join('|')})$`);
  const readCards = (list) => list.map((text) => {
    const [, suit, rank] = CARD.exec(text);
    return { suit, rank };
  });
  // Bricht ab, wenn ein gespeicherter Wert nicht stimmt. Die Runde gilt dann als nicht gespeichert.
  const need = (ok) => { if (!ok) throw new Error('Gespeicherte Runde ist ungültig'); };
  const whole = (n, min = 0, max = Infinity) => Number.isInteger(n) && n >= min && n <= max;
  const allDifferent = (cards) => new Set(packCards(cards)).size === cards.length;
  // Gespeicherter Reststapel. Fehlt er wie in älteren Spielständen oder stimmt er nicht, kommt null zurück.
  function readDeck(list) {
    try {
      const deck = readCards(list);
      need(allDifferent(deck));
      return deck;
    } catch { return null; }
  }

  // Ein Duell gegen einen Gegner. phase: 'idle' | 'player' | 'dealer' | 'settled'
  // hands enthält eine Hand, nach dem Teilen zwei; active ist die Hand, die gerade gespielt wird.
  class Duel {
    // hearts: { player, golden, rival } setzt einen früheren Stand fort, sonst beginnen beide mit vollen Herzen.
    // deck: Reststapel der letzten Runde, sonst wird neu gemischt.
    constructor(rivalIndex, rng = Math.random, gold = START_GOLD, hearts = {}, deck = null) {
      this.rng = rng;
      this.rival = RIVALS[rivalIndex];
      this.playerHearts = hearts.player || PLAYER_HEARTS;
      this.goldenHearts = hearts.golden || 0; // so viele davon sind für besiegte Gegner dazugekommen
      this.rivalHearts = hearts.rival || this.rival.hearts;
      this.gold = gold;
      this.payout = null; // { net, back, prize } der letzten Runde
      this.deck = deck || newDeck(rng);
      this.hands = [{ cards: [], doubled: false, bet: 0 }];
      this.active = 0;
      this.dealer = [];
      this.phase = 'idle';
      this.result = null;
    }

    // Die laufende Runde zum Speichern. Ist sie schon abgerechnet, der Stand kurz davor:
    // Die Abrechnung enthält keinen Zufall und kommt beim Fortsetzen genauso heraus.
    pack(phase = this.phase) {
      if (phase === 'settled') return this.eve;
      const { gold, playerHearts, goldenHearts, rivalHearts, active } = this;
      return {
        phase, gold, playerHearts, goldenHearts, rivalHearts, active,
        deck: packCards(this.deck), dealer: packCards(this.dealer),
        hands: this.hands.map(({ cards, doubled, bet }) => ({ cards: packCards(cards), doubled, bet })),
      };
    }

    // Setzt eine gespeicherte Runde fort. Gibt null zurück, wenn sie nicht stimmt.
    static revive(rivalIndex, saved, rng = Math.random) {
      try {
        const { phase, gold, playerHearts, goldenHearts, rivalHearts, active } = saved;
        const duel = new Duel(rivalIndex, rng, gold, { player: playerHearts, golden: goldenHearts, rival: rivalHearts });
        need(['player', 'dealer', 'settle'].includes(phase) && whole(gold) && whole(goldenHearts, 0, rivalIndex));
        need(whole(playerHearts - goldenHearts, 1, PLAYER_HEARTS) && whole(rivalHearts, 1, duel.rival.hearts));
        const hands = saved.hands.map(({ cards, doubled, bet }) => ({ cards: readCards(cards), doubled: !!doubled, bet }));
        const deck = readCards(saved.deck);
        const dealer = readCards(saved.dealer);
        need(whole(hands.length, 1, 2) && whole(active, 0, hands.length - 1));
        // Zwei Karten, solange du dran bist. Danach darf der Gegner gezogen haben, aber nur bis er 17 erreicht.
        need(dealer.length === 2 || (dealer.length > 2 && phase !== 'player' && handValue(dealer.slice(0, -1)).total < 17));
        need(hands.every((h) => h.cards.length > 1 && whole(h.bet, 1)) && allDifferent([...deck, ...dealer, ...hands.flatMap((h) => h.cards)]));
        Object.assign(duel, { deck, dealer, hands, active, phase });
        if (phase === 'settle') duel.settle();
        return duel;
      } catch { return null; }
    }

    get playing() { return this.phase === 'player' || this.phase === 'dealer'; }

    // Alles verspielt. Wie bei 0 Herzen ist damit das ganze Spiel vorbei.
    get broke() { return this.gold === 0 && !this.playing; }

    get over() { return this.playerHearts === 0 || this.rivalHearts === 0 || this.broke; }

    // Karten der Hand, die gerade gespielt wird.
    get player() { return this.hands[this.active].cards; }

    get split() { return this.hands.length > 1; }

    draw(hand) {
      if (!this.deck.length) this.refill();
      const card = this.deck.pop();
      hand.push(card);
      return card;
    }

    // Leerer Stapel mitten in der Runde: alles mischen, was nicht auf dem Tisch liegt.
    refill() {
      const key = (c) => c.suit + c.rank;
      const onTable = new Set([...this.dealer, ...this.hands.flatMap((h) => h.cards)].map(key));
      this.deck = newDeck(this.rng).filter((c) => !onTable.has(key(c)));
    }

    // Teilt aus und gibt zurück, ob neu gemischt wurde.
    deal(bet = Math.min(10, this.gold)) {
      if (this.over || (this.phase !== 'idle' && this.phase !== 'settled')) throw new Error('Austeilen nicht möglich');
      if (!Number.isInteger(bet) || bet > this.gold || bet < 1) throw new Error('Einsatz nicht möglich');
      this.gold -= bet;
      this.payout = null;
      const reshuffled = this.deck.length < 20;
      if (reshuffled) this.deck = newDeck(this.rng);
      this.hands = [{ cards: [], doubled: false, bet }];
      this.active = 0;
      this.dealer = [];
      this.result = null;
      for (let i = 0; i < 2; i++) { this.draw(this.player); this.draw(this.dealer); }
      this.phase = 'player';
      if (isBlackjack(this.player) || isBlackjack(this.dealer)) this.settle();
      return reshuffled;
    }

    hit() {
      this.requirePlayer();
      const card = this.draw(this.player);
      if (handValue(this.player).total >= 21) this.endHand();
      return card;
    }

    stand() {
      this.requirePlayer();
      this.endHand();
    }

    get staked() { return this.hands.reduce((sum, h) => sum + h.bet, 0); }

    // Doppelschlag und Teilen kosten den Einsatz der Hand noch einmal.
    get canCover() { return this.gold >= this.hands[this.active].bet; }

    get canDouble() { return this.phase === 'player' && this.player.length === 2 && this.canCover; }

    // Doppelschlag: doppelter Einsatz, genau eine Karte, danach zählt diese Hand zwei Herzen.
    double() {
      if (!this.canDouble) throw new Error('Doppelschlag nicht möglich');
      const hand = this.hands[this.active];
      hand.doubled = true;
      this.gold -= hand.bet;
      hand.bet *= 2;
      const card = this.draw(this.player);
      this.endHand();
      return card;
    }

    get canSplit() {
      return this.phase === 'player' && !this.split && this.player.length === 2 && this.canCover
        && handValue([this.player[0]]).total === handValue([this.player[1]]).total;
    }

    // Teilen: Aus einem Paar werden zwei Hände, jede bekommt eine neue zweite Karte.
    splitPair() {
      if (!this.canSplit) throw new Error('Teilen nicht möglich');
      const { cards: pair, bet } = this.hands[0];
      this.gold -= bet;
      this.hands = pair.map((card) => ({ cards: [card], doubled: false, bet }));
      const drawn = this.hands.map((h) => this.draw(h.cards));
      if (handValue(this.player).total === 21) this.endHand();
      return drawn;
    }

    // Weiter zur nächsten Hand, sonst ist der Gegner dran. Sind alle Hände überkauft, ist die Runde vorbei.
    endHand() {
      if (this.active < this.hands.length - 1) {
        this.active++;
        if (handValue(this.player).total === 21) this.endHand();
        return;
      }
      if (this.hands.every((h) => handValue(h.cards).total > 21)) this.settle();
      else this.phase = 'dealer';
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

    judge({ cards, doubled }) {
      const p = handValue(cards).total;
      const d = handValue(this.dealer).total;
      const pbj = !this.split && isBlackjack(cards); // 21 nach dem Teilen ist kein Blackjack
      const dbj = isBlackjack(this.dealer);
      const stake = doubled ? 2 : 1;
      if (pbj && dbj) return { winner: null, reason: 'both-blackjack', damage: 0 };
      if (pbj) return { winner: 'player', reason: 'blackjack', damage: 2 };
      if (dbj) return { winner: 'rival', reason: 'blackjack', damage: 1 };
      if (p > 21) return { winner: 'rival', reason: 'bust', damage: stake };
      if (d > 21) return { winner: 'player', reason: 'bust', damage: stake };
      if (p === d) return { winner: null, reason: 'push', damage: 0 };
      return { winner: p > d ? 'player' : 'rival', reason: 'higher', damage: stake };
    }

    settle() {
      this.eve = this.pack('settle');
      const each = this.hands.map((h) => this.judge(h));
      let r = each[0];
      if (this.split) {
        // Gewonnene und verlorene Herzen werden verrechnet, damit nie beide zugleich fallen.
        const net = each.reduce((n, e) => n + (e.winner === 'player' ? e.damage : -e.damage), 0);
        r = { winner: net > 0 ? 'player' : net < 0 ? 'rival' : null, reason: 'split', damage: Math.abs(net), hands: each };
      }
      if (r.winner === 'player') this.rivalHearts = Math.max(0, this.rivalHearts - r.damage);
      if (r.winner === 'rival') {
        // Die goldenen gehen zuerst.
        this.playerHearts = Math.max(0, this.playerHearts - r.damage);
        this.goldenHearts = Math.max(0, this.goldenHearts - r.damage);
      }
      // Für jeden besiegten Gegner gibt es ein goldenes Herz, solange noch einer kommt.
      if (this.rivalHearts === 0 && this.rival !== RIVALS.at(-1)) { this.playerHearts++; this.goldenHearts++; }
      this.result = r;
      this.phase = 'settled';
      this.pay(each);
    }

    // Sieg zahlt 1:1, Blackjack 3:2 (aufgerundet), Gleichstand gibt den Einsatz zurück.
    pay(each) {
      const staked = this.staked;
      let back = 0;
      this.hands.forEach(({ bet }, i) => {
        const { winner, reason } = each[i];
        if (winner === null) back += bet;
        else if (winner === 'player') back += bet + (reason === 'blackjack' ? Math.ceil(bet * 1.5) : bet);
      });
      const prize = this.rivalHearts === 0 ? this.rival.prize : 0;
      this.gold += back + prize;
      this.payout = { net: back - staked, back, prize };
    }
  }

  Object.assign(BJ, { SUITS, RANKS, PLAYER_HEARTS, RIVALS, START_GOLD, newDeck, handValue, isBlackjack, Duel, packCards, readCards, readDeck, need, whole, allDifferent });
}
