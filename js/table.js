// Roulettetisch: Setzfeld, Wurf und Abrechnung. Hat eine eigene Kasse und einen eigenen Rekord.
globalThis.BJ = globalThis.BJ || {};
{
  const { Roulette, ROULETTE_FIELDS: FIELDS, WHEEL, PURSE, colorOf, slotAngle, WHEEL_R, sound } = BJ;
  const KEY = 'siebzehn-und-vier-roulette';
  const CHIPS = [1, 5, 10, 25, 100];
  const COLOR_NAMES = { red: 'Rot', black: 'Schwarz', green: 'Null' };
  const $ = (id) => document.getElementById(id);

  // game liefert Bühne, Bewegung und Anzeigen aus main.js.
  function rouletteTable(game) {
    const { scene, tween, wait, say, hush, live, sheet, calm, purse, chest, load, keep } = game;
    let round = null; // laufendes Roulette, null außerhalb des Tisches
    let phase = 'bet'; // bet | spin | payout (Auszahlung läuft, alles gesperrt) | result
    let flight = null; // der laufende Wurf. Alte Abläufe erkennen daran, dass sie nicht mehr dran sind.
    let chip = 10;
    let shownBest = PURSE;

    // --- Kasse ---
    // stack: Einsätze auf dem Feld, sie zählen in gold noch mit. spun: Wurf, dessen Ergebnis noch nicht zu sehen war.
    const fresh = () => ({ gold: PURSE, last: [], history: [], stack: [], spun: null });
    let save = { ...fresh(), best: PURSE };
    save = { ...save, ...load(KEY) };
    const { spun } = save;
    if (!spun || !WHEEL.includes(spun.number) || ![spun.staked, spun.back].every((n) => Number.isInteger(n) && n >= 0) || !spun.staked) save.spun = null;
    if (!Number.isInteger(save.gold) || save.gold < (save.spun ? 0 : 1)) Object.assign(save, fresh()); // Pleite: neue Partie
    if (!Number.isInteger(save.best) || save.best < PURSE) save.best = PURSE;
    if (!Array.isArray(save.last)) save.last = [];
    if (!Array.isArray(save.history)) save.history = [];
    if (!Array.isArray(save.stack)) save.stack = [];
    for (const key of ['last', 'stack']) save[key] = save[key].filter((b) => Array.isArray(b) && FIELDS[b[0]] && Number.isInteger(b[1]) && b[1] > 0);
    save.history = save.history.filter((n) => WHEEL.includes(n));
    function store() {
      // Was noch auf dem Feld liegt, gehört dir.
      if (round) Object.assign(save, { gold: round.gold + round.staked, last: round.last, stack: [...round.stack] });
      keep(KEY, save);
    }

    // --- Setzfeld ---
    const cells = {};
    function cell(field, text, color, tall, flat) {
      const b = document.createElement('button');
      b.className = `field ${color}`;
      b.append(text, Object.assign(document.createElement('i'), { className: 'stake', hidden: true }));
      b.onclick = () => put(field);
      cells[field] = { b, tall, flat };
      $('board').append(b);
    }
    // tall und flat sind die Plätze im Hoch- und Querformat: Zeile / Spalte / Höhe / Breite
    const area = (row, col, h = 1, w = 1) => `${row} / ${col} / span ${h} / span ${w}`;
    cell('0', '0', 'green', area(1, 3, 1, 3), area(1, 1, 3, 1));
    for (let n = 1; n <= 36; n++) {
      const street = Math.ceil(n / 3);
      const col = (n - 1) % 3;
      cell(String(n), String(n), colorOf(n), area(street + 1, col + 3), area(3 - col, street + 1));
    }
    for (let i = 0; i < 3; i++) {
      cell(`column${i + 1}`, '2:1', 'plain', area(14, i + 3), area(3 - i, 14));
      cell(`dozen${i + 1}`, `${i + 1}. Dutzend`, 'plain', area(2 + i * 4, 2, 4, 1), area(4, 2 + i * 4, 1, 4));
    }
    ['low', 'even', 'red', 'black', 'odd', 'high'].forEach((f, i) => {
      cell(f, FIELDS[f].name, f === 'red' || f === 'black' ? f : 'plain', area(2 + i * 2, 1, 2, 1), area(5, 2 + i * 2, 1, 2));
    });

    // Leere Ecken des Setzfelds
    const corners = [[area(1, 1, 1, 2), area(4, 1, 2, 1)], [area(14, 1, 1, 2), area(4, 14, 2, 1)]].map(([tall, flat]) => {
      const b = Object.assign(document.createElement('div'), { className: 'plain' });
      $('board').append(b);
      return { b, tall, flat };
    });

    $('chips').append(...[...CHIPS, 'all'].map((v) => {
      const b = document.createElement('button');
      b.className = 'btn';
      b.dataset.chip = v;
      b.textContent = v === 'all' ? 'Alles' : v;
      b.onclick = () => { chip = v; sound.tap(); show(); };
      return b;
    }));

    function put(field) {
      if (phase !== 'bet' || !round) return;
      // Reicht das Gold nicht für den gewählten Einsatz, geht der Rest aufs Feld.
      const amount = chip === 'all' ? round.gold : Math.min(chip, round.gold);
      if (!round.place(field, amount)) return;
      sound.coin();
      store();
      show();
    }

    function show() {
      const { money } = game.style().text;
      const betting = phase === 'bet';
      $('rGold').textContent = phase === 'spin' ? round.gold - flight.back : round.gold;
      $('rStake').textContent = betting && !round.staked ? 'Tippe auf ein Feld' : `Einsatz ${betting ? round.staked : flight.staked}`;
      $('rBest').textContent = `Rekord ${phase === 'spin' ? shownBest : save.best}`; // erst verraten, wenn die Kugel liegt
      const known = phase === 'spin' ? save.history.slice(1) : save.history;
      $('rHistory').replaceChildren(...known.slice(0, 5).map((n) => Object.assign(document.createElement('i'), { className: colorOf(n), textContent: n })));
      $('betting').hidden = !betting;
      const landed = phase === 'payout' || phase === 'result';
      $('rAfter').hidden = !landed || !flight.end; // bei Pleite geht es nur über die Tafel weiter
      $('rNext').disabled = $('rAgain').disabled = phase !== 'result';
      $('rMessage').hidden = !landed;
      for (const { b, tall, flat } of corners) b.style.gridArea = scene.L.wide ? flat : tall;
      // Im Hochformat füllt das Setzfeld die Seite, darunter soll nichts hervorschauen.
      scene.covered = betting && !scene.L.wide;
      for (const [field, { b, tall, flat }] of Object.entries(cells)) {
        const amount = round.on(field);
        b.style.gridArea = scene.L.wide ? flat : tall;
        b.lastChild.hidden = !amount;
        b.lastChild.textContent = amount;
        b.setAttribute('aria-label', `${FIELDS[field].name}${amount ? `, ${amount} ${money} gesetzt` : ''}`);
      }
      for (const b of $('chips').children) {
        b.setAttribute('aria-pressed', b.dataset.chip === String(chip));
        b.disabled = !round.gold;
      }
      $('rUndo').hidden = $('rClear').hidden = !round.staked;
      $('rRepeat').hidden = !!round.staked;
      $('rRepeat').disabled = !round.canRepeat;
      $('rAgain').hidden = !round.canRepeat;
      $('rSpin').disabled = !round.staked;
    }

    // --- Kessel ---
    const wheelY = () => scene.L.horizon + WHEEL_R + 6;
    // Neben oder unter dem Kessel, damit die Hand ihn nicht verdeckt
    const park = () => {
      const { L } = scene;
      return L.wide ? { x: Math.min(L.W - 34, L.cx + WHEEL_R + 34), y: L.horizon + 78 } : { x: L.W - 34, y: Math.min(L.H - 24, wheelY() + WHEEL_R - 8) };
    };
    const rotAt = (t) => flight.rot + 0.3 * t + 1.7 * 1.8 * (1 - Math.exp(-t / 1.8));

    // Der Ausgang steht vor dem Wurf fest, die Kugel läuft in ihr Fach.
    function tick(now) {
      if (!flight || !scene.wheel || phase === 'bet' || now < flight.t0) return;
      const t = (now - flight.t0) / 1000;
      const { wheel } = scene;
      wheel.rot = rotAt(t);
      const home = slotAngle(flight.number);
      const x = flight.time ? Math.min(1, t / flight.time) : 1;
      if (x < 1) {
        const p = Math.max(0, (x - 0.62) / 0.38);
        wheel.ball = {
          a: rotAt(flight.time) + home + Math.PI * 2 * flight.turns * (1 - x) ** 2,
          r: 0.54 + 0.28 * (1 - p) ** 1.5 * Math.abs(Math.cos(p * Math.PI * 2.5)),
        };
        const hop = Math.floor(p * 2.5 + 0.5);
        if (hop > flight.hop) { flight.hop = hop; sound.click(); }
      } else {
        wheel.ball = { a: wheel.rot + home, r: 0.54 };
        wheel.win = (phase === 'payout' || phase === 'result') && Math.floor(now / 260) % 2 ? WHEEL.indexOf(flight.number) : null;
        if (flight.landed) { flight.landed(); flight.landed = null; }
      }
    }

    async function spin() {
      if (phase !== 'bet' || !round.staked) return;
      const result = round.spin();
      save.history = [result.number, ...save.history].slice(0, 5);
      const record = round.gold > save.best;
      save.best = Math.max(save.best, round.gold);
      save.spun = { number: result.number, staked: result.staked, back: result.back, record };
      store();
      const { hand } = scene;
      const time = calm ? 0.3 : 4.8;
      const toss = { ...result, end: round.gold, t0: Infinity, time, turns: 5, hop: 0, rot: scene.wheel.rot, landed: null };
      flight = toss;
      Object.assign(scene.wheel, { ball: null, win: null });
      phase = 'spin';
      game.setBusy(true);
      show();
      say('spin', game.style().roulette);
      // Die Hand wirft die Kugel am Rand ein.
      hand.pose = 'pinch';
      await tween(hand, { x: scene.L.cx + 52, y: wheelY() + 44 }, 320);
      if (flight !== toss) return;
      hand.pose = 'flat';
      sound.tap();
      sound.roll(time);
      const landed = new Promise((done) => { flight.landed = done; });
      flight.t0 = performance.now();
      hand.pose = 'rest';
      await tween(hand, park(), 360);
      await landed;
      sound.tap();
      await wait(350);
      if (flight === toss) await outcome(result, record);
    }

    // Die Kugel liegt: Ergebnis zeigen und abrechnen.
    async function outcome(result, record) {
      const { hand } = scene;
      const toss = flight;
      let paying = null;
      phase = 'payout';
      save.spun = null;
      shownBest = save.best;
      if (toss.end) store(); // bei 0 speichert erst broke die neue Partie
      live('rMessage', () => {
        const { money } = game.style().text;
        const what = result.number ? `${result.number}, ${COLOR_NAMES[result.color]}.` : 'Null!';
        const sum = result.net > 0 ? `Du gewinnst ${result.net} ${money}.` : result.net < 0 ? `Du verlierst ${-result.net} ${money}.` : 'Du bekommst deinen Einsatz zurück.';
        return `${what} ${sum}${record ? ' Neuer Rekord!' : ''}`;
      });
      show();
      if (result.net > 0) {
        sound[result.net >= result.staked * 8 ? 'blackjack' : 'win']();
        say('win', game.style().roulette);
        paying = haul(Math.min(18, Math.max(3, Math.ceil(result.net / 5))));
        hand.pose = 'fist';
        for (let i = 0; i < 2; i++) { await tween(hand, { y: hand.y - 10 }, 110); await tween(hand, { y: hand.y + 10 }, 110); }
        hand.pose = 'rest';
      } else if (result.net < 0) {
        sound.lose();
        say('lose', game.style().roulette);
      } else sound.push();
      // Ob du pleite bist, entscheidet der Stand nach diesem Wurf. Erst wenn alles ausgezahlt ist, geht es weiter.
      if (toss.end) await paying;
      else await wait(1900);
      if (flight !== toss) return;
      if (toss.end) {
        phase = 'result';
        show();
        $('rNext').focus({ preventScroll: true });
      } else broke();
      game.setBusy(false);
    }

    // Der Gewinn fliegt vom Tischherrn in den Beutel.
    async function haul(count) {
      const coins = Array.from({ length: count }, () => ({ ...chest() }));
      scene.coins = coins;
      sound.coin();
      await Promise.all(coins.map((c, i) => wait(i * 35).then(() => tween(c, purse(), 420))));
      if (scene.coins === coins) scene.coins = [];
    }

    function broke() {
      const { best } = save;
      hush();
      round = new Roulette(PURSE);
      save.history = [];
      save.spun = null;
      store();
      sheet({
        title: () => game.style().text.broke,
        text: () => `Die Kugel hat ${game.style().text.last} geholt. Damit ist diese Roulette-Partie vorbei.${best > PURSE ? ` Dein Rekord bleibt bei ${best}.` : ''} Neues Spiel, neue ${PURSE} ${game.style().text.money}.`,
        primary: 'Neues Spiel', onPrimary: open, secondary: 'Hauptmenü', onSecondary: game.leave,
      });
    }

    function bets() {
      phase = 'bet';
      hush();
      scene.wheel.win = null;
      show();
    }

    // Wurde das Spiel geschlossen, während die Kugel lief, liegt sie jetzt im Fach.
    function land({ number, staked, back, record }) {
      flight = { number, staked, back, end: round.gold, t0: 0, time: 0, turns: 0, hop: 0, rot: scene.wheel.rot, landed: null };
      game.setBusy(true);
      hush();
      outcome({ number, color: colorOf(number), staked, back, net: back - staked }, !!record);
    }

    function open() {
      round = new Roulette(save.gold);
      round.last = save.last;
      shownBest = save.best;
      scene.wheel = { rot: Math.random() * 6, ball: null, win: null };
      Object.assign(scene.hand, park(), { pose: 'rest', card: null });
      if (save.spun) { land(save.spun); return; }
      for (const [field, amount] of save.stack) round.place(field, amount);
      bets();
      if (scene.L.wide) say('start', game.style().roulette);
    }

    // Offene Einsätze bleiben gespeichert und liegen beim nächsten Mal wieder auf dem Feld.
    function close() {
      if (!round) return;
      store();
      round = null;
      flight = null;
      scene.wheel = null;
      scene.covered = false;
      scene.coins = [];
    }

    $('rSpin').onclick = spin;
    // Einsätze ändern geht nur, solange gesetzt wird.
    const change = (step, noise) => () => { if (phase !== 'bet' || !round) return; round[step](); noise(); store(); show(); };
    $('rUndo').onclick = change('undo', sound.tap);
    $('rClear').onclick = change('clear', sound.tap);
    $('rRepeat').onclick = change('repeat', sound.coin);
    $('rNext').onclick = () => { if (phase === 'result') bets(); };
    $('rAgain').onclick = () => { if (phase === 'result' && round.canRepeat) { bets(); round.repeat(); spin(); } };

    return {
      open,
      close,
      tick,
      // Die Kugel liegt sofort in ihrem Fach. Gefallen ist die Zahl schon beim Wurf.
      hurry() { if (flight && phase === 'spin') flight.time = 0; },
      get running() { return save.gold !== PURSE || save.history.length > 0 || save.stack.length > 0; },
      // Neue Partie, der Rekord bleibt
      reset() {
        Object.assign(save, fresh());
        store();
      },
      get best() { return save.best > PURSE ? save.best : 0; },
      get active() { return !!round; },
      // Nach Stilwechsel oder neuer Fenstergröße
      refresh(moveHand) {
        if (!round) return;
        if (moveHand) Object.assign(scene.hand, park());
        show();
        if (scene.covered) hush(); // die Sprechblase läge auf dem Setzfeld
      },
    };
  }

  Object.assign(BJ, { rouletteTable });
}
