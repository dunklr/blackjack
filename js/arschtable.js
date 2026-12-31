// Arschloch am Tisch: Ablauf, Bewegung und Bedienung. Gezählt wird, wie viele Runden in Folge du Mittelmann oder besser wirst.
globalThis.BJ = globalThis.BJ || {};
{
  const { Arsch, ARSCH_RULES, ARSCH_TITLES: TITLES, ARSCH_TEMPERS, decideArsch, chooseGift, cardWords, CARD_W, CARD_H, RIVAL_SEATS: RIVALS, rivalSeats, seatMark, sound, upper, called, whole } = BJ;
  const KEY = 'siebzehn-und-vier-arschloch';
  const SHORT = ['K', 'VK', 'M', 'VA', 'A'];
  const NAMES = { 7: 'Sieben', 8: 'Acht', 9: 'Neun', 10: 'Zehn', B: 'Bube', D: 'Dame', K: 'König', A: 'Ass' };
  const LIFT = 8;
  const LAST = TITLES.length - 1;
  const MIDDLE = 2;
  const $ = (id) => document.getElementById(id);
  const cardsText = (n) => (n === 1 ? 'eine Karte' : `${['', '', 'zwei', 'drei', 'vier'][n]} Karten`);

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
    const keepRound = () => { save.round = table.pack(); store(); };

    // --- Plätze auf dem Tisch ---
    const { round, min, max, floor } = Math;
    const { seatX, showPlate, showNote, talk } = rivalSeats(game, { box: 'aSeats', plateId: 'aSeat', noteId: 'aNote' });
    // Deine Reihe. Im Querformat rückt sie hoch, damit die Knöpfe die Karten nicht verdecken.
    const rowY = () => { const { L } = scene; return L.wide ? min(L.playerY, L.H - L.foot + 8) : L.playerY; };
    const stepOf = (n) => { const { L } = scene; return n > 1 ? min(CARD_W + 2, floor(((L.wide ? min(250, L.W - 100) : L.W - 10) - CARD_W) / (n - 1))) : 0; };
    function handSpot(i, n) {
      const step = stepOf(n);
      return { x: round(scene.L.cx - (step * (n - 1) + CARD_W) / 2) + i * step, y: rowY() };
    }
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
      return L.wide ? { x: min(L.W - 40, L.cx + 158), y: rowY() + 26 } : { x: L.cx + 62, y: rowY() + CARD_H + 10 };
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
    const pause = (ms) => wait(table.left(0) ? ms * 0.35 : ms);

    // --- Anzeige ---
    const name = (seat) => (seat ? called(game.style().rivals[seat - 1]) : 'du');
    const giver = (seat) => name(seat).replace(/^der /, 'dem '); // dritter Fall
    const listText = (list) => { const words = list.map((c) => NAMES[c.rank]); return words[0] === words[1] ? cardWords(list[0].rank, 2) : words.join(' und '); };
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
      if (mine && phase === 'swap') {
        const { to, n } = table.swap;
        if (to === null) return table.took ? `Leg ${cardsText(n)} ab` : 'Mittelmann: Die übrigen zwei gehören dir';
        return `${upper(cardsText(n))} für ${name(to).replace(/^der /, 'den ')} aussuchen`;
      }
      if (phase !== 'play') return '';
      if (mine && picked.length && table.fits(picked) && table.ruins(picked)) {
        return table.hands[0].length > picked.length ? 'Vorsicht: Dann bleibt dir nur das Ass!' : 'Vorsicht: Ass als letzte Karte!';
      }
      if (!top) return mine ? 'Du spielst aus' : '';
      if (mine && !table.options.length) return 'Da kommst du nicht drüber';
      return `${top.cards.length === 1 ? 'Einzeln' : `${top.cards.length} gleiche`}, höher als ${NAMES[top.cards[0].rank]}`;
    }
    function show() {
      const { L } = scene;
      const { phase } = table;
      $('aMarks').replaceChildren(...marks(0));
      const at = placed(0);
      const role = phase === 'done' ? table.result.indexOf(0) : at >= 0 ? at : roles() ? roles().indexOf(0) : -1;
      $('aRole').textContent = role < 0 ? '1. Runde' : TITLES[role];
      $('aBest').textContent = `Rekord ${save.best}`;
      $('aStreak').textContent = `Serie ${save.streak}`;
      for (const seat of RIVALS) {
        const n = seen.hands[seat].length;
        showPlate(seat, {
          hidden: false, parts: [n === 1 ? '1 Karte' : n ? `${n} Karten` : 'fertig', ...marks(seat)],
          active: ['play', 'swap'].includes(phase) && table.turn === seat, folded: phase === 'play' && (table.passed.includes(seat) || !n),
        });
        const done = phase === 'done' ? table.result.indexOf(seat) : placed(seat);
        showNote(seat, done >= 0 ? TITLES[done] : notes[seat], min(L.boardY - 13, L.dealerY + CARD_H - 9));
      }
      const info = infoText();
      $('aInfo').hidden = !info;
      $('aInfo').textContent = info;
      $('aInfo').classList.toggle('warn', info.startsWith('Vorsicht'));
      if (L.wide) place($('aInfo'), L.cx + 104, L.boardY + 12);
      else place($('aInfo'), L.cx, rowY() - 13);
      showControls();
    }
    // Welche Karten kommen in Frage?
    const usable = (data) => table.phase === 'swap' ? table.swap.to !== null || table.took : table.options.some((p) => p[0].rank === data.rank);
    function showControls() {
      $('aTurn').hidden = !mine;
      $('aCards').hidden = !mine;
      const swap = mine && table.swap;
      for (const c of cards) if (seen.hands[0].includes(c.data)) Object.assign(c, { dim: mine && !usable(c.data), lift: mine && picked.includes(c.data) ? LIFT : 0 });
      if (!mine) return;
      const taking = swap && swap.to === null && !table.took;
      $('aTake').hidden = $('aLeave').hidden = !taking;
      $('aPass').hidden = !!swap || !table.need;
      $('aPlay').hidden = taking;
      $('aPlay').textContent = !swap ? 'Legen' : swap.to === null ? 'Ablegen' : 'Abgeben';
      $('aPlay').disabled = swap ? picked.length !== swap.n : !picked.length || !table.fits(picked);
      const { hands: [hand] } = table;
      const { u } = scene.L;
      $('aCards').replaceChildren(...hand.map((data, i) => {
        const b = Object.assign(document.createElement('button'), { className: 'pick', disabled: !usable(data) });
        b.setAttribute('aria-label', NAMES[data.rank]);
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
      const { hands: [hand], swap, need } = table;
      const keys = document.activeElement && document.activeElement.classList.contains('pick');
      if (swap) picked = picked.includes(data) ? picked.filter((c) => c !== data) : [...picked, data].slice(-swap.n);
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
      seen.hands[seat] = seen.hands[seat].filter((c) => !list.includes(c));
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
    async function startRound() {
      game.setBusy(true);
      hush();
      mine = false;
      picked = [];
      notes = {};
      $('aMessage').hidden = $('aAfter').hidden = true;
      if (cards.length) await drop([...cards]);
      table.start();
      keepRound();
      seatGuests();
      // Zuerst liegen die Karten so, wie sie verteilt wurden, dann geben die Unteren ihre besten ab.
      const now = copy();
      seen = copy();
      table.gave.forEach((list, i) => {
        const [low, high] = [table.places[LAST - i], table.places[i]];
        seen.hands[high] = seen.hands[high].filter((c) => !list.includes(c));
        seen.hands[low].push(...list);
      });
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
        await wait(400);
        const [king, vice, , low, last] = table.places;
        notes[last] = 'Gibt zwei';
        notes[low] = 'Gibt eine';
        const [two, one] = table.gave;
        const text = !king ? () => `${upper(name(last))} gibt dir ${listText(two)}.`
          : !vice ? () => `${upper(name(low))} gibt dir ${cardWords(one[0].rank, 1)}.`
            : !last ? () => `Als Arschloch gibst du ${giver(king)} ${listText(two)}.`
              : !low ? () => `Als Vize-Arschloch gibst du ${giver(vice)} ${cardWords(one[0].rank, 1)}.` : null;
        if (text) say(text);
        await exchange(now);
        await wait(500);
      }
      await proceed();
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

    async function proceed() {
      while (table.phase !== 'done') {
        if (table.turn === 0) {
          mine = true;
          picked = [];
          show();
          game.setBusy(false);
          const { swap } = table;
          $(swap ? (swap.to === null && !table.took ? 'aTake' : 'aPlay') : table.need ? 'aPass' : 'aPlay').focus({ preventScroll: true });
          return;
        }
        if (table.phase === 'swap') await rivalSwap(table.turn);
        else await rivalTurn(table.turn);
      }
      await finish();
    }

    async function rivalSwap(seat) {
      show();
      await wait(500);
      const { to, n } = table.swap;
      if (to === null) table.take(true);
      const list = chooseGift(table.view(seat), n);
      table.give(list);
      keepRound();
      notes[seat] = to === null ? 'Tauscht' : `Gibt ${n === 1 ? 'eine' : 'zwei'}`;
      if (to === 0) say(() => `${upper(name(seat))} gibt dir ${n === 1 ? cardWords(list[0].rank, 1) : listText(list)} zurück.`);
      await exchange(copy());
      await wait(to === 0 ? 900 : 250);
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
      scene.speaker = seat - 1;
      if (seat) scene.talkUntil = performance.now() + 380;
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
      const { swap } = table;
      const taking = swap && swap.to === null && !table.took;
      if (kind === 'take' || kind === 'leave') { if (!taking) return; }
      else if (kind === 'pass') { if (swap || !table.need) return; }
      else if (taking || (swap ? picked.length !== swap.n : !picked.length || !table.fits(picked))) return;
      const list = picked;
      mine = false;
      picked = [];
      game.setBusy(true);
      $('aMessage').hidden = $('aTurn').hidden = $('aCards').hidden = true;
      if (swap) {
        if (taking) table.take(kind === 'take');
        else table.give(list);
        keepRound();
        await exchange(copy());
        home();
        await wait(200);
      } else {
        if (kind === 'pass') {
          // Zweimal klopfen heißt: Ich passe.
          const { hand } = scene;
          hand.pose = 'fist';
          for (let i = 0; i < 2; i++) { await tween(hand, { y: hand.y - 7 }, 60); await tween(hand, { y: hand.y + 7 }, 50); }
          home();
        }
        await move(0, kind === 'pass' ? null : list);
      }
      await proceed();
    }

    // Hält den Stand fest, noch bevor die letzte Karte liegt.
    let record = false;
    function conclude() {
      const { result } = table;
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
        const you = place === MIDDLE ? 'Du bist Mittelmann.' : place === LAST ? `Du bist das Arschloch${aced ? ', das Ass kam zuletzt' : ''}.` : `Du bist ${TITLES[place]}.`;
        const rest = [[0, 'König'], [LAST, 'das Arschloch']].filter(([i]) => i !== place).map(([i, what], k) => `${k ? name(result[i]) : upper(name(result[i]))} ${k ? '' : 'ist '}${what}`).join(', ');
        return `${you} ${rest}.${beaten ? ' Neuer Rekord!' : ''}`;
      });
      if (!place) { sound.blackjack(); scene.hand.pose = 'fist'; talk(result[LAST], 'lose', game.style().arsch); }
      else if (place === LAST) { sound.lose(); game.quake(2, 240); talk(result[0], 'win', game.style().arsch); }
      else sound[place === 1 ? 'win' : 'push']();
      await wait(600);
      home();
      $('aAfter').hidden = false;
      $('aNext').focus({ preventScroll: true });
      game.setBusy(false);
    }
    function seatGuests() { scene.guests = RIVALS.map((s) => ({ index: s - 1, x: seatX(s) })); }

    function open() {
      $('aMessage').hidden = $('aAfter').hidden = true;
      Object.assign(scene, { coins: [], deckCount: 0 });
      Object.assign(scene.hand, { pose: 'rest', card: null });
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
        text: `${all ? 'Die Plätze ließen' : 'Die angefangene Runde ließ'} sich nicht wiederherstellen${all ? ', ihr fangt ohne Tausch neu an' : ' und beginnt neu'}. Serie (${save.streak}) und Rekord (${save.best}) bleiben.`,
        primary: 'Weiter', onPrimary: startRound, secondary: 'Hauptmenü', onSecondary: game.leave,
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
        item.append(pic, Object.assign(document.createElement('span'), { textContent: names[suit] }));
        return item;
      }));
    }

    // Gibt zurück, ob der Tisch offen war.
    function close() {
      if (!table) return false;
      if (mine) paused = table;
      else cards = [];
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
