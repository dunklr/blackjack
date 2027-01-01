// Schocken ohne Grafik: drei Würfel, 13 Deckel, zwei Hälften und ein Finale. Dazu das Urteil der Gegner.
globalThis.BJ = globalThis.BJ || {};
{
  const LIDS = 13;
  const SEATS = 5;
  const THROWS = 3;
  const { need, whole } = BJ;

  // Wert eines Wurfs. value vergleicht, lids sind die Deckel, die der Verlierer der Runde dafür bekommt.
  // General und Straße zählen nur, wenn alle drei Würfel aus einem Wurf stammen (whole). Ein Schock darf zusammengesetzt sein.
  function rate(dice, whole = true) {
    const [a, b, c] = [...dice].sort((x, y) => y - x);
    if (a === 1) return { value: 1000, lids: LIDS, name: 'Schock aus' };
    if (b === 1) return { value: 900 + a, lids: a, name: `Schock ${a}` };
    if (whole && a === c) return { value: 800 + a, lids: 3, name: `General ${a}` };
    if (whole && a === b + 1 && b === c + 1) return { value: 700 + a, lids: 2, name: `Straße ${c}-${b}-${a}` };
    return { value: a * 100 + b * 10 + c, lids: 1, name: `${a}-${b}-${c}` };
  }

  // Die Partie. Wer die Hälfte mitspielt, steht in field. Ist der Stapel leer, ist ohne Deckel raus.
  // Verdeckte Würfe und rng bleiben hier drin: Gegner bekommen nur view().
  class Schock {
    // seats: besetzte Plätze
    constructor({ lids, pile, lost, begin, seats } = {}, rng = Math.random) {
      this.seats = seats ? [...seats] : [0, 1, 2, 3, 4];
      this.rng = rng;
      this.lost = [...(lost || [])]; // Verlierer der bisherigen Hälften
      this.begin = begin ?? Math.floor(rng() * SEATS);
      this.lids = lids ? [...lids] : Array(SEATS).fill(0);
      this.pile = pile ?? LIDS;
      this.players = Array.from({ length: SEATS }, () => ({ dice: [], from: [], out: [], held: [], used: 0 }));
      this.phase = 'idle'; // idle, call, roll, show, done
      this.turn = -1;
      this.result = null;
    }

    // Die laufende Runde zum Speichern. Deckel und verlorene Hälften stehen im Spielstand der Partie.
    pack() {
      const { phase, turn, order, begin, dark, limit, players } = this;
      return { phase, turn, order: [...order], begin, dark, limit, players: players.map(({ dice, from, out, held, used }) => ({ dice: [...dice], from: [...from], out: [...out], held: [...held], used })) };
    }

    // Setzt eine gespeicherte Runde dieser Partie fort. Gibt zurück, ob das ging.
    // apart: auch ohne dich, am gemeinsamen Tisch kannst du ausgeschieden sein.
    revive(saved, apart = false) {
      try {
        const { phase, turn, order, begin, dark, limit } = saved;
        const { field } = this;
        need(['call', 'roll', 'show'].includes(phase) && field.includes(begin) && whole(limit, 1, THROWS));
        const at = field.indexOf(begin);
        need([...field.slice(at), ...field.slice(0, at)].join() === order.join() && (apart || order.includes(0)));
        need(phase === 'show' ? turn === -1 : phase === 'call' ? turn === begin : order.includes(turn));
        const players = saved.players.map(({ dice, from, out, held, used }) => ({ dice: [...dice], from: [...from], out: [...out], held: held.map(Boolean), used }));
        need(players.length === SEATS);
        players.forEach((p, seat) => {
          // Wer vor dem Platz am Zug sitzt, hat gewürfelt, wer danach kommt, noch nicht.
          const place = order.indexOf(seat);
          const now = phase === 'show' ? SEATS : order.indexOf(turn);
          need(whole(p.used, place >= 0 && place < now ? 1 : 0, place < 0 || place > now || phase === 'call' ? 0 : limit));
          const n = p.used ? 3 : 0;
          need(p.dice.length === n && p.from.length === n && p.held.length === n && p.dice.every((d) => whole(d, 1, 6)) && p.from.every((f) => whole(f, 1, p.used)));
          need(p.out.join() === p.dice.filter((_, i) => p.held[i]).join() && p.out.length < 3);
        });
        Object.assign(this, { phase, turn, order: [...order], begin, dark: !!dark, limit, players, result: null });
        return true;
      } catch { return false; }
    }

    get final() { return this.lost.length === 2; }

    // Wer Deckel hat oder eine Hälfte verloren hat, wird bis zum Ende der Hälfte oder der Partie gebraucht.
    get bound() { return this.seats.filter((s) => this.lids[s] > 0 || this.lost.includes(s)); }
    get field() {
      const all = this.final ? [...this.lost].sort() : this.seats;
      return all.filter((s) => this.pile > 0 || this.lids[s] > 0);
    }

    // Neue Runde: Der Verlierer der letzten beginnt und darf „Dunkel im Ersten“ ansagen.
    start() {
      if (this.phase !== 'idle' && this.phase !== 'done') throw new Error('Runde läuft');
      const { field } = this;
      if (field.length < 2) throw new Error('Zu wenige Mitspieler');
      for (let i = 1; i < SEATS && !field.includes(this.begin); i++) this.begin = (this.begin + 1) % SEATS;
      const at = field.indexOf(this.begin);
      this.order = [...field.slice(at), ...field.slice(0, at)];
      this.players = this.players.map(() => ({ dice: [], from: [], out: [], held: [], used: 0 }));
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

    // Der letzte erlaubte Wurf bleibt auch für den Werfer verdeckt, bis alle aufdecken. Der Erste legt die Zahl
    // erst mit dem Stehenlassen fest, sein erster und zweiter Wurf liegen dann schon offen.
    blind(seat) {
      const { used } = this.players[seat];
      return this.dark || used === THROWS || (seat !== this.begin && used === this.limit);
    }

    // Jeder andere Wurf liegt für alle offen, egal wer ihn geworfen hat. Wer früher aufhört, zeigt also, was er hat.
    open(seat) { return !this.blind(seat); }

    // Plätze der Sechsen, von denen eine zur Eins werden darf: mindestens zwei müssen aus demselben Wurf stammen.
    sixes(seat) {
      const { dice, from } = this.players[seat];
      return [0, 1, 2].filter((i) => dice[i] === 6 && dice.some((d, k) => k !== i && d === 6 && from[k] === from[i]));
    }

    whole(seat) { return !this.players[seat].held.some(Boolean); }

    die() { return 1 + Math.floor(this.rng() * 6); }

    get options() {
      const p = this.players[this.turn];
      const more = this.phase === 'roll' && p.used < this.limit;
      return {
        roll: more, stay: this.phase === 'roll' && p.used > 0 && !this.dark,
        sixes: more ? this.sixes(this.turn) : [],
      };
    }

    // Würfeln. hold: Plätze der Würfel, die offen liegen bleiben. six: Platz einer Sechs, die zur Eins wird
    // und auch liegen bleibt (siehe sixes). Mindestens ein Würfel kommt in den Becher.
    roll(hold = [], six = -1) {
      const o = this.options;
      const p = this.players[this.turn];
      const stay = new Set(six < 0 ? hold : [...hold, six]);
      const fits = stay.size === hold.length + (six < 0 ? 0 : 1) && stay.size < 3 && [...stay].every((i) => p.dice[i]);
      if (!o.roll || !fits || (six >= 0 && !o.sixes.includes(six))) throw new Error('Wurf nicht erlaubt');
      p.dice = [0, 1, 2].map((i) => (i === six ? 1 : stay.has(i) ? p.dice[i] : this.die()));
      p.out = [...stay].sort().map((i) => p.dice[i]);
      p.held = [0, 1, 2].map((i) => stay.has(i));
      p.used++;
      p.from = [0, 1, 2].map((i) => (stay.has(i) ? p.from[i] : p.used)); // aus dem wievielten Wurf
      if (this.blind(this.turn)) this.pass(); // Es gibt nichts mehr zu entscheiden
    }

    // Der Erste gibt damit vor, wie oft die anderen höchstens würfeln.
    stay() {
      if (!this.options.stay) throw new Error('Stehen lassen nicht möglich');
      if (this.turn === this.begin) this.limit = this.players[this.turn].used;
      this.pass();
    }

    pass() {
      const next = this.order[this.order.indexOf(this.turn) + 1];
      if (next === undefined) { this.phase = 'show'; this.turn = -1; } else this.turn = next;
    }

    // Aufdecken und Deckel verteilen. „Mit ist Shit“: Bei gleichem Wurf zählt der frühere mehr.
    settle() {
      if (this.phase !== 'show') throw new Error('Noch nicht alle fertig');
      const { order, dark, lids } = this;
      const rated = this.players.map((p, s) => (p.used ? rate(p.dice, this.whole(s)) : null));
      let best = order[0];
      let worst = order[0];
      for (const s of order.slice(1)) {
        if (rated[s].value > rated[best].value) best = s;
        if (rated[s].value <= rated[worst].value) worst = s;
      }
      // Wer denselben schlechtesten Wurf schon vorher hatte und deshalb davonkommt, sonst null
      const shit = order.find((s) => s !== worst && rated[s].value === rated[worst].value) ?? null;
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
      this.result = { best, worst, shit, rated, worth, moved, from, all, half, loser, match, field: loser === null ? this.field : [] };
      this.phase = 'done';
      return this.result;
    }

    // Nach einer verlorenen Hälfte kommen alle Deckel zurück auf den Stapel.
    nextHalf() {
      this.lids.fill(0);
      this.pile = LIDS;
      this.phase = 'idle';
    }

    // Was ein Platz sehen kann: alle offenen Würfe, von verdeckten nur die Würfel,
    // die neben dem Becher liegen, und die Deckel.
    view(seat) {
      const me = this.players[seat];
      return {
        dice: this.blind(seat) ? [] : [...me.dice], sixes: this.blind(seat) ? [] : this.sixes(seat), whole: this.whole(seat), used: me.used, limit: this.limit, first: seat === this.begin,
        pile: this.pile, lids: this.lids[seat], most: Math.max(...this.order.filter((s) => s !== seat).map((s) => this.lids[s])),
        others: this.order.filter((s) => s !== seat).map((s) => {
          const p = this.players[s];
          return { used: p.used, dice: [...(this.open(s) ? p.dice : p.out)], whole: this.whole(s), before: this.order.indexOf(s) < this.order.indexOf(seat) };
        }),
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

  // Was von drei Würfeln (absteigend) liegen bleiben kann: höchstens zwei, gleiche Auswahl nur einmal.
  const picks = new Map();
  // pair: Zwei Sechsen stammen aus einem Wurf, eine davon darf zur Eins werden.
  function choices(dice, pair) {
    const key = dice.join('') + pair;
    if (picks.has(key)) return picks.get(key);
    const list = new Map();
    for (const six of pair ? [-1, 0] : [-1]) {
      for (let bits = 0; bits < 8; bits++) {
        const hold = [0, 1, 2].filter((i) => bits >> i & 1);
        if (hold.includes(six) || hold.length + (six < 0 ? 0 : 1) > 2) continue;
        const kept = hold.map((i) => dice[i]);
        if (six >= 0) kept.push(1);
        list.set(`${six}:${[...kept].sort().join('')}`, { hold, six, kept });
      }
    }
    picks.set(key, [...list.values()]);
    return picks.get(key);
  }
  const pairOf = (dice) => dice[1] === 6; // dice aus einem Wurf, absteigend
  // Nach dem Zug c und dem Wurf d: Ein neues Paar ist gefallen oder das alte liegt noch.
  const pairNext = (pair, c, d) => pairOf(d) || (pair && pairOf(c.kept));
  const falling = (dice) => dice.sort((a, b) => b - a);

  // Bester Zug aus einer Lage. stop(value, used) bewertet das Stehenlassen, danach wird zurückgerechnet.
  function solver(limit, stop) {
    const memo = new Map();
    function best(sorted, used, whole, pair) {
      const key = (sorted[0] * 100 + sorted[1] * 10 + sorted[2]) * 100 + used * 10 + (whole ? 1 : 0) + (pair ? 2 : 0);
      if (memo.has(key)) return memo.get(key);
      let top = { move: 'stay', worth: stop(rate(sorted, whole).value, used) };
      if (used < limit) {
        const seen = new Map(); // gleiche Auswahl, gleicher Wert
        for (const c of choices(sorted, pair)) {
          const id = [...c.kept].sort().join('');
          if (!seen.has(id)) seen.set(id, ROLLS[2 - c.kept.length].reduce((sum, [d, chance]) => sum + chance * best(falling([...c.kept, ...d]), used + 1, !c.kept.length, pairNext(pair, c, d)).worth, 0));
          if (seen.get(id) > top.worth + 1e-9) top = { move: 'roll', ...c, worth: seen.get(id) };
        }
      }
      memo.set(key, top);
      return top;
    }
    return best;
  }

  // Verteilung der Endwerte eines vernünftigen Spielers mit höchstens limit Würfen: [Wert, Chance]
  let spreads = null;
  // Chance, dass value besser ist. tie ist der Anteil, zu dem ein gleicher Wurf dafür zählt.
  const below = (spread, value, tie = 0.5) => spread.reduce((sum, [v, c]) => sum + (v < value ? c : v === value ? c * tie : 0), 0);
  function spreadOf(limit) {
    if (spreads) return spreads[limit];
    const run = (best) => {
      const sum = new Map();
      const go = (dice, used, chance, whole, pair) => {
        const m = best ? best(dice, used, whole, pair) : { move: 'stay' };
        if (m.move === 'stay') { const { value } = rate(dice, whole); sum.set(value, (sum.get(value) || 0) + chance); return; }
        for (const [d, c] of ROLLS[2 - m.kept.length]) go(falling([...m.kept, ...d]), used + 1, chance * c, !m.kept.length, pairNext(pair, m, d));
      };
      for (const [d, c] of ROLLS[2]) go(d, 1, c, true, pairOf(d));
      return [...sum];
    };
    const made = [null, run()];
    for (let t = 2; t <= THROWS; t++) {
      let s = made[t - 1];
      for (let i = 0; i < 3; i++) {
        const known = s;
        const memo = new Map();
        s = run(solver(t, (v) => {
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
  // play: Unlust, als Erster nach einem Wurf Schluss zu machen. Rechnerisch lohnt sich das oft, macht die Runden aber eintönig.
  // slip: wie oft ein Gegner sich verschätzt (siehe playSchock)
  const SCHOCK_TEMPERS = [
    { greed: 0.2, dark: 0.16, play: 0.11, slip: 0.06 },
    { greed: 0.05, dark: 0.05, play: 0.06, slip: 0.03 },
    { greed: 0.6, dark: 0.3, play: 0.18, slip: 0.04 },
    { greed: 0.15, dark: 0.1, play: 0.09, slip: 0.01 },
  ];
  const BLUNDER = 0.05; // Anteil der groben Patzer an slip

  // Verlieren kostet Deckel, gewinnen bringt erst etwas, wenn der Stapel leer ist.
  // again: Stehenlassen kommt nicht in Frage, gesucht ist der beste weitere Wurf.
  function decideSchock(view, temper, again = false) {
    const { dice, sixes, whole, used, limit, first, others, pile } = view;
    const gain = temper.greed * (pile ? 0.4 : 1.6);
    const memo = new Map();
    const chance = (value, t) => others.map((o) => {
      // Offene Würfe sind bekannt. Liegen Würfel neben dem Becher, ist nur der Rest darunter ungewiss.
      const spread = o.dice.length === 3 ? [[rate(o.dice, o.whole).value, 1]]
        : o.dice.length ? ROLLS[2 - o.dice.length].map(([d, c]) => [rate([...o.dice, ...d], false).value, c])
          : spreadOf(o.used === limit ? 1 : t); // Wer beim letzten Wurf alles neu wirft, nimmt, was kommt
      return below(spread, value, o.before ? 0 : 1); // Bei Gleichstand ist der Spätere schlechter dran
    });
    const stop = (value, n) => {
      if (again && n === used) return -Infinity;
      const t = first ? n : limit; // Der Erste begrenzt mit dem Stehenlassen auch die anderen
      const key = value * 10 + t;
      if (!memo.has(key)) {
        const p = chance(value, t);
        // Straße, General und Schock lässt jeder gern liegen.
        const early = first && n === 1 && value < 700 ? temper.play : 0;
        memo.set(key, -p.reduce((a, x) => a * (1 - x), 1) + gain * p.reduce((a, x) => a * x, 1) - early);
      }
      return memo.get(key);
    };
    // Gerechnet wird mit sortierten Würfeln, gehalten werden Plätze.
    const at = [0, 1, 2].sort((a, b) => dice[b] - dice[a] || sixes.includes(b) - sixes.includes(a));
    const m = solver(limit, stop)(at.map((i) => dice[i]), used, whole, sixes.length > 0);
    return m.move === 'stay' ? m : { move: 'roll', hold: m.hold.map((i) => at[i]), six: m.six < 0 ? -1 : at[m.six], worth: m.worth };
  }

  // Der Zug, den der Gegner wirklich macht: meistens der beste, manchmal verschätzt er sich wie ein Mensch.
  // Er würfelt einen guten Wurf noch mal oder lässt einen schwachen liegen. Was die Runde ihm sofort sagen würde,
  // passiert fast nie: zwei Sechsen übersehen oder den falschen Würfel behalten.
  function playSchock(view, temper, rng = Math.random) {
    const best = decideSchock(view, temper);
    const { dice, whole, used, limit, others } = view;
    const { value } = rate(dice, whole);
    const luck = rng();
    if (used >= limit || value >= 800 || luck >= temper.slip * (1 + BLUNDER)) return best; // Schock und General wirft keiner weg
    const sixes = best.six >= 0;
    if (luck < temper.slip) {
      if (best.move === 'stay') return decideSchock(view, temper, true);
      // Liegt alles andere schon offen und besser da, bleibt keiner stehen.
      const lost = others.every((o) => o.before && o.dice.length === 3 && rate(o.dice, o.whole).value >= value);
      return sixes || lost ? best : { move: 'stay' };
    }
    if (sixes) return decideSchock({ ...view, sixes: [] }, temper);
    if (best.move === 'stay' || !best.hold.length) return best;
    const wrong = best.hold.at(-1);
    const free = [0, 1, 2].filter((i) => !best.hold.includes(i) && dice[i] !== dice[wrong]).sort((a, b) => dice[b] - dice[a]);
    return free.length ? { ...best, hold: [...best.hold.slice(0, -1), free[0]] } : best;
  }
  // Wer wenig Deckel hat, traut sich eher.
  const callsDark = (view, temper, rng = Math.random) => rng() < temper.dark * (view.lids < view.most ? 1.5 : 0.6);

  Object.assign(BJ, { Schock, SCHOCK_LIDS: LIDS, SCHOCK_TEMPERS, rateDice: rate, decideSchock, playSchock, callsDark });
}
