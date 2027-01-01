// Blackjack am gemeinsamen Tisch: alle nacheinander gegen die Bank. Allein spielst du das Duell in main.js.
// Gerechnet wird nur beim Spielleiter, ein Gast bekommt nach jedem Zug seine Sicht (sightFor) und spielt sie nach.
globalThis.BJ = globalThis.BJ || {};
{
  const { Jack, betJack, decideJack, handValue, isBlackjack, START_GOLD, CARD_W, CARD_H, RIVAL_SEATS: RIVALS, rivalSeats, seatMark, sound, upper, whole, packCards, readCards, turner } = BJ;
  const SEATS = [0, ...RIVALS];
  const $ = (id) => document.getElementById(id);

  function jackTable(game) {
    const { scene, tween, wait, hush, live, place } = game;
    let table = null;
    let net = null;
    let mine = false; // Du bist am Zug
    let sprites = new Map(); // Karte -> Bild
    let answer = null; // nimmt deinen Einsatz oder deine Antwort zur Versicherung an
    let lastBet = 10;
    let askAll = null; // fragt beim Spielleiter alle, die noch antworten müssen
    let waitingFor = []; // Plätze, deren Antwort noch fehlt, nur beim Spielleiter
    const guest = () => !!net && !net.isHost;

    // --- Plätze ---
    const { round, min, max, floor } = Math;
    const { seatX, showPlate, showNote } = rivalSeats(game, { box: 'jSeats', plateId: 'jSeat', noteId: 'jNote' });
    const ownY = () => { const { L } = scene; return L.wide ? min(L.playerY, L.H - L.foot + 4) : L.playerY; };
    const row = (n, mid, room, most, y) => {
      const step = n > 1 ? min(most, floor((room - CARD_W) / (n - 1))) : 0;
      return (i) => ({ x: round(mid - (step * (n - 1) + CARD_W) / 2) + i * step, y });
    };
    const bankX = () => scene.L.cx + (scene.L.wide ? 98 : 0); // Im Querformat rechts, sonst klebt sie an deinen Karten.
    const bankY = () => { const { L } = scene; return L.boardY + min(8, max(0, L.dealerY + CARD_H + 1 - L.boardY)); };
    function spots() {
      const { L } = scene;
      const map = new Map();
      table.hands.forEach((list, seat) => {
        if (seat) { // Geteilte Hände liegen nebeneinander in einer Reihe, die Werte stehen darunter.
          const all = list.flatMap((h) => h.cards);
          const at = row(all.length, seatX(seat), L.seatStep - 2, 11, L.dealerY);
          all.forEach((c, i) => map.set(c, at(i)));
        } else {
          list.forEach((h, k) => {
            const mid = L.handX + (list.length > 1 ? [-1, 1][k] * (L.wide ? 46 : 40) : 0);
            const at = row(h.cards.length, mid, list.length > 1 ? (L.wide ? 86 : 74) : L.wide ? 150 : 110, CARD_W + 3, ownY());
            h.cards.forEach((c, i) => map.set(c, at(i)));
          });
        }
      });
      const at = row(table.bank.length, bankX(), 140, CARD_W + 3, bankY());
      table.bank.forEach((c, i) => map.set(c, at(i)));
      return map;
    }
    const deck = () => ({ x: scene.L.W + 4, y: scene.L.boardY });
    const keyOf = (c) => c.suit + c.rank;
    const park = () => { const { L } = scene; return { x: L.handX + (L.wide ? 92 : 66), y: ownY() + 26 }; };
    const home = () => { scene.hand.pose = 'rest'; return tween(scene.hand, park(), 220); };
    function stack(map = spots()) { scene.cards = [...map.keys()].map((c) => sprites.get(c)).filter(Boolean); }
    // Bringt neue Karten auf den Tisch und rückt die anderen zurecht.
    async function settleCards(gap = 0) {
      const map = spots();
      const jobs = [];
      let late = 0;
      const order = table.phase !== 'bet' && gap ? [0, 1].flatMap((i) => [...SEATS.map((s) => table.hands[(s + 1) % 5][0].cards[i]), table.bank[i]]) : [...map.keys()];
      for (const c of new Set([...order, ...map.keys()])) {
        const to = map.get(c);
        if (!to) continue;
        let p = sprites.get(c);
        if (!p) {
          p = { data: c, key: keyOf(c), ...deck(), faceUp: false, flip: 1, lift: 0 };
          sprites.set(c, p);
          const at = late++ * gap;
          jobs.push(wait(at).then(() => { sound.card(); return tween(p, to, 220); }));
        } else if (p.x !== to.x || p.y !== to.y) jobs.push(tween(p, to, 180));
      }
      stack(map);
      await Promise.all(jobs);
      await flip();
    }
    async function flip() {
      const list = [...sprites.values()].filter((p) => !p.faceUp);
      if (!list.length) return;
      await Promise.all(list.map((p) => tween(p, { flip: 0.05 }, 70)));
      for (const p of list) p.faceUp = true;
      sound.flip();
      await Promise.all(list.map((p) => tween(p, { flip: 1 }, 70)));
    }
    function layAll() {
      sprites = new Map([...spots()].map(([c, to]) => [c, { data: c, key: keyOf(c), ...to, faceUp: true, flip: 1, lift: 0 }]));
      stack();
    }

    // --- Anzeige ---
    const name = (seat) => (seat ? game.called(seat) : 'du');
    const valueText = (cards) => { const { total, soft } = handValue(cards); return isBlackjack(cards) ? 'Blackjack' : total > 21 ? `${total} zu viel` : soft && total < 21 ? `${total - 10}/${total}` : String(total); };
    const staked = (seat) => (table.hands[seat].length ? table.hands[seat].reduce((n, h) => n + h.bet, table.insured[seat] || 0) : table.bets[seat]);
    const visible = (cards) => cards.length > 0 && cards.every((c) => sprites.get(c) && sprites.get(c).faceUp);
    function show() {
      const { L } = scene;
      const { phase, turn, active, result } = table;
      $('jGold').textContent = table.golds[0];
      $('jBet').textContent = staked(0) ? `Einsatz ${staked(0)}` : phase === 'bet' ? 'Setz etwas' : '';
      $('jCode').textContent = `Tisch ${net.code}`;
      $('jRound').textContent = `Runde ${table.rounds || 1}`;
      const sum = (seat) => (table.hands[seat].some((h) => visible(h.cards)) ? table.hands[seat].filter((h) => visible(h.cards)).map((h) => valueText(h.cards)).join(' | ') : '');
      for (const seat of RIVALS) {
        showPlate(seat, { hidden: false, parts: [String(table.golds[seat]), ...(staked(seat) ? [seatMark('', String(staked(seat)), 'Einsatz')] : [])], active: turn === seat, folded: false });
        const gain = phase === 'done' && result ? result.nets[seat] : null;
        showNote(seat, gain === null ? sum(seat) : `${sum(seat)} ${gain > 0 ? '+' : gain < 0 ? '−' : '±'}${Math.abs(gain)}`, min(L.boardY - 13, L.dealerY + CARD_H - 9));
      }
      // Deine Hände: der Wert steht dabei
      SEATS.slice(0, 2).forEach((k) => {
        const el = $(`jSum${k}`);
        const h = table.hands[0][k];
        el.hidden = !h || !visible(h.cards);
        if (el.hidden) return;
        el.textContent = valueText(h.cards);
        el.classList.toggle('active', table.hands[0].length > 1 && turn === 0 && active === k);
        const map = spots();
        const [s, e] = [map.get(h.cards[0]), map.get(h.cards.at(-1))];
        // Im Querformat ist über den Karten kein Platz, dort liegt der Wert auf ihnen wie bei den anderen.
        if (L.wide) place(el, round((s.x + e.x + CARD_W) / 2), s.y + 13); else place(el, s.x + 12, s.y - 14);
        for (const c of h.cards) sprites.get(c).dim = table.hands[0].length > 1 && turn === 0 && active !== k;
      });
      const bank = table.bank.filter((c) => sprites.get(c) && sprites.get(c).faceUp);
      $('jBank').hidden = !bank.length;
      $('jBank').textContent = `Bank ${bank.length ? valueText(bank) : ''}`;
      if (L.wide) place($('jBank'), bankX(), bankY() + 13); else place($('jBank'), 32, L.boardY + 12);
      showInfo();
      showControls();
    }
    // Fehlt von diesem Platz noch der Einsatz oder die Antwort zur Versicherung?
    const open = (seat) => (table.phase === 'bet' ? !table.bets[seat] : table.phase === 'insure' && table.insured[seat] === null);
    function showInfo() {
      const { phase, turn } = table;
      const missing = waitingFor.filter(open);
      const text = phase === 'insure' && open(0) ? 'Versichern? Zahlt 2 zu 1, wenn die Bank Blackjack bekommt.' : (phase === 'bet' || phase === 'insure') && !open(0) ? (guest() || !missing.length ? 'Warte auf die anderen' : `Warte auf ${missing.map(name).join(' und ')}`) : phase === 'play' && turn > 0 && game.who(turn).name ? `${upper(name(turn))} ist dran` : '';
      $('jInfo').hidden = !text;
      $('jInfo').textContent = text;
    }
    function showControls() {
      const betting = mine && table.phase === 'bet';
      const playing = mine && table.phase === 'play';
      $('jBets').hidden = !betting;
      $('jInsure').hidden = !(mine && table.phase === 'insure');
      $('jYes').textContent = `Versichern ${table.premium(0)}`;
      $('jMoves').hidden = !playing;
      for (const b of $('jBets').children) b.disabled = b.dataset.bet !== 'all' && Number(b.dataset.bet) > table.golds[0];
      if (!playing) return;
      $('jDouble').disabled = !table.options.double;
      $('jDouble').textContent = game.style().text.double;
      $('jSplit').hidden = !table.options.split;
    }

    // --- Ablauf beim Spielleiter ---
    const keep = () => net.keep(table.phase === 'done' ? { golds: table.golds, rounds: table.rounds, round: null } : { golds: table.golds, rounds: table.rounds, round: table.pack() });
    async function clear() {
      hush();
      $('jMessage').hidden = $('jAfter').hidden = true;
      if (!scene.cards.length) return;
      sound.card();
      await Promise.all(scene.cards.map((c) => tween(c, { x: -60 }, 260)));
      sprites = new Map();
      scene.cards = [];
    }
    async function startRound() {
      game.setBusy(true);
      mine = false;
      table.start();
      keep();
      tell('start');
      await showStart();
      await takeBets();
    }
    async function showStart() { await clear(); show(); home(); }
    // Fragt alle zugleich, dich und die Mitspieler. take(platz, antwort) führt sie aus und sagt, ob sie gültig war.
    // Gibt zurück, ob es am Tisch weitergeht.
    async function everyone(take) {
      const here = net;
      const asked = new Map(); // Platz -> läuft, bis die Antwort da ist oder der Mitspieler weg
      const ask = async (seat) => {
        for (;;) {
          const act = await here.wait(seat);
          if (!act || net !== here || !table) return;
          if (take(seat, act)) { keep(); show(); return; }
          here.refuse(seat);
        }
      };
      // Auch wer erst jetzt dazukommt oder wieder da ist, darf noch antworten.
      askAll = () => {
        for (const s of RIVALS) {
          if (asked.has(s) || !open(s) || !here.human(s)) continue;
          asked.set(s, null); // Das Fragen selbst kann wieder hierher führen.
          asked.set(s, ask(s).then(() => { asked.delete(s); }));
        }
        waitingFor = [...asked.keys()];
      };
      askAll();
      if (open(0)) {
        yourTurn();
        const act = await new Promise((done) => { answer = done; });
        answer = null;
        if (net === here && table) {
          mine = false;
          if (act && take(0, act)) keep();
          show();
        }
      } else show();
      while (asked.size) await Promise.all(asked.values());
      if (net !== here || !table) return false;
      askAll = null;
      waitingFor = [];
      if (here.over || open(0)) { game.setBusy(false); return false; }
      game.setBusy(true);
      return true;
    }
    // Alle setzen gleichzeitig. Für freie Plätze und wer weg ist, setzt der Computer.
    async function takeBets() {
      const fine = await everyone((seat, { bet: n }) => {
        if (!whole(n, 1, table.golds[seat])) return false;
        table.bet(seat, n);
        if (!seat) sound.coin();
        return true;
      });
      if (!fine) return;
      for (const s of RIVALS) if (!table.bets[s]) table.bet(s, betJack(table.golds[s], s));
      table.deal();
      keep();
      tell('deal');
      await showDeal();
      if (net.over) { game.setBusy(false); return; }
      if (table.phase === 'insure') await takeInsurance(); else await proceed();
    }
    // Der Computer versichert sich nie, auf Dauer verliert man damit.
    async function takeInsurance() {
      const fine = await everyone((seat, { insure: yes }) => {
        if (typeof yes !== 'boolean') return false;
        table.insure(seat, yes);
        if (!seat && yes) sound.coin();
        return true;
      });
      if (!fine) return;
      table.begin();
      keep();
      tell('begin');
      show();
      await proceed();
    }
    async function showDeal() {
      show();
      sound.coin();
      await settleCards(45);
      show();
      await wait(250);
    }
    function yourTurn() {
      mine = true;
      show();
      game.setBusy(false);
      if (table.phase === 'bet') {
        const list = [...$('jBets').children].filter((b) => !b.disabled);
        (list.filter((b) => b.dataset.bet !== 'all' && Number(b.dataset.bet) <= lastBet).at(-1) || list[0]).focus({ preventScroll: true });
      } else if (table.phase === 'insure') $('jNo').focus({ preventScroll: true });
      else $('jHit').focus({ preventScroll: true });
    }
    async function proceed() {
      while (table.phase === 'play') {
        if (net.over) { game.setBusy(false); return; }
        const seat = table.turn;
        if (seat === 0) { yourTurn(); return; }
        show();
        let move = null;
        if (net.human(seat)) {
          const act = await net.wait(seat);
          if (net.over) continue;
          if (act && !(typeof act.move === 'string' && Object.hasOwn(table.options, act.move) && table.options[act.move])) { net.refuse(seat); continue; }
          move = act && act.move;
        }
        if (!move) {
          await wait(450 + Math.random() * 250);
          move = decideJack(table.hand.cards, table.bank[0], table.options);
        }
        await perform(seat, move);
      }
      while (table.phase === 'bank') {
        if (net.over) { game.setBusy(false); return; }
        show();
        await wait(450);
        table.bankStep();
        keep();
        tell('bank');
        await showBank();
      }
      if (net.over) { game.setBusy(false); return; }
      await finish();
    }
    async function showBank() { await settleCards(); show(); await wait(250); }
    async function perform(seat, move) {
      table.act(move);
      keep();
      tell('act', seat, { move });
      await showMove(seat, move);
    }
    async function showMove(seat, move) {
      const { hand } = scene;
      if (seat) { scene.speaker = game.who(seat).figure; scene.talkUntil = performance.now() + 380; }
      if (move === 'stand') {
        sound.tap();
        if (!seat) { hand.pose = 'flat'; await tween(hand, { x: hand.x - 50 }, 160); await tween(hand, { x: hand.x + 50 }, 160); }
      } else {
        if (move === 'double') { if (!seat) { hand.pose = 'fist'; await tween(hand, { y: hand.y - 20 }, 150); await tween(hand, { y: hand.y + 20 }, 70); } sound.slam(); }
        if (move === 'split') sound.coin();
        await settleCards();
      }
      if (!seat) home();
      show();
      await wait(seat ? 260 : 120);
    }
    async function finish() {
      if (!guest()) keep();
      await flip();
      await settleCards();
      showEnd();
      show();
      const gain = table.result.nets[0];
      if (gain > 0) { sound[gain >= table.bets[0] * 1.5 ? 'blackjack' : 'win'](); scene.hand.pose = 'fist'; } else sound[gain ? 'lose' : 'push']();
      await wait(700);
      home();
      if (!guest()) { $('jAfter').hidden = false; $('jNext').focus({ preventScroll: true }); }
      game.setBusy(false);
    }
    function showEnd() {
      const { nets, bank, natural } = table.result;
      const alone = table.bank.length < 2; // jetzt merken: Der Text wird beim Stilwechsel neu geschrieben, auch wenn der Tisch schon zu ist
      const broke = SEATS.filter((s) => !table.golds[s]);
      live('jMessage', () => {
        const { money } = game.style().text;
        const what = natural ? 'Die Bank hat Blackjack.' : alone ? 'Die Bank braucht nicht mehr zu ziehen.' : bank > 21 ? `Die Bank hat sich mit ${bank} überkauft.` : `Die Bank hat ${bank}.`;
        const you = nets[0] > 0 ? `Du gewinnst ${nets[0]} ${money}.` : nets[0] < 0 ? `Du verlierst ${-nets[0]} ${money}.` : 'Dein Einsatz kommt zurück.';
        const out = broke.length ? ` ${upper(broke.map(name).join(' und '))} ${broke.length > 1 ? 'sind' : broke[0] ? 'ist' : 'bist'} pleite, neu geht es mit ${START_GOLD} weiter.` : '';
        return `${what} ${you}${out}${guest() ? ` ${net.hostName} startet die nächste Runde.` : ''}`;
      });
      $('jMessage').hidden = false;
    }

    // --- Was die anderen sehen: alles außer dem Stapel, und beim Setzen nicht die Einsätze der anderen ---
    function sightFor(me) {
      const at = turner(me);
      const { golds, rounds, phase, bets, insured, hands, bank, turn, active, result } = table;
      return {
        rounds, phase, active, turn: at.seat(turn), golds: at.by(golds), bets: at.by(bets.map((n, s) => (phase === 'bet' && s !== me ? 0 : n))), bank: packCards(bank), insured: at.by(insured),
        hands: at.by(hands.map((l) => l.map((h) => ({ ...h, cards: packCards(h.cards) })))), result: result && { ...result, nets: at.by(result.nets) },
      };
    }
    function tell(what, seat = -1, more = {}) {
      net.tell((me) => ({ view: sightFor(me), snap: what === 'back', ev: { what, seat: turner(me).seat(seat), ...more } }));
    }
    // Übernimmt die Sicht. Karten, die schon liegen, behalten ihr Objekt.
    function adopt({ hands, bank, ...view }, anew) {
      const old = anew ? null : table;
      const pools = old ? old.hands.map((l) => l.flatMap((h) => h.cards)) : [];
      const face = (keys, pool = []) => readCards(keys).map((c) => {
        const i = pool.findIndex((x) => x.suit === c.suit && x.rank === c.rank);
        return i < 0 ? c : pool.splice(i, 1)[0];
      });
      table = Object.assign(new Jack(), view, { bank: face(bank, old ? [...old.bank] : []), hands: hands.map((l, s) => l.map((h) => ({ ...h, cards: face(h.cards, pools[s]) }))) });
    }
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
        adopt(view, start || snap || fresh);
        if (start) await showStart();
        else if (snap || fresh) { $('jMessage').hidden = true; layAll(); refresh(true); if (table.phase === 'done') { showEnd(); show(); } } else if (ev.what === 'deal') await showDeal();
        else if (ev.what === 'act') await showMove(ev.seat, ev.move);
        else if (ev.what === 'bank') await showBank();
        if (table.phase === 'done' && !snap && !fresh) await finish();
        fresh = false;
        if (open(0) || (table.phase === 'play' && table.turn === 0)) yourTurn();
        else { show(); if (table.phase === 'done') game.setBusy(false); }
      }
    }

    // --- Bedienung ---
    function bet(what) {
      if (!mine || table.phase !== 'bet') return;
      const amount = what === 'all' ? table.golds[0] : Number(what);
      if (!whole(amount, 1, table.golds[0])) return;
      lastBet = amount;
      if (guest()) {
        mine = false;
        table.bet(0, amount);
        sound.coin();
        net.act({ bet: amount });
        show();
      } else if (answer) answer({ bet: amount });
    }
    function insure(yes) {
      if (!mine || table.phase !== 'insure') return;
      if (guest()) {
        mine = false;
        table.insure(0, yes);
        if (yes) sound.coin();
        net.act({ insure: yes });
        show();
      } else if (answer) answer({ insure: yes });
    }
    $('jYes').onclick = () => insure(true);
    $('jNo').onclick = () => insure(false);
    async function act(move) {
      if (!mine || table.phase !== 'play' || !table.options[move]) return;
      mine = false;
      game.setBusy(true);
      show();
      if (guest()) { net.act({ move }); return; }
      await perform(0, move);
      await proceed();
    }
    for (const b of $('jBets').children) b.onclick = () => bet(b.dataset.bet);
    $('jHit').onclick = () => act('hit');
    $('jStand').onclick = () => act('stand');
    $('jDouble').onclick = () => act('double');
    $('jSplit').onclick = () => act('split');
    $('jNext').onclick = () => { if (!$('jAfter').hidden) { $('jAfter').hidden = true; startRound(); } };

    const seatGuests = () => { scene.guests = RIVALS.map((s) => ({ index: game.who(s).figure, x: seatX(s) })); };
    function start(link) {
      net = link;
      const { state } = net;
      const fine = state && Array.isArray(state.golds) && state.golds.length === 5 && state.golds.every((n) => whole(n));
      table = new Jack(fine ? state.golds : undefined, fine ? state.rounds : 0);
      mine = false;
      waitingFor = [];
      sprites = new Map();
      Object.assign(scene, { cards: [], coins: [], deckCount: 0 });
      Object.assign(scene.hand, park(), { pose: 'rest', card: null });
      $('jMessage').hidden = $('jAfter').hidden = true;
      seatGuests();
      show();
      if (guest()) { follow(); return; }
      net.snapshot = (me) => ({ view: sightFor(me) });
      const old = state && state.round && Jack.revive(state.round);
      if (!old) { startRound(); return; }
      table = old;
      game.setBusy(true);
      layAll();
      refresh(true);
      tell('back');
      if (table.phase === 'bet') takeBets(); else if (table.phase === 'insure') takeInsurance(); else proceed();
    }
    function close() {
      if (!table) return false;
      table = null;
      net = null;
      mine = false;
      askAll = null;
      if (answer) answer(null);
      sprites = new Map();
      Object.assign(scene, { cards: [], guests: null, deckCount: 52 });
      return true;
    }
    function refresh(moved) {
      if (!table) return;
      if (askAll) askAll();
      if (moved) {
        seatGuests();
        for (const [c, to] of spots()) { const p = sprites.get(c); if (p) Object.assign(p, to); }
        Object.assign(scene.hand, park());
      }
      show();
    }
    return { open: start, close, refresh, get active() { return !!table; } };
  }

  Object.assign(BJ, { jackTable });
}
