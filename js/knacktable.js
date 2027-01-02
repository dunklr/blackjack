// Knack am Tisch: Ablauf, Bewegung und Bedienung. Gezählt wird, wie viele Runden in Folge du kein Leben verlierst.
// Gezeigt wird immer nur die eigene Sicht (sightFor), auch allein. Am gemeinsamen Tisch rechnet der Spielleiter
// und schickt jedem Gast nach jedem Zug dessen Sicht und was geschehen ist. Gespielt wird das bei allen gleich (play).
globalThis.BJ = globalThis.BJ || {};
{
  const { Knack, KNACK_RULES: RULES, KNACK_TEMPERS, knackScore, decideKnack, CARD_W, CARD_H, RIVAL_SEATS: RIVALS, rivalSeats, seatMark, sound, upper, whole, readCards, packCards, turner, T } = BJ;
  const KEY = 'siebzehn-und-vier-knack';
  const SEATS = [0, ...RIVALS];
  const NAMES = { 7: 'Sieben', 8: 'Acht', 9: 'Neun', 10: 'Zehn', B: 'Bube', D: 'Dame', K: 'König', A: 'Ass' };
  const LIFT = 7;
  const scoreText = (n) => T(BJ.scoreText(n)); // 30,5 wird auf Englisch 30.5
  const $ = (id) => document.getElementById(id);

  // game liefert Bühne, Bewegung und Anzeigen aus main.js.
  function knackTable(game) {
    const { scene, hush, live, sheet, place, load, keep: write } = game;
    let table = null; // die Regeln, nur allein und beim Spielleiter
    let sight = null; // was du siehst, null außerhalb des Spiels
    let stage = { hands: [[], [], [], [], []], middle: [], stock: [] }; // Karten auf der Bühne nach Plätzen
    let lives = []; // angezeigte Leben, sie ändern sich erst beim Aufdecken
    let acting = -1; // wer gerade dran zu sehen ist
    let mine = false;
    let own = -1; // gewählte eigene Karte
    let mid = -1; // gewählte Karte der Mitte
    let notes = {};
    let record = false;
    // Gemeinsamer Tisch, sonst null. Serie und Rekord im Spielstand bleiben dort unberührt.
    let room = null;
    let rounds = 0; // gespielte Runden dieser Partie am gemeinsamen Tisch
    const guest = () => !!room && !room.isHost;
    // Wer gerade ausgeschieden ist, darf am gemeinsamen Tisch einmal wieder einsteigen.
    let asks = []; // beim Spielleiter: wer das noch entscheiden muss
    let back = []; // beim Spielleiter: wer nach dieser Runde wieder eingestiegen ist
    let askAll = null; // fragt beim Spielleiter alle, die noch antworten müssen
    let answer = null; // nimmt beim Spielleiter deine eigene Antwort an
    let asking = false; // du wirst gerade gefragt
    // Ist kein Mensch mehr dabei, spielen die Gegner den Rest schneller aus.
    const watching = () => !!sight && !sight.over && !(sight.asks || []).length && lives.every((n, seat) => n < 0 || (seat && !game.who(seat).name));
    let skip = false; // Du willst gleich das Ergebnis sehen
    const pace = () => (!watching() ? 1 : skip ? 0.01 : 0.4);
    const tween = (obj, to, ms) => game.tween(obj, to, ms * pace());
    const wait = (ms) => game.wait(ms * pace());

    // --- Spielstand ---
    // lives ist null, solange keine Partie läuft.
    const fresh = () => ({ lives: null, dealer: -1, streak: 0, round: null, fallen: [] });
    const stored = load(KEY);
    const save = { ...fresh(), best: 0, ...stored };
    const okLives = (list) => Array.isArray(list) && list.length === 5 && list.every((n) => whole(n, -1, RULES.lives)) && list.filter((n) => n >= 0).length > 1;
    let damaged = !stored || (save.lives !== null && !okLives(save.lives)) || !whole(save.dealer, -1, 4); // beim Öffnen einmal sagen, dass die Partie neu beginnt
    if (damaged) Object.assign(save, { lives: null, dealer: -1, round: null });
    if (!whole(save.streak)) save.streak = 0;
    if (!whole(save.best) || save.best < save.streak) save.best = save.streak;
    const store = () => write(KEY, save);
    // Die laufende Runde steht nach jedem Zug im Spielstand, noch bevor sich etwas bewegt.
    function keepRound() {
      const state = { lives: [...table.lives], dealer: table.dealer, fallen: table.fallen, round: table.pack() };
      if (room) { room.keep({ ...state, rounds, returns: table.returns }); return; }
      Object.assign(save, state);
      store();
    }

    // --- Plätze auf dem Tisch ---
    const { round, min, max, floor, ceil } = Math;
    const { seatX, guests, showPlate, showNote, talk } = rivalSeats(game, { box: 'kSeats', plateId: 'kSeat', noteId: 'kNote' });
    const STEP = CARD_W + 4;
    const rowX = () => round(scene.L.cx - (STEP * 2 + CARD_W) / 2);
    const rowY = () => { const { L } = scene; return L.wide ? min(L.playerY, L.H - L.foot + 8) : L.playerY; };
    const handSpot = (i) => ({ x: rowX() + i * STEP, y: rowY() });
    const midSpot = (i) => ({ x: rowX() + i * STEP, y: scene.L.boardY });
    const stockSpot = (i = 0) => { const { L } = scene; return { x: (L.wide ? L.cx - 112 : 3) + i, y: L.boardY + 2 - i * 2 }; };
    function rivalSpot(seat, i) {
      const { L } = scene;
      const step = min(14, floor((L.seatStep - 3 - CARD_W) / 2));
      return { x: round(seatX(seat) - (step * 2 + CARD_W) / 2) + i * step, y: L.dealerY };
    }
    const spotOf = (seat, i) => (seat ? rivalSpot(seat, i) : handSpot(i));
    const park = () => {
      const { L } = scene;
      const right = rowX() + STEP * 2 + CARD_W;
      return L.wide ? { x: min(L.cx + 128, max(right + 3, L.W - 6 - max(57, ceil(99 / L.u)) - 52)), y: rowY() + 26 } : { x: L.cx + 62, y: rowY() + CARD_H + 10 };
    };
    // Jede Karte auf der Bühne mit ihrem Platz. Was später kommt, liegt oben.
    const slots = () => [
      ...stage.hands.flatMap((h, seat) => h.map((c, i) => [c, spotOf(seat, i)])),
      ...stage.stock.map((c, i) => [c, stockSpot(i)]),
      ...stage.middle.map((c, i) => [c, midSpot(i)]),
    ];
    const stack = () => { scene.cards = slots().map(([c]) => c); };
    const flow = (ms = 260) => Promise.all(slots().map(([c, to]) => (c.x === to.x && c.y === to.y ? null : tween(c, to, ms))));
    const card = (key, open = !!key) => ({ key, x: 0, y: 0, faceUp: open, flip: 1, lift: 0 });
    const stockNow = () => Array.from({ length: min(3, ceil(sight.stock / 4)) }, () => card('', false));
    // Baut die Bühne ohne Bewegung aus der Sicht auf.
    function build() {
      stage = { hands: sight.hands.map((h) => h.map((key) => card(key))), middle: sight.middle.map((key) => card(key)), stock: stockNow() };
      stack();
      settle();
    }
    const settle = () => { for (const [c, to] of slots()) Object.assign(c, to); };
    async function turn(list, up = true) {
      const some = list.filter((c) => c.faceUp !== up);
      if (!some.length) return;
      await Promise.all(some.map((c) => tween(c, { flip: 0.05 }, 70)));
      for (const c of some) c.faceUp = up;
      sound.flip();
      await Promise.all(some.map((c) => tween(c, { flip: 1 }, 70)));
    }
    // Gibt den Karten ihre Gesichter aus der Sicht und deckt auf oder zu.
    async function reveal(seats = SEATS) {
      const jobs = [...seats.flatMap((s) => stage.hands[s].map((c, i) => [c, sight.hands[s][i]])), ...stage.middle.map((c, i) => [c, sight.middle[i]])];
      for (const [c, key] of jobs) if (key) c.key = key;
      await Promise.all([turn(jobs.filter(([, key]) => key).map(([c]) => c)), turn(jobs.filter(([, key]) => !key).map(([c]) => c), false)]);
    }
    async function drop(list) {
      if (!list.length) return;
      sound.card();
      await Promise.all(list.map((c) => tween(c, { x: -60 }, 260)));
      scene.cards = scene.cards.filter((c) => !list.includes(c));
    }
    const home = (ms = 220) => { scene.hand.pose = 'rest'; return tween(scene.hand, park(), ms); };
    const grip = ({ x, y }) => ({ x: x + CARD_W - 4, y: y + CARD_H - 8 });

    // --- Anzeige ---
    const name = (seat) => (seat ? game.called(seat) : T('du'));
    const people = (list) => list.map(name).join(', ').replace(/, ([^,]*)$/, `${T(' und ')}$1`);
    // Verbform für eine Liste von Plätzen: du, er, ihr, sie
    const verb = (list, du, er, ihr, sie) => (list.length === 1 ? (list[0] ? er : du) : list.includes(0) ? ihr : sie);
    function lifeSigns(seat) {
      if (game.who(seat).empty) return [T('schaut zu')];
      const n = lives[seat];
      const place = sight.places && !(sight.asks || []).includes(seat) ? sight.places[seat] : 0;
      if (place && (n < 0 || sight.over)) return [T`${place}. Platz`];
      if (!(n > 0)) return [n < 0 ? T('raus') : T('schwimmt')];
      const box = Object.assign(document.createElement('i'), { className: 'lives' });
      box.setAttribute('role', 'img');
      box.setAttribute('aria-label', T`${n} Leben`);
      box.append(...Array.from({ length: RULES.lives }, (_, i) => Object.assign(document.createElement('i'), { className: i < n ? 'heart' : 'heart empty' })));
      return [box];
    }
    const marks = (seat) => (seat === sight.dealer ? [seatMark('', T('G'), 'Geber')] : []);
    function infoText() {
      const { phase, closer, turn: now } = sight;
      if (phase === 'done' || acting >= 0) return '';
      if (phase === 'choose') return mine ? T('Du gibst: Behältst du diesen Stapel?') : now ? T`${upper(name(now))} gibt und schaut einen Stapel an` : T('Du gibst und schaust einen Stapel an');
      if (lives[0] < 0) return game.who(0).empty ? T('Du schaust zu') : T('Du bist raus und schaust zu');
      if (closer >= 0) return mine ? T`${upper(name(closer))} hat zugemacht, dein letzter Zug` : closer ? T`${upper(name(closer))} hat zugemacht` : T('Du hast zugemacht');
      if (mine && sight.noClose) return T('Zumachen erst ab Zug 2');
      return mine && own < 0 && mid < 0 ? T('Tausche, schieb oder mach zu') : '';
    }
    function show() {
      const { L } = scene;
      $('kMarks').replaceChildren(...marks(0));
      $('kLives').replaceChildren(...lifeSigns(0));
      $('kBest').textContent = room ? T`Runde ${sight.rounds + (sight.phase === 'done' ? 0 : 1)}` : T`Rekord ${save.best}`;
      $('kStreak').textContent = room ? T`Tisch ${room.code}` : T`Serie ${save.streak}`;
      const now = acting >= 0 ? acting : sight.turn;
      for (const seat of RIVALS) {
        showPlate(seat, { hidden: false, parts: [...lifeSigns(seat), ...marks(seat)], active: now === seat, folded: lives[seat] < 0 });
        showNote(seat, notes[seat], min(L.boardY - 13, L.dealerY + CARD_H - 9));
      }
      const info = infoText();
      $('kInfo').hidden = !info;
      $('kInfo').textContent = info;
      if (L.wide) place($('kInfo'), L.cx + 90, L.infoY);
      else place($('kInfo'), L.cx, rowY() - 13);
      const open = stage.hands[0].length === 3 && stage.hands[0].every((c) => c.faceUp && c.key);
      $('kSum').hidden = !open;
      if (open) {
        $('kSum').textContent = scoreText(knackScore(readCards(stage.hands[0].map((c) => c.key))));
        place($('kSum'), rowX() - 3, rowY() + CARD_H / 2);
      }
      showControls();
    }
    function showControls() {
      const choose = sight.phase === 'choose';
      $('kTurn').hidden = !mine;
      $('kReturn').hidden = !asking;
      $('kRest').hidden = !!room || skip || !watching() || !$('kAfter').hidden;
      $('kCards').hidden = !mine || choose;
      stage.hands[0].forEach((c, i) => { c.lift = mine && i === own ? LIFT : 0; });
      stage.middle.forEach((c, i) => { c.lift = mine && i === mid ? LIFT : 0; });
      if (!mine) return;
      $('kKeep').hidden = $('kOther').hidden = !choose;
      $('kSwap').hidden = $('kAll').hidden = $('kPush').hidden = choose;
      $('kClose').hidden = choose || sight.closer >= 0;
      $('kSwap').disabled = own < 0 || mid < 0;
      $('kClose').disabled = !!sight.noClose;
      if (choose) return;
      const { u } = scene.L;
      const keys = [...stage.middle, ...stage.hands[0]];
      $('kCards').replaceChildren(...keys.map((c, n) => {
        const [i, up] = [n % 3, n < 3];
        const b = Object.assign(document.createElement('button'), { className: 'pick' });
        b.setAttribute('aria-label', `${T(NAMES[c.key.replace(/^[a-z]+/, '')])}, ${up ? T('Mitte') : T('deine Karte')}`);
        b.setAttribute('aria-pressed', i === (up ? mid : own));
        b.onclick = () => pick(i, up, n);
        const s = up ? midSpot(i) : handSpot(i);
        place(b, s.x - 2, s.y - LIFT);
        b.style.width = `${STEP * u}px`;
        b.style.height = `${(CARD_H + LIFT) * u}px`;
        return b;
      }));
    }
    function pick(i, up, n) {
      if (!mine || sight.phase !== 'play') return;
      const keys = document.activeElement && document.activeElement.classList.contains('pick');
      if (up) mid = mid === i ? -1 : i;
      else own = own === i ? -1 : i;
      sound.tap();
      show();
      if (keys) $('kCards').children[n].focus({ preventScroll: true });
    }
    const say = (text) => { live('kMessage', text); $('kMessage').hidden = false; };

    // --- Ein Zug auf der Bühne, für alle gleich ---
    // ev: { what, seat, own, mid, fresh }, next: die Sicht danach
    async function play(ev, next) {
      const { what, seat } = ev;
      $('kMessage').hidden = true;
      asking = false;
      if (what === 'start') { await deal(next); return; }
      sight = next;
      acting = seat;
      if (seat) {
        scene.speaker = game.who(seat).figure;
        scene.talkUntil = performance.now() + 380;
      }
      const note = { keep: 'Behält', other: 'Lehnt ab', swap: 'Tauscht', all: 'Nimmt alle', push: 'Schiebt', close: 'Macht zu' }[what];
      const shuts = what === 'all' && sight.closer === seat && sight.phase !== 'done'; // Alle drei zu nehmen macht zu.
      if (seat) notes[seat] = shuts ? 'Macht zu' : note; // Wer zugemacht hat, kommt nicht mehr dran, seine Ansage bleibt also stehen.
      show();
      const { hand } = scene;
      const { hands, middle } = stage;
      if (what === 'keep') {
        sound.tap();
        await reveal([]);
      } else if (what === 'other' || what === 'all') {
        // Die ganze Hand wechselt mit der Mitte.
        [hands[seat], stage.middle] = [middle, hands[seat]];
        stack();
        sound.card();
        if (!seat) { hand.pose = 'flat'; tween(hand, grip(midSpot(2)), 130).then(() => tween(hand, grip(handSpot(2)), 220)).then(() => home()); }
        await flow(340);
        await reveal([seat]);
        if (shuts) { sound.slam(); await game.quake(2, 200); }
      } else if (what === 'swap') {
        const [given, taken] = [hands[seat][ev.own], middle[ev.mid]];
        hands[seat][ev.own] = taken;
        middle[ev.mid] = given;
        if (!seat) {
          hand.pose = 'pinch';
          await tween(hand, grip(given), 140);
        }
        stack();
        sound.card();
        if (!seat) tween(hand, grip(midSpot(ev.mid)), 300);
        await flow(300);
        sound.tap();
        if (!seat) home();
        await reveal([seat]);
      } else if (what === 'push') {
        // Flache Hand schiebt weiter.
        sound.tap();
        if (!seat) {
          hand.pose = 'flat';
          await tween(hand, { x: hand.x - 16 }, 110);
          await tween(hand, { x: hand.x + 26 }, 150);
          home();
        }
      } else if (what === 'close') {
        if (!seat) {
          hand.pose = 'fist';
          await tween(hand, { y: hand.y - 16 }, 130);
          await tween(hand, { y: hand.y + 18 }, 60);
          home();
        }
        sound.slam();
        await game.quake(2, 200);
      }
      if (ev.fresh) {
        await wait(500);
        await drop(stage.middle);
        notes = {};
        stage.stock = stockNow();
        stage.middle = sight.middle.map((key) => ({ ...card(key, false), ...stockSpot(2) }));
        stack();
        settleBut(stage.middle);
        sound.card();
        await flow(260);
        await reveal([]);
      }
      if (sight.phase !== 'done') await wait(seat ? 420 : 160);
      acting = -1;
      show();
    }
    const settleBut = (list) => { for (const [c, to] of slots()) if (!list.includes(c)) Object.assign(c, to); };

    async function deal(next) {
      hush();
      $('kAfter').hidden = true;
      await drop([...scene.cards]);
      sight = next;
      lives = next.lives;
      seatGuests();
      notes = {};
      acting = sight.dealer;
      build();
      const from = stockSpot(2);
      const faces = [...stage.hands.flat(), ...stage.middle];
      for (const c of faces) Object.assign(c, from, { faceUp: false });
      const order = [1, 2, 3, 4, 5].map((n) => (sight.dealer + n) % 5);
      const jobs = [0, 1, 2].flatMap((i) => [...order.filter((s) => stage.hands[s][i]).map((s) => [stage.hands[s][i], spotOf(s, i)]), [stage.middle[i], midSpot(i)]]);
      show();
      home();
      await Promise.all(jobs.map(([c, to], i) => wait(i * 45).then(() => { if (i % 2 === 0) sound.card(); return tween(c, to, 200); })));
      await reveal();
      acting = -1;
      show();
      await wait(sight.dealer ? 500 : 100);
    }

    // --- Runde: allein und beim Spielleiter ---
    async function startRound() {
      game.setBusy(true);
      let end = !table || over();
      const { seats } = room ? room.seat() : {};
      if (room && !end) { table.sit(seats); end = table.active.length < 2; }
      if (end) { table = new Knack({ dealer: table ? table.dealer : save.dealer, seats }); rounds = 0; }
      asks = [];
      back = [];
      table.start();
      keepRound();
      tell({ what: 'start', seat: table.dealer });
      await play({ what: 'start' }, sightFor(0));
      await proceed();
    }
    function yourTurn() {
      mine = true;
      own = mid = -1;
      show();
      game.setBusy(false);
      $(sight.phase === 'choose' ? 'kKeep' : 'kPush').focus({ preventScroll: true });
    }
    async function proceed() {
      while (table.phase !== 'done') {
        if (room && room.over) { game.setBusy(false); return; }
        if (skip) { toEnd(); break; }
        const seat = table.turn;
        if (seat === 0) { yourTurn(); return; }
        const act = (room && room.human(seat) && await humanAct(seat)) || null;
        if (room && room.over) continue;
        if (!act) await wait(650 + Math.random() * 450);
        await perform(seat, act || decideKnack(table.view(seat), KNACK_TEMPERS[seat - 1]));
      }
      await finish();
    }
    // Führt einen Zug aus, egal wessen. Ergebnis und Stand sind gesichert, bevor sich etwas bewegt.
    async function perform(seat, { kind, own: i, mid: j }) {
      const ev = { what: kind, seat, own: i, mid: j, fresh: table.act({ kind, own: i, mid: j }) };
      if (table.phase === 'done') conclude(); else keepRound();
      tell(ev);
      await play(ev, sightFor(0));
    }
    async function act(kind) {
      if (!mine || !sight) return;
      const choose = sight.phase === 'choose';
      if (choose !== (kind === 'keep' || kind === 'other')) return;
      if (kind === 'swap' && (own < 0 || mid < 0)) return;
      if (kind === 'close' && (sight.closer >= 0 || sight.noClose)) return;
      const move = kind === 'swap' ? { kind, own, mid } : { kind };
      mine = false;
      own = mid = -1;
      game.setBusy(true);
      if (guest()) { show(); room.act(move); return; } // Der Spielleiter führt den Zug aus und schickt ihn zurück, siehe follow.
      await perform(0, move);
      await proceed();
    }
    // Spielt ohne Bewegung bis zum Ende der Partie. Das geht nur, wenn du raus bist.
    function toEnd() {
      for (;;) {
        while (table.phase !== 'done') table.act(decideKnack(table.view(table.turn), KNACK_TEMPERS[table.turn - 1]));
        conclude();
        if (over()) break;
        table.start();
      }
      skip = false;
      jump(sightFor(0));
    }
    // Die Partie ist vorbei, wenn einer übrig ist und niemand mehr einsteigen kann.
    const over = () => table.winner >= 0 && !asks.length;
    // Stand des gemeinsamen Tischs zwischen zwei Runden
    function keepBetween() {
      const end = over();
      room.keep({ lives: end ? null : [...table.lives], dealer: table.dealer, round: null, fallen: table.fallen, returns: table.returns, asks: [...asks], rounds: end ? 0 : rounds });
    }
    // Fürs Profil: Die Serie zählt Runden, gespielt und gewonnen ganze Partien.
    let counted = false;
    function countRound({ losers, draw }, inIt) {
      if (inIt && (losers.includes(0) || !draw)) game.count('knack', room, { played: false, streak: !losers.includes(0) });
    }
    function countMatch(view) {
      if (!view.over) { counted = false; return; }
      if (!counted && view.places[0]) game.count('knack', room, { won: !view.winner });
      counted = true;
    }
    function conclude() {
      const { losers, draw, out } = table.result;
      if (room) countRound(table.result, table.hands[0].length);
      if (room) asks = out.filter((s) => table.canReturn(s) && (!s || room.seated(s)));
      record = false;
      rounds++;
      if (room) { keepBetween(); return; }
      const state = { lives: over() ? null : [...table.lives], dealer: table.dealer, fallen: table.fallen, round: null };
      const now = losers.includes(0) ? 0 : save.streak + (draw || !table.hands[0].length ? 0 : 1); // Runden, in denen du zuschaust, zählen nicht.
      record = now > save.best && now > 1;
      Object.assign(save, state, { streak: now, best: max(save.best, now) });
      store();
    }

    function resultText({ result, winner, places, asks: open, back: again }) {
      const parts = result ? roundText(result) : []; // Nach dem Neuladen beim Spielleiter fehlt die Runde, gefragt wird trotzdem.
      for (const s of again) parts.push(s ? T`${upper(name(s))} steigt mit einem Herz wieder ein.` : T('Du steigst mit einem Herz wieder ein.'));
      if (open.includes(0)) parts.push(T('Möchtest du einmal mit einem Herz wieder einsteigen?'));
      else if (open.length) parts.push(open.length > 1 ? T`${upper(people(open))} überlegen noch, ob sie wieder einsteigen.` : T`${upper(people(open))} überlegt noch wegen des Wiedereinstiegs.`);
      if (winner > 0) parts.push(T`${upper(name(winner))} gewinnt die Partie!`, ...(places[0] ? [T`Du hast den ${places[0]}. Platz.`] : []));
      else if (!winner) parts.push(T('Du gewinnst die Partie!'));
      return parts.join(' ');
    }
    function roundText({ kind, seat, scores, losers, out, swims, draw }) {
      const parts = [];
      const hit = [...losers].sort((a, b) => a - b);
      if (kind !== 'shown') parts.push(T`${kind === 'fire' ? T('Feuer') : 'Knack'}! ${upper(name(seat))} ${seat ? T('hat') : T('hast')} ${kind === 'fire' ? T('drei Asse') : scoreText(RULES.knack)}.`);
      const swim = swims.slice().sort((a, b) => a - b);
      const gone = out.slice().sort((a, b) => a - b);
      const swimText = (list) => T(verb(list, 'schwimmst jetzt', 'schwimmt jetzt', 'schwimmt nun', 'schwimmen jetzt'));
      const goneText = (list) => T(verb(list, 'bist raus', 'ist raus', 'seid raus', 'sind raus'));
      if (draw) parts.push(T('Gleichstand, damit wärt ihr alle raus. Die Runde zählt nicht.'));
      else if (hit.length === 1) {
        parts.push(T`${upper(people(hit))} ${hit[0] ? T('hat') : T('hast')} mit ${scoreText(scores[hit[0]])} am wenigsten und ${gone.length ? goneText(hit) : swim.length ? swimText(hit) : T(verb(hit, 'verlierst ein Leben', 'verliert ein Leben'))}.`);
      } else {
        const loss = T(verb(hit, '', '', 'verliert je ein Leben', 'verlieren je ein Leben'));
        if (kind === 'fire') parts.push(T('Alle anderen verlieren ein Leben.'));
        else parts.push(T`${upper(people(hit))} ${T(verb(hit, 'hast', 'hat', 'habt', 'haben'))} mit ${scoreText(scores[hit[0]])} am wenigsten und ${loss}.`);
        if (swim.length) parts.push(`${upper(people(swim))} ${swimText(swim)}.`);
        if (gone.length) parts.push(`${upper(people(gone))} ${goneText(gone)}.`);
      }
      return parts;
    }
    async function finish() {
      const { result } = sight;
      acting = -1;
      countMatch(sight);
      if (!result) { sum(); await ending(); return; }
      await wait(250);
      await reveal();
      for (const s of RIVALS) notes[s] = stage.hands[s].length ? BJ.scoreText(result.scores[s]) : '';
      const before = lives;
      lives = sight.lives;
      show();
      sum();
      const in0 = before[0] >= 0;
      const best = result.scores.indexOf(max(...result.scores));
      const lines = game.style().knack;
      if (in0 && result.losers.includes(0)) {
        sound.lose();
        game.quake(2, 240);
        if (best) talk(best, 'win', lines);
      } else if (sight.winner === 0) { sound.victory(); scene.hand.pose = 'fist'; } else if (in0 && result.seat === 0) { sound.blackjack(); scene.hand.pose = 'fist'; } else sound[in0 ? 'win' : 'push']();
      if (in0 && best === 0 && result.losers.length && !result.losers.includes(0)) talk(result.losers[0], 'lose', lines);
      await wait(600);
      home();
      await ending();
    }
    // Schauen alle Menschen schon länger nur noch zu, geht es von selbst weiter.
    const alone = ({ result }) => watching() && !(result && result.out.some((s) => !s || game.who(s).name));
    // Die Meldung am Ende der Runde
    function sum() {
      const last = sight; // Der Text wird nach einem Stilwechsel neu gebaut, auch wenn der Tisch schon zu ist.
      const beaten = record;
      say(() => `${resultText(last)}${beaten ? T(' Neuer Rekord!') : ''}`);
    }
    // Nach der Abrechnung: erst fragen, wer wieder einsteigt, dann weiter.
    async function ending() {
      const here = table;
      game.setBusy(false);
      if (!sight) return;
      asking = sight.asks.includes(0);
      show();
      if (asking) $('kIn').focus({ preventScroll: true });
      if (guest()) { offer(); return; }
      if (asks.length) {
        await questions();
        if (!sight || table !== here || room.over) return;
        keepBetween();
        tell({ what: 'asked', seat: -1 });
        asked(sightFor(0));
      }
      const last = sight;
      if (last.over) skip = false;
      if (alone(last) && (!room || room.enough)) {
        for (let i = 0; i < 12 && !skip; i++) { await game.wait(200); if (sight !== last) return; }
        nextRound();
        return;
      }
      offer();
    }
    // Weiter geht es, sobald der Erste tippt, egal wer. Ein Gast wartet, solange noch jemand gefragt wird oder es von selbst weitergeht.
    function offer() {
      const last = sight;
      if (guest() && (last.asks.length || alone(last))) return;
      live('kNext', last.over ? 'Neue Partie' : 'Nächste Runde');
      $('kEnd').hidden = !!room || !watching();
      $('kAfter').hidden = false;
      show();
      $('kNext').focus({ preventScroll: true });
      if (room && !guest()) room.anyone(onward);
    }
    function nextRound() {
      if (!skip) { startRound(); return; }
      table.start();
      toEnd();
      finish();
    }
    // Alle haben geantwortet: neue Leben und, falls die Partie damit vorbei ist, das Ergebnis.
    function asked(next) {
      sight = next;
      lives = next.lives;
      asking = false;
      sum();
      show();
      countMatch(next);
      if (next.over) sound[next.winner ? 'push' : 'victory'](); else if (next.back.length) sound.win();
    }
    // Spielleiter: fragt alle zugleich, dich und die Mitspieler. Wer weg ist, schaut zu.
    async function questions() {
      const [here, net] = [table, room];
      const open = new Map(); // Platz -> läuft, bis die Antwort da ist oder der Mitspieler weg
      const decide = (seat, yes) => {
        asks = asks.filter((s) => s !== seat);
        if (yes) { table.comeback(seat); back.push(seat); }
        keepBetween();
        sight = { ...sight, asks: [...asks] };
        sum();
        show();
      };
      const ask = async (seat) => {
        for (;;) {
          const act = await net.wait(seat);
          if (!act || table !== here) return;
          if (typeof act.back === 'boolean') { decide(seat, act.back); return; }
          net.refuse(seat);
        }
      };
      askAll = () => {
        for (const s of asks) {
          if (!s || open.has(s) || !net.human(s)) continue;
          open.set(s, null); // Das Fragen selbst kann wieder hierher führen.
          open.set(s, ask(s).then(() => { open.delete(s); }));
        }
      };
      askAll();
      if (asks.includes(0)) {
        const yes = await new Promise((done) => { answer = done; });
        answer = null;
        if (table !== here) return;
        asking = false;
        decide(0, yes);
      }
      while (open.size) await Promise.all(open.values());
      askAll = null;
      if (table === here) asks = [];
    }
    function reply(yes) {
      if (!asking) return;
      asking = false;
      sound.tap();
      if (!guest()) { answer(yes); return; }
      sight = { ...sight, asks: sight.asks.filter((s) => s) };
      show();
      room.act({ back: yes });
    }

    // --- Gemeinsamer Tisch ---
    // Wartet auf einen Mitspieler. null heißt: Er ist weg, der Computer spielt für ihn.
    async function humanAct(seat) {
      for (;;) {
        const act = await room.wait(seat);
        if (!act || table.can(act)) return act;
        room.refuse(seat); // Nur was die Regeln gerade erlauben, sonst bekommt er den Stand noch einmal.
      }
    }
    // Was der Mitspieler auf Platz me sehen darf, mit ihm selbst auf Platz 0. Verdeckte Karten sind leer.
    function sightFor(me) {
      const { seat, list, by } = turner(me);
      const { turn: now, dealer, closer, open, hands, middle, deck, result, winner } = table;
      const phase = table.phase === 'idle' ? 'done' : table.phase; // Nach dem Neuladen zwischen zwei Runden wird nur noch gefragt.
      const done = phase === 'done';
      const end = done && over();
      return {
        phase, rounds, turn: seat(now), dealer: seat(dealer), closer: seat(closer), lives: by(table.lives), stock: deck.length,
        hands: by(hands.map((h, s) => (s === me || done || open.includes(s) ? packCards(h) : h.map(() => '')))),
        middle: phase === 'choose' ? ['', '', ''] : packCards(middle),
        noClose: phase === 'play' && closer < 0 && !table.can({ kind: 'close' }), // im ersten Zug
        asks: done ? list(asks) : [], back: done ? list(back) : [], places: by(table.lives.map((_, s) => table.place(s))),
        result: done && result ? { ...result, seat: seat(result.seat), scores: by(result.scores), losers: list(result.losers), out: list(result.out), swims: list(result.swims) } : null,
        winner: end ? seat(winner) : -1, over: end,
      };
    }
    function tell(ev) {
      if (room) room.tell((me) => ({ view: sightFor(me), snap: ev.what === 'back', ev: { ...ev, seat: turner(me).seat(ev.seat) } }));
    }
    // Zeigt eine Sicht ohne Bewegung, nach dem Öffnen oder wenn etwas fehlte.
    function jump(next) {
      sight = next;
      // Ist die Runde schon vorbei, macht finish den Rest.
      lives = next.lives;
      acting = -1;
      notes = next.closer > 0 ? { [next.closer]: 'Macht zu' } : {};
      $('kMessage').hidden = $('kAfter').hidden = true;
      asking = false;
      seatGuests();
      build();
      Object.assign(scene.hand, park());
      show();
    }
    // Gast: spielt nach, was der Spielleiter schickt, bis der Tisch zu ist.
    async function follow() {
      const here = room;
      for (;;) {
        const msg = await here.next();
        if (!msg || room !== here) { if (room === here) game.setBusy(false); return; }
        game.setBusy(true);
        mine = false;
        own = mid = -1;
        const { ev, snap, view } = msg;
        if (!snap && ev.what === 'asked' && sight.phase === 'done') { asked(view); game.setBusy(false); offer(); continue; }
        if (snap || (!sight.hands.length && ev.what !== 'start')) jump(view);
        else await play(ev, view);
        if (sight.phase === 'done') {
          if (snap) counted = sight.over; // Den Stand kennst du schon.
          else if (sight.result) countRound(sight.result, sight.hands[0].length);
          await finish();
        }
        else if (sight.turn === 0) yourTurn();
        else show();
      }
    }

    function seatGuests() { scene.guests = guests(); }

    function open(net = null) {
      room = net;
      $('kMessage').hidden = $('kAfter').hidden = true;
      Object.assign(scene, { coins: [], deckCount: 0, cards: [] });
      Object.assign(scene.hand, { pose: 'rest', card: null }, park());
      const from = room ? (!guest() && room.state) || {} : save;
      const ready = from.lives && (room || okLives(from.lives));
      mine = asking = skip = record = false;
      asks = [];
      back = [];
      own = mid = -1;
      rounds = (room && from.rounds) || 0;
      table = guest() ? null : new Knack({ lives: ready ? from.lives : null, dealer: from.dealer ?? -1, fallen: from.fallen, returns: from.returns, seats: (room && room.seats) || undefined });
      lives = table ? [...table.lives] : Array(5).fill(RULES.lives);
      // Ein leerer Tisch, bis die erste Runde beginnt
      sight = { phase: 'idle', rounds, turn: -1, dealer: -1, closer: -1, lives, stock: 0, hands: [], middle: [], asks: [], back: [], places: null, result: null, winner: -1, over: false };
      notes = {};
      acting = -1;
      build();
      stage.hands = SEATS.map(() => []);
      seatGuests();
      show();
      if (guest()) { follow(); return; }
      if (room) room.snapshot = (me) => ({ view: sightFor(me) });
      const again = from.round && table.revive(from.round);
      if (!room && (damaged || (from.round && !again))) { recover(); return; }
      if (room && ready && !again) asks = (from.asks || []).filter((s) => table.canReturn(s));
      if (!again && !asks.length) { startRound(); return; }
      // Was beim Schließen offen war, geht weiter: die Runde oder die Frage, wer wieder einsteigt.
      game.setBusy(true);
      jump(sightFor(0));
      const on = () => { tell({ what: 'back', seat: -1 }); if (again) proceed(); else finish(); };
      if (!room) { on(); return; }
      room.ready.then(() => { if (room === net) on(); });
    }
    // Der Spielstand passte nicht zusammen: Es geht mit dem weiter, was noch stimmt.
    function recover() {
      const all = damaged;
      damaged = false;
      save.round = null;
      sheet({
        title: 'Spielstand beschädigt',
        text: () => (all ? T`Die Partie ließ sich nicht wiederherstellen und beginnt neu. Serie (${save.streak}) und Rekord (${save.best}) bleiben.` : T`Die angefangene Runde ließ sich nicht wiederherstellen und beginnt neu. Serie (${save.streak}) und Rekord (${save.best}) bleiben.`),
        primary: 'Weiter', onPrimary: () => startRound(), secondary: 'Hauptmenü', onSecondary: game.leave,
      });
    }

    // Gibt zurück, ob der Tisch offen war. Die offene Runde steht im Spielstand.
    function close() {
      if (!sight) return false;
      mine = asking = skip = false;
      room = table = sight = askAll = answer = null;
      Object.assign(scene, { cards: [], guests: null, deckCount: 52 });
      return true;
    }

    for (const [id, kind] of Object.entries({ kKeep: 'keep', kOther: 'other', kSwap: 'swap', kAll: 'all', kPush: 'push', kClose: 'close' })) $(id).onclick = () => act(kind);
    $('kIn').onclick = () => reply(true);
    $('kWatch').onclick = () => reply(false);
    $('kSkip').onclick = () => { skip = true; sound.tap(); show(); };
    $('kEnd').onclick = () => { if (!$('kAfter').hidden) { $('kAfter').hidden = true; skip = true; nextRound(); } };
    // Am gemeinsamen Tisch darf jeder weitermachen. Ein Gast sagt es dem Spielleiter, der Erste zählt.
    const onward = () => {
      if ($('kAfter').hidden) return;
      $('kAfter').hidden = true;
      if (guest()) room.act('next'); else startRound();
    };
    $('kNext').onclick = onward;

    // Nach Stilwechsel oder neuer Fenstergröße
    function refresh(moved) {
      if (!sight) return;
      if (askAll) askAll(); // Wer wieder da ist, darf noch antworten.
      if (moved) {
        seatGuests();
        settle();
        Object.assign(scene.hand, park());
      }
      show();
    }

    return {
      open,
      close,
      get running() { return !!save.lives; },
      // Neue Partie. Sie beendet die Serie, sonst könnte man jeder Niederlage ausweichen.
      reset() {
        Object.assign(save, fresh());
        store();
      },
      get best() { return save.best; },
      get active() { return !!sight; },
      refresh,
    };
  }

  Object.assign(BJ, { knackTable });
}
