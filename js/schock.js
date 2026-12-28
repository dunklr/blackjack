// Schocken ohne Grafik: drei Würfel, 13 Deckel, zwei Hälften und ein Finale. Dazu das Urteil der Gegner.
globalThis.BJ = globalThis.BJ || {};
{
  const LIDS = 13;
  const SEATS = 5;
  const THROWS = 3;

  // Wert eines Wurfs. value vergleicht, lids sind die Deckel, die der Verlierer der Runde dafür bekommt.
  function rate(dice) {
    const [a, b, c] = [...dice].sort((x, y) => y - x);
    if (a === 1) return { value: 1000, lids: LIDS, name: 'Schock aus' };
    if (b === 1) return { value: 900 + a, lids: a, name: `Schock ${a}` };
    if (a === c) return { value: 800 + a, lids: 3, name: `General ${a}` };
    if (a === b + 1 && b === c + 1) return { value: 700 + a, lids: 2, name: `Straße ${c}-${b}-${a}` };
    return { value: a * 100 + b * 10 + c, lids: 1, name: `${a}-${b}-${c}` };
  }

  // Die Partie. Wer die Hälfte mitspielt, steht in field. Ist der Stapel leer, ist ohne Deckel raus.
  // dice und rng bleiben hier drin: Gegner bekommen nur view().
  class Schock {
    constructor({ lids, pile, lost, begin } = {}, rng = Math.random) {
      this.rng = rng;
      this.lost = [...(lost || [])]; // Verlierer der bisherigen Hälften
      this.begin = begin ?? Math.floor(rng() * SEATS);
      this.lids = lids ? [...lids] : Array(SEATS).fill(0);
      this.pile = pile ?? LIDS;
      this.players = Array.from({ length: SEATS }, () => ({ dice: [], out: 0, used: 0 }));
      this.phase = 'idle'; // idle, call, roll, show, done
      this.turn = -1;
      this.result = null;
    }

    get final() { return this.lost.length === 2; }

    get field() {
      const all = this.final ? [...this.lost].sort() : [0, 1, 2, 3, 4];
      return all.filter((s) => this.pile > 0 || this.lids[s] > 0);
    }

    // Neue Runde: Der Verlierer der letzten beginnt und darf „Dunkel im Ersten“ ansagen.
    start() {
      if (this.phase !== 'idle' && this.phase !== 'done') throw new Error('Runde läuft');
      const { field } = this;
      while (!field.includes(this.begin)) this.begin = (this.begin + 1) % SEATS;
      const at = field.indexOf(this.begin);
      this.order = [...field.slice(at), ...field.slice(0, at)];
      this.players = this.players.map(() => ({ dice: [], out: 0, used: 0 }));
      this.dark = false;
      this.limit = THROWS;
      this.result = null;
      this.turn = this.begin;
      this.phase = 'call';
    }

    call(dark) {
      if (this.phase !== 'call') throw new Error('Keine Ansage möglich');
      this.dark = !!dark;
      if (dark) this.limit = 1;
      this.phase = 'roll';
    }

    die() { return 1 + Math.floor(this.rng() * 6); }

    // Was darf turn? keep: so viele Einsen dürfen draußen bleiben, turnSix: zwei Sechsen dürfen zu einer Eins werden.
    get options() {
      const p = this.players[this.turn];
      const more = this.phase === 'roll' && p.used < this.limit;
      return {
        roll: more, stay: this.phase === 'roll' && p.used > 0 && !this.dark,
        keep: p.dice.filter((d) => d === 1).length,
        turnSix: more && p.dice.filter((d) => d === 6).length >= 2,
      };
    }

    // Würfeln. Einsen darf man liegen lassen, zwei Sechsen gegen eine Eins tauschen, der Rest kommt in den Becher.
    roll(keep = 0, turnSix = false) {
      const o = this.options;
      const p = this.players[this.turn];
      const out = keep + (turnSix ? 1 : 0);
      if (!o.roll || !Number.isInteger(keep) || keep < 0 || keep > o.keep || (turnSix && !o.turnSix) || out > 2) throw new Error('Wurf nicht erlaubt');
      p.out = out;
      p.dice = Array.from({ length: 3 }, (_, i) => (i < out ? 1 : this.die()));
      p.used++;
      if (this.dark) this.pass();
    }

    stay() {
      if (!this.options.stay) throw new Error('Stehen lassen nicht möglich');
      // Der Erste gibt vor, wie oft die anderen höchstens würfeln.
      if (this.turn === this.begin) this.limit = this.players[this.turn].used;
      this.pass();
    }

    pass() {
      const next = this.order[this.order.indexOf(this.turn) + 1];
      if (next === undefined) { this.phase = 'show'; this.turn = -1; } else this.turn = next;
    }

    // Aufdecken und Deckel verteilen. Bei gleichem Wurf ist schlechter dran, wer später gewürfelt hat.
    settle() {
      if (this.phase !== 'show') throw new Error('Noch nicht alle fertig');
      const { order, dark, lids } = this;
      const rated = this.players.map((p) => (p.used ? rate(p.dice) : null));
      let best = order[0];
      let worst = order[0];
      for (const s of order.slice(1)) {
        if (rated[s].value > rated[best].value) best = s;
        if (rated[s].value <= rated[worst].value) worst = s;
      }
      const all = rated[best].value === 1000;
      const worth = rated[best].lids * (dark ? 2 : 1);
      const from = this.pile ? 'pile' : best;
      let moved;
      if (all) {
        // Schock aus: Die Hälfte ist sofort verloren, egal wo die Deckel gerade liegen.
        moved = LIDS - lids[worst];
        lids.fill(0);
        lids[worst] = LIDS;
        this.pile = 0;
      } else {
        moved = Math.min(worth, this.pile || lids[best]);
        if (from === 'pile') this.pile -= moved;
        else lids[best] -= moved;
        lids[worst] += moved;
      }
      const loser = lids[worst] === LIDS ? worst : null;
      this.begin = worst;
      let match = null;
      const half = this.lost.length + 1;
      if (loser !== null) {
        this.lost.push(loser);
        // Zweimal derselbe oder das Finale verloren: Die Partie ist aus.
        if (this.lost.length === 3 || (this.lost.length === 2 && this.lost[0] === loser)) match = loser;
      }
      this.result = { best, worst, rated, worth, moved, from, all, half, loser, match, field: loser === null ? this.field : [] };
      this.phase = 'done';
      return this.result;
    }

    // Nach einer verlorenen Hälfte kommen alle Deckel zurück auf den Stapel.
    nextHalf() {
      this.lids.fill(0);
      this.pile = LIDS;
      this.phase = 'idle';
    }

    // Was ein Platz sehen kann: die eigenen Würfel (nicht beim dunklen Wurf), Würfe, liegende Einsen und Deckel.
    view(seat) {
      const me = this.players[seat];
      return {
        dice: this.dark ? [] : [...me.dice], used: me.used, limit: this.limit, first: seat === this.begin,
        pile: this.pile, lids: this.lids[seat], most: Math.max(...this.order.filter((s) => s !== seat).map((s) => this.lids[s])),
        others: this.order.filter((s) => s !== seat).map((s) => ({ used: this.players[s].used, out: this.players[s].out })),
      };
    }
  }

  // --- Urteil der Gegner ---
  const ROLLS = [1, 2, 3].map((n) => {
    // alle Ergebnisse von n Würfeln, gleiche zusammengefasst: [Würfel absteigend, Häufigkeit]
    const seen = new Map();
    for (let i = 0; i < 6 ** n; i++) {
      const d = Array.from({ length: n }, (_, k) => 1 + (Math.floor(i / 6 ** k) % 6)).sort((a, b) => b - a);
      seen.set(d.join(''), [d, (seen.get(d.join(''))?.[1] || 0) + 1]);
    }
    return [...seen.values()].map(([d, c]) => [d, c / 6 ** n]);
  });

  // Bester Zug aus einer Lage. stop(value, used) bewertet das Stehenlassen, danach wird zurückgerechnet.
  function solver(limit, stop) {
    const memo = new Map();
    function best(dice, used) {
      const key = [...dice].sort().join('') + used;
      if (memo.has(key)) return memo.get(key);
      let top = { move: 'stay', worth: stop(rate(dice).value, used) };
      if (used < limit) {
        const ones = dice.filter((d) => d === 1).length;
        const sixes = dice.filter((d) => d === 6).length;
        for (const turnSix of sixes >= 2 ? [false, true] : [false]) {
          for (let keep = 0; keep <= ones && keep + turnSix < 3; keep++) {
            const out = keep + turnSix;
            let worth = 0;
            for (const [d, chance] of ROLLS[2 - out]) worth += chance * best([...Array(out).fill(1), ...d], used + 1).worth;
            if (worth > top.worth + 1e-9) top = { move: 'roll', keep, turnSix, worth };
          }
        }
      }
      memo.set(key, top);
      return top;
    }
    return best;
  }

  // Verteilung der Endwerte eines vernünftigen Spielers mit höchstens limit Würfen: [Wert, Chance]
  let spreads = null;
  const below = (spread, value) => spread.reduce((sum, [v, c]) => sum + (v < value ? c : v === value ? c / 2 : 0), 0);
  function spreadOf(limit) {
    if (spreads) return spreads[limit];
    const run = (max, best) => {
      const sum = new Map();
      const go = (dice, used, chance) => {
        const m = best ? best(dice, used) : { move: 'stay' };
        if (m.move === 'stay') { const { value } = rate(dice); sum.set(value, (sum.get(value) || 0) + chance); return; }
        const out = m.keep + m.turnSix;
        for (const [d, c] of ROLLS[2 - out]) go([...Array(out).fill(1), ...d], used + 1, chance * c);
      };
      for (const [d, c] of ROLLS[2]) go(d, 1, c);
      return [...sum];
    };
    const made = [null, run(1)];
    for (let t = 2; t <= THROWS; t++) {
      let s = made[t - 1];
      for (let i = 0; i < 3; i++) {
        const known = s;
        const memo = new Map();
        s = run(t, solver(t, (v) => {
          if (!memo.has(v)) memo.set(v, -((1 - below(known, v)) ** 3) + 0.15 * below(known, v) ** 3);
          return memo.get(v);
        }));
      }
      made.push(s);
    }
    spreads = made;
    return spreads[limit];
  }

  // greed: wie sehr der Gegner den höchsten Wurf will, dark: Lust auf „Dunkel im Ersten“
  const SCHOCK_TEMPERS = [{ greed: 0.2, dark: 0.16 }, { greed: 0.05, dark: 0.05 }, { greed: 0.6, dark: 0.3 }, { greed: 0.15, dark: 0.1 }];

  // Verlieren kostet Deckel, gewinnen bringt erst etwas, wenn der Stapel leer ist.
  function decideSchock(view, temper) {
    const { dice, used, limit, first, others, pile } = view;
    const gain = temper.greed * (pile ? 0.4 : 1.6);
    const memo = new Map();
    const chance = (value, t) => others.map((o) => {
      const all = spreadOf(t);
      // Zwei Einsen auf dem Tisch heißen mindestens Schock.
      const sure = o.out === 2 ? all.filter(([v]) => v > 900) : all;
      return below(sure, value) / sure.reduce((s, [, c]) => s + c, 0);
    });
    const stop = (value, n) => {
      const t = first ? n : limit; // Der Erste begrenzt mit dem Stehenlassen auch die anderen
      const key = value * 10 + t;
      if (!memo.has(key)) {
        const p = chance(value, t);
        memo.set(key, -p.reduce((a, x) => a * (1 - x), 1) + gain * p.reduce((a, x) => a * x, 1));
      }
      return memo.get(key);
    };
    return solver(limit, stop)(dice, used);
  }
  // Wer wenig Deckel hat, traut sich eher.
  const callsDark = (view, temper, rng = Math.random) => rng() < temper.dark * (view.lids < view.most ? 1.5 : 0.6);

  Object.assign(BJ, { Schock, SCHOCK_LIDS: LIDS, SCHOCK_TEMPERS, rateDice: rate, decideSchock, callsDark });
}
