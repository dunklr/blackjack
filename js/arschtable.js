// Arschloch am Tisch: Ablauf, Bewegung und Bedienung. Gezählt wird, wie viele Runden in Folge du Mittelmann oder besser wirst.
// Am gemeinsamen Tisch rechnet nur der Spielleiter. Ein Gast bekommt nach jedem Zug seine Sicht (sightFor) und spielt sie nach (adopt).
globalThis.BJ = globalThis.BJ || {};
{
  const { Arsch, ARSCH_RULES, ARSCH_TITLES: TITLES, ARSCH_TEMPERS, decideArsch, chooseLay, cardWords, CARD_W, CARD_H, RIVAL_SEATS: RIVALS, rivalSeats, seatMark, sound, upper, whole, packCards, readCards, T } = BJ;
  const KEY = 'siebzehn-und-vier-arschloch';
  const SHORT = ['K', 'VK', 'M', 'VA', 'A'];
  const NAMES = { 7: 'Sieben', 8: 'Acht', 9: 'Neun', 10: 'Zehn', B: 'Bube', D: 'Dame', K: 'König', A: 'Ass' };
  const LIFT = 8;
  const LAST = TITLES.length - 1;
  const MIDDLE = 2;
  const $ = (id) => document.getElementById(id);
  const cardsText = (n) => T(n === 1 ? 'eine Karte' : `${['', '', 'zwei', 'drei', 'vier'][n]} Karten`);

  // game liefert Bühne, Bewegung und Anzeigen aus main.js.
  function arschTable(game) {
    const { scene, tween, wait, hush, live, sheet, place, load, keep: write } = game;
    let table = null; // laufende Runde, null außerhalb
    let paused = null; // offene Runde, während du im Menü bist
    let mine = false; // Du bist am Zug
    let picked = []; // deine gewählten Karten
    let notes = {};
    let cards = []; // Karten auf der Bühne, je { data, key, x, y, … }
    // Was gerade zu sehen ist. Der Stapel bleibt liegen, bis alle ihn gesehen haben, auch wenn die Regeln schon weiter sind.
    let seen = { hands: [[], [], [], [], []], pile: [], rest: [] };
    // Gemeinsamer Tisch, sonst null. shared zählt dort die Runden, Serie und Rekord im Spielstand bleiben unberührt.
    let room = null;
    let shared = null;
    const guest = () => !!room && !room.isHost;

    // --- Spielstand ---
    const fresh = () => ({ places: null, rounds: 0, streak: 0, round: null });
    let save = { ...fresh(), best: 0 };
    const stored = load(KEY);
    save = { ...save, ...stored };
    const valid = save.places === null || (Array.isArray(save.places) && [...save.places].sort().join() === '0,1,2,3,4');
    let damaged = !stored || !valid || !whole(save.rounds); // beim Öffnen einmal sagen, dass die Partie neu beginnt
    if (!valid || !whole(save.rounds)) Object.assign(save, { places: null, rounds: 0, round: null });
    if (!whole(save.streak)) save.streak = 0;
    if (!whole(save.best) || save.best < save.streak) save.best = save.streak;
    const store = () => write(KEY, save);
    // Die laufende Runde steht nach jedem Zug im Spielstand, noch bevor sich etwas bewegt.
    const keepRound = () => {
      if (room) { room.keep({ ...shared, places: table.places, round: table.pack() }); return; }
      save.round = table.pack();
      store();
    };

    // --- Plätze auf dem Tisch ---
    const { round, min, max, floor, ceil } = Math;
    const { seatX, showPlate, showNote, talk } = rivalSeats(game, { box: 'aSeats', plateId: 'aSeat', noteId: 'aNote' });
    // Deine Reihe. Im Querformat stehen die Knöpfe rechts davon, siehe style.css.
    const rowY = () => { const { L } = scene; return L.wide ? min(L.playerY, L.H - L.foot + 8) : L.playerY; };
    const stepOf = (n) => { const { L } = scene; return n > 1 ? min(CARD_W + 2, floor(((L.wide ? min(250, L.W - 100) : L.W - 10) - CARD_W) / (n - 1))) : 0; };
    const widthOf = (n) => stepOf(n) * (n - 1) + CARD_W;
    // Im Querformat liegt deine Hand zwischen Karten und Knöpfen. Ist es eng, rücken die Karten dafür nach links, aber nicht unter das Menü.
    const handLeft = () => { const { L } = scene; return min(L.cx + 128, L.W - 6 - max(57, ceil(99 / L.u)) - 52); };
    function rowX(n) {
      const { L } = scene;
      const mid = L.cx - widthOf(n) / 2;
      return round(L.wide ? max(40, min(mid, handLeft() - 3 - widthOf(n))) : mid);
    }
    const handSpot = (i, n) => ({ x: rowX(n) + i * stepOf(n), y: rowY() });
    function rivalSpot(seat, i, n) {
      const { L } = scene;
      const step = n > 1 ? min(L.wide ? 6 : 4, floor((L.seatStep - 2 - CARD_W) / (n - 1))) : 0;
      return { x: round(seatX(seat) - (step * (n - 1) + CARD_W) / 2) + i * step, y: L.dealerY };
    }
    // Jeder Zug liegt etwas versetzt auf dem vorigen.
    const pileSpot = (p, i, n) => ({ x: round(scene.L.cx - (15 * (n - 1) + CARD_W) / 2) + i * 15 + [0, 3, -2, 2, -3][p % 5], y: scene.L.boardY + [0, 2, 1, 3, 1][p % 5] });
    const restSpot = (i) => { const { L } = scene; return { x: (L.wide ? L.cx - 112 : 4) + i * 4, y: L.boardY + i * 2 }; };
    const deck = () => ({ x: scene.L.cx - 15, y: scene.L.boardY });
    const park = () => {
      const { L } = scene;
      const n = max(1, seen.hands[0].length);
      return L.wide ? { x: max(handLeft(), rowX(n) + widthOf(n) + 3), y: rowY() + 26 } : { x: L.cx + 62, y: rowY() + CARD_H + 10 };
    };
    // Ziel jeder sichtbaren Karte
    function spots() {
      const map = new Map();
      seen.rest.forEach((c, i) => map.set(c, restSpot(i)));
      seen.hands.forEach((h, seat) => h.forEach((c, i) => map.set(c, seat ? rivalSpot(seat, i, h.length) : handSpot(i, h.length))));
      seen.pile.forEach((p, at) => p.cards.forEach((c, i) => map.set(c, pileSpot(at, i, p.cards.length))));
      return map;
    }
    const spriteOf = (data) => cards.find((c) => c.data === data);
    // Reihenfolge auf der Bühne wie auf dem Tisch: Was zuletzt kam, liegt oben.
    function stack() {
      const order = [...spots().keys()].map(spriteOf);
      cards = order;
      scene.cards = [...order];
    }
    const flow = (ms = 220) => Promise.all([...spots()].map(([data, to]) => {
      const c = spriteOf(data);
      return c.x === to.x && c.y === to.y ? null : tween(c, to, ms);
    }));
    const isOpen = (data) => seen.hands[0].includes(data) || seen.pile.some((p) => p.cards.includes(data));
    function lay() { // alles ohne Bewegung an seinen Platz
      const map = spots();
      cards = [...map].map(([data, to]) => ({ data, key: data.suit + data.rank, ...to, faceUp: isOpen(data), flip: 1, lift: 0 }));
      scene.cards = [...cards];
    }
    const copy = () => ({ hands: table.hands.map((h) => [...h]), rest: [...table.rest], pile: table.pile.map((p) => ({ ...p })) });
    async function turnUp(list, up = true) {
      const turn = list.filter((c) => c.faceUp !== up);
      if (!turn.length) return;
      await Promise.all(turn.map((c) => tween(c, { flip: 0.05 }, 70)));
      for (const c of turn) c.faceUp = up;
      sound.flip();
      await Promise.all(turn.map((c) => tween(c, { flip: 1 }, 70)));
    }
    const home = (ms = 220) => { scene.hand.pose = 'rest'; return tween(scene.hand, park(), ms); };
    // Bist du fertig, läuft der Rest schneller.
    const pause = (ms) => wait(!room && table.left(0) ? ms * 0.35 : ms);

    // --- Anzeige ---
    const name = (seat) => (seat ? game.called(seat) : T('du'));
    const giver = (seat) => name(seat).replace(/^der /, 'dem '); // dritter Fall
    const listText = (list) => { if (list.length === 1) return T(cardWords(list[0].rank, 1)); const words = list.map((c) => T(NAMES[c.rank])); return words[0] === words[1] ? T(cardWords(list[0].rank, 2)) : words.join(T(' und ')); };
    const roles = () => (table.phase === 'done' ? table.result : table.places);
    function marks(seat) {
      const at = roles() ? roles().indexOf(seat) : -1;
      return at < 0 ? [] : [seatMark(['king', '', '', '', 'last'][at], SHORT[at], TITLES[at])];
    }
    // Wer schon fertig ist, weiß seinen neuen Platz.
    function placed(seat) {
      const { out, aced } = table;
      return out.includes(seat) ? out.indexOf(seat) : aced.includes(seat) ? LAST - aced.indexOf(seat) : -1;
    }
    function infoText() {
      const { phase } = table;
      const top = seen.pile.at(-1);
      if (mine && phase === 'swap') return table.took ? T`Leg ${cardsText(table.spare)} ab` : T('Mittelmann: Die übrigen zwei gehören dir');
      if (phase !== 'play') return '';
      if (mine && picked.length && table.fits(picked) && table.ruins(picked)) {
        return table.hands[0].length > picked.length ? T('Vorsicht: Dann bleibt dir nur das Ass!') : T('Vorsicht: Ass als letzte Karte!');
      }
      if (!top) return mine ? T('Du spielst aus') : '';
      if (mine && !table.options.length) return T('Da kommst du nicht drüber');
      return T`${top.cards.length === 1 ? T('Einzeln') : T`${top.cards.length} gleiche`}, höher als ${T(NAMES[top.cards[0].rank])}`;
    }
    function show() {
      const { L } = scene;
      const { phase } = table;
      $('aMarks').replaceChildren(...marks(0));
      const at = placed(0);
      const role = phase === 'done' ? table.result.indexOf(0) : at >= 0 ? at : roles() ? roles().indexOf(0) : -1;
      $('aRole').textContent = T(role < 0 ? '1. Runde' : TITLES[role]);
      $('aBest').textContent = room ? T`Runde ${shared.rounds + (phase === 'done' ? 0 : 1)}` : T`Rekord ${save.best}`;
      $('aStreak').textContent = room ? T`Tisch ${room.code}` : T`Serie ${save.streak}`;
      for (const seat of RIVALS) {
        const n = seen.hands[seat].length;
        showPlate(seat, {
          hidden: false, parts: [n === 1 ? T('1 Karte') : n ? T`${n} Karten` : T('fertig'), ...marks(seat)],
          active: ['play', 'swap'].includes(phase) && table.turn === seat, folded: phase === 'play' && (table.passed.includes(seat) || !n),
        });
        const done = phase === 'done' ? table.result.indexOf(seat) : placed(seat);
        showNote(seat, done >= 0 ? TITLES[done] : notes[seat], min(L.boardY - 13, L.dealerY + CARD_H - 9));
      }
      const info = infoText();
      $('aInfo').hidden = !info;
      $('aInfo').textContent = info;
      $('aInfo').classList.toggle('warn', info.startsWith(T('Vorsicht')));
      if (L.wide) place($('aInfo'), L.cx + 104, L.boardY + 12);
      else place($('aInfo'), L.cx, rowY() - 13);
      showControls();
    }
    // Welche Karten kommen in Frage?
    const usable = (data) => table.phase === 'swap' ? table.took : table.options.some((p) => p[0].rank === data.rank);
    function showControls() {
      $('aTurn').hidden = !mine;
      $('aCards').hidden = !mine;
      const swap = table.phase === 'swap';
      for (const c of cards) if (seen.hands[0].includes(c.data)) Object.assign(c, { dim: mine && !usable(c.data), lift: mine && picked.includes(c.data) ? LIFT : 0 });
      if (!mine) return;
      const taking = swap && !table.took;
      $('aTake').hidden = $('aLeave').hidden = !taking;
      $('aPass').hidden = swap || !table.need;
      $('aPlay').hidden = taking;
      $('aPlay').textContent = T(swap ? 'Ablegen' : 'Legen');
      $('aPlay').disabled = swap ? picked.length !== table.spare : !picked.length || !table.fits(picked);
      const { hands: [hand] } = table;
      const { u } = scene.L;
      $('aCards').replaceChildren(...hand.map((data, i) => {
        const b = Object.assign(document.createElement('button'), { className: 'pick', disabled: !usable(data) });
        b.setAttribute('aria-label', T(NAMES[data.rank]));
        b.setAttribute('aria-pressed', picked.includes(data));
        b.onclick = () => pick(data);
        const s = handSpot(i, hand.length);
        place(b, s.x, s.y - LIFT);
        b.style.width = `${(i < hand.length - 1 ? stepOf(hand.length) : CARD_W) * u}px`;
        b.style.height = `${(CARD_H + LIFT) * u}px`;
        return b;
      }));
    }
    // Ein Tipp wählt so viele gleiche Karten, wie gebraucht werden. Beim Ausspielen alle, ein weiterer Tipp nimmt eine zurück.
    function pick(data) {
      if (!mine || !usable(data)) return;
      const { hands: [hand], phase, need } = table;
      const keys = document.activeElement && document.activeElement.classList.contains('pick');
      if (phase === 'swap') picked = picked.includes(data) ? picked.filter((c) => c !== data) : [...picked, data].slice(-table.spare);
      else if (picked.includes(data)) picked = need ? [] : picked.filter((c) => c !== data);
      else {
        const same = hand.filter((c) => c.rank === data.rank);
        if (!need) picked = picked.length && picked[0].rank === data.rank ? [...picked, data] : same;
        else picked = [data, ...same.filter((c) => c !== data)].slice(0, need.count);
      }
      sound.tap();
      show();
      if (keys) $('aCards').children[hand.indexOf(data)].focus({ preventScroll: true });
    }

    // --- Bewegung ---
    async function toPile(seat, list) {
      seen.hands = seen.hands.map((h) => h.filter((c) => !list.includes(c)));
      seen.pile.push({ seat, cards: list });
      const moving = list.map(spriteOf);
      for (const c of moving) Object.assign(c, { dim: false, y: c.y - c.lift, lift: 0 });
      stack();
      sound.card();
      if (!seat) {
        const { hand, L } = scene;
        hand.pose = 'pinch';
        await tween(hand, { x: moving.at(-1).x + CARD_W - 4, y: moving[0].y + CARD_H - 8 }, 130);
        await Promise.all([flow(220), tween(hand, { x: L.cx + 22, y: L.boardY + CARD_H }, 220)]);
        sound.tap();
        home();
        return;
      }
      await flow(220);
      await turnUp(moving);
    }
    // Wer am Ass hängen bleibt, deckt es auf und ist raus.
    async function stuck(seat) {
      const left = seen.hands[seat].map(spriteOf);
      sound.lose();
      if (left.length) {
        await turnUp(left);
        await wait(700);
        seen.hands[seat] = [];
        await drop(left);
      }
      show();
    }
    async function drop(list) {
      sound.card();
      await Promise.all(list.map((c) => tween(c, { x: -60 }, 260)));
      cards = cards.filter((c) => !list.includes(c));
      scene.cards = scene.cards.filter((c) => !list.includes(c));
    }
    async function clearPile() {
      await pause(650);
      const list = seen.pile.flatMap((p) => p.cards).map(spriteOf);
      seen.pile = [];
      for (const s of RIVALS) notes[s] = '';
      show();
      await drop(list);
    }

    // --- Runde ---
    // ev: am gemeinsamen Tisch die Nachricht des Spielleiters. Dann steht table schon.
    async function startRound(ev) {
      game.setBusy(true);
      hush();
      mine = false;
      picked = [];
      notes = {};
      $('aMessage').hidden = $('aAfter').hidden = true;
      if (cards.length) await drop([...cards]);
      if (!ev) {
        table.start();
        keepRound();
        tell('start');
      } else adopt(ev, true);
      seatGuests();
      // Zuerst liegen die Karten so, wie sie verteilt wurden, dann wird getauscht.
      const now = copy();
      seen = copy();
      for (const { from, to, cards: list } of table.gave) {
        seen.hands[to] = seen.hands[to].filter((c) => !list.includes(c));
        seen.hands[from].push(...list);
      }
      const { order, suits } = ARSCH_RULES;
      const height = (c) => order.indexOf(c.rank) * 4 + suits.indexOf(c.suit);
      for (const h of seen.hands) h.sort((a, b) => height(a) - height(b) || 0); // Fremde Karten kennt ein Gast nicht, sie bleiben liegen.
      lay();
      const jobs = [];
      const map = spots();
      for (const c of cards) Object.assign(c, deck(), { faceUp: false });
      show();
      home();
      for (let i = 0; i < 8; i++) {
        for (const seat of [...RIVALS, 0]) {
          const data = seen.hands[seat][i];
          if (data) jobs.push([spriteOf(data), map.get(data)]);
        }
      }
      for (const data of seen.rest) jobs.push([spriteOf(data), map.get(data)]);
      await Promise.all(jobs.map(([c, to], i) => wait(i * 32).then(() => { if (i % 3 === 0) sound.card(); return tween(c, to, 200); })));
      await turnUp(seen.hands[0].map(spriteOf));
      show();
      if (table.phase === 'swap') {
        for (const { from, cards: { length } } of table.gave) notes[from] = length === 1 ? 'Gibt eine' : 'Gibt zwei';
        const off = table.gave.find((x) => x.from === 0);
        const got = table.gave.find((x) => x.to === 0);
        if (off) say(() => T`Du gibst ${giver(off.to)} ${listText(off.cards)} und bekommst ${listText(got.cards)}.`);
        show();
        // Was du abgibst und was du bekommst, ragt kurz heraus.
        const raise = (x) => { for (const data of x ? x.cards : []) spriteOf(data).lift = LIFT; };
        raise(off);
        await wait(off ? 1100 : 500);
        await exchange(now);
        raise(got);
        await wait(off ? 900 : 400);
        show();
      }
      if (!ev) await proceed();
    }
    const say = (text) => { live('aMessage', text); $('aMessage').hidden = false; };
    // Karten wechseln den Besitzer, dann liegt alles wie in next.
    async function exchange(next) {
      for (const c of cards) c.lift = 0;
      seen = next;
      stack();
      show();
      sound.card();
      await flow(300);
      await Promise.all([turnUp(cards.filter((c) => isOpen(c.data))), turnUp(cards.filter((c) => !isOpen(c.data)), false)]);
    }

    function yourTurn() {
      mine = true;
      picked = [];
      show();
      game.setBusy(false);
      $(table.phase === 'swap' ? (table.took ? 'aPlay' : 'aTake') : table.need ? 'aPass' : 'aPlay').focus({ preventScroll: true });
    }
    async function proceed() {
      while (table.phase !== 'done') {
        if (room && room.over) { game.setBusy(false); return; }
        if (table.turn === 0) { yourTurn(); return; }
        if (room && room.human(table.turn) && await humanTurn(table.turn)) continue;
        if (room && room.over) continue;
        if (table.phase === 'swap') await middleSwap(table.turn);
        else await rivalTurn(table.turn);
      }
      await finish();
    }

    async function middleSwap(seat) {
      show();
      await wait(500);
      if (!table.took) table.take(true); // Ein Mitspieler kann mittendrin gegangen sein.
      table.lay(chooseLay(table.view(seat), table.spare));
      keepRound();
      tell('swap', seat);
      await showSwap(seat);
    }
    async function showSwap(seat) {
      if (seat) notes[seat] = 'Tauscht';
      await exchange(copy());
      if (!seat) home();
      await wait(seat ? 250 : 200);
    }

    async function rivalTurn(seat) {
      for (const s of RIVALS) if (notes[s] && notes[s] !== 'Passt') notes[s] = '';
      show();
      await pause(420 + Math.random() * 300);
      const list = decideArsch(table.view(seat), ARSCH_TEMPERS[seat - 1]);
      await move(seat, list);
    }
    // Ein Zug, deiner oder der eines Gegners. list ist null fürs Passen.
    async function move(seat, list) {
      const end = list ? table.play(list) : table.pass();
      if (table.phase === 'done') conclude(); else keepRound();
      tell(list ? 'play' : 'pass', seat, { end, cards: list && packCards(list), left: packCards(seen.hands[seat].filter((c) => list && table.aced.includes(seat) && !list.includes(c))) });
      await showMove(seat, list, end);
    }
    async function showMove(seat, list, end) {
      if (seat) {
        scene.speaker = game.who(seat).figure;
        scene.talkUntil = performance.now() + 380;
        // Hat ein Mitspieler gezogen, gelten die alten Ansagen nicht mehr.
        for (const s of RIVALS) if (notes[s] && notes[s] !== 'Passt') notes[s] = '';
      }
      if (list) {
        for (const s of RIVALS) notes[s] = ''; // Nach einem Zug dürfen alle wieder
        await toPile(seat, list);
        if (table.aced.includes(seat)) await stuck(seat);
        else if (table.out.includes(seat) && table.phase !== 'done') { if (!seat) { sound.win(); scene.hand.pose = 'fist'; } else sound.push(); }
      } else {
        if (seat) notes[seat] = 'Passt';
        sound.tap();
      }
      show();
      if (table.phase === 'done') return;
      if (end) await clearPile();
      else await pause(160);
    }

    async function act(kind) {
      if (!mine || !table) return;
      const swap = table.phase === 'swap';
      const taking = swap && !table.took;
      if (kind === 'take' || kind === 'leave') { if (!taking) return; }
      else if (kind === 'pass') { if (swap || !table.need) return; }
      else if (taking || (swap ? picked.length !== table.spare : !picked.length || !table.fits(picked))) return;
      const list = picked;
      mine = false;
      picked = [];
      game.setBusy(true);
      $('aMessage').hidden = $('aTurn').hidden = $('aCards').hidden = true;
      if (kind === 'pass') {
        // Zweimal klopfen heißt: Ich passe.
        const { hand } = scene;
        hand.pose = 'fist';
        for (let i = 0; i < 2; i++) { await tween(hand, { y: hand.y - 7 }, 60); await tween(hand, { y: hand.y + 7 }, 50); }
        home();
      }
      if (guest()) { // Der Spielleiter führt den Zug aus und schickt ihn an alle zurück, siehe follow.
        for (const c of cards) c.dim = false;
        room.act({ kind: kind === 'play' && swap ? 'lay' : kind, cards: packCards(list) });
        return;
      }
      await perform(0, kind, list);
      await proceed();
    }
    // Führt einen Zug aus, deinen oder den eines Mitspielers.
    async function perform(seat, kind, list) {
      if (table.phase !== 'swap') { await move(seat, kind === 'pass' ? null : list); return; }
      if (kind === 'take' || kind === 'leave') table.take(kind === 'take');
      else table.lay(list);
      keepRound();
      tell('swap', seat);
      await showSwap(seat);
    }

    // --- Gemeinsamer Tisch: Spielleiter ---
    // Wartet auf einen Mitspieler. false heißt: Er ist weg, der Computer spielt für ihn.
    async function humanTurn(seat) {
      for (const s of RIVALS) if (notes[s] && notes[s] !== 'Passt') notes[s] = '';
      show();
      for (;;) {
        const act = await room.wait(seat);
        if (!act) return false;
        const { kind } = act;
        const swap = table.phase === 'swap';
        const list = Array.isArray(act.cards) ? act.cards.map((key) => table.hands[seat].find((c) => c.suit + c.rank === key)) : [];
        const known = list.every(Boolean) && new Set(list).size === list.length;
        // Nur was die Regeln gerade erlauben, sonst bekommt er den Stand noch einmal.
        const ok = swap ? (table.took ? kind === 'lay' && known && list.length === table.spare : kind === 'take' || kind === 'leave')
          : kind === 'pass' ? !!table.need : kind === 'play' && known && list.length > 0 && table.fits(list);
        if (ok) { await perform(seat, kind, list); return true; }
        room.refuse(seat);
      }
    }
    // Was der Mitspieler auf Platz me sehen darf, mit ihm selbst auf Platz 0. Fremde Karten sind nur eine Zahl.
    function sightFor(me, start = false) {
      const turned = (s) => (s < 0 ? s : (s - me + 5) % 5);
      const { phase, turn, took, top, passed, out, aced, places, result, hands, rest, pile, gave } = table;
      return {
        phase, took, turn: turned(turn), top: turned(top), rounds: shared.rounds, rest: rest.length,
        ...Object.fromEntries(Object.entries({ passed, out, aced, places, result }).map(([k, list]) => [k, list && list.map(turned)])),
        hands: hands.map((_, s) => hands[(s + me) % 5]).map((h, s) => (s && phase !== 'done' ? h.length : packCards(h))),
        pile: pile.map((p) => ({ seat: turned(p.seat), cards: packCards(p.cards) })),
        gave: (start ? gave : []).map((x) => ({ from: turned(x.from), to: turned(x.to), cards: x.from === me || x.to === me ? packCards(x.cards) : x.cards.length })),
      };
    }
    function tell(what, seat = -1, more = {}) {
      if (room) room.tell((me) => ({ view: sightFor(me, what === 'start'), snap: what === 'back', ev: { what, seat: seat < 0 ? seat : (seat - me + 5) % 5, ...more } }));
    }

    // --- Gemeinsamer Tisch: Gast ---
    // Übernimmt die Sicht des Spielleiters. Jede Karte auf der Bühne behält ihr Objekt, unbekannte bekommen beim Aufdecken ihr Gesicht.
    function adopt({ view, ev }, anew) {
      const t = new Arsch(null);
      const old = anew ? t : table;
      const free = new Set([...old.hands.flat(), ...old.rest, ...old.pile.flatMap((p) => p.cards)]);
      const use = (c) => { free.delete(c); return c; };
      const known = (keys, home) => readCards(keys).map((face) => {
        const all = [...free];
        const c = all.find((x) => x.suit === face.suit && x.rank === face.rank) || home.find((x) => free.has(x) && !x.suit) || all.find((x) => !x.suit) || {};
        return use(Object.assign(c, face));
      });
      const hidden = (n, home) => Array.from({ length: n }, () => use(home.find((x) => free.has(x)) || [...free][0] || {}));
      const played = ev && ev.cards ? known(ev.cards, old.hands[ev.seat]) : [];
      const left = ev && ev.left ? known(ev.left, old.hands[ev.seat]) : [];
      const last = view.pile.length - 1;
      const onTop = played.length && last >= 0 && !ev.end; // Der neue Zug liegt schon im Stapel der Sicht.
      const pile = view.pile.map((p, i) => ({ seat: p.seat, cards: onTop && i === last ? played : known(p.cards, []) }));
      const hands = [];
      view.hands.forEach((h, s) => { if (Array.isArray(h)) hands[s] = known(h, [...old.hands[s], ...old.rest]); });
      // Beim Tausch weißt du, was du abgegeben hast.
      const gifts = view.gave.map((x) => (x.from === 0 && Array.isArray(x.cards) ? known(x.cards, []) : null));
      const rest = [];
      view.hands.forEach((h, s) => {
        if (Array.isArray(h)) return;
        const given = view.gave.flatMap((x, i) => (x.to === s && gifts[i]) || []);
        hands[s] = [...given, ...hidden(h - given.length, [...old.hands[s], ...old.rest])];
      });
      rest.push(...hidden(view.rest, old.rest));
      const gave = view.gave.map((x, i) => {
        const n = Array.isArray(x.cards) ? x.cards.length : x.cards;
        const list = gifts[i] || (x.to === 0 ? hands[0].filter((c) => x.cards.includes(c.suit + c.rank)) : hands[x.to].slice(0, n));
        return { from: x.from, to: x.to, cards: list };
      });
      const { phase, turn, took, top, passed, out, aced, places, result } = view;
      table = Object.assign(t, { phase, turn, took, top, passed, out, aced, places, result, hands, rest, pile, gave });
      hands[0] = table.sorted(hands[0]);
      shared = { rounds: view.rounds };
      for (const c of cards) c.key = c.data.suit ? c.data.suit + c.data.rank : '';
      // Fehlt einer Karte ihr Bild, käme sie vom Stapel dazu. Ohne Bild bliebe die Bühne stehen.
      if (!anew) for (const c of [...hands.flat(), ...rest, ...played, ...left]) if (!spriteOf(c)) cards.push({ data: c, key: c.suit ? c.suit + c.rank : '', ...deck(), faceUp: false, flip: 1, lift: 0 });
      return { played, left };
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
        $('aTurn').hidden = $('aCards').hidden = true;
        const { ev, snap } = msg;
        if (!snap && ev.what === 'start') await startRound(msg);
        else if (snap || !cards.length) {
          adopt(msg.snap ? { view: msg.view } : msg, true);
          notes = {};
          for (const s of table.passed) notes[s] = 'Passt';
          $('aMessage').hidden = true;
          seen = copy();
          refresh(true);
        } else {
          $('aMessage').hidden = true;
          const { played } = adopt(msg);
          if (ev.what === 'swap') await showSwap(ev.seat);
          else await showMove(ev.seat, ev.what === 'play' ? played : null, ev.end);
        }
        if (table.phase === 'done') await finish();
        else if (table.turn === 0) yourTurn();
        else show();
      }
    }

    // Hält den Stand fest, noch bevor die letzte Karte liegt.
    let record = false;
    function conclude() {
      const { result } = table;
      record = false;
      if (room) {
        shared = { rounds: shared.rounds + 1 };
        room.keep({ ...shared, places: [...result], round: null });
        return;
      }
      const now = result.indexOf(0) <= MIDDLE ? save.streak + 1 : 0; // Vize-Arschloch und Arschloch beenden die Serie
      record = now > save.best && now > 1;
      Object.assign(save, { places: [...result], rounds: save.rounds + 1, round: null, streak: now, best: max(save.best, now) });
      store();
    }
    async function finish() {
      const { result } = table;
      const place = result.indexOf(0);
      // Der Letzte zeigt, worauf er sitzen geblieben ist.
      await turnUp(seen.hands.flat().map(spriteOf));
      show();
      const aced = table.aced.includes(0);
      const beaten = record;
      say(() => {
        const you = place === LAST ? T(aced ? 'Du bist das Arschloch, das Ass kam zuletzt.' : 'Du bist das Arschloch.') : T`Du bist ${T(TITLES[place])}.`;
        const rest = [[0, 'König'], [LAST, 'das Arschloch']].filter(([i]) => i !== place).map(([i, what], k) => `${k ? name(result[i]) : upper(name(result[i]))} ${k ? '' : T('ist ')}${T(what)}`).join(', ');
        return `${you} ${rest}.${beaten ? T(' Neuer Rekord!') : ''}${guest() ? T` ${room.hostName} startet die nächste Runde.` : ''}`;
      });
      if (!place) { sound.blackjack(); scene.hand.pose = 'fist'; talk(result[LAST], 'lose', game.style().arsch); }
      else if (place === LAST) { sound.lose(); game.quake(2, 240); talk(result[0], 'win', game.style().arsch); }
      else sound[place === 1 ? 'win' : 'push']();
      await wait(600);
      home();
      if (!guest()) {
        $('aAfter').hidden = false;
        $('aNext').focus({ preventScroll: true });
      }
      game.setBusy(false);
    }
    function seatGuests() { scene.guests = RIVALS.map((s) => ({ index: game.who(s).figure, x: seatX(s) })); }

    // Setzt sich an den gemeinsamen Tisch.
    function openShared() {
      paused = null; // Hände, Karten und Ansagen gehören jetzt dem gemeinsamen Tisch. Die eigene Runde kommt danach aus dem Spielstand.
      const { state } = room;
      mine = false;
      picked = [];
      notes = {};
      cards = [];
      scene.cards = [];
      seen = { hands: [[], [], [], [], []], pile: [], rest: [] };
      shared = { rounds: (state && state.rounds) || 0 };
      table = new Arsch((!guest() && state && state.places) || null);
      Object.assign(scene.hand, park());
      seatGuests();
      show();
      if (guest()) { follow(); return; }
      room.snapshot = (me) => ({ view: sightFor(me) });
      if (state && state.round && table.revive(state.round)) {
        game.setBusy(true);
        seen = copy();
        for (const s of table.passed) notes[s] = 'Passt';
        refresh(true);
        tell('back');
        proceed();
      } else startRound();
    }

    function open(net = null) {
      room = net;
      $('aMessage').hidden = $('aAfter').hidden = true;
      Object.assign(scene, { coins: [], deckCount: 0 });
      Object.assign(scene.hand, { pose: 'rest', card: null });
      if (room) { openShared(); return; }
      if (paused) {
        // Weiter mit der Runde, die beim Gang ins Menü offen blieb
        table = paused;
        paused = null;
        mine = true;
        refresh(true);
        game.setBusy(false);
        return;
      }
      mine = false;
      picked = [];
      notes = {};
      cards = [];
      scene.cards = [];
      seen = { hands: [[], [], [], [], []], pile: [], rest: [] };
      table = new Arsch(save.places);
      Object.assign(scene.hand, park());
      const again = save.round && table.revive(save.round);
      if (damaged || (save.round && !again)) recover();
      else if (again) {
        // Baut die Runde wieder auf, die beim Schließen des Spiels offen war, und spielt weiter.
        game.setBusy(true);
        seen = copy();
        for (const s of table.passed) notes[s] = 'Passt';
        refresh(true);
        proceed();
      } else startRound();
    }
    // Der Spielstand passte nicht zusammen: Es geht mit dem weiter, was noch stimmt.
    function recover() {
      const all = damaged;
      damaged = false;
      save.round = null;
      seatGuests();
      show();
      sheet({
        title: 'Spielstand beschädigt',
        text: () => T(all ? 'Die Plätze ließen sich nicht wiederherstellen, ihr fangt ohne Tausch neu an.' : 'Die angefangene Runde ließ sich nicht wiederherstellen und beginnt neu.') + T` Serie (${save.streak}) und Rekord (${save.best}) bleiben.`,
        primary: 'Weiter', onPrimary: () => startRound(), secondary: 'Hauptmenü', onSecondary: game.leave,
      });
    }

    // Die vier Siebenen in der Reihenfolge der Farben, für die Regeln im jetzigen Stil gezeichnet
    function showSuits() {
      const { suits, order: [low] } = ARSCH_RULES;
      const names = game.style().arsch.suits;
      $('suitList').replaceChildren(...suits.map((suit) => {
        const item = document.createElement('li');
        const pic = Object.assign(document.createElement('canvas'), { width: CARD_W, height: CARD_H });
        pic.getContext('2d').drawImage(scene.kit.art.faces[suit + low], 0, 0);
        pic.style.width = `${CARD_W * scene.L.u}px`;
        item.append(pic, Object.assign(document.createElement('span'), { textContent: T(names[suit]) }));
        return item;
      }));
    }

    // Gibt zurück, ob der Tisch offen war.
    function close() {
      if (!table) return false;
      if (room) { cards = []; mine = false; }
      else if (mine) paused = table;
      else cards = [];
      room = null;
      table = null;
      Object.assign(scene, { cards: [], guests: null, deckCount: 52 });
      return true;
    }

    $('aPlay').onclick = () => act('play');
    $('aPass').onclick = () => act('pass');
    $('aTake').onclick = () => act('take');
    $('aLeave').onclick = () => act('leave');
    $('aNext').onclick = () => { if (!$('aAfter').hidden) { $('aAfter').hidden = true; startRound(); } };

    // Nach Stilwechsel oder neuer Fenstergröße
    function refresh(moved) {
      if (!table) return;
      if (moved) {
        seatGuests();
        const open = new Set(cards.filter((c) => c.faceUp).map((c) => c.data));
        lay();
        for (const c of cards) c.faceUp ||= open.has(c.data);
        Object.assign(scene.hand, park());
      }
      show();
    }

    return {
      open,
      close,
      get running() { return !!paused || !!save.round || save.rounds > 0; },
      // Neue Partie ohne Plätze. Sie beendet die Serie, sonst könnte man jeder Niederlage ausweichen.
      reset() {
        paused = null;
        cards = [];
        Object.assign(save, fresh());
        store();
      },
      get best() { return save.best; },
      get active() { return !!table; },
      refresh,
      showSuits,
    };
  }

  Object.assign(BJ, { arschTable });
}
