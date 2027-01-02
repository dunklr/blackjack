// Schocken: Ablauf, Bewegung und Bedienung. Gezählt wird, wie viele Partien in Folge du nicht verlierst.
// Am gemeinsamen Tisch rechnet nur der Spielleiter, ein Gast bekommt nach jedem Zug seine Sicht (sightFor) und spielt sie nach.
globalThis.BJ = globalThis.BJ || {};
{
  const { Schock, SCHOCK_LIDS, SCHOCK_TEMPERS, rateDice, playSchock, callsDark, SMALL_DIE, BIG_DIE, CARD_H, RIVAL_SEATS: RIVALS, rivalSeats, seatMark, sound, upper, whole, turner, T } = BJ;
  const KEY = 'siebzehn-und-vier-schocken';
  const SEATS = [0, ...RIVALS];
  const $ = (id) => document.getElementById(id);
  const throws = (n) => (n === 1 ? '1 Wurf' : `${n} Würfe`);
  const lidsText = (n) => (n === 1 ? T('einen Deckel') : T`${n} Deckel`);

  // game liefert Bühne, Bewegung und Anzeigen aus main.js.
  function schockTable(game) {
    const { scene, tween, wait, hush, live, sheet, purse, place, load, keep: write } = game;
    let table = null; // laufende Partie, null außerhalb
    let paused = null; // Partie mit offener Runde, während du im Menü bist
    let mine = false; // Du bist am Zug
    let thrower = null; // Wer gerade würfelt. Nach seinem letzten Wurf steht in der Partie schon der Nächste
    let places = []; // je Platz: Becher, drei Würfel und ob der Becher darübersteht
    let notes = {};
    let held = []; // welche deiner Würfel liegen bleiben
    let turned = -1; // diese Sechs wird zur Eins
    let shownLids = null; // Die Deckel zählen erst, wenn sie angekommen sind
    let shownLost = null; // Verlorene Hälften erscheinen erst, wenn der letzte Becher aufgedeckt ist
    let next = null; // Was der Knopf nach der Runde tut

    let net = null; // gemeinsamer Tisch, sonst null. Serie und Rekord bleiben dort unberührt.
    let rounds = 0; // Runden am gemeinsamen Tisch
    const guest = () => !!net && !net.isHost;

    // --- Spielstand ---
    const fresh = () => ({ lids: null, pile: SCHOCK_LIDS, lost: [], begin: null, rounds: 0, round: null });
    let save = { ...fresh(), streak: 0, best: 0 };
    const stored = load(KEY);
    save = { ...save, ...stored };
    const valid = whole(save.rounds) && whole(save.pile, 0, SCHOCK_LIDS) && (save.begin === null || whole(save.begin, 0, 4))
      && Array.isArray(save.lost) && save.lost.length <= 2 && new Set(save.lost).size === save.lost.length && save.lost.every((s) => whole(s, 0, 4))
      && (save.lost.length < 2 || save.lost.includes(0))
      && (save.lids === null ? save.pile === SCHOCK_LIDS : Array.isArray(save.lids) && save.lids.length === 5 && save.lids.every((n) => whole(n, 0, SCHOCK_LIDS - 1)) && save.lids.reduce((a, b) => a + b, save.pile) === SCHOCK_LIDS)
      // Im Finale haben nur die zwei Verlierer Deckel. Ist der Stapel leer, haben beide welche.
      && (save.lost.length < 2 || !save.lids || save.lids.every((n, s) => (save.lost.includes(s) ? n || save.pile : !n)));
    let damaged = !stored || !valid; // beim Öffnen einmal sagen, dass die Partie neu beginnt
    if (!valid) Object.assign(save, fresh());
    if (!whole(save.streak)) save.streak = 0;
    if (!whole(save.best) || save.best < save.streak) save.best = save.streak;
    const store = () => write(KEY, save);
    const standing = () => ({ lids: [...table.lids], pile: table.pile, lost: [...table.lost], begin: table.begin, rounds, round: null });
    const keep = () => {
      if (net) { net.keep(standing()); return; }
      Object.assign(save, { lids: [...table.lids], pile: table.pile, lost: [...table.lost], begin: table.begin, round: null });
      store();
    };
    // Die laufende Runde steht nach jedem Zug im Spielstand, noch bevor sich etwas bewegt.
    const keepRound = () => {
      if (net) { net.keep({ ...standing(), round: table.pack() }); return; }
      save.round = table.pack();
      store();
    };

    // --- Plätze auf dem Tisch ---
    const { round, min, max } = Math;
    const { seatX, here, guests, showPlate, showNote, talk } = rivalSeats(game, { box: 'sSeats', plateId: 'sSeat', noteId: 'sNote' });
    // Deine Reihe. Im Querformat rückt sie hoch, damit die Knöpfe die Würfel nicht verdecken.
    const rowY = () => { const { L } = scene; return L.wide ? min(L.playerY, L.H - L.foot - 38) : L.playerY; };
    // Der Becher steht über den Würfeln oder, bei dir nach dem Wurf, daneben.
    function cupSpot(seat) {
      const { L } = scene;
      if (seat) return { x: seatX(seat) - (places[seat].laid ? 7 : 0), y: L.dealerY - 1 };
      return places[0].over ? { x: L.handX, y: rowY() - 14 } : { x: L.handX - 61, y: rowY() - 14 };
    }
    function dieSpot(seat, i) {
      const { L } = scene;
      if (!seat && places[0].over) return { x: L.handX - 23 - (places[0].waiting.length - max(0, places[0].waiting.indexOf(i))) * (BIG_DIE + 2), y: rowY() + 5 };
      if (!seat) return { x: L.handX - round(BIG_DIE * 1.5) - 3 + i * (BIG_DIE + 3), y: rowY() + 5 - (held[i] || i === turned ? 9 : 0) };
      const p = places[seat];
      if (p.over && i < p.laid) return { x: seatX(seat) + 8, y: L.dealerY + 3 + i * (SMALL_DIE + 3) };
      return { x: seatX(seat) - round(SMALL_DIE * 1.5) - 1 + i * (SMALL_DIE + 1), y: L.dealerY + (L.boardY - L.dealerY > 40 ? 12 : 4) };
    }
    // Der Stapel liegt in der Mitte, in zwei Türmen.
    const pileX = () => scene.L.cx + (scene.L.wide ? 96 : 0);
    const lidSpot = (i) => ({ x: pileX() - 19 + (i % 2) * 19, y: scene.L.boardY + 18 - (i >> 1) * 3 });
    const chest = (seat) => (seat === 0 ? purse() : { x: seatX(seat) - 8, y: scene.L.horizon - 14 });
    const park = () => ({ x: scene.L.handX + (scene.L.wide ? 72 : 56), y: rowY() + 24 });

    function setPlaces(shown = true) {
      places = SEATS.map((seat) => ({
        over: true, laid: 0, waiting: [], // Plätze deiner Würfel, die neben dem Becher liegen
        cup: { x: 0, y: 0, big: !seat, show: shown && table.field.includes(seat) },
        dice: [0, 1, 2].map(() => ({ x: 0, y: 0, v: 1, big: !seat, show: false })),
      }));
      arrange();
      hand();
    }
    function hand() { // gibt die Bilder an die Bühne
      scene.cups = places.map((p) => p.cup);
      scene.dice = places.flatMap((p) => p.dice);
      scene.lids = Array.from({ length: shownPile() }, (_, i) => lidSpot(i));
    }
    function arrange() {
      places.forEach((p, seat) => {
        Object.assign(p.cup, cupSpot(seat));
        p.dice.forEach((d, i) => Object.assign(d, dieSpot(seat, i)));
      });
    }

    // --- Anzeige ---
    for (let i = 0; i < 3; i++) {
      const b = Object.assign(document.createElement('button'), { className: 'die', id: `sDie${i}` });
      b.append(document.createElement('span'));
      b.onclick = () => {
        if (!mine || !table.options.roll || i === turned) return;
        held[i] = !held[i];
        sound.tap();
        Object.assign(places[0].dice[i], dieSpot(0, i));
        show();
      };
      $('sDice').append(b);
    }
    const lidsOf = (seat) => (shownLids || table.lids)[seat];
    const shownPile = () => (shownLids ? shownLids.pile : table.pile);
    function marks(seat) {
      return (shownLost || table.lost).includes(seat) ? [seatMark('half', '1/2', 'Hat eine Hälfte verloren')] : [];
    }
    const icon = () => Object.assign(document.createElement('i'), { className: 'lid' });
    function show() {
      const { L } = scene;
      const { phase, field } = table;
      const half = table.result && table.result.loser !== null && phase === 'done' ? table.result.half : table.lost.length + 1;
      $('sLids').textContent = lidsOf(0);
      $('sMarks').replaceChildren(...marks(0));
      $('sHalf').textContent = T(['1. Hälfte', '2. Hälfte', 'Finale'][half - 1]);
      $('sBest').textContent = net ? T`Runde ${rounds + (phase === 'done' ? 0 : 1)}` : T`Rekord ${save.best}`;
      $('sStreak').textContent = net ? T`Tisch ${net.code}` : T`Serie ${save.streak}`;
      const pile = shownPile();
      const dark = table.dark && phase !== 'idle' && phase !== 'call';
      const active = thrower ?? table.turn; // -1, wenn alle fertig sind
      const setLimit = (phase === 'roll' || thrower !== null) && !dark && active !== table.begin;
      const count = mine && phase === 'roll' && table.players[0].used;
      $('sPile').textContent = dark ? T('Dunkel im Ersten, doppelt') : count && count === table.limit - 1 ? T`Der ${table.limit}. Wurf bleibt verdeckt` : count ? T`Wurf ${count} von höchstens ${table.limit}` : setLimit ? (table.limit === 1 ? T('Nur 1 Wurf, verdeckt') : T`Höchstens ${table.limit} Würfe`) : pile ? T`Stapel ${pile}` : T('Stapel leer');
      place($('sPile'), pileX(), L.boardY + 33);
      for (const seat of RIVALS) {
        showPlate(seat, {
          hidden: !scene.guests.some((g) => g.seat === seat),
          parts: [icon(), String(lidsOf(seat)), ...marks(seat)],
          active: active === seat,
          folded: phase !== 'done' && !field.includes(seat),
        });
        showNote(seat, notes[seat], min(L.boardY - 12, L.dealerY + CARD_H - 9));
      }
      const seen = places.length > 0 && !places[0].over;
      const covered = !seen && phase !== 'call' && phase !== 'idle' && table.players[0].used > 0 && table.blind(0);
      $('sHand').hidden = !seen && !covered;
      // Die gedrehte Sechs gilt erst mit dem nächsten Wurf, bis dahin gibt es noch keinen neuen Wurfnamen.
      $('sHand').textContent = covered ? T('Verdeckt') : seen && turned >= 0 ? T('6 wird zur 1 erst mit dem nächsten Wurf') : seen ? T(rateDice(places[0].dice.map((d) => d.v), table.whole(0)).name) : '';
      // Der längere Hinweis steht im Querformat zweizeilig über der Zeile mit der Wurfzahl.
      const soon = L.wide && seen && turned >= 0;
      $('sHand').classList.toggle('soon', soon);
      place($('sHand'), L.handX, soon ? L.boardY + 31 : rowY() - (L.u < 1.6 ? 24 : L.wide ? 13 : 16));
      showControls();
    }
    function showControls() {
      $('sTurn').hidden = !mine;
      for (const b of $('sDice').children) b.hidden = true;
      if (!mine) return;
      const { phase, players: [me] } = table;
      const o = table.options;
      const calling = phase === 'call';
      const first = calling || !me.used;
      const fresh = 3 - heldCount();
      $('sDark').hidden = !calling;
      $('sSix').hidden = first || !o.sixes.length;
      $('sSix').setAttribute('aria-pressed', turned >= 0);
      $('sSix').textContent = turned >= 0 ? T('Doch 6') : T('6 zur 1');
      $('sStay').hidden = first;
      $('sRoll').textContent = first ? T('Würfeln') : fresh === 3 ? T('Alle neu') : fresh ? T`${fresh} neu würfeln` : T('Alle liegen');
      $('sRoll').disabled = !first && !fresh;
      const { L } = scene;
      if (!first) me.dice.forEach((v, i) => {
        const stays = !!held[i] || i === turned;
        const b = $(`sDie${i}`);
        b.hidden = false;
        b.setAttribute('aria-label', T`${i === turned ? 1 : v} liegen lassen`);
        b.setAttribute('aria-pressed', stays);
        b.firstChild.hidden = L.u < 1.6; // sonst verdeckt das Schild die Augen
        b.firstChild.textContent = stays ? T('bleibt') : T('neu');
        const s = dieSpot(0, i);
        place(b, s.x - 1, s.y - 1);
        b.style.width = `${(BIG_DIE + 2) * L.u}px`;
        b.style.height = `${(BIG_DIE + 7) * L.u}px`;
      });
    }
    const heldCount = () => held.filter(Boolean).length + (turned >= 0 ? 1 : 0);

    // --- Bewegung ---
    const home = (ms = 220) => { scene.hand.pose = 'rest'; return tween(scene.hand, park(), ms); };
    // Becher über die Würfel, schütteln, aufsetzen
    async function shake(seat) {
      const p = places[seat];
      const { cup } = p;
      const { hand: h } = scene;
      p.over = true;
      if (!seat) {
        h.pose = 'pinch';
        await tween(h, { x: cup.x + 17, y: cup.y + 24 }, 150);
      }
      const base = cupSpot(seat);
      const by = (dx, dy, ms) => Promise.all([
        tween(cup, { x: base.x + dx, y: base.y + dy }, ms),
        seat ? null : tween(h, { x: base.x + dx + 17, y: base.y + dy + 24 }, ms),
      ]);
      await by(0, 0, 130);
      if (seat) p.dice.forEach((d, i) => { if (i >= p.laid) d.show = false; });
      const lift = seat ? 5 : 10;
      await by(0, -lift, 70);
      sound.shake();
      const wide = seat ? 3 : 6;
      for (let i = 0; i < 6; i++) await by(i & 1 ? wide : -wide, -lift + (i & 1 ? 2 : -2), 48);
      await by(0, 0, 60);
      sound.cup();
      if (!seat) h.pose = 'flat';
    }
    // Deine Würfel: Der Becher geht zur Seite.
    async function peek() {
      const p = places[0];
      const { hand: h } = scene;
      p.over = false;
      table.players[0].dice.forEach((v, i) => Object.assign(p.dice[i], { v, show: true }, dieSpot(0, i)));
      const to = cupSpot(0);
      h.pose = 'pinch';
      await Promise.all([tween(p.cup, to, 190), tween(h, { x: to.x + 17, y: to.y + 24 }, 190)]);
      sound.tap();
      show();
      home();
    }
    async function lift(seat) {
      const p = places[seat];
      if (!p.over && !seat) return;
      if (!seat) { await peek(); return; }
      p.over = false;
      table.players[seat].dice.forEach((v, i) => Object.assign(p.dice[i], { v, show: true }, dieSpot(seat, i)));
      sound.cup();
      await tween(p.cup, { y: p.cup.y - 16 }, 120);
      p.cup.show = false;
    }
    async function moveLids(count, from, to) {
      const flying = from === 'pile' ? scene.lids.splice(scene.lids.length - count) : Array.from({ length: count }, () => ({ ...chest(from) }));
      const still = scene.lids;
      scene.lids = [...still, ...flying];
      sound.coin();
      await Promise.all(flying.map((l, i) => wait(i * 45).then(() => tween(l, chest(to), 330))));
      scene.lids = still;
    }

    // --- Runde ---
    // ev: am gemeinsamen Tisch die Nachricht des Spielleiters. Dann steht table schon.
    async function startRound(ev) {
      game.setBusy(true);
      hush();
      mine = false;
      held = [];
      turned = -1;
      notes = {};
      shownLids = null;
      $('sMessage').hidden = $('sAfter').hidden = true;
      shownLost = null;
      thrower = null;
      if (!net && !table.field.includes(0)) { await playOut(); return; }
      if (!ev) {
        if (net) table.seats = net.seat(table.bound).seats;
        table.start();
        keepRound();
        tell('start');
      }
      seatGuests();
      setPlaces();
      show();
      Object.assign(scene.hand, { pose: 'rest' });
      home();
      await wait(250);
      if (!ev) proceed();
    }

    function yourTurn() {
      const me = table.players[0];
      mine = true;
      // Einsen und zuvor Gehaltenes bleiben von selbst liegen, ein Tipp ändert das.
      held = me.dice.map((v, i) => v === 1 || !!me.held[i]);
      turned = -1;
      arrange();
      show();
      game.setBusy(false);
      $(me.used && rateDice(me.dice, table.whole(0)).value > 800 ? 'sStay' : 'sRoll').focus({ preventScroll: true });
    }
    async function proceed() {
      while (table.phase === 'call' || table.phase === 'roll') {
        if (net && net.over) { game.setBusy(false); return; }
        const seat = table.turn;
        if (seat === 0) { yourTurn(); return; }
        if (net && net.human(seat) && await humanTurn(seat)) continue;
        if (net && net.over) continue;
        await rivalTurn(seat);
      }
      await finish();
    }

    async function rivalTurn(seat) {
      const temper = SCHOCK_TEMPERS[seat - 1];
      show();
      if (table.phase === 'call') {
        await wait(350);
        await perform(seat, callsDark(table.view(seat), temper) ? 'dark' : 'roll');
        return;
      }
      const m = table.players[seat].used ? playSchock(table.view(seat), temper) : { move: 'roll' };
      await perform(seat, m.move, m.hold, m.six);
    }
    // Führt einen Zug aus: 'dark' (Ansage und Wurf), 'roll' oder 'stay'.
    async function perform(seat, move, hold, six) {
      const dark = move === 'dark';
      if (table.phase === 'call') table.call(dark);
      if (move === 'stay') table.stay();
      else table.roll(hold, six);
      keepRound();
      tell(move, seat);
      await showMove(seat, move);
    }
    async function showMove(seat, move) {
      const p = table.players[seat];
      const spot = places[seat];
      if (!seat) {
        held = [];
        turned = -1;
        if (move === 'stay') {
          // Wer stehen lässt, dreht nichts um.
          p.dice.forEach((v, i) => { spot.dice[i].v = v; });
          arrange();
          sound.tap();
          show();
          await wait(150);
          return;
        }
        thrower = 0;
        // Was liegen bleibt, wartet offen neben dem Becher.
        spot.over = true;
        spot.waiting = [0, 1, 2].filter((i) => p.held[i]);
        spot.dice.forEach((d, i) => Object.assign(d, { v: p.dice[i], show: p.held[i] }, dieSpot(0, i)));
        show();
        $('sHand').hidden = true;
        await shake(0);
        if (!table.blind(0)) await peek();
        else { home(); show(); await wait(250); }
        thrower = null;
        return;
      }
      if (move !== 'stay') {
        thrower = seat;
        if (move === 'dark') { talk(seat, 'dark', game.style().schock); notes[seat] = 'Dunkel!'; show(); await wait(900); }
        // Was liegen bleibt, liegt offen neben dem Becher.
        Object.assign(spot, { over: true, laid: p.out.length });
        spot.dice.forEach((d, i) => Object.assign(d, { v: p.out[i] || 1, show: i < p.out.length }, dieSpot(seat, i)));
        Object.assign(spot.cup, cupSpot(seat), { show: true });
        notes[seat] = table.dark ? 'Dunkel' : `${p.used}. Wurf`;
        show();
        await shake(seat);
        // Nur der letzte erlaubte Wurf bleibt unter dem Becher.
        if (table.open(seat)) {
          await lift(seat);
          notes[seat] = rateDice(p.dice, table.whole(seat)).name;
          show();
          await wait(520);
        } else {
          await wait(table.dark ? 60 : 260);
          if (!table.dark) notes[seat] = throws(p.used);
        }
        thrower = null;
      }
      show();
    }

    async function act(move) {
      if (!mine || !table) return;
      const calling = table.phase === 'call';
      const me = table.players[0];
      if (move === 'stay' ? !table.options.stay : !calling && me.used && heldCount() > 2) return;
      mine = false;
      game.setBusy(true);
      const hold = [0, 1, 2].filter((i) => held[i]);
      const six = turned;
      if (guest()) { // Der Spielleiter führt den Zug aus und schickt ihn an alle zurück.
        show();
        net.act({ move, hold, six });
        return;
      }
      await perform(0, move, hold, six);
      await proceed();
    }

    // --- Gemeinsamer Tisch: Spielleiter ---
    // Wartet auf einen Mitspieler. false heißt: Er ist weg, der Computer spielt für ihn.
    async function humanTurn(seat) {
      show();
      for (;;) {
        const act = await net.wait(seat);
        if (!act) return false;
        const { move, hold, six } = act;
        const me = table.players[seat];
        const calling = table.phase === 'call';
        const fine = Array.isArray(hold) && hold.length < 3 && new Set(hold).size === hold.length && hold.every((i) => whole(i, 0, 2)) && whole(six, -1, 2);
        const o = table.options;
        const stays = fine ? hold.length + (six < 0 ? 0 : 1) : 3;
        const ok = move === 'stay' ? o.stay : calling ? move === 'dark' || move === 'roll'
          : move === 'roll' && o.roll && fine && stays < 3 && !hold.includes(six) && (!stays || me.used) && (six < 0 || o.sixes.includes(six));
        if (ok) { await perform(seat, move, calling ? [] : hold, calling ? -1 : six); return true; }
        net.refuse(seat);
      }
    }
    // Was der Mitspieler auf Platz me sehen darf, mit ihm selbst auf Platz 0. Verdeckte Würfel sind 0, auch seine eigenen.
    function sightFor(me) {
      const at = turner(me);
      const { phase, turn, begin, order, dark, limit, pile, lids, lost, players, seats, result: r } = table;
      return {
        phase, dark, limit, pile, rounds, seats: at.list(seats).sort(), turn: at.seat(turn), begin: at.seat(begin), order: at.list(order), lids: at.by(lids), lost: at.list(lost),
        players: at.by(players.map((p, s) => ({ ...p, dice: phase === 'done' || (p.used && table.open(s)) ? p.dice : p.dice.map((d, i) => (p.held[i] ? d : 0)) }))),
        result: phase === 'done' && r ? { ...r, best: at.seat(r.best), worst: at.seat(r.worst), shit: at.seat(r.shit), from: at.seat(r.from), loser: at.seat(r.loser), match: at.seat(r.match), field: at.list(r.field), rated: at.by(r.rated) } : null,
      };
    }
    function tell(what, seat = -1, before = null) {
      if (net) net.tell((me) => {
        const at = turner(me);
        return { view: sightFor(me), snap: what === 'back', ev: { what, seat: at.seat(seat), before: before && { pile: before.pile, lids: at.by(before.lids), lost: at.list(before.lost) } } };
      });
    }

    // --- Gemeinsamer Tisch: Gast ---
    function adopt({ rounds: n, order = [], ...view }) {
      table = Object.assign(new Schock({ begin: 0 }), view, { order });
      rounds = n;
    }
    // Spielt nach, was der Spielleiter schickt, bis der Tisch zu ist.
    async function follow() {
      const here = net;
      for (;;) {
        const msg = await here.next();
        if (!msg || !table || net !== here) { if (net === here) game.setBusy(false); return; }
        game.setBusy(true);
        mine = false;
        const { view, ev, snap } = msg;
        const fresh = snap || !places.length;
        adopt(view);
        if (!fresh && ev.what === 'start') await startRound(true);
        else if (fresh) { rebuild(); if (table.phase === 'done') { showEnd(); offerShared(); } } else {
          $('sMessage').hidden = true;
          if (ev.what === 'show') await finish(ev.before);
          else await showMove(ev.seat, ev.what);
        }
        if (table.phase === 'call' || table.phase === 'roll') { if (table.turn === 0) yourTurn(); else show(); } else game.setBusy(false);
      }
    }

    // before: Deckel vor der Abrechnung. Bei einem Gast hat der Spielleiter schon abgerechnet.
    async function finish(before = null) {
      const { dark, order } = table;
      const old = before || { lids: [...table.lids], pile: table.pile, lost: [...table.lost] };
      shownLids = Object.assign([...old.lids], { pile: old.pile });
      shownLost = [...old.lost];
      show();
      await wait(dark ? 500 : 300);
      if (net && net.over) { game.setBusy(false); return; }
      const r = before ? table.result : table.settle();
      if (net && !before) { rounds++; keep(); tell('show', -1, old); }
      for (const seat of order) {
        // Verdecktes kommt einer nach dem anderen auf den Tisch
        if (!places[seat].over) continue;
        await lift(seat);
        if (seat) notes[seat] = r.rated[seat].name;
        show();
        await wait(table.blind(seat) ? 520 : 260);
      }
      shownLost = null;
      show();
      if (!net) save.rounds++;
      const over = net ? null : conclude(r);
      if (net && r.match !== null && table.seats.includes(0)) game.count('schock', net, { won: r.match !== 0, streak: r.match !== 0 });
      showEnd();
      places.forEach((p, seat) => p.dice.forEach((d) => { d.dim = order.includes(seat) && seat !== r.best && seat !== r.worst && seat !== r.shit; }));
      if (r.worst === 0) { sound.lose(); talk(r.best || RIVALS.find((s) => order.includes(s)), 'win', game.style().schock); if (r.all) game.quake(3, 260); }
      else if (r.best === 0 && order.includes(0)) { sound[r.all ? 'blackjack' : 'win'](); scene.hand.pose = 'fist'; }
      await wait(500);
      if (r.all) {
        // Alle Deckel wandern, vom Stapel und von den anderen.
        const jobs = shownLids.pile ? [['pile', shownLids.pile]] : [];
        order.forEach((s) => { if (s !== r.worst && shownLids[s]) jobs.push([s, shownLids[s]]); });
        for (const [from, n] of jobs) await moveLids(n, from, r.worst);
      } else await moveLids(r.moved, r.from, r.worst);
      shownLids = null;
      show();
      home();
      if (net) offerShared(); else await offer(over);
    }
    // Die Meldung am Ende der Runde
    function showEnd() {
      const r = table.result;
      live('sMessage', () => {
        if (!net) return resultText(r);
        const end = r.match === null ? '' : r.match ? T` Damit hat ${name(r.match)} die Partie verloren.` : T(' Damit hast du die Partie verloren.');
        return `${resultText(r)}${end}`;
      });
      $('sMessage').hidden = false;
    }
    // Am gemeinsamen Tisch spielen alle Hälften bis zum Ende, auch ohne dich. Weiter geht es, sobald der Erste tippt, egal wer.
    function offerShared() {
      game.setBusy(false);
      const { loser, match } = table.result;
      const final = match === null && table.lost.length === 2;
      live('sNext', match !== null ? 'Neue Partie' : loser === null ? 'Nächste Runde' : final ? 'Ins Finale' : 'Zweite Hälfte');
      if (guest()) next = () => net.act('next'); else next = () => {
        if (match !== null) table = new Schock({ begin: match });
        else if (loser !== null) table.nextHalf();
        startRound();
      };
      $('sAfter').hidden = false;
      $('sNext').focus({ preventScroll: true });
      if (!guest()) net.anyone(onward);
    }

    const name = (seat) => (seat ? game.called(seat) : T('du'));
    function resultText(r) {
      const before = r.shit === null ? '' : T` wie vorher ${name(r.shit)}`; // „Mit ist Shit“ hat die Runde entschieden
      const verb = (seat, you, other) => `${upper(name(seat))} ${T(seat ? other : you)}`;
      const gets = T(r.worst ? 'bekommt' : 'bekommst');
      if (r.all) return `${T`Schock aus! ${verb(r.best, 'deckst', 'deckt')} drei Einsen auf, ${name(r.worst)} ${gets} alle Deckel.`}${before && T` Mit ist Shit: gleicher Wurf${before}.`} ${halfText(r.loser, r.half)}`;
      const source = r.from === 'pile' ? T('vom Stapel') : r.from ? T`von ${name(r.from)}`.replace('von der ', 'vom ') : T('von dir');
      const what = (seat) => T(r.rated[seat].name).replaceAll('-', '-\u2060'); // Würfe nicht am Bindestrich umbrechen
      const line = `${before ? T('Mit ist Shit!') : T`${verb(r.best, 'gewinnst', 'gewinnt')} mit ${what(r.best)}.`} ${T`${verb(r.worst, 'hast', 'hat')} ${what(r.worst)}${before} und ${gets} ${lidsText(r.moved)} ${source}.`}`;
      return r.loser === null ? line : `${line} ${halfText(r.loser, r.half)}`;
    }
    const halfText = (loser, half) => `${upper(name(loser))} ${T(loser ? 'verliert' : 'verlierst')} ${T(half === 3 ? 'das Finale' : `die ${half}. Hälfte`)}.`;

    // Hält den Stand fest und sagt, ob Hälfte oder Partie vorbei sind.
    function conclude(r) {
      const { loser, match } = r;
      if (loser === null) { keep(); return null; }
      const lost = [...table.lost];
      // Stehst du nicht im Finale, ist die Partie für dich gewonnen.
      if (match === null && (lost.length < 2 || lost.includes(0))) {
        Object.assign(save, { lids: null, pile: SCHOCK_LIDS, lost, begin: table.begin, round: null });
        store();
        return { match: false };
      }
      const bad = match === 0;
      game.count('schock', null, { won: !bad });
      const { streak, best } = save;
      const now = bad ? 0 : streak + 1;
      Object.assign(save, fresh(), { streak: now, best: max(best, now) });
      store();
      return { match: true, bad, streak, now, record: now > best, final: lost.length === 3, lost };
    }
    async function offer(over) {
      if (over && over.match) {
        await wait(1300);
        ended(over);
        game.setBusy(false);
        return;
      }
      const inIt = table.field.includes(0);
      if (over) {
        const fin = table.lost.length === 2;
        live('sNext', fin ? 'Ins Finale' : 'Zweite Hälfte');
        next = () => { table.nextHalf(); startRound(); };
      } else {
        live('sNext', inIt ? 'Nächste Runde' : 'Weiter ohne dich');
        next = () => startRound();
        if (!inIt) live('sMessage', ((old) => () => old() + T(' Du hast keine Deckel und bist raus aus dieser Hälfte.'))(messageNow()));
      }
      $('sAfter').hidden = false;
      $('sNext').focus({ preventScroll: true });
      game.setBusy(false);
    }
    const messageNow = () => { const { result } = table; return () => resultText(result); };

    // Bist du raus, spielen die anderen die Hälfte im Zeitraffer zu Ende.
    async function playOut() {
      let rounds = 0;
      let r;
      do {
        table.start();
        rounds++;
        table.call(callsDark(table.view(table.turn), SCHOCK_TEMPERS[table.turn - 1]));
        while (table.phase === 'roll') {
          const seat = table.turn;
          const m = table.players[seat].used ? playSchock(table.view(seat), SCHOCK_TEMPERS[seat - 1]) : { move: 'roll' };
          if (m.move === 'stay') table.stay();
          else table.roll(m.hold, m.six);
        }
        r = table.settle();
      } while (r.loser === null);
      table.dark = false;
      save.rounds += rounds;
      const over = conclude(r);
      seatGuests();
      setPlaces(false);
      live('sMessage', () => T`Nach ${rounds === 1 ? T('einer weiteren Runde') : T`${rounds} weiteren Runden`} hat ${name(r.loser)} alle 13 Deckel. ${halfText(r.loser, r.half)}`);
      $('sMessage').hidden = false;
      show();
      home();
      await offer(over);
    }

    function ended({ bad, streak, now, record, final, lost }) {
      hush();
      sound[bad ? 'lose' : 'victory']();
      const again = () => { table = new Schock(save); startRound(); };
      sheet({
        title: bad ? 'Verloren!' : 'Nicht verloren!',
        text: () => {
          const games = (n) => (n === 1 ? T('einer Partie') : T`${n} Partien`);
          if (bad) return T(final ? 'Du hast das Finale verloren und zahlst die Runde.' : 'Du hast beide Hälften verloren und zahlst die Runde.') + (streak ? T` Deine Serie endet nach ${games(streak)}.` : '');
          const why = final ? T`${upper(name(lost[2]))} verliert das Finale.` : lost[0] === lost[1] ? T`${upper(name(lost[0]))} hat beide Hälften verloren.` : T`${upper(name(lost[0]))} und ${name(lost[1])} machen das Finale unter sich aus.`;
          return `${why} ${T('Du bist fein raus.')} ${now === 1 ? T('Deine erste Partie ohne Niederlage.') : T`Das sind ${now} Partien in Folge ohne Niederlage.`}${record && now > 1 ? T(' Neuer Rekord!') : ''}`;
        },
        primary: 'Neue Partie', onPrimary: again, secondary: 'Hauptmenü', onSecondary: game.leave,
      });
    }

    function seatGuests() {
      const seats = table.final && table.phase !== 'done' ? table.lost.filter(Boolean) : table.phase === 'done' && table.result.half === 3 ? table.order.filter(Boolean) : here();
      scene.guests = guests(seats);
    }

    // Setzt sich an den gemeinsamen Tisch.
    function openShared() {
      paused = null; // Würfel, Becher und Ansagen gehören jetzt dem gemeinsamen Tisch. Die eigene Runde kommt danach aus dem Spielstand.
      const { state } = net;
      const part = state && state.lids && state.lost.length < 3 && !(state.lost.length === 2 && state.lost[0] === state.lost[1]) ? state : null;
      rounds = (state && state.rounds) || 0;
      table = new Schock({ ...part, begin: part?.begin ?? undefined, seats: net.seats });
      // Eine volle Hälfte: Alle Deckel liegen bei einem, es geht mit der nächsten weiter.
      if (part && !part.round && table.lids.some((n) => n === SCHOCK_LIDS)) table.nextHalf();
      Object.assign(scene, { cards: [], coins: [], deckCount: 0 });
      Object.assign(scene.hand, park(), { pose: 'rest', card: null });
      mine = false;
      notes = {};
      shownLids = shownLost = thrower = null;
      places = [];
      $('sMessage').hidden = $('sAfter').hidden = true;
      seatGuests();
      setPlaces();
      show();
      if (guest()) { places = []; follow(); return; }
      net.snapshot = (me) => ({ view: sightFor(me) });
      if (part && part.round && table.revive(part.round, true)) { tell('back'); carryOn(); } else startRound();
    }

    function open(link = null) {
      net = link;
      if (net) { openShared(); return; }
      if (paused) {
        table = paused;
        paused = null;
        mine = true;
        $('sMessage').hidden = $('sAfter').hidden = true;
        Object.assign(scene, { cards: [], coins: [], deckCount: 0 });
        Object.assign(scene.hand, { pose: 'rest', card: null });
        hand();
        refresh(true);
        game.setBusy(false);
        return;
      }
      table = new Schock(save);
      Object.assign(scene, { cards: [], coins: [], deckCount: 0 });
      Object.assign(scene.hand, park(), { pose: 'rest', card: null });
      const again = save.round && table.revive(save.round);
      if (damaged || (save.round && !again)) recover();
      else if (again) carryOn();
      else startRound();
    }
    // Der Spielstand passte nicht zusammen: Es geht mit dem weiter, was noch stimmt. Serie und Rekord bleiben, wie sie sind.
    function recover() {
      const all = damaged;
      damaged = false;
      save.round = null;
      $('sMessage').hidden = $('sAfter').hidden = true;
      seatGuests();
      setPlaces();
      show();
      sheet({
        title: 'Spielstand beschädigt',
        text: () => all ? T('Die angefangene Partie ließ sich aus dem Spielstand nicht wiederherstellen und beginnt neu.') + (save.best ? T` Deine Serie (${save.streak}) und dein Rekord (${save.best}) bleiben.` : '')
          : T('Die angefangene Runde ließ sich nicht wiederherstellen und beginnt neu. Deckel, Serie und Rekord bleiben.'),
        primary: 'Weiter', onPrimary: () => startRound(), secondary: 'Hauptmenü', onSecondary: game.leave,
      });
    }
    // Baut die Runde wieder auf, die beim Schließen des Spiels offen war, und spielt weiter.
    async function carryOn() {
      rebuild();
      await wait(250);
      proceed();
    }
    function rebuild() {
      game.setBusy(true);
      mine = false;
      held = [];
      turned = -1;
      notes = {};
      shownLids = shownLost = thrower = null;
      $('sMessage').hidden = $('sAfter').hidden = true;
      seatGuests();
      setPlaces();
      const done = table.phase === 'done';
      for (const seat of table.order) {
        const p = table.players[seat];
        if (!p.used) continue;
        const spot = places[seat];
        const seen = done || (seat ? table.open(seat) : !table.blind(0));
        spot.over = !seen;
        if (seat) {
          spot.laid = p.out.length;
          spot.cup.show = !seen;
          notes[seat] = seen ? rateDice(p.dice, table.whole(seat)).name : table.dark ? 'Dunkel' : throws(p.used);
          spot.dice.forEach((d, i) => Object.assign(d, seen ? { v: p.dice[i], show: true } : { v: p.out[i] || 1, show: i < p.out.length }));
        } else {
          spot.waiting = [0, 1, 2].filter((i) => p.held[i]);
          spot.dice.forEach((d, i) => Object.assign(d, { v: p.dice[i], show: seen || p.held[i] }));
        }
      }
      arrange();
      show();
    }

    // Gibt zurück, ob der Tisch offen war.
    function close() {
      if (!table) return false;
      if (mine && !net) paused = table;
      mine = false;
      if (net) places = [];
      net = null;
      table = null;
      Object.assign(scene, { cups: [], dice: [], lids: [], guests: null, deckCount: 52 });
      return true;
    }

    $('sRoll').onclick = () => act('roll');
    $('sStay').onclick = () => act('stay');
    $('sDark').onclick = () => act('dark');
    $('sSix').onclick = () => {
      if (!mine || !table.options.sixes.length) return;
      // Lieber eine Sechs, die nicht schon liegen bleiben soll
      const { sixes } = table.options;
      turned = turned >= 0 ? -1 : sixes.find((i) => !held[i]) ?? sixes[0];
      if (turned >= 0) held[turned] = false;
      table.players[0].dice.forEach((v, i) => { places[0].dice[i].v = i === turned ? 1 : v; });
      arrange();
      sound.tap();
      show();
    };
    const onward = () => { if (!$('sAfter').hidden) { $('sAfter').hidden = true; next(); } };
    $('sNext').onclick = onward;

    // Nach Stilwechsel oder neuer Fenstergröße
    function refresh(moved) {
      if (!table) return;
      if (moved) {
        seatGuests();
        if (places.length) { arrange(); hand(); }
        Object.assign(scene.hand, park());
      }
      show();
    }

    return {
      open,
      close,
      get running() { return !!paused || !!save.round || save.rounds > 0; },
      // Neue Partie. Eine abgebrochene beendet die Serie, sonst könnte man jeder Niederlage ausweichen.
      reset() {
        paused = null;
        Object.assign(save, fresh(), { streak: 0 });
        store();
      },
      get best() { return save.best; },
      get active() { return !!table; },
      refresh,
    };
  }

  Object.assign(BJ, { schockTable });
}
