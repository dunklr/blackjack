// Arschloch ohne Grafik: verteilen, tauschen, ablegen, Plätze. Dazu das Urteil der Gegner.
globalThis.BJ = globalThis.BJ || {};
{
  const SEATS = 5;
  const { SUITS, need, whole, allDifferent, packCards, readCards } = BJ;

  // Max' Hausregeln. Was sich ändern könnte, steht nur hier.
  const RULES = {
    order: ['7', '8', '9', '10', 'B', 'D', 'K', 'A'], // niedrig nach hoch
    suits: ['schellen', 'herz', 'laub', 'eichel'], // wie beim Skat: Karo, Herz, Pik, Kreuz. Die niedrigste vorhandene 7 beginnt die erste Runde.
    swap: [2, 1], // König und Arschloch, Vizekönig und Vize-Arschloch
    noFinish: 'A', // Wer damit endet, ist automatisch Arschloch
  };
  const TITLES = ['König', 'Vizekönig', 'Mittelmann', 'Vize-Arschloch', 'Arschloch'];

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

  // Eine Runde. places: Reihenfolge der letzten Runde (Platz des Königs zuerst), null in der ersten.
  // Fremde Karten bleiben hier drin: Gegner bekommen nur view().
  class Arsch {
    constructor(places = null, rng = Math.random, rules = RULES) {
      Object.assign(this, { rng, rules, places: places && [...places], phase: 'idle' }); // idle, swap, play, done
      this.reset();
    }

    reset() {
      Object.assign(this, {
        hands: Array.from({ length: SEATS }, () => []), rest: [], gone: [], pile: [], passed: [], out: [], aced: [], // out: fertig, aced: mit einem Ass hängen geblieben
        top: -1, turn: -1, step: 0, gave: [], took: false, result: null,
      });
    }

    get deck() { return this.rules.order.flatMap((rank) => SUITS.map((suit) => ({ suit, rank }))); }
    get active() { return [0, 1, 2, 3, 4].filter((s) => !this.left(s)); }
    left(s) { return this.out.includes(s) || this.aced.includes(s); }
    get need() { return this.pile.length ? { rank: rankOf(this.pile.at(-1).cards), count: this.pile.at(-1).cards.length } : null; }
    sort() { this.hands = this.hands.map((h) => sorted(this.rules, h)); }

    start() {
      if (this.phase !== 'idle' && this.phase !== 'done') throw new Error('Runde läuft');
      if (this.phase === 'done') this.places = this.result;
      this.reset();
      const deck = this.deck;
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      const each = Math.floor(deck.length / SEATS);
      this.hands = this.hands.map((_, s) => deck.slice(s * each, (s + 1) * each));
      this.rest = deck.slice(SEATS * each);
      this.sort();
      if (!this.places) { this.begin(); return; }
      // Die Unteren geben ihre besten Karten ab. Was sie zurückbekommen, suchen die Oberen aus.
      this.phase = 'swap';
      this.gave = this.rules.swap.map((n, i) => {
        const from = this.places[SEATS - 1 - i];
        const cards = this.hands[from].slice(-n);
        this.move(cards, from, this.places[i]);
        return cards;
      });
      this.sort();
      this.turn = this.steps[0].seat;
    }
    // In der ersten Runde fängt an, wer die Karo 7 hat, danach das Arschloch. Liegt die Karo 7 bei den übrigen Karten, zählt die nächste 7.
    begin() {
      const { rules, hands, places } = this;
      this.turn = places ? places[SEATS - 1] : rules.suits.map((suit) => hands.findIndex((h) => h.some((c) => c.suit === suit && c.rank === rules.order[0]))).find((s) => s >= 0);
      this.phase = 'play';
    }
    move(cards, from, to) {
      this.hands[from] = this.hands[from].filter((c) => !cards.includes(c));
      this.hands[to] = [...this.hands[to], ...cards];
    }
    // Wer beim Tauschen nacheinander entscheidet
    get steps() {
      const { places, rules } = this;
      const list = rules.swap.map((n, i) => ({ seat: places[i], to: places[SEATS - 1 - i], n }));
      list.push({ seat: places[2], to: null, n: this.deck.length % SEATS });
      return list;
    }
    get swap() { return this.phase === 'swap' ? this.steps[this.step] : null; }

    // Der Mittelmann nimmt die übrigen Karten auf oder lässt sie liegen.
    take(yes) {
      const s = this.swap;
      if (!s || s.to !== null || this.took) throw new Error('Nichts aufzunehmen');
      if (!yes) { this.next(); return; }
      this.took = true;
      this.hands[s.seat] = sorted(this.rules, [...this.hands[s.seat], ...this.rest]);
      this.rest = [];
    }
    // Karten zurückgeben oder als Mittelmann ablegen
    give(cards) {
      const s = this.swap;
      const hand = s && this.hands[s.seat];
      if (!s || (s.to === null && !this.took) || cards.length !== s.n || new Set(cards).size !== s.n || !cards.every((c) => hand.includes(c))) throw new Error('Tausch nicht erlaubt');
      if (s.to === null) {
        this.hands[s.seat] = hand.filter((c) => !cards.includes(c));
        this.rest = [...cards];
      } else { this.move(cards, s.seat, s.to); this.sort(); }
      this.next();
    }
    next() {
      this.step++;
      if (this.step < this.steps.length) this.turn = this.swap.seat;
      else this.begin();
    }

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
      const { phase, turn, step, took, top, passed, out, aced, hands, rest, gone, pile, gave } = this;
      return {
        phase, turn, step, took, top, passed: [...passed], out: [...out], aced: [...aced], hands: hands.map(packCards), rest: packCards(rest), gone: packCards(gone),
        pile: pile.map((p) => ({ seat: p.seat, cards: packCards(p.cards) })), gave: gave.map(packCards),
      };
    }
    // Setzt eine gespeicherte Runde fort. Gibt zurück, ob das ging.
    revive(saved) {
      try {
        const { phase, turn, step, took, top } = saved;
        const { rules } = this;
        const seats = (list) => { need(Array.isArray(list) && new Set(list).size === list.length && list.every((s) => whole(s, 0, SEATS - 1))); return [...list]; };
        const hands = saved.hands.map((h) => sorted(rules, readCards(h)));
        const [rest, gone] = [saved.rest, saved.gone].map(readCards);
        const pile = saved.pile.map(({ seat, cards }) => { need(whole(seat, 0, SEATS - 1)); return { seat, cards: readCards(cards) }; });
        const gave = saved.gave.map(readCards);
        const [passed, out, aced] = [saved.passed, saved.out, saved.aced].map(seats);
        const left = seats([...out, ...aced]);
        const all = [...hands.flat(), ...rest, ...gone, ...pile.flatMap((p) => p.cards)];
        need(['swap', 'play'].includes(phase) && hands.length === SEATS && whole(turn, 0, SEATS - 1));
        need(all.length === this.deck.length && allDifferent(all) && all.every((c) => rules.order.includes(c.rank)));
        need(gave.length === (this.places ? rules.swap.length : 0));
        const each = Math.floor(this.deck.length / SEATS);
        if (phase === 'swap') {
          need(this.places);
          const { steps } = this;
          need(whole(step, 0, steps.length - 1) && turn === steps[step].seat && typeof took === 'boolean' && (!took || steps[step].to === null));
          need(!pile.length && !gone.length && !passed.length && !left.length && top === -1);
          const count = Array(SEATS).fill(each);
          steps.slice(step).forEach((s) => { if (s.to !== null) { count[s.seat] += s.n; count[s.to] -= s.n; } else if (took) count[s.seat] += s.n; });
          need(hands.every((h, s) => h.length === count[s]) && rest.length === (took ? 0 : this.deck.length % SEATS));
        } else {
          need(rest.length === this.deck.length % SEATS && left.length < SEATS - 1);
          need(hands.every((h, s) => h.length <= each && !h.length === left.includes(s)) && !left.includes(turn) && !passed.includes(turn));
          need(hands.every((h) => h.length !== 1 || h[0].rank !== rules.noFinish));
          need(pile.every((p, i) => sameRank(p.cards) && (!i || (p.cards.length === pile[0].cards.length && beats(rules, rankOf(p.cards), rankOf(pile[i - 1].cards))))));
          need(pile.length ? top === pile.at(-1).seat && turn !== top && !passed.includes(top) : top === -1 && !passed.length);
        }
        Object.assign(this, { phase, turn, step, took: !!took, top, passed, out, aced, hands, rest, gone, pile, gave, result: null });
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

  // bold: wie gern er hohe Karten für das Ausspielen hergibt. split: Unlust, Paare und Drillinge zu zerreißen. slip: wie oft er danebengreift.
  const ARSCH_TEMPERS = [{ bold: 0.55, split: 0.1, slip: 0.12 }, { bold: 0.3, split: 0.35, slip: 0.05 }, { bold: 0.9, split: 0.15, slip: 0.07 }, { bold: 0.6, split: 0.3, slip: 0 }];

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
    if (pile) {
      const hurry = near <= 2 ? 0.45 : near <= 4 ? 0.2 : 0;
      if (top.worth < -burden(hand) - 0.05 - hurry) return null;
    }
    if (top.worth < 50 && rated.length > 1 && rng() < temper.slip) return rated[1].worth > top.worth - 0.8 ? rated[1].cards : top.cards;
    return top.cards;
  }
  // Welche n Karten gibt er her? Die, ohne die der Rest am besten dasteht.
  function chooseGift(view, n) {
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

  Object.assign(BJ, { Arsch, ARSCH_RULES: RULES, ARSCH_TITLES: TITLES, ARSCH_TEMPERS, arschPlays: plays, decideArsch, chooseGift, cardWords });
}
