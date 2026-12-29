// Pokertisch: Ablauf, Bewegung und Bedienung. Hat eine eigene Kasse und einen eigenen Rekord.
globalThis.BJ = globalThis.BJ || {};
{
  const { Poker, POKER_START, TEMPERS, POKER_EXAMPLES, bestHand, decide, CARD_W, CARD_H, MAX_COINS, sound, upper, called } = BJ;
  const KEY = 'siebzehn-und-vier-poker';
  const RIVALS = [1, 2, 3, 4];
  // Blätter im Satz: "gewinnt mit …"
  const WITH = { 'Höchste Karte': 'der höchsten Karte', Paar: 'einem Paar', 'Zwei Paare': 'zwei Paaren', Drilling: 'einem Drilling', Straße: 'einer Straße', Flush: 'einem Flush', 'Full House': 'einem Full House', Vierling: 'einem Vierling', 'Straight Flush': 'einem Straight Flush', 'Royal Flush': 'einem Royal Flush' };
  const $ = (id) => document.getElementById(id);

  // game liefert Bühne, Bewegung und Anzeigen aus main.js.
  function pokerTable(game) {
    const { scene, tween, wait, say, hush, live, sheet, purse, place } = game;
    let table = null; // laufender Tisch, null außerhalb
    let cards = []; // Karten auf dem Tisch: { seat: 0 bis 4 oder 'board', i, ... }
    let notes = {}; // letzte Ansage je Gegner
    let paid = true; // Der Gewinn erscheint erst, wenn die Münzen gewandert sind
    let mine = false; // Du bist am Zug
    let paused = null; // Tisch mit offener Runde, während du im Menü bist
    let coins = [];
    let aim = 0;
    let folded = false; // Nach dem Passen läuft der Rest schneller

    // --- Kasse ---
    const fresh = () => ({ stacks: Array(5).fill(POKER_START), button: -1, hands: 0, unit: 1, table: 1, round: null });
    let save = { ...fresh(), best: POKER_START };
    try { save = { ...save, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* ohne Speicher spielen */ }
    const whole = (n, min) => Number.isInteger(n) && n >= min;
    const valid = Array.isArray(save.stacks) && save.stacks.length === 5 && save.stacks.every((n) => whole(n, 0));
    if (!valid || !save.stacks[0] || !save.stacks.slice(1).some(Boolean) || !whole(save.button, -1) || save.button > 4 || !whole(save.hands, 0) || !whole(save.unit, 1) || !whole(save.table, 1)) Object.assign(save, fresh());
    if (!whole(save.best, POKER_START)) save.best = POKER_START;
    const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* ohne Speicher spielen */ } };

    // Die laufende Runde steht nach jedem Zug im Spielstand, noch bevor sich etwas bewegt.
    // Dazu gehört auch, was zu sehen ist: die Ansagen der Gegner und die Größe des Münzhaufens.
    const keepRound = () => { save.round = { ...table.pack(), notes: { ...notes }, coins: scene.coins.length }; store(); };

    // --- Plätze ---
    const { max, min, round } = Math;
    const seatX = (seat) => round(scene.L.cx + (seat - 2.5) * scene.L.seatStep);
    function spot(seat, i) {
      const { L } = scene;
      if (seat === 'board') return { x: L.cx - round((CARD_W * 5 + 12) / 2) + i * (CARD_W + 3), y: L.boardY };
      if (seat === 0) return { x: L.handX - CARD_W - 1 + i * (CARD_W + 3), y: L.playerY };
      return { x: seatX(seat) - round((CARD_W + 11) / 2) + i * 11, y: L.dealerY };
    }
    const deck = () => ({ x: scene.L.cx - 15, y: scene.L.boardY });
    const potSpot = (i) => {
      const [dx, dy] = [[0, 0], [11, 1], [5, 5], [16, 6]][Math.floor(i / 6) % 4];
      const { L } = scene;
      return { x: (L.wide ? L.cx + 97 : 7) + dx, y: (L.wide ? L.boardY + 30 : L.playerY + 17) + dy - (i % 6) * 2 };
    };
    const chest = (seat) => (seat === 0 ? purse() : { x: seatX(seat) - 5, y: scene.L.horizon - 12 });
    const park = () => ({ x: scene.L.handX + CARD_W + (scene.L.wide ? 40 : 24), y: scene.L.playerY + 24 });
    const pause = (ms) => wait(folded ? ms * 0.35 : ms);

    // --- Anzeige ---
    for (const seat of RIVALS) {
      const plate = Object.assign(document.createElement('div'), { className: 'seat', id: `seat${seat}` });
      plate.append(document.createElement('b'), document.createElement('span'));
      const note = Object.assign(document.createElement('div'), { className: 'note', id: `note${seat}` });
      $('seats').append(plate, note);
    }
    // Was jeder in dieser Setzrunde gesetzt hat, bei den Gegnern oben auf ihren Karten, bei dir neben deinen
    const stakes = [0, ...RIVALS].map((seat) => {
      const tag = Object.assign(document.createElement('div'), { className: 'put', id: `put${seat}`, hidden: true });
      tag.append(Object.assign(document.createElement('i'), { className: 'coin' }), document.createElement('b'));
      if (!seat) tag.prepend('Du');
      $('seats').append(tag);
      return tag;
    });
    function showStakes() {
      const { L } = scene;
      const open = table.phase === 'bet' || table.phase === 'deal';
      stakes.forEach((tag, seat) => {
        const { bet, folded: out } = table.players[seat];
        // Aufgedeckte Karten bleiben frei.
        tag.hidden = !open || !bet || (seat > 0 && cards.some((c) => c.seat === seat && c.faceUp));
        tag.lastChild.textContent = bet;
        tag.classList.toggle('folded', out);
        if (seat) place(tag, seatX(seat), L.dealerY + 4);
        else if (L.wide) place(tag, L.handX + 38, L.playerY + 1);
        else place(tag, 4, L.playerY - 16);
      });
    }

    const stackOf = (seat) => table.players[seat].stack - (paid || !table.result ? 0 : table.result.won[seat]);
    // Marken am Platz: D gibt, SB und BB zahlen den kleinen und den großen Blind.
    function marks(seat) {
      if (table.phase === 'idle') return [];
      return [['D', table.button, 'Geber'], ['SB', table.small, 'Small Blind'], ['BB', table.big, 'Big Blind']].filter(([, at]) => at === seat)
        .map(([text, , title]) => Object.assign(document.createElement('i'), { className: `mark ${text.toLowerCase()}`, textContent: text, title }));
    }
    function show() {
      const { L } = scene;
      const { players, phase } = table;
      const inHand = phase !== 'idle';
      $('pGold').textContent = stackOf(0);
      const bet = inHand && phase !== 'done' ? players[0].bet : 0;
      const allIn = inHand && phase !== 'done' && !players[0].stack && players[0].total;
      $('pBet').textContent = allIn ? `All-in ${allIn}` : bet ? `Einsatz ${bet}` : `Tisch ${save.table}`;
      $('pBlinds').textContent = `Blinds ${(inHand ? table.bigBlind : table.blind) / 2}/${inHand ? table.bigBlind : table.blind}`;
      $('pBest').textContent = `Rekord ${save.best}`;
      const pot = phase === 'done' ? (paid ? 0 : table.finalPot) : table.pot;
      $('pPot').hidden = !pot;
      $('pPot').textContent = `Topf ${pot}`;
      if (L.wide) place($('pPot'), L.cx + 94, L.boardY + 3);
      else place($('pPot'), 4, min(L.playerY + 27, L.H - L.foot - 12));
      for (const seat of RIVALS) {
        const p = players[seat];
        const plate = $(`seat${seat}`);
        const gone = !p.stack && !p.cards.length;
        plate.hidden = gone;
        plate.firstChild.textContent = game.style().rivals[seat - 1].short;
        plate.lastChild.replaceChildren(String(stackOf(seat)), ...marks(seat));
        plate.classList.toggle('active', phase === 'bet' && table.turn === seat);
        plate.classList.toggle('folded', inHand && p.folded);
        place(plate, seatX(seat), L.horizon);
        const note = $(`note${seat}`);
        note.hidden = gone || !notes[seat];
        note.textContent = notes[seat] || '';
        place(note, seatX(seat), min(L.boardY - 15, L.dealerY + CARD_H - 9));
      }
      showStakes();
      $('pMarks').replaceChildren(...marks(0));
      // Dein Blatt in Worten, sobald du deine Karten kennst
      const known = cards.filter((c) => c.faceUp && (c.seat === 0 || c.seat === 'board'));
      const own = known.filter((c) => c.seat === 0).length === 2 && !players[0].folded;
      const name = own ? bestHand(known.map((c) => c.data)).name : '';
      $('pHand').hidden = !own || (known.length === 2 && name !== 'Paar');
      $('pHand').textContent = name;
      if (L.wide) place($('pHand'), L.handX - 38, L.playerY + 5);
      else place($('pHand'), L.handX, L.playerY - 16);
      showControls();
    }

    // Einsatzhöhen beim Erhöhen: Anteile vom Topf, nachdem du mitgegangen wärst
    function aims() {
      const o = table.options;
      const part = (f) => max(o.min, min(o.max, round(table.current + (table.pot + o.toCall) * f)));
      return { min: o.min, half: part(0.5), pot: part(1), all: o.max };
    }
    function showControls() {
      $('pTurn').hidden = !mine;
      if (!mine) return;
      const o = table.options;
      const all = aims();
      aim = max(o.min, min(o.max, aim));
      $('pRaises').hidden = $('pRaise').hidden = !o.canRaise;
      for (const b of $('pRaises').children) {
        if (b.dataset.aim) b.setAttribute('aria-pressed', aim === all[b.dataset.aim]);
      }
      $('pLess').disabled = aim <= o.min;
      $('pMore').disabled = aim >= o.max;
      $('pFold').hidden = !o.toCall;
      $('pCall').textContent = !o.toCall ? 'Checken' : o.toCall === table.players[0].stack ? `All-in ${o.toCall}` : `Mitgehen ${o.toCall}`;
      $('pRaise').textContent = `${aim === o.max ? 'All-in' : table.current ? 'Erhöhen' : 'Setzen'} ${aim}`;
    }

    // --- Bewegung ---
    const cardsOf = (seat) => cards.filter((c) => c.seat === seat);
    function lay(seat, i, data) {
      const c = { seat, i, data, key: data.suit + data.rank, ...deck(), faceUp: false, flip: 1, lift: 0 };
      cards.push(c);
      scene.cards.push(c);
      sound.card();
      return tween(c, spot(seat, i), 200);
    }
    async function turnUp(list) {
      await Promise.all(list.map((c) => tween(c, { flip: 0.05 }, 80)));
      for (const c of list) c.faceUp = true;
      if (list.length) sound.flip();
      await Promise.all(list.map((c) => tween(c, { flip: 1 }, 80)));
    }
    async function drop(list) {
      sound.card();
      await Promise.all(list.map((c) => tween(c, { x: scene.L.cx - 15, y: scene.L.horizon - CARD_H - 4, flip: 0.4 }, 220)));
      cards = cards.filter((c) => !list.includes(c));
      scene.cards = scene.cards.filter((c) => !list.includes(c));
    }
    // Der Topf wächst um die Münzen des Platzes.
    async function toPot(seat) {
      const target = min(MAX_COINS, max(2, Math.ceil((table.phase === 'done' ? table.finalPot : table.pot) / (5 * table.unit))));
      const start = scene.coins.length;
      const add = Array.from({ length: max(1, target - start) }, () => ({ ...chest(seat) }));
      if (start >= MAX_COINS) add.length = 0;
      sound.coin();
      scene.coins.push(...add);
      keepRound();
      await Promise.all(add.map((c, i) => tween(c, potSpot(start + i), 260)));
    }
    async function handOver(winners) {
      const { coins } = scene;
      sound.coin();
      await Promise.all(coins.map((c, i) => wait(i * 18).then(() => tween(c, chest(winners[i % winners.length]), 320))));
      scene.coins = [];
    }
    const home = (ms = 240) => { scene.hand.pose = 'rest'; return tween(scene.hand, park(), ms); };

    // Die Sprechblase hängt über dem, der redet.
    function talk(seat, kind) {
      const { L } = scene;
      const edge = L.wide ? 100 : 80;
      scene.speaker = seat - 1;
      $('speech').style.setProperty('--at', max(edge, min(L.W - edge, seatX(seat))));
      say(kind, game.style().rivals[seat - 1].lines);
    }

    // --- Runde ---
    async function startHand() {
      game.setBusy(true);
      hush();
      mine = false;
      folded = false;
      notes = {};
      live('pMessage', '');
      $('pMessage').hidden = $('pAfter').hidden = true;
      if (cards.length) {
        sound.card();
        await Promise.all(cards.map((c) => tween(c, { x: -60 }, 260)));
      }
      cards = [];
      scene.cards = [];
      scene.coins = [];
      table.start();
      seatGuests();
      paid = false;
      const { players, small, big } = table;
      notes[small] = `Blind ${players[small].bet}`;
      notes[big] = `Blind ${players[big].bet}`;
      keepRound();
      show();
      toPot(small);
      await toPot(big);
      for (let i = 0; i < 2; i++) {
        for (let n = 1; n <= 5; n++) {
          const seat = (table.button + n) % 5;
          if (!players[seat].cards.length) continue;
          lay(seat, i, players[seat].cards[i]);
          await wait(70);
        }
      }
      await wait(160);
      // Deine Hand nimmt die Karten auf.
      const { hand, L } = scene;
      hand.pose = 'pinch';
      await tween(hand, { x: L.handX + 24, y: L.playerY + CARD_H - 12 }, 200);
      await turnUp(cardsOf(0));
      home();
      show();
      proceed();
    }

    async function proceed() {
      while (table.phase !== 'done') {
        if (table.phase === 'deal') {
          await pause(350);
          // Kann niemand mehr setzen, liegen die Karten offen.
          if (table.players.filter((p) => !p.folded && p.stack > 0).length <= 1) await reveal();
          const start = table.board.length;
          const dealt = table.deal();
          notes = {};
          for (const seat of RIVALS) if (!table.players[seat].folded && !table.players[seat].stack) notes[seat] = 'All-in';
          keepRound();
          show();
          for (let i = 0; i < dealt.length; i++) await lay('board', start + i, dealt[i]);
          await turnUp(cardsOf('board').filter((c) => !c.faceUp));
          show();
          await pause(450);
        } else if (table.turn === 0) {
          mine = true;
          aim = 0;
          show();
          game.setBusy(false);
          $('pCall').focus({ preventScroll: true });
          return;
        } else await rivalTurn(table.turn);
      }
      await finish();
    }

    async function rivalTurn(seat) {
      show();
      await pause(380 + Math.random() * 320);
      const view = table.view(seat);
      const { move, to } = decide(view, TEMPERS[seat - 1]);
      const paidNow = move === 'raise' || view.toCall > 0;
      table.act(move, to);
      scene.speaker = seat - 1;
      scene.talkUntil = performance.now() + 420;
      if (move === 'fold') {
        notes[seat] = 'Passt';
        keepRound();
        show();
        await drop(cardsOf(seat));
      } else {
        const bet = move === 'raise' ? to : view.bet + view.toCall;
        const allIn = bet === view.max;
        notes[seat] = allIn ? `All-in ${bet}` : move === 'raise' ? `${view.current ? 'Auf' : 'Setzt'} ${bet}` : view.toCall ? 'Geht mit' : 'Checkt';
        keepRound();
        show();
        if (paidNow) await toPot(seat);
        else sound.tap();
        if (allIn) sound.slam();
      }
      await pause(180);
    }

    async function act(move) {
      if (!mine || !table) return;
      const o = table.options;
      if ((move === 'raise' && !o.canRaise) || (move === 'fold' && !o.toCall)) return;
      const all = move === 'raise' ? aim === o.max : move === 'call' && o.toCall === table.players[0].stack;
      mine = false;
      game.setBusy(true);
      const { hand, L } = scene;
      const paying = move === 'raise' || o.toCall > 0;
      table.act(move, aim);
      keepRound();
      show();
      if (move === 'fold') {
        folded = true;
        hand.pose = 'flat';
        await tween(hand, { x: L.handX + 26, y: L.playerY + 30 }, 150);
        tween(hand, { y: L.playerY + 6 }, 200);
        await drop(cardsOf(0));
      } else if (paying) {
        hand.pose = all ? 'fist' : 'flat';
        if (all) {
          await tween(hand, { y: hand.y - 24 }, 170);
          await tween(hand, { y: hand.y + 30 }, 70);
          sound.slam();
          game.quake(3, 260);
        } else await tween(hand, { x: L.handX - 14, y: L.playerY + 34 }, 200);
        await toPot(0);
      } else {
        // Zweimal klopfen heißt: Ich schiebe.
        hand.pose = 'fist';
        for (let i = 0; i < 2; i++) { await tween(hand, { y: hand.y - 7 }, 70); await tween(hand, { y: hand.y + 7 }, 60); sound.tap(); }
      }
      home();
      await proceed();
    }

    async function reveal() {
      const hidden = cards.filter((c) => c.seat !== 'board' && !c.faceUp && !table.players[c.seat].folded);
      if (!hidden.length) return;
      for (const tag of stakes) tag.hidden = true;
      await turnUp(hidden);
      await wait(350);
    }

    async function finish() {
      const { result, players } = table;
      const { won, net, shown, best, pots, back } = result;
      const winners = won.map((n, i) => (n ? i : -1)).filter((i) => i >= 0);
      const [top] = pots[0].winners; // Den Haupttopf gewinnt das beste Blatt
      notes = {};
      show();
      if (shown) {
        await reveal();
        for (const seat of RIVALS) if (best[seat]) notes[seat] = best[seat].name;
        const used = new Set(best[top].five);
        for (const c of cards) if (used.has(c.data) && (c.seat === top || c.seat === 'board')) tween(c, { lift: 5 }, 160);
      } else if (top) notes[top] = 'Gewinnt';
      const inPlay = !folded;
      // Stand und Rekord sichern, bevor die Münzen wandern.
      const you = players[0].stack;
      const record = you > save.best;
      const oldBest = save.best;
      const lastOne = players.filter((p) => p.stack > 0).length === 1;
      const busted = RIVALS.filter((s) => !players[s].stack && players[s].cards.length);
      const at = save.table;
      Object.assign(save, { stacks: players.map((p) => p.stack), button: table.button, hands: table.hands, round: null });
      if (you && lastOne) {
        // Am nächsten Tisch bringen die Gegner halb so viel mit wie du.
        const bring = max(POKER_START, round(you / 2));
        Object.assign(save, { stacks: [you, ...RIVALS.map(() => bring)], button: -1, hands: 0, unit: max(1, round(bring / 100)), table: at + 1 });
      }
      if (!you) Object.assign(save, fresh());
      show();
      save.best = max(save.best, you);
      store();
      live('pMessage', () => {
        const { text: { money }, rivals } = game.style();
        const name = (i) => (i ? called(rivals[i - 1]) : 'du');
        const hand = shown ? ` mit ${WITH[best[top].name]}` : '';
        let line;
        const list = (seats) => seats.map(name).join(' und ');
        if (pots.length > 1) {
          // Wer nur einen Teil mitgehen konnte, spielt nur um den Haupttopf. Um den Rest spielen die anderen.
          line = pots.map((p, i) => `${i ? 'Nebentopf' : 'Haupttopf'} ${p.amount}: ${list(p.winners)} mit ${WITH[best[p.winners[0]].name]}.`).join(' ');
        } else if (winners.length > 1) line = `Geteilter Topf ${pots[0].amount}: ${list(winners)}${hand}.`;
        else if (top === 0) line = shown ? `Du gewinnst ${won[0]} ${money}${hand}.` : `Alle passen. Der Topf mit ${won[0]} ${money} gehört dir.`;
        else line = `${upper(name(top))} gewinnt ${won[top]} ${money}${hand}.`;
        if (busted.length) line += ` ${upper(busted.map(name).join(' und '))} ${busted.length > 1 ? 'sind' : 'ist'} pleite.`;
        if (shown && back.seat === 0 && back.amount) line += ` ${back.amount} ${money} waren nicht gedeckt und kommen zu dir zurück.`;
        return line + (record ? ' Neuer Rekord!' : '');
      });
      $('pMessage').hidden = false;
      if (won[0] && net[0] > 0) {
        sound[shown && best[0].value >= 4 * 16 ** 5 ? 'blackjack' : 'win']();
        scene.hand.pose = 'fist';
      } else if (inPlay && net[0] < 0) {
        sound.lose();
        if (top) talk(top, 'win');
      }
      await wait(shown ? 700 : 300);
      await handOver(winners);
      paid = true;
      show();
      home();
      if (!you) { await wait(1200); broke(oldBest); }
      else if (lastOne) { await wait(1000); cleared(you, at); }
      else {
        $('pAfter').hidden = false;
        $('pNext').focus({ preventScroll: true });
      }
      game.setBusy(false);
    }

    function broke(best) {
      hush();
      sheet({
        title: () => game.style().text.broke,
        text: () => `Der Tisch hat ${game.style().text.last}. Damit ist diese Poker-Partie vorbei.${best > POKER_START ? ` Dein Rekord bleibt bei ${best}.` : ''} Neues Spiel, neue ${POKER_START} ${game.style().text.money} für alle.`,
        primary: 'Neues Spiel', onPrimary: open, secondary: 'Hauptmenü', onSecondary: game.leave,
      });
    }
    function cleared(you, at) {
      hush();
      sound.victory();
      const bring = save.stacks[1];
      sheet({
        title: 'Tisch leer gespielt!',
        text: () => `Alle vier sind pleite, und du hast ${you} ${game.style().text.money}. Am ${at + 1}. Tisch bringen sie je ${bring} mit. Dein Gewinn bleibt im Spiel.`,
        primary: 'Weiterspielen', onPrimary: open, secondary: 'Hauptmenü', onSecondary: game.leave,
      });
    }

    function open() {
      if (paused) {
        // Weiter mit der Runde, die beim Gang ins Menü offen blieb
        table = paused;
        paused = null;
        Object.assign(scene, { cards: [...cards], coins, deckCount: 0 }); // eigene Liste, sonst kommt jede neue Karte doppelt
        $('pMessage').hidden = $('pAfter').hidden = true;
        Object.assign(scene.hand, { pose: 'rest', card: null });
        refresh(true);
        game.setBusy(false);
        return;
      }
      const old = save.round && Poker.revive(save.round, save.stacks.reduce((a, b) => a + b, 0));
      if (old) { carryOn(old); return; }
      table = new Poker(save);
      cards = [];
      notes = {};
      mine = false;
      paid = true;
      Object.assign(scene, { cards: [], coins: [], deckCount: 0 });
      seatGuests();
      Object.assign(scene.hand, park(), { pose: 'rest', card: null });
      startHand();
    }
    // Baut den Tisch wieder auf, der beim Schließen des Spiels offen war, und spielt weiter.
    function carryOn(old) {
      table = old;
      const { players, board } = table;
      const put = (seat) => (data, i) => ({ seat, i, data, key: data.suit + data.rank, x: 0, y: 0, faceUp: seat === 0 || seat === 'board', flip: 1, lift: 0 });
      cards = [...players.flatMap((p, seat) => (p.folded ? [] : p.cards.map(put(seat)))), ...board.map(put('board'))];
      notes = {};
      const said = save.round.notes || {};
      for (const seat of RIVALS) if (typeof said[seat] === 'string') notes[seat] = said[seat].slice(0, 20);
      mine = false;
      paid = false;
      folded = players[0].folded;
      const pot = table.phase === 'done' ? table.finalPot : table.pot;
      const seen = save.round.coins;
      const count = whole(seen, 1) ? min(MAX_COINS, seen) : min(MAX_COINS, max(2, Math.ceil(pot / (5 * table.unit))));
      Object.assign(scene, { cards: [...cards], coins: Array.from({ length: count }, () => ({ x: 0, y: 0 })), deckCount: 0 });
      Object.assign(scene.hand, { pose: 'rest', card: null });
      $('pMessage').hidden = $('pAfter').hidden = true;
      game.setBusy(true);
      refresh(true);
      proceed();
    }
    function seatGuests() {
      scene.guests = RIVALS.filter((s) => table.players[s].stack || table.players[s].cards.length).map((s) => ({ index: s - 1, x: seatX(s) }));
    }

    // Gibt zurück, ob der Tisch offen war.
    function close() {
      if (!table) return false;
      if (mine) {
        paused = table;
        coins = scene.coins;
      } else cards = [];
      table = null;
      Object.assign(scene, { cards: [], coins: [], guests: null, deckCount: 52 });
      return true;
    }

    $('pFold').onclick = () => act('fold');
    $('pCall').onclick = () => act('call');
    $('pRaise').onclick = () => act('raise');
    $('pNext').onclick = () => { if (!$('pAfter').hidden) { $('pAfter').hidden = true; startHand(); } };
    for (const b of $('pRaises').children) {
      b.onclick = () => {
        if (!mine) return;
        const step = table.bigBlind;
        aim = b.dataset.aim ? aims()[b.dataset.aim] : aim + (b.id === 'pMore' ? step : -step);
        if (b.dataset.aim === 'all') { act('raise'); return; } // All-in gilt sofort
        sound.tap();
        showControls();
      };
    }

    // --- Übersicht aller Blätter ---
    // Von jeder Karte ist nur der obere Teil mit Wert und Farbe zu sehen, damit alle zehn Reihen Platz haben.
    const PEEK = 27;
    const STEP = 17;
    function fan({ cards: list, counts }) {
      const c = Object.assign(document.createElement('canvas'), { width: STEP * 4 + CARD_W, height: PEEK });
      const g = c.getContext('2d');
      const { faces } = scene.kit.art;
      list.forEach(({ suit, rank }, i) => {
        const x = i * STEP;
        g.drawImage(faces[suit + rank], x, 0);
        if (i >= counts) { g.fillStyle = 'rgba(20,6,14,.55)'; g.fillRect(x, 0, CARD_W, PEEK); }
      });
      return c;
    }
    function showRanks() {
      const now = table && !$('pHand').hidden ? $('pHand').textContent : '';
      const { L } = scene;
      const dot = devicePixelRatio || 1;
      // ganze Bildpunkte, damit die Karten scharf bleiben
      const size = L.wide ? max(Math.round(1.8 * dot), Math.ceil(L.u * dot * 0.5)) / dot : L.u;
      $('rankList').replaceChildren(...POKER_EXAMPLES.map((hand) => {
        const row = document.createElement('li');
        const text = document.createElement('div');
        const mine = hand.name === now;
        row.classList.toggle('mine', mine);
        text.append(Object.assign(document.createElement('b'), { textContent: hand.name }), Object.assign(document.createElement('span'), { textContent: mine ? 'Das hast du gerade' : hand.text }));
        const pic = fan(hand);
        pic.style.width = `${pic.width * size}px`;
        row.append(text, pic);
        return row;
      }));
      $('ranks').showModal();
      $('ranks').scrollTop = 0;
    }
    $('showRanks').onclick = showRanks;

    // Nach Stilwechsel oder neuer Fenstergröße
    function refresh(moved) {
      if (!table) return;
      if (moved) {
        for (const c of cards) Object.assign(c, spot(c.seat, c.i));
        scene.coins.forEach((c, i) => Object.assign(c, potSpot(i)));
        Object.assign(scene.hand, park());
        seatGuests();
      }
      show();
    }

    return {
      open,
      close,
      get running() { return !!paused || !!save.round || save.hands > 0 || save.table > 1; },
      // Neue Partie, der Rekord bleibt
      reset() {
        paused = null;
        cards = [];
        Object.assign(save, fresh());
        store();
      },
      get best() { return save.best > POKER_START ? save.best : 0; },
      get active() { return !!table; },
      refresh,
    };
  }

  Object.assign(BJ, { pokerTable });
}
