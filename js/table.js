// Roulettetisch: Setzfeld, Wurf und Abrechnung. Hat eine eigene Kasse und einen eigenen Rekord.
// Am gemeinsamen Tisch setzt jeder für sich aus seiner eigenen Kasse. Dreht der Spielleiter, sammelt er die Einsätze ein, wirft und rechnet für alle ab.
globalThis.BJ = globalThis.BJ || {};
{
  const { Roulette, ROULETTE_FIELDS: FIELDS, WHEEL, PURSE, colorOf, slotAngle, WHEEL_R, sound, whole, turner, T } = BJ;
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
    let net = null; // gemeinsamer Tisch, sonst null. Deine eigene Kasse bleibt dort unberührt.
    let pot = null; // am gemeinsamen Tisch: { golds je Platz, history, rounds, turn: Kennung dieser Setzrunde, spin: letzter Wurf }
    let ready = false; // Als Gast bist du fertig mit Setzen oder passt
    let closing = false; // Der Spielleiter sammelt die Einsätze ein
    let sent = false; // Ein Gast hat schon auf die nächste Runde getippt
    const guest = () => !!net && !net.isHost;
    const COLLECT = 5000; // so lange wartet er höchstens auf den Einsatz eines Gastes

    // --- Kasse ---
    // stack: Einsätze auf dem Feld, sie zählen in gold noch mit. spun: Wurf, dessen Ergebnis noch nicht zu sehen war.
    const fresh = () => ({ gold: PURSE, last: [], history: [], stack: [], spun: null });
    let save = { ...fresh(), best: PURSE };
    save = { ...save, ...load(KEY) };
    const { spun } = save;
    if (!spun || !WHEEL.includes(spun.number) || ![spun.staked, spun.back].every((n) => whole(n)) || !spun.staked) save.spun = null;
    if (!whole(save.gold, save.spun ? 0 : 1)) Object.assign(save, fresh()); // Pleite: neue Partie
    if (!whole(save.best, PURSE)) save.best = PURSE;
    if (!Array.isArray(save.last)) save.last = [];
    if (!Array.isArray(save.history)) save.history = [];
    if (!Array.isArray(save.stack)) save.stack = [];
    for (const key of ['last', 'stack']) save[key] = save[key].filter((b) => Array.isArray(b) && FIELDS[b[0]] && whole(b[1], 1));
    save.history = save.history.filter((n) => WHEEL.includes(n));
    function store() {
      if (net) return;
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
      if (phase !== 'bet' || !round || closing || ready) return;
      // Reicht das Gold nicht für den gewählten Einsatz, geht der Rest aufs Feld.
      const amount = chip === 'all' ? round.gold : Math.min(chip, round.gold);
      if (!round.place(field, amount)) return;
      sound.coin();
      changed();
    }
    const report = () => net.tellHost({ staked: round.staked, ready, turn: pot.turn });
    function changed() {
      store();
      if (guest()) report();
      show();
    }

    function show() {
      const { money } = game.style().text;
      const betting = phase === 'bet';
      $('rGold').textContent = phase === 'spin' ? round.gold - flight.back : round.gold;
      $('rStake').textContent = betting && !round.staked ? T('Tippe auf ein Feld') : T`Einsatz ${betting ? round.staked : flight.staked}`;
      $('rBest').textContent = net ? T`Tisch ${net.code}` : T`Rekord ${phase === 'spin' ? shownBest : save.best}`; // erst verraten, wenn die Kugel liegt
      const past = net ? pot.history : save.history;
      const known = phase === 'spin' ? past.slice(1) : past;
      $('rHistory').replaceChildren(...known.slice(0, 5).map((n) => Object.assign(document.createElement('i'), { className: colorOf(n), textContent: n })));
      $('betting').hidden = !betting;
      const landed = phase === 'payout' || phase === 'result';
      $('rAfter').hidden = !landed || (net ? sent : !flight.end); // bei Pleite geht es nur über die Tafel weiter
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
        b.setAttribute('aria-label', T(FIELDS[field].name) + (amount ? T`, ${amount} ${money} gesetzt` : ''));
      }
      for (const b of $('chips').children) {
        b.setAttribute('aria-pressed', b.dataset.chip === String(chip));
        b.disabled = !round.gold || ready;
      }
      $('rUndo').hidden = $('rClear').hidden = !round.staked || ready;
      $('rRepeat').hidden = !!round.staked || ready;
      $('rRepeat').disabled = !round.canRepeat;
      $('rAgain').hidden = !round.canRepeat || !!net;
      const others = net ? seats().filter((s) => s) : [];
      // Beim Spielleiter: Was ein Gast in dieser Setzrunde gemeldet hat. Wer weg ist, hält niemanden auf.
      const said = (seat) => { const info = net.info(seat); return info && info.turn === pot.turn ? info : {}; };
      const missing = guest() ? [] : others.filter((s) => net.human(s) && !said(s).ready);
      const status = (seat) => (!net.human(seat) ? '' : !said(seat).ready ? T(' (setzt noch)') : said(seat).staked ? T` (setzt ${said(seat).staked})` : T(' (passt)'));
      $('rReady').hidden = !guest();
      $('rReady').disabled = closing;
      $('rReady').classList.toggle('gold', !ready);
      $('rReady').textContent = ready ? T('Doch ändern') : round.staked ? T('Fertig') : T('Passen');
      $('rSpin').hidden = guest();
      $('rSpin').disabled = closing || missing.length > 0 || (!round.staked && !others.some((s) => net.human(s)));
      $('rOthers').hidden = !net;
      if (net) $('rOthers').textContent = closing ? T('Nichts geht mehr') : [...others.map((s) => `${game.called(s)} ${pot.golds[s]}${guest() ? '' : status(s)}`), ...(guest() ? [ready ? T`Warte auf ${net.hostName}` : T`${net.hostName} dreht, wenn alle fertig sind`] : [])].join(' · ') || T('Noch ist niemand dazugekommen');
    }

    // --- Kessel ---
    const wheelY = () => scene.L.horizon + WHEEL_R + 6;
    // Neben oder unter dem Kessel, damit die Hand ihn nicht verdeckt
    const park = () => {
      const { L } = scene;
      return L.wide ? { x: Math.min(L.W - 34, L.cx + WHEEL_R + 34), y: L.horizon + 78 } : { x: L.W - 34, y: Math.min(L.H - 24, wheelY() + WHEEL_R - 8) };
    };
    const REST = 4; // So viele Sekunden nach der Kugel steht der Kessel still, das schont den Akku.
    function rotAt(t) {
      const after = Math.max(0, Math.min(REST, t - flight.time));
      const turned = Math.min(t, flight.time) + after - after ** 2 / (2 * REST); // wird gleichmäßig langsamer
      return flight.rot + 0.3 * turned + 1.7 * 1.8 * (1 - Math.exp(-turned / 1.8));
    }

    // Der Ausgang steht vor dem Wurf fest, die Kugel läuft in ihr Fach.
    // Meldet, wie viele ms das Bild danach stehen bleiben darf. 0: Die Kugel läuft.
    function tick(now) {
      if (!flight || !scene.wheel || phase === 'bet' || now < flight.t0) return Infinity;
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
        wheel.win = (phase === 'payout' || phase === 'result') && Math.floor(now / (2 * BJ.BEAT)) % 2 ? WHEEL.indexOf(flight.number) : null;
        if (flight.landed) { flight.landed(); flight.landed = null; }
      }
      // Danach dreht der Kessel so langsam aus, dass halb so viele Bilder reichen. Steht er, blinkt nur noch das Fach.
      return x < 1 ? 0 : t < flight.time + REST ? 33 : Infinity;
    }

    async function spin() {
      if (net) { if (!guest()) collect(); return; }
      if (phase !== 'bet' || !round.staked) return;
      const result = round.spin();
      save.history = [result.number, ...save.history].slice(0, 5);
      const record = round.gold > save.best;
      save.best = Math.max(save.best, round.gold);
      save.spun = { number: result.number, staked: result.staked, back: result.back, record };
      store();
      game.count('roulette', null, { won: result.net > 0 });
      await toss(result, record);
    }
    // Der Wurf. Das Ergebnis steht schon fest.
    async function toss(result, record) {
      const { hand } = scene;
      const time = calm ? 0.3 : 4.8;
      const throwing = { ...result, end: round.gold, t0: Infinity, time, turns: 5, hop: 0, rot: scene.wheel.rot, landed: null };
      flight = throwing;
      Object.assign(scene.wheel, { ball: null, win: null });
      phase = 'spin';
      game.setBusy(true);
      show();
      say('spin', game.style().roulette);
      // Die Hand wirft die Kugel am Rand ein.
      hand.pose = 'pinch';
      await tween(hand, { x: scene.L.cx + 52, y: wheelY() + 44 }, 320);
      if (flight !== throwing) return;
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
      if (flight === throwing) await outcome(result, record);
    }

    // Die Kugel liegt: Ergebnis zeigen und abrechnen.
    async function outcome(result, record) {
      const { hand } = scene;
      const toss = flight;
      let paying = null;
      phase = 'payout';
      sent = false;
      save.spun = null;
      shownBest = save.best;
      if (toss.end) store(); // bei 0 speichert erst broke die neue Partie
      const nets = net && pot.spin.nets; // jetzt merken: Beim Stilwechsel wird der Text neu geschrieben, auch wenn der Wurf längst vorbei ist
      live('rMessage', () => {
        const { money } = game.style().text;
        const what = result.number ? `${result.number}, ${T(COLOR_NAMES[result.color])}.` : T('Null!');
        const sum = result.net > 0 ? T`Du gewinnst ${result.net} ${money}.` : result.net < 0 ? T`Du verlierst ${-result.net} ${money}.` : T('Du bekommst deinen Einsatz zurück.');
        if (net && nets) return `${what} ${result.staked ? sum : T('Du hattest nichts gesetzt.')}${toss.end ? '' : T` Du bist pleite und fängst mit ${PURSE} neu an.`}${othersText(nets)}`;
        return `${what} ${sum}${record ? T(' Neuer Rekord!') : ''}`;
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
      if (toss.end || net) await paying;
      else await wait(1900);
      if (flight !== toss) return;
      if (toss.end || net) {
        phase = 'result';
        show();
        $('rNext').focus({ preventScroll: true });
        if (net && !guest()) net.anyone(onward);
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
        text: () => T`Die Kugel hat ${game.style().text.last} geholt. Damit ist diese Roulette-Partie vorbei.` + (best > PURSE ? T` Dein Rekord bleibt bei ${best}.` : '') + T` Neues Spiel, neue ${PURSE} ${game.style().text.money}.`,
        primary: 'Neues Spiel', onPrimary: () => open(), secondary: 'Hauptmenü', onSecondary: game.leave,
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
      return outcome({ number, color: colorOf(number), staked, back, net: back - staked }, !!record);
    }

    // --- Gemeinsamer Tisch ---
    // Plätze mit Menschen, aus deiner Sicht. Der Computer spielt beim Roulette nicht mit.
    const seats = () => [0, 1, 2, 3, 4].filter((s) => !s || game.who(s).name);
    // Was die anderen beim letzten Wurf gewonnen oder verloren haben
    function othersText(nets) {
      const list = seats().filter((s) => s && nets[s] !== null).map((s) => `${game.called(s)} ${nets[s] > 0 ? '+' : nets[s] < 0 ? '−' : '±'}${Math.abs(nets[s])}`);
      return list.length ? ` ${list.join(', ')}.` : '';
    }
    function sightFor(me) {
      const at = turner(me);
      const { golds, history, rounds, turn, spin: thrown } = pot;
      return { phase: phase === 'bet' ? 'bet' : 'spin', history, rounds, turn, golds: at.by(golds), spin: thrown && { ...thrown, nets: at.by(thrown.nets), stakes: at.by(thrown.stakes) } };
    }
    const tell = (what) => net.tell((me) => ({ view: sightFor(me), snap: what === 'back', ev: { what } }));
    const keepPot = () => net.keep({ golds: pot.golds, history: pot.history, rounds: pot.rounds });
    function sharedBets() {
      closing = ready = false;
      flight = null;
      if (!guest()) pot.golds = pot.golds.map((n) => n || PURSE); // Wer pleite war, fängt neu an.
      const { last } = round;
      round = new Roulette(pot.golds[0]);
      round.last = last;
      if (guest()) report(); else { pot.turn = Math.random(); keepPot(); phase = 'bet'; tell('bet'); }
      bets();
    }
    // Der Spielleiter dreht: Alle schicken ihre Einsätze, dann fällt für alle dieselbe Zahl.
    async function collect() {
      if (phase !== 'bet' || closing || $('rSpin').disabled) return;
      const here = net;
      closing = true;
      game.setBusy(true);
      show();
      keepPot(); // Nach einem Neuladen muss die Zählung der Nachrichten weiter sein als jetzt, sonst übergeht der Gast die erste.
      tell('close');
      const stacks = await Promise.all([1, 2, 3, 4].map((s) => (net.human(s) ? net.wait(s, COLLECT) : null)));
      if (net !== here || !round) return;
      closing = false;
      if (net.over) { game.setBusy(false); return; }
      const number = Math.floor(round.rng() * 37);
      const stakes = Array(5).fill(0);
      const nets = Array(5).fill(null);
      [round.stack, ...stacks].forEach((stack, s) => {
        const r = new Roulette(pot.golds[s]);
        if (!Array.isArray(stack) || stack.length > 500 || !stack.every((b) => Array.isArray(b) && typeof b[0] === 'string' && r.place(b[0], b[1]))) r.clear();
        if (!r.staked) return;
        const done = r.settle(number);
        pot.golds[s] = r.gold;
        Object.assign(stakes, { [s]: done.staked });
        Object.assign(nets, { [s]: done.net });
      });
      Object.assign(pot, { history: [number, ...pot.history].slice(0, 5), rounds: pot.rounds + 1, spin: { number, stakes, nets } });
      keepPot();
      phase = 'spin';
      tell('spin');
      await sharedToss();
    }
    const thrown = () => { const { number, stakes: [staked], nets: [gain] } = pot.spin; return { number, color: colorOf(number), staked, back: staked + (gain || 0), net: gain || 0 }; };
    function settleOwn() {
      if (round.staked) round.last = round.stack;
      round.stack = [];
      round.gold = pot.golds[0];
    }
    async function sharedToss() {
      settleOwn();
      const result = thrown();
      if (result.staked) game.count('roulette', net, { won: result.net > 0, gold: round.gold > PURSE ? round.gold : 0 });
      await toss(result, false);
    }
    async function follow() {
      const here = net;
      for (;;) {
        const msg = await here.next();
        if (!msg || !round || net !== here) { if (net === here) game.setBusy(false); return; }
        const { view, ev, snap } = msg;
        const same = pot.turn === view.turn;
        pot = view;
        if (view.phase === 'bet') {
          if (!snap && ev.what === 'close') {
            closing = true;
            show();
            net.act(round.stack);
          } else if (!(snap && same && phase === 'bet' && round.gold + round.staked === pot.golds[0] && !closing)) { game.setBusy(false); sharedBets(); }
        } else if (snap) {
          closing = false;
          settleOwn();
          await land(thrown());
        } else { closing = false; await sharedToss(); }
      }
    }
    function openShared() {
      const { state } = net;
      const ok = state && Array.isArray(state.golds) && state.golds.length === 5 && state.golds.every((n) => whole(n));
      pot = { golds: ok ? [...state.golds] : Array(5).fill(PURSE), history: ok ? state.history : [], rounds: ok ? state.rounds : 0, turn: 0, spin: null };
      round = new Roulette(pot.golds[0] || PURSE);
      closing = ready = false;
      scene.wheel = { rot: Math.random() * 6, ball: null, win: null };
      Object.assign(scene.hand, park(), { pose: 'rest', card: null });
      if (guest()) { closing = true; bets(); follow(); return; }
      net.snapshot = (me) => ({ view: sightFor(me) });
      sharedBets();
    }

    function open(link = null) {
      net = link;
      if (net) { openShared(); return; }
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
      net = null;
      closing = ready = false;
      flight = null;
      scene.wheel = null;
      scene.covered = false;
      scene.coins = [];
    }

    $('rSpin').onclick = spin;
    $('rReady').onclick = () => { if (!guest() || phase !== 'bet' || closing) return; ready = !ready; sound.tap(); changed(); };
    // Einsätze ändern geht nur, solange gesetzt wird.
    const change = (step, noise) => () => { if (phase !== 'bet' || !round || closing || ready) return; round[step](); noise(); changed(); };
    $('rUndo').onclick = change('undo', sound.tap);
    $('rClear').onclick = change('clear', sound.tap);
    $('rRepeat').onclick = change('repeat', sound.coin);
    // Am gemeinsamen Tisch darf jeder weitermachen. Ein Gast sagt es dem Spielleiter, der Erste zählt.
    const onward = () => {
      if (phase !== 'result' || sent) return;
      if (!net) bets();
      else if (guest()) { sent = true; net.act('next'); show(); } else sharedBets();
    };
    $('rNext').onclick = onward;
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
