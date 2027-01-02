// Pokertisch: Ablauf, Bewegung und Bedienung. Hat eine eigene Kasse und einen eigenen Rekord.
// Am gemeinsamen Tisch rechnet nur der Spielleiter, ein Gast bekommt nach jedem Zug seine Sicht (sightFor) und spielt sie nach.
globalThis.BJ = globalThis.BJ || {};
{
  const { Poker, POKER_START, TEMPERS, POKER_EXAMPLES, bestHand, decide, CARD_W, CARD_H, MAX_COINS, stackSpot, RIVAL_SEATS: RIVALS, rivalSeats, seatMark, sound, upper, whole, packCards, readCards, turner, T } = BJ;
  const KEY = 'siebzehn-und-vier-poker';
  // Blätter im Satz: "gewinnt mit …"
  const WITH = { 'Höchste Karte': 'der höchsten Karte', Paar: 'einem Paar', 'Zwei Paare': 'zwei Paaren', Drilling: 'einem Drilling', Straße: 'einer Straße', Flush: 'einem Flush', 'Full House': 'einem Full House', Vierling: 'einem Vierling', 'Straight Flush': 'einem Straight Flush', 'Royal Flush': 'einem Royal Flush' };
  const $ = (id) => document.getElementById(id);

  // game liefert Bühne, Bewegung und Anzeigen aus main.js.
  function pokerTable(game) {
    const { scene, tween, wait, hush, live, sheet, purse, place, load, keep } = game;
    let table = null; // laufender Tisch, null außerhalb
    let cards = []; // Karten auf dem Tisch: { seat: 0 bis 4 oder 'board', i, ... }
    let notes = {}; // letzte Ansage je Gegner
    let paid = true; // Der Gewinn erscheint erst, wenn die Münzen gewandert sind
    let mine = false; // Du bist am Zug
    let paused = null; // Tisch mit offener Runde, während du im Menü bist
    let coins = [];
    let aim = 0;
    let folded = false; // Nach dem Passen läuft der Rest schneller

    let net = null; // gemeinsamer Tisch, sonst null. Kasse und Rekord von dir allein bleiben dort unberührt.
    let opened = false; // Alle Karten liegen offen, weil niemand mehr setzen kann
    const guest = () => !!net && !net.isHost;

    // --- Kasse ---
    const fresh = () => ({ stacks: Array(5).fill(POKER_START), button: -1, big: -1, hands: 0, unit: 1, table: 1, round: null });
    let save = { ...fresh(), best: POKER_START };
    save = { ...save, ...load(KEY) };
    const valid = Array.isArray(save.stacks) && save.stacks.length === 5 && save.stacks.every((n) => whole(n, 0));
    if (!valid || !save.stacks[0] || !save.stacks.slice(1).some(Boolean) || !whole(save.button, -1) || save.button > 4 || !whole(save.hands, 0) || !whole(save.unit, 1) || !whole(save.table, 1)) Object.assign(save, fresh());
    if (!whole(save.big, 0) || save.big > 4) save.big = -1; // fehlt in älteren Spielständen
    if (!whole(save.best, POKER_START)) save.best = POKER_START;
    const store = () => keep(KEY, save);

    // Die laufende Runde steht nach jedem Zug im Spielstand, noch bevor sich etwas bewegt.
    // Dazu gehört auch, was zu sehen ist: die Ansagen der Gegner und die Größe des Münzhaufens.
    const keepRound = () => {
      if (net) { if (!guest()) net.keep({ ...standing(), gold: table.players.reduce((n, p) => n + p.stack + p.total, 0), round: table.pack() }); return; }
      save.round = { ...table.pack(), notes: { ...notes }, coins: scene.coins.length };
      store();
    };
    const standing = () => ({ stacks: table.players.map((p) => p.stack), button: table.button, big: table.big, hands: table.hands, round: null });

    // --- Plätze ---
    const { max, min, round } = Math;
    const { seatX, here, guests, showPlate, showNote, talk } = rivalSeats(game, { box: 'seats', plateId: 'seat', noteId: 'note' });
    function spot(seat, i) {
      const { L } = scene;
      if (seat === 'board') return { x: L.cx - round((CARD_W * 5 + 12) / 2) + i * (CARD_W + 3), y: L.boardY };
      if (seat === 0) return { x: L.handX - CARD_W - 1 + i * (CARD_W + 3), y: L.playerY };
      return { x: seatX(seat) - round((CARD_W + 11) / 2) + i * 11, y: L.dealerY };
    }
    const deck = () => ({ x: scene.L.cx - 15, y: scene.L.boardY });
    // Im Querformat steht der Topf rechts neben den Karten des letzten Gegners, unter ihnen liegen die Tischkarten und die Knöpfe.
    const potSpot = (i) => {
      const { L } = scene;
      return stackSpot(L.wide ? min(L.cx + 148, L.W - 34) : 7, L.wide ? L.dealerY + 32 : L.playerY + 17, i);
    };
    const chest = (seat) => (seat === 0 ? purse() : { x: seatX(seat) - 5, y: scene.L.horizon - 12 });
    const park = () => ({ x: scene.L.handX + CARD_W + (scene.L.wide ? 20 : 24), y: scene.L.playerY + 24 });
    const pause = (ms) => wait(folded && !net ? ms * 0.35 : ms);

    // --- Anzeige ---
    const stackOf = (seat) => table.players[seat].stack - (paid || !table.result ? 0 : table.result.won[seat]);
    // Marken am Platz: D gibt, SB und BB zahlen den kleinen und den großen Blind.
    function marks(seat) {
      if (table.phase === 'idle') return [];
      return [['D', table.button, 'Geber'], ['SB', table.small, 'Small Blind'], ['BB', table.big, 'Big Blind']].filter(([, at]) => at === seat)
        .map(([text, , title]) => seatMark(text.toLowerCase(), text, title));
    }
    function show() {
      const { L } = scene;
      const { players, phase } = table;
      const inHand = phase !== 'idle';
      $('pGold').textContent = stackOf(0);
      const bet = inHand && phase !== 'done' ? players[0].bet : 0;
      const allIn = inHand && phase !== 'done' && !players[0].stack && players[0].total;
      $('pBet').textContent = allIn ? T`All-in ${allIn}` : bet ? T`Einsatz ${bet}` : net ? (table.players[0].stack || table.players[0].cards.length ? '' : T('Du bist raus')) : T`Tisch ${save.table}`;
      $('pBlinds').textContent = T`Blinds ${(inHand ? table.bigBlind : table.blind) / 2}/${inHand ? table.bigBlind : table.blind}`;
      $('pBest').textContent = net ? T`Tisch ${net.code}` : T`Rekord ${save.best}`;
      const pot = phase === 'done' ? (paid ? 0 : table.finalPot) : table.pot;
      $('pPot').hidden = !pot;
      $('pPot').textContent = T`Topf ${pot}`;
      if (L.wide) place($('pPot'), min(L.cx + 142, L.W - 50), L.dealerY + 4);
      else place($('pPot'), 4, min(L.playerY + 27, L.H - L.foot - 12));
      for (const seat of RIVALS) {
        const p = players[seat];
        const gone = !p.stack && !p.cards.length;
        showPlate(seat, { hidden: gone, parts: [String(stackOf(seat)), ...marks(seat)], active: phase === 'bet' && table.turn === seat, folded: inHand && p.folded });
        showNote(seat, T.in('poker', notes[seat] || ''), min(L.boardY - 15, L.dealerY + CARD_H - 9), gone || !notes[seat]);
      }
      $('pMarks').replaceChildren(...marks(0));
      // Dein Blatt in Worten, sobald du deine Karten kennst
      const known = cards.filter((c) => c.faceUp && (c.seat === 0 || c.seat === 'board'));
      const own = known.filter((c) => c.seat === 0).length === 2 && !players[0].folded;
      const name = own ? bestHand(known.map((c) => c.data)).name : '';
      $('pHand').hidden = !own || (known.length === 2 && name !== 'Paar');
      $('pHand').textContent = T(name);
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
      $('pCall').textContent = !o.toCall ? T('Checken') : o.toCall === table.players[0].stack ? T`All-in ${o.toCall}` : T`Mitgehen ${o.toCall}`;
      $('pRaise').textContent = `${T(aim === o.max ? 'All-in' : table.current ? 'Erhöhen' : 'Setzen')} ${aim}`;
    }

    // --- Bewegung ---
    const cardsOf = (seat) => cards.filter((c) => c.seat === seat);
    function lay(seat, i, data) {
      const c = { seat, i, data, key: keyOf(data), ...deck(), faceUp: false, flip: 1, lift: 0 };
      cards.push(c);
      scene.cards.push(c);
      sound.card();
      return tween(c, spot(seat, i), 200);
    }
    const keyOf = (data) => (data.suit ? data.suit + data.rank : ''); // Fremde Karten kennt ein Gast nicht.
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

    // --- Runde ---
    // ev: am gemeinsamen Tisch die Nachricht des Spielleiters. Dann steht table schon.
    async function startHand(ev) {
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
      if (!ev) {
        if (net) {
          const { seats, joined } = net.seat();
          table.sit(seats, joined);
          if (table.players.filter((p) => p.stack).length < 2) { table = new Poker(); table.sit(seats, seats); }
        }
        table.start();
        opened = false;
        tell('start');
      }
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
      if (players[0].cards.length) {
        hand.pose = 'pinch';
        await tween(hand, { x: L.handX + 24, y: L.playerY + CARD_H - 12 }, 200);
        await turnUp(cardsOf(0));
      }
      home();
      show();
      if (!ev) proceed();
    }
    function yourTurn() {
      mine = true;
      aim = 0;
      show();
      game.setBusy(false);
      $('pCall').focus({ preventScroll: true });
    }

    async function proceed() {
      while (table.phase !== 'done') {
        if (net && net.over) { game.setBusy(false); return; }
        if (table.phase === 'deal') {
          await pause(350);
          // Kann niemand mehr setzen, liegen die Karten offen.
          if (table.players.filter((p) => !p.folded && p.stack > 0).length <= 1) {
            if (net && !opened) { opened = true; tell('open'); }
            await reveal();
          }
          const dealt = table.deal();
          tell('deal');
          await showDeal(dealt);
        } else if (table.turn === 0) { yourTurn(); return; } else if (!(net && net.human(table.turn) && await humanTurn(table.turn)) && !(net && net.over)) await rivalTurn(table.turn);
      }
      await finish();
    }
    async function showDeal(dealt) {
      const start = table.board.length - dealt.length;
      notes = {};
      for (const seat of RIVALS) if (!table.players[seat].folded && !table.players[seat].stack) notes[seat] = 'All-in';
      keepRound();
      show();
      for (let i = 0; i < dealt.length; i++) await lay('board', start + i, dealt[i]);
      await turnUp(cardsOf('board').filter((c) => !c.faceUp));
      show();
      await pause(450);
    }

    async function rivalTurn(seat) {
      show();
      await pause(380 + Math.random() * 320);
      const { move, to } = decide(table.view(seat), TEMPERS[seat - 1]);
      await perform(seat, move, to);
    }
    // Führt einen Zug aus, deinen, den eines Gegners oder den eines Mitspielers.
    async function perform(seat, move, to = 0) {
      const o = table.options;
      const { bet, stack } = table.players[seat];
      const what = { move, to, toCall: o.toCall, bet, current: table.current, all: move === 'raise' ? to === o.max : move === 'call' && o.toCall > 0 && o.toCall === stack };
      table.act(move, to);
      tell('act', seat, what);
      await showMove(seat, what);
    }
    async function showMove(seat, { move, to, toCall, bet, current, all }) {
      const paying = move === 'raise' || (move === 'call' && toCall > 0);
      if (!seat) { await showOwn(move, paying, all); return; }
      scene.speaker = game.who(seat).figure;
      scene.talkUntil = performance.now() + 420;
      if (move === 'fold') {
        notes[seat] = 'Passt';
        keepRound();
        show();
        await drop(cardsOf(seat));
      } else {
        const now = move === 'raise' ? to : bet + toCall;
        const allIn = all || (move === 'call' && !toCall && !table.players[seat].stack);
        notes[seat] = allIn ? `All-in ${now}` : move === 'raise' ? `${current ? 'Auf' : 'Setzt'} ${now}` : toCall ? 'Geht mit' : 'Checkt';
        keepRound();
        show();
        if (paying) await toPot(seat);
        else sound.tap();
        if (allIn) sound.slam();
      }
      await pause(180);
    }

    async function act(move) {
      if (!mine || !table) return;
      const o = table.options;
      if ((move === 'raise' && !o.canRaise) || (move === 'fold' && !o.toCall)) return;
      const to = move === 'raise' ? aim : 0;
      mine = false;
      game.setBusy(true);
      if (guest()) { // Der Spielleiter führt den Zug aus und schickt ihn an alle zurück.
        show();
        net.act({ move, to });
        return;
      }
      await perform(0, move, to);
      await proceed();
    }
    async function showOwn(move, paying, all) {
      const { hand, L } = scene;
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
    }

    // --- Gemeinsamer Tisch: Spielleiter ---
    // Wartet auf einen Mitspieler. false heißt: Er ist weg, der Computer spielt für ihn.
    async function humanTurn(seat) {
      show();
      for (;;) {
        const act = await net.wait(seat);
        if (!act) return false;
        const { move, to } = act;
        const o = table.options;
        if ((move === 'fold' && o.toCall) || move === 'call' || (move === 'raise' && o.canRaise && whole(to, o.min, o.max))) { await perform(seat, move, move === 'raise' ? to : 0); return true; }
        net.refuse(seat);
      }
    }
    // Was der Mitspieler auf Platz me sehen darf, mit ihm selbst auf Platz 0. Fremde Karten sind nur eine Zahl.
    function sightFor(me) {
      const at = turner(me);
      const { phase, button, small, big, hands, unit, bigBlind, current, minRaise, raises, turn, board, players, finalPot, result: r } = table;
      const open = phase === 'done' ? r.shown : opened;
      return {
        phase, hands, unit, bigBlind, current, minRaise, raises, finalPot, turn: at.seat(turn), button: at.seat(button), small: at.seat(small), big: at.seat(big), board: packCards(board),
        players: at.by(players.map(({ cards: held, ...p }, s) => ({ ...p, cards: s === me || (open && !p.folded) ? packCards(held) : held.length }))),
        result: phase === 'done' ? { won: at.by(r.won), net: at.by(r.net), pot: r.pot, shown: r.shown, pots: r.pots.map((p) => ({ ...p, winners: at.list(p.winners) })), back: { ...r.back, seat: at.seat(r.back.seat) } } : null,
      };
    }
    function tell(what, seat = -1, more = {}) {
      if (net) net.tell((me) => ({ view: sightFor(me), snap: what === 'back', ev: { what, seat: turner(me).seat(seat), ...more } }));
    }

    // --- Gemeinsamer Tisch: Gast ---
    // Übernimmt die Sicht. Karten, die schon auf dem Tisch liegen, behalten ihr Objekt und bekommen beim Aufdecken ihr Gesicht.
    function adopt({ players, board, result, ...view }, anew) {
      const old = !anew && table;
      const face = (list, had) => list.map((c, i) => Object.assign((had && had[i]) || {}, c));
      table = new Poker({ stacks: [1, 1, 1, 1, 1], button: 0 });
      Object.assign(table, view, {
        board: face(readCards(board), old && old.board),
        players: players.map((p, s) => ({ ...p, cards: face(Array.isArray(p.cards) ? readCards(p.cards) : Array.from({ length: p.cards }, () => ({})), old && old.players[s].cards) })),
      });
      for (const c of cards) c.key = keyOf(c.data);
      if (result) table.result = { ...result, best: table.players.map((p) => (result.shown && !p.folded ? bestHand([...p.cards, ...table.board]) : null)) };
    }
    // Spielt nach, was der Spielleiter schickt, bis der Tisch zu ist.
    async function follow() {
      const here = net;
      let fresh = true;
      for (;;) {
        const msg = await here.next();
        if (!msg || !table || net !== here) { if (net === here) game.setBusy(false); return; }
        game.setBusy(true);
        mine = false;
        const { view, ev, snap } = msg;
        const start = !snap && ev.what === 'start';
        const before = table.board.length;
        adopt(view, start || snap || fresh);
        if (start) await startHand(true);
        else if (snap || fresh) { rebuild(); if (table.phase === 'done') { paid = true; showEnd(false); show(); offer(); } } else if (ev.what === 'open') await reveal();
        else if (ev.what === 'deal') await showDeal(table.board.slice(before));
        else if (ev.what === 'act') await showMove(ev.seat, ev);
        // Mit dem letzten Zug oder der letzten Karte ist auch schon abgerechnet.
        if (table.phase === 'done' && !paid) await finish();
        fresh = false;
        if (table.phase === 'bet' && table.turn === 0) yourTurn();
        else { show(); if (table.phase === 'done') game.setBusy(false); }
      }
    }

    async function reveal() {
      const hidden = cards.filter((c) => c.seat !== 'board' && !c.faceUp && !table.players[c.seat].folded);
      if (!hidden.length) return;
      await turnUp(hidden);
      await wait(350);
    }

    // Die Meldung am Ende der Runde
    function showEnd(record) {
      const { result: { won, shown, best, pots, back }, players } = table;
      const winners = won.map((n, i) => (n ? i : -1)).filter((i) => i >= 0);
      const [top] = pots[0].winners;
      const busted = (net ? [0, ...RIVALS] : RIVALS).filter((s) => !players[s].stack && players[s].cards.length);
      live('pMessage', () => {
        const { text: { money } } = game.style();
        const name = (i) => (i ? game.called(i) : T('du'));
        const hand = shown ? T` mit ${T(WITH[best[top].name])}` : '';
        let line;
        const list = (seats) => seats.map(name).join(T(' und '));
        if (pots.length > 1) {
          // Wer nur einen Teil mitgehen konnte, spielt nur um den Haupttopf. Um den Rest spielen die anderen.
          line = pots.map((p, i) => T`${T(i ? 'Nebentopf' : 'Haupttopf')} ${p.amount}: ${list(p.winners)} mit ${T(WITH[best[p.winners[0]].name])}.`).join(' ');
        } else if (winners.length > 1) line = T`Geteilter Topf ${pots[0].amount}: ${list(winners)}${hand}.`;
        else if (top === 0) line = shown ? T`Du gewinnst ${won[0]} ${money}${hand}.` : T`Alle passen. Der Topf mit ${won[0]} ${money} gehört dir.`;
        else line = T`${upper(name(top))} gewinnt ${won[top]} ${money}${hand}.`;
        if (busted.length) line += T` ${upper(busted.map(name).join(T(' und ')))} ${T(busted.length > 1 ? 'sind' : busted[0] ? 'ist' : 'bist')} pleite.`;
        if (back.seat === 0 && back.amount) line += T` Nicht gedeckt und zurück an dich: ${back.amount} ${money}.`;
        if (net && !again()) line += ` ${owner() < 0 ? T('Damit sind alle Spieler raus.') : owner() ? T`Damit gehört ${name(owner())} der ganze Tisch.` : T('Damit gehört dir der ganze Tisch!')}`;
        return line + (record ? T(' Neuer Rekord!') : '');
      });
      $('pMessage').hidden = false;
    }
    // Wer am gemeinsamen Tisch alles hat, sonst -1. again: Es lohnt sich noch eine Runde, mindestens zwei haben etwas, darunter ein Mensch.
    const owner = () => { const rich = table.players.flatMap((p, s) => (p.stack ? [s] : [])); return rich.length === 1 ? rich[0] : -1; };
    const again = () => owner() < 0 && table.players.some((p, s) => p.stack && (!s || game.who(s).name));

    // Am gemeinsamen Tisch geht es weiter, sobald der Erste tippt, egal wer.
    function offer() {
      live('pNext', again() ? 'Nächste Runde' : 'Neue Partie');
      $('pAfter').hidden = false;
      $('pNext').focus({ preventScroll: true });
      if (!guest()) net.anyone(onward);
    }

    async function finish() {
      if (net && net.over) { game.setBusy(false); return; }
      const { result, players } = table;
      const { won, net: gain, shown, best, pots } = result;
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
      const record = !net && you > save.best;
      const oldBest = save.best;
      const lastOne = players.filter((p) => p.stack > 0).length === 1;
      const at = save.table;
      if (players[0].cards.length) game.count('poker', net, { won: won[0] > 0 && gain[0] > 0, gold: you > POKER_START ? you : 0, table: you > 0 && lastOne });
      if (net) {
        if (!guest()) net.keep(standing());
        show();
      } else {
        Object.assign(save, { stacks: players.map((p) => p.stack), button: table.button, big: table.big, hands: table.hands, round: null });
        if (you && lastOne) {
          // Am nächsten Tisch bringen die Gegner halb so viel mit wie du.
          const bring = max(POKER_START, round(you / 2));
          Object.assign(save, { stacks: [you, ...RIVALS.map(() => bring)], button: -1, big: -1, hands: 0, unit: max(1, round(bring / 100)), table: at + 1 });
        }
        if (!you) Object.assign(save, fresh());
        show();
        save.best = max(save.best, you);
        store();
      }
      showEnd(record);
      if (won[0] && gain[0] > 0) {
        sound[shown && best[0].value >= 4 * 16 ** 5 ? 'blackjack' : 'win']();
        scene.hand.pose = 'fist';
      } else if (inPlay && gain[0] < 0) {
        sound.lose();
        if (top) talk(top, 'win', BJ.figureOf(game.style(), game.who(top).figure).lines);
      }
      await wait(shown ? 700 : 300);
      await handOver(winners);
      paid = true;
      show();
      home();
      if (net) {
        offer();
      } else if (!you) { await wait(1200); broke(oldBest); }
      else if (lastOne) { await wait(1000); cleared(you, at); }
      else {
        live('pNext', 'Nächste Runde');
        $('pAfter').hidden = false;
        $('pNext').focus({ preventScroll: true });
      }
      game.setBusy(false);
    }

    function broke(best) {
      hush();
      sheet({
        title: () => game.style().text.broke,
        text: () => T`Der Tisch hat ${game.style().text.last}. Damit ist diese Poker-Partie vorbei.` + (best > POKER_START ? T` Dein Rekord bleibt bei ${best}.` : '') + T` Neues Spiel, neue ${POKER_START} ${game.style().text.money} für alle.`,
        primary: 'Neues Spiel', onPrimary: () => open(), secondary: 'Hauptmenü', onSecondary: game.leave,
      });
    }
    function cleared(you, at) {
      hush();
      sound.victory();
      const bring = save.stacks[1];
      sheet({
        title: 'Tisch leer gespielt!',
        text: () => T`Alle vier sind pleite, und du hast ${you} ${game.style().text.money}. Am ${at + 1}. Tisch bringen sie je ${bring} mit. Dein Gewinn bleibt im Spiel.`,
        primary: 'Weiterspielen', onPrimary: () => open(), secondary: 'Hauptmenü', onSecondary: game.leave,
      });
    }

    // Setzt sich an den gemeinsamen Tisch.
    function openShared() {
      paused = null; // Hände, Karten und Ansagen gehören jetzt dem gemeinsamen Tisch. Die eigene Runde kommt danach aus dem Spielstand.
      const { state } = net;
      const part = state && Array.isArray(state.stacks) && state.stacks.filter(Boolean).length > 1 ? state : null;
      table = new Poker(part || {});
      cards = [];
      notes = {};
      mine = opened = folded = false;
      paid = true;
      Object.assign(scene, { cards: [], coins: [], deckCount: 0 });
      Object.assign(scene.hand, park(), { pose: 'rest', card: null });
      $('pMessage').hidden = $('pAfter').hidden = true;
      seatGuests();
      show();
      if (guest()) { follow(); return; }
      net.snapshot = (me) => ({ view: sightFor(me) });
      const old = state && state.round && Poker.revive(state.round, state.gold);
      if (!old) { startHand(); return; }
      table = old;
      rebuild();
      tell('back');
      proceed();
    }

    function open(link = null) {
      net = link;
      if (net) { openShared(); return; }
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
      rebuild(save.round);
      proceed();
    }
    function rebuild({ notes: said = {}, coins: seen = 0 } = {}) {
      const { players, board } = table;
      const put = (seat) => (data, i) => ({ seat, i, data, key: keyOf(data), x: 0, y: 0, faceUp: seat === 0 || seat === 'board' || (table.phase === 'done' && table.result.shown), flip: 1, lift: 0 });
      cards = [...players.flatMap((p, seat) => (p.folded ? [] : p.cards.map(put(seat)))), ...board.map(put('board'))];
      notes = {};
      for (const seat of RIVALS) if (typeof said[seat] === 'string') notes[seat] = said[seat].slice(0, 20);
      mine = false;
      paid = false;
      folded = players[0].folded;
      const pot = table.phase === 'done' ? table.finalPot : table.pot;
      const count = net && table.phase === 'done' ? 0 : whole(seen, 1) ? min(MAX_COINS, seen) : min(MAX_COINS, max(2, Math.ceil(pot / (5 * table.unit))));
      Object.assign(scene, { cards: [...cards], coins: Array.from({ length: count }, () => ({ x: 0, y: 0 })), deckCount: 0 });
      Object.assign(scene.hand, { pose: 'rest', card: null });
      $('pMessage').hidden = $('pAfter').hidden = true;
      game.setBusy(true);
      refresh(true);
    }
    function seatGuests() {
      scene.guests = guests(here().filter((s) => table.players[s].stack || table.players[s].cards.length));
    }

    // Gibt zurück, ob der Tisch offen war.
    function close() {
      if (!table) return false;
      if (net) { cards = []; mine = false; } else if (mine) {
        paused = table;
        coins = scene.coins;
      } else cards = [];
      table = null;
      net = null;
      Object.assign(scene, { cards: [], coins: [], guests: null, deckCount: 52 });
      return true;
    }

    $('pFold').onclick = () => act('fold');
    $('pCall').onclick = () => act('call');
    $('pRaise').onclick = () => act('raise');
    // Am gemeinsamen Tisch darf jeder weitermachen. Ein Gast sagt es dem Spielleiter, der Erste zählt.
    const onward = () => {
      if ($('pAfter').hidden) return;
      $('pAfter').hidden = true;
      if (guest()) { net.act('next'); return; }
      if (net && !again()) table = new Poker();
      startHand();
    };
    $('pNext').onclick = onward;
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
        const mine = T(hand.name) === now;
        row.classList.toggle('mine', mine);
        text.append(Object.assign(document.createElement('b'), { textContent: T(hand.name) }), Object.assign(document.createElement('span'), { textContent: mine ? T('Das hast du gerade') : T(hand.text) }));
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
