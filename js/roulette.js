// Rouletteregeln ohne Grafik: europäischer Kessel mit einer Null, gesetzt wird Spielgold.
globalThis.BJ = globalThis.BJ || {};
{
  // Reihenfolge der Fächer im Kessel, im Uhrzeigersinn ab der Null
  const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  const colorOf = (n) => (n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black');
  const PURSE = 100;

  // Jedes Feld: Name, getroffene Zahlen und Gewinn je gesetztem Gold. Die Null trifft nur ihr eigenes Feld.
  const FIELDS = {};
  for (let n = 0; n <= 36; n++) FIELDS[n] = { name: String(n), hits: (x) => x === n, pays: 35 };
  for (let i = 0; i < 3; i++) {
    FIELDS[`dozen${i + 1}`] = { name: `${i + 1}. Dutzend`, hits: (x) => x > i * 12 && x <= i * 12 + 12, pays: 2 };
    FIELDS[`column${i + 1}`] = { name: `${i + 1}. Kolonne`, hits: (x) => x > 0 && (x - 1) % 3 === i, pays: 2 };
  }
  Object.assign(FIELDS, {
    low: { name: '1–18', hits: (x) => x >= 1 && x <= 18, pays: 1 },
    even: { name: 'Gerade', hits: (x) => x > 0 && x % 2 === 0, pays: 1 },
    red: { name: 'Rot', hits: (x) => colorOf(x) === 'red', pays: 1 },
    black: { name: 'Schwarz', hits: (x) => colorOf(x) === 'black', pays: 1 },
    odd: { name: 'Ungerade', hits: (x) => x % 2 === 1, pays: 1 },
    high: { name: '19–36', hits: (x) => x >= 19, pays: 1 },
  });

  class Roulette {
    constructor(gold = PURSE, rng = Math.random) {
      this.gold = gold;
      this.rng = rng;
      this.stack = []; // Einsätze in der Reihenfolge, in der sie gelegt wurden: [Feld, Betrag]
      this.last = [];
    }

    get staked() { return this.stack.reduce((sum, [, amount]) => sum + amount, 0); }

    on(field) { return this.stack.reduce((sum, [f, amount]) => sum + (f === field ? amount : 0), 0); }

    place(field, amount) {
      if (!Object.hasOwn(FIELDS, field) || !Number.isInteger(amount) || amount < 1 || amount > this.gold) return false;
      this.gold -= amount;
      this.stack.push([field, amount]);
      return true;
    }

    undo() {
      const bet = this.stack.pop();
      if (bet) this.gold += bet[1];
    }

    clear() {
      this.gold += this.staked;
      this.stack = [];
    }

    get canRepeat() { return !this.stack.length && this.last.length > 0 && this.last.reduce((s, [, a]) => s + a, 0) <= this.gold; }

    repeat() {
      if (this.canRepeat) for (const [field, amount] of this.last) this.place(field, amount);
    }

    // Alle 37 Zahlen sind gleich wahrscheinlich. Gewinner bekommen Gewinn und Einsatz zurück.
    spin() {
      if (!this.stack.length) throw new Error('Kein Einsatz');
      return this.settle(Math.floor(this.rng() * 37));
    }
    // Rechnet mit einer gefallenen Zahl ab. Am gemeinsamen Tisch gilt sie für alle.
    settle(number) {
      const { staked } = this;
      const back = this.stack.reduce((sum, [f, amount]) => sum + (FIELDS[f].hits(number) ? amount * (FIELDS[f].pays + 1) : 0), 0);
      this.gold += back;
      if (staked) this.last = this.stack;
      this.stack = [];
      return { number, color: colorOf(number), staked, back, net: back - staked };
    }
  }

  Object.assign(BJ, { Roulette, ROULETTE_FIELDS: FIELDS, WHEEL, PURSE, colorOf });
}
