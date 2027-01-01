// Arschloch ohne Grafik: verteilen, tauschen, ablegen, Plätze. Dazu das Urteil der Gegner.
globalThis.BJ = globalThis.BJ || {};
{
  const SEATS = 5;
  const { SUITS, need, whole, allDifferent, packCards, readCards } = BJ;

  // Max' Hausregeln. Was sich ändern könnte, steht nur hier.
  const RULES = {
    order: ['7', '8', '9', '10', 'B', 'D', 'K', 'A'], // niedrig nach hoch
    suits: ['schellen', 'herz', 'laub', 'eichel'], // wie beim Skat: Karo, Herz, Pik, Kreuz. Die niedrigste vorhandene 7 beginnt die erste Runde.
    swap: [2, 1], // König und Arschloch, Vizekönig und Vize-Arschloch: die Oberen geben ihre schlechtesten, die Unteren ihre besten
    noFinish: 'A', // Wer damit endet, ist automatisch Arschloch
    most: 10, // So viele Karten bekommt jeder höchstens. Zu zweit bleibt dadurch ein Rest verdeckt liegen, sonst wüsste jeder, was der andere hat.
  };
  const TITLES = ['König', 'Vizekönig', 'Mittelmann', 'Vize-Arschloch', 'Arschloch'];
  // Welche Titel es bei wie vielen Spielern gibt, vom Ersten bis zum Letzten
  const RANKS = { 2: [0, 4], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4] };
  const ALL = [0, 1, 2, 3, 4];

  const rankOf = (cards) => cards[0].rank;
  const sameRank = (cards) => cards.length > 0 && cards.every((c) => c.rank === cards[0].rank);
  const height = (rules, rank) => rules.order.indexOf(rank);
  const sorted = (rules, cards) => [...cards].sort((a, b) => height(rules, a.rank) - height(rules, b.rank) || rules.suits.indexOf(a.suit) - rules.suits.indexOf(b.suit));
  const beats = (rules, rank, top) => height(rules, rank) > height(rules, top);

  const fits = (rules, cards, pile) => sameRank(cards) && (!pile || (cards.length === pile.count && beats(rules, rankOf(cards), pile.rank)));
  // Endet eine Hand mit diesem Zug auf einem Ass? Entweder ist es die letzte gelegte Karte oder die einzige, die übrig bleibt.
  function ruins(rules, hand, cards) {
    const rest = hand.filter((c) => !cards.includes(c));
    return rest.length < 2 && (rest.length ? rest : cards)[0].rank === rules.noFinish;
  }
  function groups(hand) {
    const map = new Map();
    for (const c of hand) map.set(c.rank, [...(map.get(c.rank) || []), c]);
    return map;
  }
  // Alle erlaubten Züge, je Wert und Anzahl einer
  function plays(rules, hand, pile) {
    const list = [];
    for (const cards of groups(hand).values()) {
      for (let n = 1; n <= cards.length; n++) if (fits(rules, cards.slice(0, n), pile)) list.push(cards.slice(0, n));
    }
    return list;
  }

  // seats: besetzte Plätze. Wechselt die Besetzung, gibt es keine Plätze mehr von der letzten Runde, siehe sit.
  // Eine Runde. places: Reihenfolge der letzten Runde (Platz des Königs zuerst), null in der ersten.
  // Fremde Karten bleiben hier drin: Gegner bekommen nur view().
  class Arsch {
    constructor(places = null, rng = Math.random, rules = RULES, seats = ALL) {
      Object.assign(this, { rng, rules, seats: [...seats], places: places && [...places], phase: 'idle' }); // idle, swap, play, done
      this.reset();
    }

    reset() {
      Object.assign(this, {
        hands: Array.from({ length: SEATS }, () => []), rest: [], gone: [], pile: [], passed: [], out: [], aced: [], // out: fertig, aced: mit einem Ass hängen geblieben
        top: -1, turn: -1, gave: [], took: false, result: null,
      });
    }

    get deck() { return this.rules.order.flatMap((rank) => SUITS.map((suit) => ({ suit, rank }))); }
    get active() { return this.seats.filter((s) => !this.left(s)); }
    get each() { return Math.min(this.rules.most, Math.floor(this.deck.length / this.seats.length)); } // Karten für jeden
    get middle() { return this.seats.length % 2 ? (this.seats.length - 1) / 2 : -1; } // Stelle des Mittelmanns in places. Bei gerader Zahl gibt es keinen.
    // Titel für die n-te Stelle, von 0 (König) bis 4 (Arschloch)
    rank(at) { return RANKS[this.seats.length][at]; }
    // Neue Besetzung zwischen zwei Runden. Hat sie sich geändert, beginnt es wieder ohne Tausch.
    sit(seats) {
      if (String(seats) === String(this.seats)) return;
      Object.assign(this, { seats: [...seats], places: null, phase: 'idle' });
    }
    left(s) { return !this.seats.includes(s) || this.out.includes(s) || this.aced.includes(s); }
    get need() { return this.pile.length ? { rank: rankOf(this.pile.at(-1).cards), count: this.pile.at(-1).cards.length } : null; }
    sorted(cards) { return sorted(this.rules, cards); }
    sort() { this.hands = this.hands.map((h) => this.sorted(h)); }

    start() {
      if (this.phase !== 'idle' && this.phase !== 'done') throw new Error('Runde läuft');
      if (this.phase === 'done') this.places = this.result;
      this.reset();
      const deck = this.deck;
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      const { each, seats } = this;
      seats.forEach((s, i) => { this.hands[s] = deck.slice(i * each, (i + 1) * each); });
      this.rest = deck.slice(seats.length * each);
      this.sort();
      if (!this.places) { this.begin(); return; }
      // Oben und unten geben gleichzeitig ab, jeder aus den Karten, die er bekommen hat.
      this.gave = this.rules.swap.slice(0, seats.length >> 1).flatMap((n, i) => {
        const [high, low] = [this.places[i], this.places[seats.length - 1 - i]];
        return [{ from: low, to: high, cards: this.hands[low].slice(-n) }, { from: high, to: low, cards: this.hands[high].slice(0, n) }];
      });
      for (const { from, to, cards } of this.gave) this.move(cards, from, to);
      this.sort();
      // Danach darf der Mittelmann die übrigen Karten aufnehmen.
      if (this.middle < 0) { this.begin(); return; }
      this.phase = 'swap';
      this.turn = this.places[this.middle];
    }
    // In der ersten Runde fängt an, wer die Karo 7 hat, danach das Arschloch. Liegt die Karo 7 bei den übrigen Karten, zählt die nächste 7.
    begin() {
      const { rules, hands, places } = this;
      this.turn = places ? places.at(-1) : rules.order.flatMap((rank) => rules.suits.map((suit) => hands.findIndex((h) => h.some((c) => c.suit === suit && c.rank === rank)))).find((s) => s >= 0);
      this.phase = 'play';
    }
    move(cards, from, to) {
      this.hands[from] = this.hands[from].filter((c) => !cards.includes(c));
      this.hands[to] = [...this.hands[to], ...cards];
    }
    // Der Mittelmann nimmt die übrigen Karten auf oder lässt sie liegen.
    take(yes) {
      if (this.phase !== 'swap' || this.took) throw new Error('Nichts aufzunehmen');
      if (!yes) { this.begin(); return; }
      this.took = true;
      this.hands[this.turn] = sorted(this.rules, [...this.hands[this.turn], ...this.rest]);
      this.rest = [];
    }
    // Danach legt er gleich viele beliebige wieder ab.
    lay(cards) {
      const hand = this.hands[this.turn];
      if (this.phase !== 'swap' || !this.took || cards.length !== this.spare || new Set(cards).size !== cards.length || !cards.every((c) => hand.includes(c))) throw new Error('Ablegen nicht erlaubt');
      this.hands[this.turn] = hand.filter((c) => !cards.includes(c));
      this.rest = [...cards];
      this.begin();
    }
    get spare() { return this.deck.length - this.each * this.seats.length; } // Karten, die beim Verteilen übrig bleiben

    fits(cards) { return fits(this.rules, cards, this.need); }
    ruins(cards) { return ruins(this.rules, this.hands[this.turn], cards); }
    get options() { return this.phase === 'play' ? plays(this.rules, this.hands[this.turn], this.need) : []; }

    // Legen. Gibt zurück, ob damit der Stapel zu Ende ist.
    play(cards) {
      const seat = this.turn;
      if (this.phase !== 'play' || !cards.every((c) => this.hands[seat].includes(c)) || new Set(cards).size !== cards.length || !this.fits(cards)) throw new Error('Zug nicht erlaubt');
      const ruined = this.ruins(cards);
      this.hands[seat] = this.hands[seat].filter((c) => !cards.includes(c));
      this.pile.push({ seat, cards: [...cards] });
      this.top = seat;
      this.passed = []; // Wer gepasst hat, darf jetzt wieder. Der Stapel endet erst, wenn nach einem Zug alle anderen passen.
      if (ruined) {
        this.gone.push(...this.hands[seat]);
        this.hands[seat] = [];
        this.aced.push(seat);
      } else if (!this.hands[seat].length) this.out.push(seat);
      if (this.active.length === 1) {
        // Wer zuerst am Ass hängen blieb, ist das Arschloch, ein Zweiter landet davor.
        this.result = [...this.out, ...this.active, ...this.aced.slice().reverse()];
        this.phase = 'done';
        this.turn = -1;
        return true;
      }
      // Schlägt die Karte niemand, muss auch niemand mehr passen.
      return this.follow(rankOf(cards) === this.rules.order.at(-1));
    }
    pass() {
      if (this.phase !== 'play' || !this.pile.length) throw new Error('Passen nicht möglich');
      this.passed.push(this.turn);
      return this.follow(false);
    }
    follow(end) {
      const after = (from, ok) => [1, 2, 3, 4, 5].map((n) => (from + n) % SEATS).find((s) => !this.left(s) && ok(s));
      const next = end ? undefined : after(this.turn, (s) => s !== this.top && !this.passed.includes(s));
      if (next !== undefined) { this.turn = next; return false; }
      // Der Stapel kommt weg. Wer ihn hat, spielt aus, oder der Nächste, falls er schon fertig ist.
      this.gone.push(...this.pile.flatMap((p) => p.cards));
      this.turn = this.left(this.top) ? after(this.top, () => true) : this.top;
      Object.assign(this, { pile: [], passed: [], top: -1 });
      return true;
    }

    // Was ein Platz sehen kann: eigene Karten, alles offen Gelegte und wie viele Karten die anderen halten.
    view(seat) {
      const { rules, hands, gone, pile, passed, top, places, active } = this;
      return {
        rules, hand: [...hands[seat]], pile: this.need, top, seat,
        seen: [...gone, ...pile.flatMap((p) => p.cards)],
        others: active.filter((s) => s !== seat).map((s) => ({ seat: s, count: hands[s].length, passed: passed.includes(s) })),
        role: places ? places.indexOf(seat) : -1,
      };
    }

    // --- Speichern ---
    pack() {
      const { phase, turn, took, top, passed, out, aced, hands, rest, gone, pile } = this;
      return {
        phase, turn, took, top, passed: [...passed], out: [...out], aced: [...aced], hands: hands.map(packCards), rest: packCards(rest), gone: packCards(gone),
        pile: pile.map((p) => ({ seat: p.seat, cards: packCards(p.cards) })),
      };
    }
    // Setzt eine gespeicherte Runde fort. Gibt zurück, ob das ging.
    revive(saved) {
      try {
        const { phase, turn, took, top } = saved;
        const { rules } = this;
        const seats = (list) => { need(Array.isArray(list) && new Set(list).size === list.length && list.every((s) => whole(s, 0, SEATS - 1))); return [...list]; };
        const hands = saved.hands.map((h) => sorted(rules, readCards(h)));
        const [rest, gone] = [saved.rest, saved.gone].map(readCards);
        const pile = saved.pile.map(({ seat, cards }) => { need(whole(seat, 0, SEATS - 1)); return { seat, cards: readCards(cards) }; });
        const [passed, out, aced] = [saved.passed, saved.out, saved.aced].map(seats);
        const left = seats([...out, ...aced]);
        const all = [...hands.flat(), ...rest, ...gone, ...pile.flatMap((p) => p.cards)];
        need(['swap', 'play'].includes(phase) && hands.length === SEATS && whole(turn, 0, SEATS - 1));
        need(all.length === this.deck.length && allDifferent(all) && all.every((c) => rules.order.includes(c.rank)));
        const { each } = this;
        const size = (s) => (this.seats.includes(s) ? each : 0);
        if (phase === 'swap') {
          need(this.places && turn === this.places[this.middle] && typeof took === 'boolean');
          need(!pile.length && !gone.length && !passed.length && !left.length && top === -1);
          need(hands.every((h, s) => h.length === size(s) + (took && s === turn ? this.spare : 0)) && rest.length === (took ? 0 : this.spare));
        } else {
          need(rest.length === this.spare && left.length < this.seats.length - 1 && left.every((s) => this.seats.includes(s)));
          need(hands.every((h, s) => h.length <= size(s) && !h.length === (left.includes(s) || !size(s))) && !left.includes(turn) && !passed.includes(turn));
          need(hands.every((h) => h.length !== 1 || h[0].rank !== rules.noFinish));
          need(pile.every((p, i) => sameRank(p.cards) && (!i || (p.cards.length === pile[0].cards.length && beats(rules, rankOf(p.cards), rankOf(pile[i - 1].cards))))));
          need(pile.length ? top === pile.at(-1).seat && turn !== top && !passed.includes(top) : top === -1 && !passed.length);
        }
        Object.assign(this, { phase, turn, took: !!took, top, passed, out, aced, hands, rest, gone, pile, gave: [], result: null });
        return true;
      } catch { return false; }
    }
  }

  // --- Urteil der Gegner ---
  // Chance, dass jemand von others Spielern mindestens k der n noch unbekannten Karten eines Werts hat
  const chances = new Map();
  function held(n, k, others) {
    if (n < k || !others) return 0;
    if (k === 1) return 1;
    const key = n * 100 + k * 10 + others;
    if (!chances.has(key)) {
      let hits = 0;
      for (let i = 0; i < others ** n; i++) {
        const count = Array(others).fill(0);
        for (let j = 0; j < n; j++) count[Math.floor(i / others ** j) % others]++;
        if (Math.max(...count) >= k) hits++;
      }
      chances.set(key, hits / others ** n);
    }
    return chances.get(key);
  }

  // bold: wie gern er hohe Karten für das Ausspielen hergibt. split: Unlust, Paare und Drillinge zu zerreißen. slip: wie oft er den zweitbesten Zug nimmt.
  // blunder: wie oft er richtig patzt, wenn die Lage dazu einlädt.
  const ARSCH_TEMPERS = [{ bold: 0.55, split: 0.1, slip: 0.12, blunder: 0.05 }, { bold: 0.3, split: 0.35, slip: 0.05, blunder: 0.025 }, { bold: 0.9, split: 0.15, slip: 0.07, blunder: 0.02 }, { bold: 0.6, split: 0.3, slip: 0, blunder: 0.009 }];

  // Schätzt eine Hand: Jede Gruppe gleicher Karten ist eine Last, sichere Stiche tragen sich selbst.
  function judge(view) {
    const { rules, hand, seen, others } = view;
    const left = new Map(rules.order.map((r) => [r, SUITS.length]));
    for (const c of [...hand, ...seen]) left.set(c.rank, left.get(c.rank) - 1);
    const n = others.length;
    const memo = new Map();
    const control = (rank, k) => {
      const key = rank + k;
      if (!memo.has(key)) memo.set(key, rules.order.reduce((p, r) => (beats(rules, r, rank) ? p * (1 - held(left.get(r), k, n)) : p), 1));
      return memo.get(key);
    };
    const strength = (rank, k) => 0.6 * control(rank, k) + 0.4 * (height(rules, rank) / (rules.order.length - 1)) ** 2;
    const burden = (cards) => {
      if (!cards.length) return -5;
      let sum = 0;
      for (const [rank, list] of groups(cards)) sum += 1 - 1.5 * strength(rank, list.length);
      return sum;
    };
    return { control, burden };
  }

  // Patzer, wie sie Menschen passieren: ein Zug (null fürs Passen), der spürbar schlechter ist als der beste, oder undefined, wenn die Lage keinen hergibt.
  function blunder(view, rated, stay, rng) {
    const { rules, hand, pile } = view;
    const count = groups(hand);
    const high = (cards) => height(rules, rankOf(cards));
    const highest = Math.max(...rated.map((r) => high(r.cards)));
    const lowest = Math.min(...rated.map((r) => high(r.cards)));
    const best = Math.max(rated[0].worth, stay);
    if (best >= 100) return undefined; // Wer fertig werden kann, sieht das auch.
    const ruined = rated.filter((r) => ruins(rules, hand, r.cards)).map((r) => r.cards);
    if (best >= 50) return ruined[Math.floor(rng() * ruined.length)]; // am Ende mit dem Ass verzockt
    const worse = (worth) => worth < best - 0.3;
    const poor = rated.filter((r) => worse(r.worth) && !ruined.includes(r.cards)).map((r) => r.cards);
    const kinds = [
      poor.filter((cards) => cards.length < count.get(rankOf(cards)).length), // Paar zerrissen
      poor.filter((cards) => high(cards) === highest && highest > lowest && highest >= rules.order.length - 2), // zu früh verheizt
      pile && worse(stay) ? [null] : [], // gepasst, obwohl es gepasst hätte
      ruined,
    ].filter((list) => list.length);
    if (!kinds.length) return undefined;
    const kind = kinds[Math.floor(rng() * kinds.length)];
    return kind[Math.floor(rng() * kind.length)];
  }

  // Zug eines Gegners: Karten oder null fürs Passen
  function decideArsch(view, temper, rng = Math.random) {
    const { rules, hand, pile, others } = view;
    const options = plays(rules, hand, pile);
    if (!options.length) return null;
    const { control, burden } = judge(view);
    const count = groups(hand);
    const near = Math.min(...others.map((o) => o.count)); // Gleich ist jemand fertig
    const rate = (cards) => {
      const rest = hand.filter((c) => !cards.includes(c));
      if (ruins(rules, hand, cards)) return -100;
      if (!rest.length) return 100;
      const wins = control(rankOf(cards), cards.length);
      // Sicherer Stich, danach geht der Rest auf einmal weg
      if (wins > 0.99 && groups(rest).size === 1 && rest[0].rank !== rules.noFinish) return 50;
      const bad = rest.every((c) => c.rank === rules.noFinish) ? 20 : 0; // nur noch Asse
      const torn = cards.length < count.get(rankOf(cards)).length ? temper.split : 0;
      // Ist jemand fast fertig, hilft es, viele Karten auf einmal zu verlangen.
      const block = !pile && near <= cards.length - 1 ? 0.4 : 0;
      return -burden(rest) + wins * temper.bold - torn + block - bad;
    };
    const rated = options.map((cards) => ({ cards, worth: rate(cards) })).sort((a, b) => b.worth - a.worth);
    const top = rated[0];
    if (rng() < temper.blunder) {
      const wrong = blunder(view, rated, pile ? -burden(hand) : -Infinity, rng);
      if (wrong !== undefined) return wrong;
    }
    if (pile) {
      const hurry = near <= 2 ? 0.45 : near <= 4 ? 0.2 : 0;
      if (top.worth < -burden(hand) - 0.05 - hurry) return null;
    }
    if (top.worth < 50 && rated.length > 1 && rng() < temper.slip) return rated[1].worth > top.worth - 0.8 ? rated[1].cards : top.cards;
    return top.cards;
  }
  // Welche n Karten legt der Mittelmann ab? Die, ohne die der Rest am besten dasteht.
  function chooseLay(view, n) {
    const { burden } = judge(view);
    let best = null;
    const go = (from, picked) => {
      if (picked.length === n) {
        const worth = -burden(view.hand.filter((c) => !picked.includes(c)));
        if (!best || worth > best.worth + 1e-9) best = { worth, picked };
        return;
      }
      for (let i = from; i < view.hand.length; i++) go(i + 1, [...picked, view.hand[i]]);
    };
    go(0, []);
    return best.picked;
  }

  // „einen König“, „zwei Könige“, im vierten Fall
  const COUNTS = ['', '', 'zwei', 'drei', 'vier'];
  const WORDS = { 7: ['eine Sieben', 'Siebenen'], 8: ['eine Acht', 'Achten'], 9: ['eine Neun', 'Neunen'], 10: ['eine Zehn', 'Zehnen'], B: ['einen Buben', 'Buben'], D: ['eine Dame', 'Damen'], K: ['einen König', 'Könige'], A: ['ein Ass', 'Asse'] };
  const cardWords = (rank, n) => (n === 1 ? WORDS[rank][0] : `${COUNTS[n]} ${WORDS[rank][1]}`);

  Object.assign(BJ, { Arsch, ARSCH_RULES: RULES, ARSCH_TITLES: TITLES, ARSCH_TEMPERS, arschPlays: plays, decideArsch, chooseLay, cardWords });
}
