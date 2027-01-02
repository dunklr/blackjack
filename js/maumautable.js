// Mau Mau am Tisch: Ablauf, Bewegung und Bedienung. Gezählt wird, wie viele Runden in Folge du nicht verlierst.
// Gerechnet wird in table (maumau.js), gezeigt wird immer nur sight: das, was dein Platz sehen darf.
// Am gemeinsamen Tisch hat nur der Spielleiter ein table. Ein Gast bekommt nach jedem Schritt seine Sicht und spielt sie genauso ab.
globalThis.BJ = globalThis.BJ || {};
{
  const { Mau, MAU_RULES: RULES, MAU_TEMPERS, decideMau, mauFits, turner, CARD_W, CARD_H, RIVAL_SEATS: RIVALS, rivalSeats, cardRow, sound, upper, whole, packCards, readCards, T } = BJ;
  const KEY = 'siebzehn-und-vier-maumau';
  const NAMES = { 2: 'Zwei', 3: 'Drei', 4: 'Vier', 5: 'Fünf', 6: 'Sechs', 7: 'Sieben', 8: 'Acht', 9: 'Neun', 10: 'Zehn', B: 'Bube', D: 'Dame', K: 'König', A: 'Ass' };
  const LIFT = 8;
  const TWO_ROWS = 10; // ab so vielen Karten liegen sie am Handy in zwei Reihen
  const HEAP = 4; // so viele abgelegte Karten sind zu sehen
  const LATE = 3000; // So lange kannst du Mau noch nachholen.
  const TRIP = 1500; // Zuschlag für Mitspieler: Bewegung und Weg durchs Netz
  const ARROW = '<svg viewBox="0 0 15 9" aria-hidden="true"><path d="M0 3h9v3H0zM9 0h2v9H9zM11 1h1v7h-1zM12 2h1v5h-1zM13 3h1v3h-1zM14 4h1v1h-1z"/></svg>';
  const $ = (id) => document.getElementById(id);
  const keyOf = (c) => c.suit + c.rank;
  const cardsText = (n) => (n === 1 ? T('1 Karte') : T`${n} Karten`);

  // game liefert Bühne, Bewegung und Anzeigen aus main.js.
  function mauTable(game) {
    const { scene, hush, live, sheet, place, load, keep: write } = game;
    // Haben alle Menschen am Tisch ihre Karten los, spielen die Gegner den Rest schneller aus.
    const among = () => !!sight && sight.phase === 'play' && sight.counts.every((n, seat) => !n || (seat && !game.who(seat).name));
    let skip = false; // Du willst gleich das Ergebnis sehen
    const pace = () => (!among() ? 1 : skip ? 0.01 : 0.4);
    const tween = (obj, to, ms) => game.tween(obj, to, ms * pace());
    const wait = (ms) => game.wait(ms * pace());
    let active = false;
    let table = null; // die Regeln, null bei einem Gast
    let sight = null; // was du gerade siehst
    let mine = false; // Du bist am Zug
    let picked = ''; // deine gewählte Karte
    let said = false; // Mau ist gesagt und gilt für den nächsten Zug
    let sent = false; // Deine vorletzte Karte ist gelegt, Mau geht noch
    let late = null; // wartet auf dein nachgeholtes Mau
    let notes = {};
    // Karten auf der Bühne. Fremde und die im Stapel haben kein Gesicht (key '').
    let own = [];
    let theirs = [[], [], [], [], []];
    let heap = [];
    let stock = [];
    // Gemeinsamer Tisch, sonst null. shared zählt dort die Runden, Serie und Rekord im Spielstand bleiben unberührt.
    let room = null;
    let shared = null;
    const guest = () => !!room && !room.isHost;

    // --- Spielstand ---
    const fresh = () => ({ starter: -1, rounds: 0, streak: 0, round: null });
    let save = { ...fresh(), best: 0 };
    const stored = load(KEY);
    save = { ...save, ...stored };
    const valid = whole(save.starter, -1, 4) && whole(save.rounds);
    let damaged = !stored || !valid; // beim Öffnen einmal sagen, dass die Runde neu beginnt
    if (!valid) Object.assign(save, { starter: -1, rounds: 0, round: null });
    if (!whole(save.streak)) save.streak = 0;
    if (!whole(save.best) || save.best < save.streak) save.best = save.streak;
    const store = () => write(KEY, save);
    // Die laufende Runde steht nach jedem Schritt im Spielstand, noch bevor sich etwas bewegt.
    function keepRound() {
      if (room) { room.keep({ ...shared, starter: table.starter, round: table.pack() }); return; }
      save.round = table.pack();
      store();
    }
    let record = false;
    // Fürs Profil: Gewonnen hat, wer zuerst fertig ist, die Serie endet beim Letzten.
    function count({ winner, last }) {
      if (!game.who(0).empty) game.count('mau', room, { won: winner === 0, streak: last !== 0 });
    }
    function conclude() {
      const { last } = table.result;
      record = false;
      count(table.result);
      if (room) {
        shared = { rounds: shared.rounds + 1 };
        room.keep({ ...shared, starter: last, round: null });
        return;
      }
      const streak = last === 0 ? 0 : save.streak + 1;
      record = streak > save.best && streak > 1;
      Object.assign(save, { starter: last, rounds: save.rounds + 1, round: null, streak, best: Math.max(save.best, streak) });
      store();
    }

    // Was Platz me sehen darf, mit ihm selbst auf Platz 0
    function sightFor(me) {
      const t = turner(me);
      const { phase, turn, dir, wish, due, drew, owed, out, hands, stock: left, pile, result } = table;
      return {
        phase, dir, wish, due, drew, players: table.seats.length, turn: t.seat(turn), owed: t.seat(owed), out: t.list(out), rounds: room ? shared.rounds : save.rounds,
        hand: packCards(hands[me]), counts: t.by(hands.map((h) => h.length)), pile: packCards(pile.slice(-HEAP)), stock: left.length,
        open: result && t.by(hands.map(packCards)), result: result && { winner: t.seat(result.winner), last: t.seat(result.last) },
      };
    }

    // --- Plätze auf dem Tisch ---
    const { seatX, guests, showPlate, showNote, talk } = rivalSeats(game, { box: 'mSeats', plateId: 'mSeat', noteId: 'mNote' });
    const row = cardRow(scene, 116); // Die Knöpfe beim Buben sind breiter.
    const { rivalSpot } = row;
    // Am Handy liegen viele Karten in zwei Reihen. Die untere verdeckt die obere, Zahl und Farbe schauen aber immer heraus.
    const phone = () => matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600;
    const split = (n) => n >= TWO_ROWS && phone();
    const perRow = (n) => (split(n) ? Math.ceil(n / 2) : n);
    // Am Handy rückt die Mitte so weit herunter, dass die Karten der Gegner sie nicht verdecken.
    const boardY = () => { const { L } = scene; return phone() ? Math.max(L.boardY, L.dealerY + CARD_H + 2) : L.boardY; };
    const rowGap = () => game.style().mau.peek; // Von der oberen Reihe schauen nur Zahl und Farbzeichen heraus.
    // Deine Karten liegen unter der Mitte. Reicht die Höhe nicht, rücken sie über deren unteren Rand.
    // Quer bleibt von der unteren Reihe genug im Bild. Hochkant halten sie Abstand zu den Knöpfen, bei der Farbwahl bleiben Zahl und Farbe frei.
    const rowY = (n) => {
      const { L } = scene;
      if (!phone()) return row.rowY();
      const free = boardY() + CARD_H + 3;
      const choice = L.H - Math.ceil(162 / L.u) - 23; // tiefer verdecken die vier Farben Zahl und Zeichen
      if (split(n)) return Math.min(free, L.H - rowGap() - (L.wide ? 30 : Math.ceil(96 / L.u) + CARD_H), L.wide || !asks(picked) ? Infinity : choice - rowGap());
      if (L.wide) return Math.min(Math.max(row.rowY(), free), L.H - CARD_H - 3);
      return Math.min(Math.max(row.rowY(), free + 12), asks(picked) ? choice : Infinity); // dazwischen steht der Hinweis
    };
    const stepOf = (n) => row.stepOf(perRow(n));
    const inFront = (i, n) => i >= perRow(n);
    const handSpot = (i, n) => {
      const per = perRow(n);
      return { x: row.handSpot(i % per, per).x, y: rowY(n) + (inFront(i, n) ? rowGap() : 0) };
    };
    const park = (n) => {
      const at = row.park(perRow(n));
      return { x: at.x, y: at.y - row.rowY() + rowY(n) + (split(n) && !scene.L.wide ? rowGap() : 0) };
    };
    const stockSpot = (i) => ({ x: scene.L.cx - 36, y: boardY() - i });
    // Jede Karte liegt etwas versetzt auf der vorigen.
    const heapSpot = (c) => ({ x: scene.L.cx + 5 + [0, 2, -2, 1, -1][c.at % 5], y: boardY() + [0, 1, 2, 0, 1][c.at % 5] });
    function spotOf() {
      const map = new Map();
      stock.forEach((c, i) => map.set(c, stockSpot(i)));
      for (const c of heap) map.set(c, heapSpot(c));
      theirs.forEach((list, seat) => list.forEach((c, i) => map.set(c, rivalSpot(seatX(seat), i, list.length))));
      own.forEach((c, i) => map.set(c, handSpot(i, own.length)));
      return map;
    }
    const blank = (key = '', faceUp = false) => ({ key, faceUp, flip: 1, lift: 0, dim: false, ...stockSpot(0) });
    const pileUp = () => { scene.cards = [...theirs.flat(), ...stock, ...heap, ...own]; };
    const flow = (ms = 200) => Promise.all([...spotOf()].map(([c, to]) => (c.x === to.x && c.y === to.y ? null : tween(c, to, ms))));
    const stockLayers = (n) => Array.from({ length: Math.min(4, Math.ceil(n / 8)) }, () => blank());
    // Legt alles ohne Bewegung so hin, wie sight es sagt.
    function lay() {
      stock = stockLayers(sight.stock);
      heap = sight.pile.map((key, i) => ({ ...blank(key, true), at: i }));
      own = sight.hand.map((key) => blank(key, true));
      theirs = sight.counts.map((n, seat) => (seat ? Array.from({ length: n }, (_, i) => blank(sight.open ? sight.open[seat][i] : '', !!sight.open)) : []));
      settleDown();
      pileUp();
    }
    const settleDown = () => { for (const [c, to] of spotOf()) Object.assign(c, to); };
    async function turnUp(list) {
      const turn = list.filter((c) => !c.faceUp);
      if (!turn.length) return;
      await Promise.all(turn.map((c) => tween(c, { flip: 0.05 }, 70)));
      for (const c of turn) c.faceUp = true;
      sound.flip();
      await Promise.all(turn.map((c) => tween(c, { flip: 1 }, 70)));
    }
    const home = (ms = 220) => { scene.hand.pose = 'rest'; return tween(scene.hand, park(Math.max(1, own.length)), ms); };

    // --- Anzeige ---
    const suitName = (suit) => game.style().arsch.suits[suit].split(' (')[0];
    const topCard = () => readCards(sight.pile.slice(-1))[0];
    const rules = () => ({ top: topCard(), wish: sight.wish, due: sight.due });
    const cardOf = (key) => readCards([key])[0];
    const usable = (key) => mauFits(RULES, cardOf(key), rules());
    const asks = (key) => !!key && cardOf(key).rank === RULES.wild && (sight.hand.length > 1 || sight.counts.filter((n) => n).length > 2);
    // Wer übrig bleibt, hat den letzten Platz.
    const placed = (seat) => sight.phase === 'done' || sight.out.includes(seat);
    const placeText = (seat) => T`${(sight.out.indexOf(seat) + 1) || sight.players}. Platz`;
    // Farbzeichen wie auf den Karten im jetzigen Stil. Die Zeichen sind verschieden groß,
    // darum zählt beim Mitten nur, was wirklich gezeichnet ist. Doppelt so fein, damit auch halbe Punkte aufgehen.
    const FIELD = 23;
    function pip(suit) {
      const { emblem, ground } = game.style().mau;
      const p = new BJ.Pix(BJ.CARD_W, BJ.CARD_H);
      emblem(p, suit);
      let [l, t, r, b] = [p.w, p.h, 0, 0];
      for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.d[(y * p.w + x) * 4 + 3]) { l = Math.min(l, x); t = Math.min(t, y); r = Math.max(r, x + 1); b = Math.max(b, y + 1); }
      const c = Object.assign(document.createElement('canvas'), { className: 'pip', width: FIELD * 2, height: FIELD * 2 });
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.fillStyle = ground(suit);
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(p.canvas(), l, t, r - l, b - t, FIELD - (r - l), FIELD - (b - t), (r - l) * 2, (b - t) * 2);
      return c;
    }
    function infoText() {
      if (sight.phase !== 'play') return '';
      const { due, wish } = sight;
      if (due) return mine ? T`Zieh ${due} oder leg eine Sieben` : T`${due} ziehen oder Sieben`;
      const { suit, rank } = topCard();
      return wish ? T`Gewünscht: ${T(suitName(wish))}` : T`${T(suitName(suit))} oder ${T(NAMES[rank])}`;
    }
    function show() {
      const { L } = scene;
      const { phase, counts, out } = sight;
      const done = phase === 'done';
      $('mRole').textContent = game.who(0).empty ? T('Du schaust zu') : placed(0) ? placeText(0) : cardsText(own.length);
      $('mStreak').textContent = room ? T`Tisch ${room.code}` : T`Serie ${save.streak}`;
      $('mBest').textContent = room ? T`Runde ${sight.rounds + (done ? 0 : 1)}` : T`Rekord ${save.best}`;
      for (const seat of RIVALS) {
        showPlate(seat, {
          hidden: false, parts: [placed(seat) ? placeText(seat) : cardsText(counts[seat])],
          active: sight.turn === seat, folded: !done && out.includes(seat),
        });
        showNote(seat, notes[seat], Math.min(boardY() - 13, L.dealerY + CARD_H - 9));
      }
      const info = infoText();
      $('mInfo').hidden = !info || (!L.wide && asks(picked) && rowY(own.length) < boardY() + CARD_H + 13); // auf kurzen Handys braucht die Farbwahl den Platz
      $('mInfo').textContent = info;
      $('mInfo').classList.toggle('warn', mine && sight.due > 0);
      if (L.wide) place($('mInfo'), L.cx + 104, boardY() + 12);
      else if (split(own.length)) place($('mInfo'), (L.cx - 38) / 2, Math.max(boardY() + 4, L.dealerY + CARD_H + 3));
      else place($('mInfo'), L.cx, rowY(own.length) - 13);
      $('mInfo').classList.toggle('beside', !L.wide && split(own.length));
      const sign = $('mSign');
      sign.hidden = done || !heap.length;
      if (!sign.hidden) {
        // Platz 1 sitzt links, 4 rechts. Vorwärts geht es also nach rechts.
        sign.innerHTML = ARROW;
        sign.firstChild.classList.toggle('left', sight.dir < 0);
        const wild = topCard().rank === RULES.wild;
        if (wild) sign.append(pip(sight.wish || topCard().suit));
        sign.setAttribute('aria-label', T`Es geht nach ${sight.dir < 0 ? T('links') : T('rechts')} herum`);
        place(sign, L.cx + 42, boardY() + (L.wide ? (wild ? 9 : 15) : 6)); // mit Farbzeichen höher, sonst läge es auf den eigenen Karten
      }
      showControls();
    }
    function showControls() {
      const open = mine || sent;
      $('mRest').hidden = !!room || skip || !among();
      $('mTurn').hidden = !open;
      $('mCards').hidden = !mine;
      for (const c of own) Object.assign(c, { dim: mine && !usable(c.key), lift: mine && picked === c.key ? LIFT : 0 });
      if (!open) return;
      const wild = mine && asks(picked);
      $('mMau').setAttribute('aria-pressed', said);
      $('mSuits').hidden = $('mTurnRound').hidden = !wild;
      $('mPlay').hidden = $('mDraw').hidden = wild; // zurück geht es mit einem zweiten Tipp auf den Buben
      $('mPlay').disabled = !mine || !picked;
      $('mDraw').disabled = !mine;
      $('mDraw').textContent = mine && sight.drew ? T('Weiter') : mine && sight.due ? T`${sight.due} ziehen` : T('Ziehen');
      if (wild) {
        $('mSuits').replaceChildren(...RULES.suits.map((suit) => {
          const b = Object.assign(document.createElement('button'), { className: 'btn' });
          b.dataset.suit = suit;
          b.setAttribute('aria-label', T`${T(suitName(suit))} wünschen`);
          b.append(pip(suit));
          b.onclick = () => act('play', { wish: suit });
          return b;
        }));
      }
      if (!mine) return;
      const { u } = scene.L;
      $('mCards').replaceChildren(...own.map(({ key }, i) => {
        const b = Object.assign(document.createElement('button'), { className: 'pick', disabled: !usable(key) });
        b.setAttribute('aria-label', T`${T(suitName(cardOf(key).suit))} ${T(NAMES[cardOf(key).rank])}`);
        b.setAttribute('aria-pressed', picked === key);
        b.onclick = () => pick(key);
        const n = own.length;
        const s = handSpot(i, n);
        // In zwei Reihen gehört jeder Reihe nur, was von ihr zu sehen ist.
        const front = inFront(i, n);
        const top = front && picked !== key ? 0 : LIFT;
        place(b, s.x, s.y - top);
        b.style.width = `${(i < n - 1 && i !== perRow(n) - 1 ? stepOf(n) : CARD_W) * u}px`;
        b.style.height = `${((split(n) && !front ? rowGap() : CARD_H) + top) * u}px`;
        return b;
      }));
    }
    const note = (text) => { live('mMessage', text); $('mMessage').hidden = !text; };

    // --- Bedienung ---
    // Der erste Tipp wählt die Karte, der zweite legt sie. Beim Buben kommt vorher die Frage nach Farbe oder Richtung.
    function pick(key) {
      if (!mine || !usable(key)) return;
      if (picked === key) { if (!asks(key)) { act('play'); return; } picked = ''; } else picked = key;
      const keys = document.activeElement && document.activeElement.classList.contains('pick');
      sound.tap();
      settleDown(); // Auf kurzen Handys machen zwei Reihen der Farbwahl Platz.
      show();
      if (keys) $('mCards').children[own.findIndex((c) => c.key === key)].focus({ preventScroll: true });
    }
    // Zu früh gesagt passiert nichts.
    function mau() {
      if (late) { const done = late; late = null; said = true; sound.tap(); showControls(); done(true); return; }
      if (said || !(sent || (mine && sight.hand.length === 2))) return;
      said = true;
      sound.tap();
      showControls();
    }
    function yourTurn() {
      mine = true;
      picked = '';
      said = sent = false;
      show();
      game.setBusy(false);
      $(own.some((c) => usable(c.key)) ? 'mPlay' : 'mDraw').focus({ preventScroll: true });
    }
    async function act(kind, how = {}) {
      if (!mine) return;
      const key = picked;
      if (kind === 'play' && (!key || !usable(key) || (asks(key) && !how.wish && !how.turn))) return;
      const move = kind === 'play' ? { kind, card: key, ...how, mau: said } : { kind: sight.drew ? 'pass' : 'draw' };
      mine = false;
      picked = '';
      sent = kind === 'play' && sight.hand.length === 2;
      if (!sent) said = false;
      game.setBusy(true);
      note('');
      showControls();
      if (guest()) { room.act(move); return; } // Der Spielleiter führt den Zug aus und schickt ihn an alle zurück, siehe follow.
      await perform(0, move);
      await proceed();
    }

    // --- Runde ---
    async function startRound() {
      game.setBusy(true);
      if (room) table.seats = room.seat().seats;
      table.start();
      await step('start');
      await proceed();
    }
    async function proceed() {
      for (;;) {
        if (room && room.over) { game.setBusy(false); return; }
        if (table.phase === 'done') { await finish(); return; }
        if (table.owed >= 0) { await settle(table.owed); continue; }
        if (table.turn === 0) { yourTurn(); return; }
        if (room && room.human(table.turn) && await humanTurn(table.turn)) continue;
        if (room && room.over) continue;
        await rivalTurn(table.turn);
      }
    }
    // Ein Schritt ist gerechnet: sichern, an alle schicken, zeigen.
    async function step(what, seat = -1, more = {}) {
      if (table.phase === 'done') conclude(); else keepRound();
      tell(what, seat, more);
      await play({ what, seat, ...more }, sightFor(0));
    }
    function tell(what, seat = -1, more = {}) {
      if (!room) return;
      room.tell((me) => {
        const { seat: turned } = turner(me);
        return { view: sightFor(me), snap: what === 'back', ev: { what, ...more, seat: turned(seat), ...('skipped' in more ? { skipped: turned(more.skipped) } : {}) } };
      });
    }
    async function perform(seat, { kind, card, wish, turn, mau: loud }) {
      if (kind === 'draw') { const { n, mixed } = table.draw(); await step('draw', seat, { n, mixed }); return; }
      if (kind === 'pass') { table.pass(); await step('pass', seat); return; }
      const two = table.hands[seat].length === 2;
      const how = turn ? { turn: true } : wish ? { wish } : {};
      const asked = table.asks(table.hands[seat].find((c) => keyOf(c) === card));
      const skipped = table.play(table.hands[seat].find((c) => keyOf(c) === card), how, !!loud);
      await step('play', seat, { card, skipped, turned: asked && !!turn, loud: two && !!loud });
    }
    async function rivalTurn(seat) {
      await wait(table.drew ? 350 : 520 + Math.random() * 350);
      if (room && room.over) return;
      const temper = MAU_TEMPERS[seat - 1];
      const move = decideMau(table.view(seat), temper);
      await perform(seat, move ? { kind: 'play', card: keyOf(move.card), ...move.how, mau: Math.random() >= temper.forget } : { kind: table.drew ? 'pass' : 'draw' });
    }
    // Jemand hat die vorletzte Karte gelegt, ohne Mau zu sagen. Noch ist Zeit dafür.
    async function settle(seat) {
      let ok = false;
      if (!seat) ok = await ownMau();
      else if (room && room.human(seat)) { const got = await room.wait(seat, LATE + TRIP); ok = (got && got.kind === 'mau') || !room.human(seat); }
      else await wait(900);
      if (room && room.over) return;
      if (ok) { table.say(); await step('mau', seat); } else await step('forgot', seat, table.forget());
    }
    // Die echte Uhr, nicht wait: Die drei Sekunden gelten auch, wenn Bewegungen abgeschaltet sind.
    function ownMau() {
      if (said) return Promise.resolve(true);
      sent = true;
      showControls();
      return new Promise((done) => {
        const timer = setTimeout(() => { late = null; done(false); }, LATE);
        late = (yes) => { clearTimeout(timer); done(yes); };
      });
    }
    // Wartet auf einen Mitspieler. false heißt: Er ist weg, der Computer spielt für ihn.
    async function humanTurn(seat) {
      for (;;) {
        const got = await room.wait(seat);
        if (!got) return false;
        const { kind, card, wish, turn } = got;
        const found = kind === 'play' && table.hands[seat].find((c) => keyOf(c) === card);
        // Nur was die Regeln gerade erlauben, sonst bekommt er den Stand noch einmal.
        if (kind === 'draw' ? !table.drew : kind === 'pass' ? table.drew : found && table.allows(found, turn ? { turn: true } : { wish })) { await perform(seat, got); return true; }
        room.refuse(seat);
      }
    }

    // --- Bewegung: spielt einen Schritt ab, danach gilt next ---
    async function play(ev, next) {
      const { what, seat } = ev;
      notes = {};
      if (what !== 'start') quiet();
      if (seat > 0) { scene.speaker = game.who(seat).figure; if (what !== 'pass') scene.talkUntil = performance.now() + 300; }
      if (what === 'start') { await deal(next); return; }
      if (what === 'play') await toHeap(ev, next);
      else if (what === 'draw' || what === 'forgot') await fromStock(ev, next);
      else {
        sight = next;
        if (what === 'mau') shout(seat, 'Mau!');
        else if (seat) notes[seat] = 'Passt';
        sound.tap();
        show();
        await wait(200);
      }
      if (what === 'forgot' || (what === 'mau' && !seat)) { sent = false; showControls(); }
    }
    // Ohne Ansage steht dort nichts, oder dass du schon fertig bist.
    const quiet = () => note(sight && sight.out.includes(0) ? () => T`Du bist fertig: ${placeText(0)}.` : '');
    function shout(seat, text) {
      if (!seat) { note(() => T`Du: „${text}“`); return; }
      notes[seat] = text;
      talk(seat, 'mau', { mau: [text] });
    }
    async function deal(next) {
      hush();
      mine = sent = said = false;
      picked = '';
      $('mAfter').hidden = true;
      note('');
      if (scene.cards.length) { sound.card(); await Promise.all(scene.cards.map((c) => tween(c, { x: -60 }, 260))); }
      sight = next;
      seatGuests();
      lay();
      for (const c of [...heap, ...own, ...theirs.flat()]) Object.assign(c, stockSpot(stock.length - 1), { faceUp: false });
      show();
      home();
      const order = Array.from({ length: RULES.each }, (_, i) => [...RIVALS.map((s) => theirs[s][i]), own[i]]).flat().filter(Boolean);
      await Promise.all(order.map((c, i) => wait(i * 32).then(() => { if (i % 3 === 0) sound.card(); return tween(c, spotOf().get(c), 200); }))); // Plätze erst jetzt: Inzwischen kann sich die Fenstergröße geändert haben.
      await turnUp(own);
      await tween(heap[0], heapSpot(heap[0]), 200);
      await turnUp(heap);
      show();
      if (sight.turn) await wait(300);
    }
    async function toHeap({ seat, card, skipped, turned, loud }, next) {
      const list = seat ? theirs[seat] : own;
      const c = (seat ? list[Math.floor(list.length / 2)] : list.find((x) => x.key === card)) || blank(card);
      if (seat) theirs[seat] = list.filter((x) => x !== c); else own = list.filter((x) => x !== c);
      Object.assign(c, { key: card, dim: false, y: c.y - c.lift, lift: 0, at: heap.length ? heap.at(-1).at + 1 : 0 });
      const under = heap;
      heap = [...heap, c];
      sight = next;
      pileUp();
      sound.card();
      if (seat) { await flow(220); await turnUp([c]); } else {
        for (const x of own) x.dim = false;
        const { hand, L } = scene;
        hand.pose = 'pinch';
        await tween(hand, { x: c.x + CARD_W - 4, y: c.y + CARD_H - 8 }, 130);
        await Promise.all([flow(220), tween(hand, { x: L.cx + 32, y: boardY() + CARD_H }, 220)]);
        sound.tap();
        home();
      }
      heap = [...under, c].slice(-HEAP);
      pileUp();
      const left = sight.counts[seat];
      if (sight.wish) { if (seat) notes[seat] = `Wünscht ${suitName(sight.wish)}`; else { const wished = sight.wish; note(() => T`Du wünschst dir ${T(suitName(wished))}.`); } }
      if (turned) { if (seat) notes[seat] = 'Andersrum!'; else note('Andersrum!'); }
      if (!left) shout(seat, 'Mau Mau!');
      else if (loud) shout(seat, 'Mau!');
      if (!seat && (loud || !left)) sent = false;
      if (!seat) skip = false;
      if (!seat && !left && sight.phase === 'play') { if (sight.out[0] === 0) { sound.blackjack(); scene.hand.pose = 'fist'; } else sound.push(); }
      if (skipped > 0) notes[skipped] = 'Setzt aus';
      if (skipped === 0) { note('Du setzt aus.'); sound.push(); }
      show();
      await wait(skipped >= 0 || turned || sight.wish || loud || !left ? 550 : 160);
    }
    async function fromStock({ seat, n, mixed, what }, next) {
      if (mixed) { // Der Ablagestapel wandert neu gemischt zurück.
        const back = heap.slice(0, -1);
        heap = heap.slice(-1);
        if (back.length) { sound.card(); await Promise.all(back.map((c) => tween(c, stockSpot(0), 260))); }
      }
      sight = next;
      const forgot = what === 'forgot';
      if (forgot) { if (seat) notes[seat] = 'Mau vergessen!'; else note('Mau vergessen! Du ziehst eine Karte.'); sound.lose(); } else if (seat) notes[seat] = n === 1 ? 'Zieht' : `Zieht ${n}`;
      let fresh;
      if (seat) {
        fresh = Array.from({ length: n }, () => blank());
        theirs[seat] = [...theirs[seat], ...fresh];
      } else {
        const have = new Map(own.map((c) => [c.key, c]));
        own = next.hand.map((key) => have.get(key) || blank(key));
        fresh = own.filter((c) => !have.has(c.key));
      }
      stock = stockLayers(next.stock);
      stock.forEach((c, i) => Object.assign(c, stockSpot(i)));
      pileUp();
      show();
      for (const c of fresh) c.x = stockSpot(0).x;
      if (fresh.length) sound.card();
      await flow(240);
      if (!seat) { await turnUp(fresh); home(); }
      if (!n && !seat) note('Es gibt keine Karten mehr zum Ziehen.');
      await wait(forgot ? 500 : 180);
    }

    async function finish() {
      const { winner, last } = sight.result;
      // Alle zeigen, was sie noch haben.
      for (const seat of RIVALS) theirs[seat].forEach((c, i) => { c.key = sight.open[seat][i]; });
      await turnUp(theirs.flat());
      sent = false;
      show();
      const beaten = record;
      const name = (seat) => (seat ? game.called(seat) : T('du'));
      note(() => {
        const first = winner ? T`${upper(name(winner))} gewinnt.` : T('Du gewinnst.');
        const you = winner && last && !game.who(0).empty ? T` Du hast den ${sight.out.indexOf(0) + 1}. Platz.` : '';
        const loser = last ? ` ${T`${upper(name(last))} verliert.`}` : T(' Du verlierst.');
        return `${first}${you}${loser}${beaten ? T(' Neuer Rekord!') : ''}`;
      });
      if (!last) { sound.lose(); game.quake(2, 240); } else sound.push();
      if (winner) talk(winner, 'win', game.style().mau); else { scene.hand.pose = 'fist'; talk(last, 'lose', game.style().mau); }
      await wait(600);
      home();
      $('mAfter').hidden = false;
      $('mNext').focus({ preventScroll: true });
      if (room && !guest()) room.anyone(onward);
      game.setBusy(false);
    }

    // --- Gemeinsamer Tisch: Gast. Spielt nach, was der Spielleiter schickt, bis der Tisch zu ist. ---
    async function follow() {
      const here = room;
      for (;;) {
        const msg = await here.next();
        if (!msg || !active || room !== here) { if (room === here) game.setBusy(false); return; }
        game.setBusy(true);
        mine = false;
        late = null;
        picked = '';
        record = false;
        const { ev, snap, view } = msg;
        if (snap || (!sight && ev.what !== 'start')) {
          sight = view;
          sent = false;
          notes = {};
          $('mAfter').hidden = true;
          quiet();
          lay();
          refresh(true);
        } else await play(ev, view);
        if (sight.phase === 'done') {
          if (!snap) count(sight.result);
          await finish();
        }
        else if (sight.owed === 0) {
          sent = true;
          showControls();
          const shoutOut = () => here.act({ kind: 'mau' });
          if (said) shoutOut(); else late = shoutOut;
        } else if (sight.turn === 0 && sight.owed < 0) yourTurn();
        else { sent = false; show(); }
      }
    }

    // --- Öffnen und Schließen ---
    function seatGuests() { scene.guests = guests(); }
    function open(net = null) {
      room = net;
      active = true;
      mine = said = sent = skip = false;
      late = null;
      picked = '';
      notes = {};
      sight = null;
      [own, theirs, heap, stock] = [[], [[], [], [], [], []], [], []];
      for (const id of ['mAfter', 'mRest', 'mTurn', 'mCards', 'mSign', 'mInfo']) $(id).hidden = true;
      note('');
      for (const id of ['mRole', 'mStreak', 'mBest']) $(id).textContent = '';
      Object.assign(scene, { coins: [], cards: [], deckCount: 0 });
      Object.assign(scene.hand, { pose: 'rest', card: null, ...park(RULES.each) });
      seatGuests();
      for (const seat of RIVALS) { showPlate(seat, { hidden: false, parts: [], active: false, folded: false }); showNote(seat, ''); }
      if (guest()) { table = null; follow(); return; }
      const state = room ? room.state || {} : save;
      if (room) {
        shared = { rounds: state.rounds || 0 };
        room.snapshot = (me) => ({ view: sightFor(me) });
      }
      table = new Mau(whole(state.starter, -1, 4) ? state.starter : -1, undefined, undefined, (room && room.seats) || undefined);
      const again = state.round && table.revive(state.round);
      if (!room && (damaged || (state.round && !again))) { recover(); return; }
      if (!again) { startRound(); return; }
      // Weiter mit der Runde, die offen blieb, auch nach dem Gang ins Menü
      game.setBusy(true);
      sight = sightFor(0);
      lay();
      refresh(true);
      quiet();
      tell('back');
      proceed();
    }
    // Der Spielstand passte nicht zusammen: Es geht mit dem weiter, was noch stimmt.
    function recover() {
      damaged = false;
      save.round = null;
      sheet({
        title: 'Spielstand beschädigt',
        text: () => T`Die angefangene Runde ließ sich nicht wiederherstellen und beginnt neu. Serie (${save.streak}) und Rekord (${save.best}) bleiben.`,
        primary: 'Weiter', onPrimary: () => startRound(), secondary: 'Hauptmenü', onSecondary: game.leave,
      });
    }
    // Gibt zurück, ob der Tisch offen war.
    function close() {
      if (!active) return false;
      active = mine = sent = false;
      late = room = table = sight = null;
      $('mCards').replaceChildren();
      Object.assign(scene, { cards: [], guests: null, deckCount: 52 });
      return true;
    }
    // Nach Stilwechsel oder neuer Fenstergröße
    function refresh(moved) {
      if (!active) return;
      if (moved) seatGuests();
      if (!sight) return;
      // Nur zurechtrücken, nicht neu hinlegen: Es kann sich gerade etwas bewegen.
      if (moved || split(own.length)) { // Wie eng die Reihen liegen, hängt vom Stil ab.
        settleDown();
        Object.assign(scene.hand, park(Math.max(1, own.length)));
      }
      show();
    }

    $('mPlay').onclick = () => act('play');
    $('mDraw').onclick = () => act('draw');
    $('mTurnRound').onclick = () => act('play', { turn: true });
    $('mMau').onclick = mau;
    $('mSkip').onclick = () => { skip = true; sound.tap(); showControls(); };
    // Am gemeinsamen Tisch darf jeder weitermachen. Ein Gast sagt es dem Spielleiter, der Erste zählt.
    const onward = () => {
      if ($('mAfter').hidden) return;
      $('mAfter').hidden = true;
      if (guest()) room.act('next'); else startRound();
    };
    $('mNext').onclick = onward;

    return {
      open,
      close,
      refresh,
      // Das Menü spult vor. Dabei soll niemand sein Mau verlieren.
      hurry() { if (active && !room) { said = true; if (late) mau(); } },
      get running() { return !!save.round || save.rounds > 0; },
      // Neue Partie. Sie beendet die Serie, sonst könnte man jeder Niederlage ausweichen.
      reset() { Object.assign(save, fresh()); store(); },
      get best() { return save.best; },
      get active() { return active; },
    };
  }

  Object.assign(BJ, { mauTable });
}
