// Lügen am Tisch: Ablauf, Bewegung und Bedienung. Gezählt wird, wie viele Runden in Folge du gewinnst.
// Am gemeinsamen Tisch rechnet nur der Spielleiter. Ein Gast bekommt nach jedem Zug seine Sicht (sightFor): eigene Karten, Ansagen und
// Aufgedecktes. Was verdeckt ist, wird ihm gar nicht erst geschickt, bei ihm liegen dafür leere Karten.
globalThis.BJ = globalThis.BJ || {};
{
  const { SUITS, Luegen, LUEGEN_RULES: RULES, LUEGEN_NAMES: NAMES, LUEGEN_TEMPERS: TEMPERS, decideLuegen, claimWords, CARD_W, CARD_H, RIVAL_SEATS: RIVALS, rivalSeats, turner, sound, upper, whole, packCards, readCards, T } = BJ;
  const KEY = 'siebzehn-und-vier-luegen';
  const LIFT = 6; // so weit ragt eine gewählte Karte heraus
  const FAN = 4; // und so weit die hinteren von mehreren gleichen
  const SEATS = [0, 1, 2, 3, 4];
  const $ = (id) => document.getElementById(id);
  const cardsText = (n) => T(n === 1 ? 'eine Karte' : T`${n} Karten`);
  const claimText = (rank, n) => T(n ? `${n} ${NAMES[rank][n === 1 ? 0 : 1]}` : NAMES[rank][1]);
  const keyOf = (c) => (c.suit ? c.suit + c.rank : '');

  // game liefert Bühne, Bewegung und Anzeigen aus main.js.
  function luegenTable(game) {
    const { scene, tween, wait, hush, live, sheet, place, load, keep: write } = game;
    let table = null; // laufende Runde, null außerhalb
    let paused = null; // offene Runde, während du im Menü bist
    let mine = false; // Du bist am Zug
    let picked = []; // deine gewählten Karten
    let chosen = null; // angesagter Wert, den du ausgesucht hast. Sonst gilt der deiner ersten gewählten Karte.
    let notes = {};
    let cards = []; // Karten auf der Bühne, je { data, key, x, y, … }
    // Was gerade zu sehen ist. open: aufgedeckte Karten, sie liegen nebeneinander in der Mitte.
    const empty = () => ({ hands: SEATS.map(() => []), pile: [], open: [] });
    let seen = empty();
    // Gemeinsamer Tisch, sonst null. shared zählt dort die Runden, Serie und Rekord im Spielstand bleiben unberührt.
    let room = null;
    let shared = null;
    const guest = () => !!room && !room.isHost;

    // --- Spielstand ---
    const fresh = () => ({ rounds: 0, wins: 0, streak: 0, round: null });
    let save = { ...fresh(), best: 0 };
    const stored = load(KEY);
    save = { ...save, ...stored };
    let damaged = !stored || !whole(save.rounds); // beim Öffnen einmal sagen, dass die Partie neu beginnt
    if (!whole(save.rounds)) Object.assign(save, { rounds: 0, round: null });
    if (!whole(save.wins, 0, save.rounds)) save.wins = 0;
    if (!whole(save.streak)) save.streak = 0;
    if (!whole(save.best) || save.best < save.streak) save.best = save.streak;
    const store = () => write(KEY, save);
    // Die laufende Runde steht nach jedem Zug im Spielstand, noch bevor sich etwas bewegt.
    const keepRound = () => {
      if (room) { room.keep({ ...shared, round: table.pack() }); return; }
      save.round = table.pack();
      store();
    };
    const first = (seats = SEATS) => seats[(room ? shared : save).rounds % seats.length]; // Jede Runde fängt der Nächste an, zuerst du.

    // --- Plätze auf dem Tisch ---
    const { round, min, max, floor, ceil } = Math;
    const { seatX, here, guests, showPlate, showNote, talk } = rivalSeats(game, { box: 'lSeats', plateId: 'lSeat', noteId: 'lNote' });
    // Deine Hand: je Wert eine Spalte, gleiche Karten ragen hintereinander hervor. Im Hochformat ab acht Werten zwei Reihen.
    const columns = (hand) => RULES.order.map((rank) => hand.filter((c) => c.rank === rank)).filter((list) => list.length);
    const perRow = (n) => (scene.L.wide || n < 8 ? n : ceil(n / 2));
    // Im Querformat liegen links das Menü, rechts neben den Karten deine Hand und daneben die Knöpfe.
    const handLeft = () => { const { L } = scene; return min(L.cx + 128, L.W - 6 - max(72, ceil(165 / L.u)) - 52); };
    const stepOf = (n) => { const { L } = scene; return n > 1 ? min(CARD_W + 2, floor(((L.wide ? min(250, handLeft() - 43) : L.W - 10) - CARD_W) / (n - 1))) : 0; };
    const widthOf = (n) => stepOf(n) * (n - 1) + CARD_W;
    const rowY = () => { const { L } = scene; return L.wide ? min(L.playerY + 4, L.H - L.foot + 8) : L.playerY; };
    const rowGap = () => { const { L } = scene; return max(14, min(CARD_H - 8, L.H - L.foot - 12 - rowY())); };
    function rowX(n) {
      const { L } = scene;
      const mid = L.cx - widthOf(n) / 2;
      return round(L.wide ? max(40, min(mid, handLeft() - 3 - widthOf(n))) : mid);
    }
    const columnSpot = (i, n) => {
      const per = perRow(n);
      const row = floor(i / per);
      return { x: rowX(per) + (i % per) * stepOf(per), y: rowY() + row * rowGap(), row };
    };
    function rivalSpot(seat, i, n) {
      const { L } = scene;
      const room = L.seatStep - 2 - CARD_W;
      const step = n > 1 ? min(L.wide ? 6 : 4, room / (n - 1)) : 0;
      return { x: round(seatX(seat) - (step * (n - 1) + CARD_W) / 2 + i * step), y: L.dealerY };
    }
    // Der Stapel liegt links, der letzte Zug rechts daneben, damit jeder sieht, wie viele Karten es waren.
    const pileSpot = (i) => ({ x: scene.L.cx - 46 + [0, 5, -3, 3, -5, 2][i % 6], y: scene.L.boardY + [0, 3, 1, -1, 2][i % 5] });
    const topSpot = (i) => ({ x: scene.L.cx + 4 + i * 11, y: scene.L.boardY + [0, 2, 1, 3][i % 4] });
    const openSpot = (i, n) => ({ x: round(scene.L.cx - (33 * (n - 1) + CARD_W) / 2) + i * 33, y: scene.L.boardY });
    const deck = () => ({ x: scene.L.cx - 15, y: scene.L.boardY });
    const park = () => {
      const { L } = scene;
      const n = perRow(max(1, columns(seen.hands[0]).length));
      return L.wide ? { x: max(handLeft(), rowX(n) + widthOf(n) + 3), y: rowY() + 26 } : { x: L.cx + 62, y: rowY() + CARD_H + 24 };
    };
    // Ziel jeder sichtbaren Karte, in der Reihenfolge, in der sie übereinander liegen
    function spots() {
      const map = new Map();
      for (const seat of RIVALS) seen.hands[seat].forEach((c, i, h) => map.set(c, rivalSpot(seat, i, h.length)));
      const last = seen.pile.length - 1;
      let at = 0;
      seen.pile.forEach((p, k) => p.cards.forEach((c, i) => map.set(c, k < last || seen.open.length ? pileSpot(at++) : topSpot(i))));
      const cols = columns(seen.hands[0]);
      cols.forEach((list, i) => { const s = columnSpot(i, cols.length); list.forEach((c, k) => map.set(c, { x: s.x, y: s.y - (list.length - 1 - k) * FAN })); });
      seen.open.forEach((c, i, l) => { map.delete(c); map.set(c, openSpot(i, l.length)); });
      return map;
    }
    const spriteOf = (data) => cards.find((c) => c.data === data);
    const isOpen = (data) => seen.hands[0].includes(data) || seen.open.includes(data);
    function stack() {
      cards = [...spots().keys()].map(spriteOf);
      scene.cards = [...cards];
    }
    const flow = (ms = 220) => Promise.all([...spots()].map(([data, to]) => {
      const c = spriteOf(data);
      return c.x === to.x && c.y === to.y ? null : tween(c, to, ms);
    }));
    function lay() { // alles ohne Bewegung an seinen Platz
      cards = [...spots()].map(([data, to]) => ({ data, key: keyOf(data), ...to, faceUp: isOpen(data), flip: 1, lift: 0 }));
      scene.cards = [...cards];
    }
    const copy = () => ({ hands: table.hands.map((h) => [...h]), pile: table.pile.map((p) => ({ ...p })), open: [] });
    async function turnUp(list, up = true) {
      const turn = list.filter((c) => c.faceUp !== up);
      if (!turn.length) return;
      await Promise.all(turn.map((c) => tween(c, { flip: 0.05 }, 70)));
      for (const c of turn) Object.assign(c, { faceUp: up, key: keyOf(c.data) });
      sound.flip();
      await Promise.all(turn.map((c) => tween(c, { flip: 1 }, 70)));
    }
    const home = (ms = 220) => { scene.hand.pose = 'rest'; return tween(scene.hand, park(), ms); };

    // --- Anzeige ---
    const name = (seat) => (seat ? game.called(seat) : T('du'));
    // Was du gerade ansagen würdest. Asse darf man nicht ansagen, dann zählt deine nächste gewählte Karte.
    function rank() {
      if (table.rank || chosen) return table.rank || chosen;
      const { free } = table;
      const own = picked.find((c) => free.includes(c.rank));
      return own ? own.rank : free.length === 1 ? free[0] : null;
    }
    function infoText() {
      if (table.phase !== 'play') return '';
      const count = seen.pile.reduce((n, p) => n + p.cards.length, 0);
      if (mine && picked.length && !rank()) return T('Asse darfst du nicht ansagen, wähl einen Wert');
      if (mine && picked.length) return table.honest(picked, rank()) ? T('Das stimmt') : T('Das ist gelogen');
      if (mine && table.last) return T`${upper(name(table.top.seat))} hat keine Karten mehr. Glaubst du das?`;
      if (!table.rank || !count) return mine ? T('Du fängst an, tipp Karten an') : '';
      return T`Angesagt: ${T(NAMES[table.rank][1])}, ${count} im Stapel`;
    }
    function show() {
      const { L } = scene;
      const { phase } = table;
      const tally = room ? shared : save;
      $('lRound').textContent = T`Runde ${tally.rounds + (phase === 'done' ? 0 : 1)}`;
      $('lWins').textContent = room ? T`Tisch ${room.code}` : T`Siege ${save.wins}`;
      $('lBest').textContent = room ? '' : T`Rekord ${save.best}`;
      for (const seat of RIVALS) {
        const n = seen.hands[seat].length;
        showPlate(seat, { hidden: false, parts: [n ? n === 1 ? T('1 Karte') : T`${n} Karten` : T('keine')], active: phase === 'play' && table.turn === seat, folded: false });
        showNote(seat, phase === 'done' && table.winner === seat ? 'Gewonnen' : phase === 'done' && table.loser === seat ? 'Vier Asse' : notes[seat], min(L.boardY - 13, L.dealerY + CARD_H - 9));
      }
      const info = infoText();
      $('lInfo').hidden = !info;
      $('lInfo').textContent = info;
      $('lInfo').classList.toggle('warn', mine && picked.length > 0 && !!rank() && !table.honest(picked, rank()));
      if (L.wide) place($('lInfo'), L.cx + 99, L.infoY);
      else place($('lInfo'), L.cx, rowY() - 3 * FAN - LIFT - 11);
      showControls();
    }
    function showControls() {
      $('lTurn').hidden = $('lCards').hidden = !mine;
      for (const c of cards) if (seen.hands[0].includes(c.data)) c.lift = mine && picked.includes(c.data) ? LIFT : 0;
      if (!mine) { if ($('lRanks').open) $('lRanks').close(); return; }
      const { last, top, quads } = table;
      const say = rank();
      $('lRank').hidden = !!table.rank || table.free.length < 2;
      $('lRankName').textContent = say ? T(NAMES[say][1]) : '…';
      for (const b of $('lRanks').children) {
        b.disabled = !table.free.includes(b.dataset.id);
        b.setAttribute('aria-pressed', b.dataset.id === (say || table.free[0]));
      }
      $('lDoubt').hidden = !top;
      $('lAccept').hidden = !last;
      $('lShed').hidden = !quads.length;
      if (quads.length) $('lShed').textContent = T`${claimText(quads[0], 4)} weg`;
      $('lPlay').hidden = last;
      $('lPlay').textContent = say ? T`${claimText(say, picked.length)} ansagen` : T('Ansagen');
      $('lPlay').disabled = !picked.length || !table.fits(picked, say);
      // Eine Fläche je Spalte
      const cols = columns(table.hands[0]);
      const per = perRow(cols.length);
      const { u } = scene.L;
      $('lCards').replaceChildren(...cols.map((list, i) => {
        const on = list.filter((c) => picked.includes(c)).length;
        const b = Object.assign(document.createElement('button'), { className: 'pick', disabled: last });
        b.setAttribute('aria-label', T`${claimText(list[0].rank, list.length)}, ${on} gewählt`);
        b.setAttribute('aria-pressed', on > 0);
        b.onclick = () => pick(list[0].rank);
        const s = columnSpot(i, cols.length);
        const top = s.y - (list.length - 1) * FAN - LIFT;
        const below = s.row === 0 && cols.length > per ? rowGap() - 3 * FAN - LIFT : CARD_H;
        place(b, s.x, top);
        b.style.width = `${(i % per < per - 1 && i < cols.length - 1 ? stepOf(per) : CARD_W) * u}px`;
        b.style.height = `${(s.y + below - top) * u}px`;
        return b;
      }));
    }
    // Jeder Tipp nimmt eine Karte dieses Werts dazu, nach der letzten gehen alle wieder zurück.
    function pick(value) {
      if (!mine || table.last) return;
      const keys = document.activeElement && document.activeElement.classList.contains('pick');
      const list = table.hands[0].filter((c) => c.rank === value);
      const next = list.find((c) => !picked.includes(c));
      if (next && picked.length < RULES.most) picked = [...picked, next];
      else picked = picked.filter((c) => c.rank !== value);
      sound.tap();
      show();
      if (keys) $('lCards').children[columns(table.hands[0]).findIndex((l) => l[0].rank === value)].focus({ preventScroll: true });
    }
    const say = (text) => { live('lMessage', text); $('lMessage').hidden = false; };
    const speak = (seat) => { if (seat) { scene.speaker = game.who(seat).figure; scene.talkUntil = performance.now() + 380; } };

    // --- Bewegung ---
    async function showPlay(seat, list) {
      speak(seat);
      for (const s of RIVALS) notes[s] = '';
      $('lMessage').hidden = true;
      const moving = list.map(spriteOf);
      for (const c of moving) Object.assign(c, { y: c.y - c.lift, lift: 0 });
      if (!seat) await turnUp(moving, false); // Ab jetzt sieht sie niemand mehr.
      seen = copy();
      if (seat) notes[seat] = claimWords(table.rank, list.length);
      stack();
      sound.card();
      if (seat) { show(); await flow(220); } else {
        const { hand, L } = scene;
        hand.pose = 'pinch';
        await tween(hand, { x: moving.at(-1).x + CARD_W - 4, y: moving[0].y + CARD_H - 8 }, 110);
        await Promise.all([flow(220), tween(hand, { x: L.cx + 34, y: L.boardY + CARD_H }, 220)]);
        home();
      }
      sound.tap();
      show();
      await wait(seat ? 260 : 120);
    }
    // r: siehe Luegen.doubt(). Erst aufdecken, dann wandert der Stapel zu dem, der unrecht hatte.
    async function showDoubt(r) {
      speak(r.by);
      for (const c of cards) c.lift = 0;
      if (r.by) notes[r.by] = 'Lüge!';
      show();
      sound.slam();
      if (!r.by) {
        const { hand } = scene;
        hand.pose = 'fist';
        await tween(hand, { y: hand.y - 18 }, 120);
        await tween(hand, { y: hand.y + 18 }, 70);
        home();
      }
      await wait(450);
      seen.open = [...r.cards];
      stack();
      await flow(200);
      await turnUp(r.cards.map(spriteOf));
      const you = (s) => (s ? upper(name(s)) : T('Du'));
      say(() => `${T(r.lie ? 'Gelogen!' : 'Das hat gestimmt!')} ${T`${you(r.taker)} ${T(r.taker ? 'nimmt' : 'nimmst')} ${cardsText(r.count)}.`}`);
      if (!r.taker) sound.lose(); else if (!r.by || !r.seat) sound.win(); else sound.push();
      if (!r.taker && r.by) talk(r.by, 'caught', game.style().luegen);
      await wait(1500);
      for (const s of RIVALS) notes[s] = '';
      seen = copy();
      stack();
      show();
      sound.card();
      await flow(320);
      await Promise.all([turnUp(cards.filter((c) => isOpen(c.data))), turnUp(cards.filter((c) => !isOpen(c.data)), false)]);
      if (!r.taker) home();
    }
    async function showShed(seat, list, value) {
      speak(seat);
      if (seat) notes[seat] = `Vier ${NAMES[value][1]}`;
      const left = copy();
      seen = { ...left, open: list };
      for (const c of list.map(spriteOf)) c.lift = 0;
      stack();
      show();
      sound.card();
      await flow(240);
      await turnUp(list.map(spriteOf));
      say(() => T`${upper(name(seat))} ${T(seat ? 'legt' : 'legst')} vier ${T(NAMES[value][1])} offen weg.`);
      await wait(900);
      await drop(list.map(spriteOf));
      seen = left;
      stack();
      show();
      await flow(150);
    }
    async function showAccept(seat) {
      speak(seat);
      if (seat) notes[seat] = 'Glaub ich';
      show();
      await wait(600);
    }
    async function drop(list) {
      sound.card();
      await Promise.all(list.map((c) => tween(c, { x: -60 }, 260)));
      cards = cards.filter((c) => !list.includes(c));
      scene.cards = scene.cards.filter((c) => !list.includes(c));
    }

    // --- Runde ---
    // anew: Am gemeinsamen Tisch steht table bei einem Gast dann schon.
    async function startRound(anew = false) {
      game.setBusy(true);
      hush();
      mine = false;
      picked = [];
      chosen = null;
      notes = {};
      $('lMessage').hidden = $('lAfter').hidden = true;
      if (cards.length) await drop([...cards]);
      if (!anew) {
        const seats = room ? room.seat().seats : SEATS;
        table = new Luegen(first(seats), undefined, undefined, seats);
        table.start();
        keepRound();
        tell('start');
      }
      seatGuests();
      seen = copy();
      lay();
      const map = spots();
      const jobs = [];
      for (const c of cards) Object.assign(c, deck(), { faceUp: false });
      show();
      home();
      for (let i = 0; i < max(...seen.hands.map((h) => h.length)); i++) for (const seat of [...RIVALS, 0]) { const data = seen.hands[seat][i]; if (data) jobs.push([spriteOf(data), map.get(data)]); }
      await Promise.all(jobs.map(([c, to], i) => wait(i * 20).then(() => { if (i % 4 === 0) sound.card(); return tween(c, to, 200); })));
      await turnUp(seen.hands[0].map(spriteOf));
      show();
      if (!anew) await proceed();
    }
    function yourTurn() {
      mine = true;
      picked = [];
      chosen = null;
      $('lMessage').hidden = true;
      show();
      game.setBusy(false);
      $(table.top ? 'lDoubt' : 'lRank').focus({ preventScroll: true });
    }
    async function proceed() {
      while (table.phase !== 'done') {
        if (room && room.over) { game.setBusy(false); return; }
        const seat = table.turn;
        if (!seat) { yourTurn(); return; }
        show();
        if (room && room.human(seat) && await humanTurn(seat)) continue;
        if (room && room.over) continue;
        await wait(480 + Math.random() * 420);
        await perform(seat, decideLuegen(table.view(seat), TEMPERS[seat - 1]));
      }
      await finish();
    }
    // Führt einen Zug aus: deinen, den eines Gegners oder den eines Mitspielers.
    async function perform(seat, { kind, cards: list, rank: value }) {
      let result;
      if (kind === 'play') table.play(list, value);
      else if (kind === 'doubt') result = table.doubt();
      else if (kind === 'shed') result = table.shed(value);
      else table.accept();
      if (table.phase === 'done') conclude(); else keepRound();
      tell(kind, seat, { kind, seat, list, value, result });
      if (kind === 'play') await showPlay(seat, list);
      else if (kind === 'doubt') await showDoubt(result);
      else if (kind === 'shed') await showShed(seat, result, value);
      else await showAccept(seat);
    }
    async function act(move) {
      if (!mine || !table) return;
      const { kind } = move;
      if (kind === 'play' ? !picked.length || !table.fits(picked, rank()) : kind === 'doubt' ? !table.top : kind === 'accept' ? !table.last : !table.quads.length) return;
      const now = kind === 'play' ? { kind, cards: picked, rank: rank() } : kind === 'shed' ? { kind, rank: table.quads[0] } : { kind };
      mine = false;
      game.setBusy(true);
      $('lMessage').hidden = $('lTurn').hidden = $('lCards').hidden = true;
      if (guest()) { // Der Spielleiter führt den Zug aus und schickt ihn an alle zurück, siehe follow.
        room.act({ ...now, cards: now.cards && packCards(now.cards) });
        return;
      }
      await perform(0, now);
      await proceed();
    }

    // --- Gemeinsamer Tisch: Spielleiter ---
    // Wartet auf einen Mitspieler. false heißt: Er ist weg, der Computer spielt für ihn.
    async function humanTurn(seat) {
      for (;;) {
        const act = await room.wait(seat);
        if (!act) return false;
        const { kind, rank: value } = act;
        const list = Array.isArray(act.cards) ? act.cards.map((key) => table.hands[seat].find((c) => keyOf(c) === key)) : [];
        // Nur was die Regeln gerade erlauben, sonst bekommt er den Stand noch einmal.
        const ok = kind === 'play' ? list.every(Boolean) && table.fits(list, value) : kind === 'doubt' ? !!table.top : kind === 'accept' ? table.last : kind === 'shed' && table.quads.includes(value);
        if (ok) { await perform(seat, { kind, cards: list, rank: value }); return true; }
        room.refuse(seat);
      }
    }
    // Was der Mitspieler auf Platz me sehen darf, mit ihm selbst auf Platz 0. Alles Verdeckte ist nur eine Zahl.
    function sightFor(me) {
      const { seat, by } = turner(me);
      const { phase, turn, rank: value, gone, winner, loser, hands, pile } = table;
      return {
        phase, rank: value, gone: [...gone], rounds: shared.rounds, turn: seat(turn), winner: seat(winner), loser: seat(loser),
        hands: by(hands).map((h, s) => (s ? h.length : packCards(h))),
        pile: pile.map((p) => ({ seat: seat(p.seat), cards: p.seat === me ? packCards(p.cards) : p.cards.length })),
      };
    }
    function tell(what, seat = -1, { list, value, result } = {}) {
      if (!room) return;
      room.tell((me) => {
        const turned = turner(me).seat;
        const ev = { what, seat: turned(seat) };
        if (what === 'play') ev.cards = seat === me ? packCards(list) : list.length;
        if (what === 'shed') Object.assign(ev, { rank: value, cards: packCards(result) });
        if (what === 'doubt') ev.result = { ...result, cards: packCards(result.cards), seat: turned(result.seat), by: turned(result.by), taker: turned(result.taker) };
        return { view: sightFor(me), snap: what === 'back', ev };
      });
    }

    // --- Gemeinsamer Tisch: Gast ---
    const blank = (n) => Array.from({ length: n }, () => ({}));
    const read = (x) => (Array.isArray(x) ? readCards(x) : blank(x));
    // Tisch, wie ihn die Sicht beschreibt
    function build(view) {
      const t = new Luegen();
      Object.assign(t, { phase: view.phase, turn: view.turn, rank: view.rank, gone: view.gone, winner: view.winner, loser: view.loser, hands: view.hands.map(read), pile: view.pile.map((p) => ({ seat: p.seat, cards: read(p.cards) })) });
      t.hands[0] = t.sorted(t.hands[0]);
      return t;
    }
    // Übernimmt einen Zug des Spielleiters, jede Karte auf der Bühne behält dabei ihr Objekt. Gibt zurück, was zu zeigen ist, oder null, wenn die Bühne nicht dazu passt.
    function adopt(view, ev) {
      const next = build(view);
      const { hands, pile } = table;
      const shown = new Map(); // neue Karte -> Karte auf der Bühne
      const face = (c, key) => Object.assign(c, readCards([key])[0]);
      const grab = (list, keys) => { // nimmt Karten aus einer Hand, bekannte genau, sonst irgendwelche
        const got = Array.isArray(keys) && list.every((c) => c.suit) ? keys.map((key) => list.find((c) => keyOf(c) === key)) : list.slice(-(Array.isArray(keys) ? keys.length : keys));
        return got;
      };
      let out = {};
      if (ev.what === 'play') {
        const list = grab(hands[ev.seat], ev.cards);
        if (ev.seat) for (const c of list) { delete c.suit; delete c.rank; }
        out = { list };
        hands[ev.seat] = hands[ev.seat].filter((c) => !list.includes(c));
        pile.push({ seat: ev.seat, cards: list });
      } else if (ev.what === 'doubt') {
        const r = ev.result;
        const list = pile.at(-1).cards;
        if (list.length !== r.cards.length) return null;
        list.forEach((c, i) => face(c, r.cards[i]));
        out = { ...r, cards: list };
        const all = pile.flatMap((p) => p.cards);
        hands[r.taker] = [...hands[r.taker], ...all];
        table.pile = [];
      } else if (ev.what === 'shed') {
        const list = grab(hands[ev.seat], ev.cards);
        list.forEach((c, i) => c && face(c, ev.cards[i]));
        out = { list };
        hands[ev.seat] = hands[ev.seat].filter((c) => !list.includes(c));
      }
      // Deine Karten: Was vom Stapel dazukam, bekommt jetzt sein Bild.
      const known = new Set(hands[0].map(keyOf));
      const rest = next.hands[0].filter((c) => !known.has(keyOf(c)));
      for (const c of hands[0]) if (!c.suit && rest.length) Object.assign(c, rest.shift());
      const mineNow = (h) => packCards(table.sorted(h)).join();
      const same = [...(out.list || []), ...(out.cards || [])].every((c) => c && spriteOf(c)) && mineNow(hands[0]) === mineNow(next.hands[0])
        && hands.every((h, s) => h.length === next.hands[s].length) && table.pile.length === next.pile.length;
      if (!same) return null;
      const { phase, turn, rank: value, gone, winner, loser } = next;
      Object.assign(table, { phase, turn, rank: value, gone, winner, loser });
      hands[0] = table.sorted(hands[0]);
      return out;
    }
    // Spielt nach, was der Spielleiter schickt, bis der Tisch zu ist.
    async function follow() {
      const here = room;
      for (;;) {
        const msg = await here.next();
        if (!msg || !table || room !== here) { if (room === here) game.setBusy(false); return; }
        game.setBusy(true);
        mine = false;
        picked = [];
        $('lTurn').hidden = $('lCards').hidden = true;
        const { view, ev, snap } = msg;
        const out = snap || !cards.length || ev.what === 'start' ? null : adopt(view, ev);
        shared = { rounds: view.rounds };
        if (!snap && ev.what === 'start') {
          table = build(view);
          await startRound(true);
        } else if (!out) {
          table = build(view);
          notes = {};
          const { top } = table;
          if (top && top.seat) notes[top.seat] = claimWords(table.rank, top.cards.length);
          $('lMessage').hidden = $('lAfter').hidden = true;
          seen = copy();
          refresh(true);
        } else if (ev.what === 'play') await showPlay(ev.seat, out.list);
        else if (ev.what === 'doubt') await showDoubt(out);
        else if (ev.what === 'shed') await showShed(ev.seat, out.list, ev.rank);
        else await showAccept(ev.seat);
        if (table.phase === 'done') {
          if (!snap) count();
          await finish();
        } else if (table.turn === 0) yourTurn();
        else show();
      }
    }

    // Hält den Stand fest, noch bevor die letzte Karte liegt.
    let record = false;
    // Fürs Profil. Verliert ein anderer mit vier Assen, bleibt deine Serie stehen.
    function count() {
      const { winner, loser } = table;
      if (!game.who(0).empty) game.count('luegen', room, { won: winner === 0, streak: winner === 0 || (winner === null && loser !== 0 ? undefined : false) });
    }
    function conclude() {
      record = false;
      count();
      if (room) {
        shared = { rounds: shared.rounds + 1 };
        room.keep({ ...shared, round: null });
        return;
      }
      const won = table.winner === 0;
      const now = won ? save.streak + 1 : table.winner === null && table.loser !== 0 ? save.streak : 0; // Verliert ein anderer mit vier Assen, bleibt deine Serie stehen.
      record = now > save.best;
      Object.assign(save, { rounds: save.rounds + 1, wins: save.wins + won, round: null, streak: now, best: max(save.best, now) });
      store();
    }
    async function finish() {
      const { winner } = table;
      if (winner === null) { await lost(); return; }
      const left = table.hands[0].length;
      const { streak } = save;
      const beaten = record && !room;
      const alone = !room;
      show();
      say(() => {
        const text = game.who(0).empty ? T`${upper(name(winner))} hat gewonnen.` : winner ? T`${upper(name(winner))} hat gewonnen. Du hattest noch ${cardsText(left)}.`
          : T('Du hast gewonnen!') + (alone && streak > 1 ? T` Das war der ${streak}. Sieg in Folge.` : '') + (beaten ? T(' Neuer Rekord!') : '');
        return `${text}`;
      });
      if (!winner) { sound.blackjack(); scene.hand.pose = 'fist'; talk(here().at(-1), 'lose', game.style().luegen); } else { sound.lose(); talk(winner, 'win', game.style().luegen); }
      await rest();
    }
    // Vier Asse auf einer Hand: Sie werden gezeigt, ihr Besitzer hat verloren, sonst gewinnt niemand.
    async function lost() {
      const { loser } = table;
      const hand = seen.hands[loser];
      const known = hand.filter((c) => c.rank === RULES.fatal);
      const aces = known.length === SUITS.length ? known : hand.slice(-SUITS.length);
      // Ein Gast kennt die Karten der anderen nicht, aber vier Asse sind immer dieselben.
      aces.forEach((c, i) => Object.assign(c, { suit: SUITS[i], rank: RULES.fatal }));
      seen = { ...seen, hands: seen.hands.map((h, s) => (s === loser ? h.filter((c) => !aces.includes(c)) : h)), open: aces };
      for (const c of cards) c.lift = 0;
      stack();
      show();
      sound.card();
      await flow(260);
      await turnUp(aces.map(spriteOf));
      say(() => `${loser ? T`${upper(name(loser))} hat vier Asse und verliert.` : T('Du hast vier Asse und verlierst.')}`);
      if (loser) { sound.win(); talk(loser, 'lose', game.style().luegen); } else { sound.lose(); talk(here().at(-1), 'win', game.style().luegen); }
      await rest();
    }
    async function rest() {
      await wait(600);
      home();
      $('lAfter').hidden = false;
      $('lNext').focus({ preventScroll: true });
      if (room && !guest()) room.anyone(onward);
      game.setBusy(false);
    }
    function seatGuests() { scene.guests = guests(); }

    // --- Öffnen und Schließen ---
    function clear() {
      mine = false;
      picked = [];
      chosen = null;
      notes = {};
      cards = [];
      scene.cards = [];
      seen = empty();
      table = new Luegen(0, undefined, undefined, (room && room.seats) || SEATS);
      Object.assign(scene.hand, park());
    }
    // Baut eine gespeicherte Runde wieder auf und spielt sie weiter.
    function resume() {
      game.setBusy(true);
      seen = copy();
      const { top } = table;
      if (top && top.seat) notes[top.seat] = claimWords(table.rank, top.cards.length);
      refresh(true);
      if (room) tell('back');
      proceed();
    }
    function open(net = null) {
      room = net;
      $('lMessage').hidden = $('lAfter').hidden = true;
      Object.assign(scene, { coins: [], deckCount: 0 });
      Object.assign(scene.hand, { pose: 'rest', card: null });
      if (!room && paused) { // Weiter mit der Runde, die beim Gang ins Menü offen blieb
        table = paused;
        paused = null;
        mine = true;
        refresh(true);
        game.setBusy(false);
        return;
      }
      if (room) paused = null; // Die Bühne gehört jetzt dem gemeinsamen Tisch. Die eigene Runde kommt danach aus dem Spielstand.
      clear();
      const state = room ? room.state : save;
      if (room) {
        shared = { rounds: (state && state.rounds) || 0 };
        seatGuests();
        show();
        if (guest()) { follow(); return; }
        room.snapshot = (me) => ({ view: sightFor(me) });
      }
      // Runden von vor dieser Regel, in denen jemand schon vier Asse hält, werden neu gegeben.
      if (state && state.round && Array.isArray(state.round.hands) && state.round.hands.some((h) => Array.isArray(h) && h.filter((k) => /A$/.test(k)).length === SUITS.length)) state.round = null;
      const again = state && state.round && table.revive(state.round);
      if (!room && (damaged || (save.round && !again))) recover();
      else if (again) resume();
      else startRound();
    }
    // Der Spielstand passte nicht zusammen: Es geht mit dem weiter, was noch stimmt.
    function recover() {
      damaged = false;
      save.round = null;
      seatGuests();
      show();
      sheet({
        title: 'Spielstand beschädigt',
        text: () => T('Die angefangene Runde ließ sich nicht wiederherstellen und beginnt neu.') + T` Serie (${save.streak}) und Rekord (${save.best}) bleiben.`,
        primary: 'Weiter', onPrimary: () => startRound(), secondary: 'Hauptmenü', onSecondary: game.leave,
      });
    }
    // Gibt zurück, ob der Tisch offen war.
    function close() {
      if (!table) return false;
      if ($('lRanks').open) $('lRanks').close();
      if (!room && mine) paused = table;
      else { cards = []; mine = false; }
      room = null;
      table = null;
      Object.assign(scene, { cards: [], guests: null, deckCount: 52 });
      return true;
    }

    const menu = game.choice($('lRanks'), RULES.order.filter((r) => r !== RULES.fatal).map((id) => ({ id, label: NAMES[id][1] })), ({ id }) => {
      if (!mine || table.rank) return;
      chosen = id;
      show();
      $('lRank').focus({ preventScroll: true });
    });
    $('lRank').onclick = () => { if (mine) menu.show($('lRank')); };
    for (const [id, kind] of [['lPlay', 'play'], ['lDoubt', 'doubt'], ['lAccept', 'accept'], ['lShed', 'shed']]) $(id).onclick = () => act({ kind });
    // Am gemeinsamen Tisch darf jeder weitermachen. Ein Gast sagt es dem Spielleiter, der Erste zählt.
    const onward = () => {
      if ($('lAfter').hidden) return;
      $('lAfter').hidden = true;
      if (guest()) room.act('next'); else startRound();
    };
    $('lNext').onclick = onward;

    // Nach Stilwechsel oder neuer Fenstergröße
    function refresh(moved) {
      if (!table) return;
      if (moved) {
        seatGuests();
        lay();
        Object.assign(scene.hand, park());
      }
      show();
      menu.place();
    }

    return {
      open,
      close,
      get running() { return !!paused || !!save.round || save.rounds > 0; },
      // Neue Partie. Sie beendet die Serie, sonst könnte man jeder Niederlage ausweichen.
      reset() {
        paused = null;
        cards = [];
        Object.assign(save, fresh());
        store();
      },
      get best() { return save.best; },
      get active() { return !!table; },
      refresh,
    };
  }

  Object.assign(BJ, { luegenTable });
}
