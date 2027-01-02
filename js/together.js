// Mit Freunden: Tisch öffnen, beitreten, wer sitzt wo. Die Verbindung selbst steckt in net.js, das Spiel in den Tischen.
globalThis.BJ = globalThis.BJ || {};
{
  const { Room, Link, Keeper, cleanCode, cleanName, CODE_LENGTH, T } = BJ;
  const KEYS = { host: 'siebzehn-und-vier-tisch', guest: 'siebzehn-und-vier-gast' }; // zwei Spielstände, damit beides im selben Browser geht
  const NAME_KEY = 'siebzehn-und-vier-name';
  const KEPT = 12 * 3600 * 1000; // So lange lässt sich ein Tisch fortsetzen.
  const HASH = '#tisch=';
  const FRIENDS = '#freunde'; // aus der Mitteilung über eine Freundschaftsanfrage
  const COME = '#komm='; // aus einer Einladung per Mitteilung: setzt sich gleich dazu
  const WHY = {
    voll: 'An diesem Tisch sind alle fünf Plätze besetzt.',
    fassung: 'Eure Spiele sind nicht auf demselben Stand. Ladet beide die Seite neu.',
    zu: 'Der Tisch wurde geschlossen.',
    fehler: 'Die Verbindung lässt sich hier nicht verschlüsseln. Öffne das Spiel über die Internetadresse oder nimm einen neueren Browser.',
  };
  const NEXT = ['aNext', 'jNext', 'kNext', 'lNext', 'mNext', 'pNext', 'sNext']; // startet je Spiel die nächste Runde
  const $ = (id) => document.getElementById(id);

  // games: je Spiel { label, open(room) }. changed: Mitspieler haben gewechselt. closed(text): Tisch zu, ohne dass du gegangen bist.
  // choice: baut das Auswahlmenü am Knopf, siehe main.js.
  // swap(open): das laufende Spiel verlassen und dann open aufrufen.
  // figureName(platz): Wie heißt der Computer dort?
  // sheet: Tafel über dem Startbild.
  function together({ figureName, load, keep, signal, choice, games, changed, closed, swap, sheet, language }) {
    let room = null;
    let playing = false;
    let link = null; // das laufende Spiel am Tisch
    let swapping = false;
    let next = null; // mitten im Spiel ausgewählt, gewechselt wird erst mit „starten“
    let since = 0; // seit wann ein Gast sucht
    let lock = null;
    const box = $('friends');
    const tabs = [...$('fTabs').children];
    let tab = 'fPlay'; // oder 'pals', 'mail'
    let sat = ''; // an diesem Tisch sitzt du, der Server weiß es schon
    const stored = (role) => { const s = load(KEYS[role]); return s && s.code && s.pair && games[s.game || 'arsch'] && Date.now() - s.at < KEPT ? s : null; };

    function note(text = '') { $('fNote').textContent = text; $('fNote').hidden = !text; }
    // Dein Name aus dem Feld, leer und mit Hinweis, wenn er fehlt
    function called() {
      const name = cleanName($('fName').value);
      if (name) keep(NAME_KEY, { name }); else { note(T('Wie heißt du?')); $('fName').focus(); }
      return name;
    }
    function enter(options) {
      const name = options.name || called();
      if (!name) return;
      note();
      if (document.activeElement) document.activeElement.blur(); // Tastatur zu
      const key = KEYS[options.host ? 'host' : 'guest'];
      since = Date.now();
      playing = false;
      let mine = null;
      room = new Room({ game: 'arsch', ...options, name, keep: (data) => keep(key, data || {}), onchange: update, keeper: BJ.reachable() ? new Keeper({ took: succeed, lost: stepDown, free: again }) : null, pal: (ids) => (pals.id ? { pal: pals.id, asks: ids.filter((id) => id && pals.has(id)), called: pals.calling(mine?.code, ids) } : {}) });
      mine = room;
      // Ein Gast soll nicht ewig vor „Suche“ sitzen.
      const watch = setInterval(() => { if (mine !== room || mine.over) clearInterval(watch); else if (box.open) show(); else showLink(); }, 1000);
      awake();
      show();
    }
    // --- Übergabe ---
    // Derselbe Tisch in der anderen Rolle: Das laufende Spiel schließt und öffnet sich mit dem neuen Stand wieder.
    function replace(was, options, text) {
      if (was !== room) return;
      const on = playing || swapping;
      keep(KEYS[was.isHost ? 'host' : 'guest'], {});
      if (on) { if (box.open) box.close(); if (link) link.close(); }
      enter({ name: was.name, ...options });
      const mine = room;
      was.end('pause');
      mine.ready.then(() => mine.save(), () => {});
      tell(text);
      if (!on) return;
      next = null;
      swapping = true;
      swap(() => {
        swapping = false;
        if (room !== mine) return;
        if (mine.isHost || (mine.me > 0 && mine.started)) play(); else if (!box.open) openBox();
      });
    }
    const succeed = (was, saved) => replace(was, { host: true, code: saved.code, saved }, T('Du leitest jetzt den Tisch.'));
    function stepDown(was, epoch) {
      const { code, own, slot, pair: { pub: hostPub } } = was;
      replace(was, { host: false, code, slot, saved: { pair: own, hostPub, epoch, slot, bots: [] } }, T('Ein anderer hat den Tisch übernommen. Du spielst weiter mit.'));
    }
    // Kurze Nachricht im Streifen oben, im Fenster als Hinweis
    let news = '';
    function tell(text) {
      news = text;
      if (box.open) note(text);
      setTimeout(() => { if (news !== text) return; news = ''; if ($('fNote').textContent === text) note(); showLink(); }, 7000);
      showLink();
    }

    // --- Feste Tische ---
    let sitting = false;
    // Wer sich an einen leeren Tisch setzt, leitet ihn. Gibt die Angaben für enter zurück.
    async function chair(slot) {
      const { code, table, own } = await BJ.draft();
      const got = await BJ.rooms.sit(slot, await BJ.passFor(own), table, code);
      if (got.host) return { host: true, code, slot, saved: { own, slot } };
      if (!got.code) throw new Error('kein Platz');
      const [mine, old] = [stored('host'), stored('guest')];
      if (mine && mine.code === got.code) return { host: true, code: got.code, saved: mine }; // dein eigener, kurz verlassener Tisch
      return { host: false, code: got.code, slot, saved: old && old.code === got.code ? old : null };
    }
    async function sitDown(slot) {
      if (sitting || room || !called()) return;
      sitting = true;
      showRooms();
      note(T('Einen Moment …'));
      try {
        const options = await chair(slot);
        if (!room && box.open) enter(options);
      } catch { note(T('Der Dienst für die festen Tische antwortet gerade nicht. Mit einem Code könnt ihr trotzdem spielen.')); }
      sitting = false;
      show();
    }
    // Dort saß eben noch jemand, aber niemand antwortet: Ist der Tisch inzwischen frei geworden, gehört er dir.
    async function again(slot) {
      const was = room;
      const options = await chair(slot).catch(() => null);
      if (options && was && was === room && was.me < 0 && (options.host || options.code !== was.code)) replace(was, options, '');
    }
    let tables = null; // null: noch keine Antwort, leer: Dienst nicht erreichbar
    let poll = 0;
    async function lobby() {
      clearTimeout(poll);
      if (!box.open || tab !== 'fPlay' || room || document.hidden || signal.aborted || !BJ.reachable()) return;
      poll = setTimeout(lobby, 5000);
      tables = await BJ.rooms.list().catch(() => []);
      showRooms();
    }
    let rows = '';
    function showRooms() {
      $('fRooms').hidden = !BJ.reachable();
      if ($('fRooms').hidden) return;
      $('fRoomNote').textContent = !tables ? T('Ich sehe nach, wer da ist …') : tables.length ? T('Setz dich einfach dazu, ganz ohne Code. Hier kann jeder mitspielen, der das Spiel hat.') : T('Die Übersicht ist gerade nicht erreichbar.');
      const list = Array.from({ length: BJ.SLOTS }, (_, i) => {
        const { game = '', people = 0 } = (tables && tables[i]) || {};
        const b = Object.assign(document.createElement('button'), { type: 'button', className: people ? 'room busy' : 'room', disabled: sitting || !tables || !tables.length || people > 4 });
        b.dataset.slot = i + 1;
        const what = !people ? T('frei') : T(games[game]?.label || 'offen');
        const dots = Object.assign(document.createElement('span'), { className: 'dots' });
        dots.append(...Array.from({ length: 5 }, (__, s) => Object.assign(document.createElement('i'), { className: s < people ? 'on' : '' })));
        b.append(Object.assign(document.createElement('b'), { textContent: T`Tisch ${i + 1}` }), Object.assign(document.createElement('span'), { textContent: what }), dots, Object.assign(document.createElement('small'), { textContent: T`${people} von 5` }));
        b.setAttribute('aria-label', T`Tisch ${i + 1}` + `, ${what}, ` + (people > 4 ? T('voll') : T`${people} von 5 Plätzen besetzt`));
        b.onclick = () => sitDown(i + 1);
        return b;
      });
      const now = list.map((b) => b.outerHTML).join();
      if (now === rows && $('fRoomList').children.length) return; // sonst verschluckt der Umbau Tipps
      rows = now;
      const at = document.activeElement?.closest?.('#fRoomList button')?.dataset.slot;
      $('fRoomList').replaceChildren(...list);
      if (at) list[at - 1].focus({ preventScroll: true });
    }

    let led = 1; // der wievielte Spielleiter, von dem wir wissen
    function update(which) {
      if (which !== room) return;
      if (!room.over && room.epoch !== led) {
        if (!room.isHost && room.epoch > led && room.last >= 0) tell(T`${room.hostName} leitet jetzt den Tisch.`);
        led = room.epoch;
      }
      if (room.over) {
        const { why } = room;
        const was = playing;
        if (room.isHost && why !== 'pause' && !room.passed) pals.recall(room.code);
        room = null;
        sat = '';
        playing = swapping = false;
        next = null;
        dim();
        show();
        lobby();
        if (why === 'selbst' || why === 'pause') return;
        if (was) { box.close(); closed(WHY[why]); } else note(T(WHY[why]));
        return;
      }
      if (!room.isHost && room.me > 0 && sat !== room.code) { sat = room.code; pals.seated(sat); }
      if (!playing && !swapping && !room.isHost && room.me > 0 && room.started) play();
      show();
      if (playing) changed();
      // Der Spielleiter hat das Spiel gewechselt.
      if (playing && !swapping && link.closed && room.queue.length) move(room.queue[0].game);
    }
    function move(game) {
      const mine = room;
      swapping = true;
      link.close();
      if (box.open) box.close();
      swap(() => {
        swapping = false;
        if (room !== mine || !games[game]) return;
        sit(game);
      });
    }
    function sit(game) {
      room.game = game;
      link = new Link(room, game);
      games[game].open(link);
      show();
      update(room);
    }
    function choose(game) {
      if (!room || !room.isHost || swapping) return;
      if (playing) { next = game === room.game ? null : game; show(); return; }
      room.game = game;
      room.save();
      room.beat();
      show();
    }
    function go() {
      if (!ready(next || room.game)) return;
      if (!playing) { play(); return; }
      if (!next || swapping) return;
      room.lineup = null;
      room.states = {}; // Nach dem Wechsel fängt jedes Spiel frisch an, auch das vorige.
      move(next);
      next = null;
      room.save();
      room.beat();
    }
    function play() {
      playing = true;
      if (box.open) box.close();
      if (room.isHost && !room.started) { room.started = true; room.save(); room.beat(); }
      // Ein gespeicherter Stand gilt nur, wenn es mit demselben Spiel weitergeht.
      const { game, states } = room;
      if (room.isHost) {
        room.states = states[game] ? { [game]: states[game] } : {};
        if (!states[game]) room.lineup = null;
      }
      sit(game);
    }

    // Gegen die Bank und beim Roulette geht es auch allein.
    const enough = (game) => !room.isHost || !!games[game]?.alone || room.seats.length > 1;
    // Eine angefangene Runde lässt sich auch ohne genug Mitspieler fortsetzen.
    const ready = (game) => enough(game) || (!playing && !!room.states[game]?.round);

    // --- Anzeige ---
    // Der Spielleiter setzt auf leere Plätze einen Computer und nimmt ihn wieder weg. Gilt ab der nächsten Runde.
    // called: Ist der Platz leer, steht dort ausgegraut ein Eingeladener. Reserviert ist er damit nicht.
    function seatRow(seat, called) {
      const p = room.roster.find((x) => x.seat === seat);
      const li = document.createElement('li');
      li.className = p ? '' : 'free';
      const figure = figureName(room.figure(seat));
      const name = Object.assign(document.createElement('span'), { textContent: !p ? called || T('frei') : p.bot ? figure : p.name });
      if (!p && called) name.append(Object.assign(document.createElement('small'), { textContent: T('eingeladen, wartet auf Antwort …') }));
      const right = !p ? '' : p.bot ? T('Computer') : seat === Math.max(0, room.me) && (room.isHost || room.me > 0) ? T('du') : !p.on ? T('weg') : seat ? T('dabei') : T('Spielleiter');
      const friend = palButton(p, seat);
      li.append(name, friend && friend.button ? friend.button : Object.assign(document.createElement('span'), { textContent: friend ? friend.text : right }));
      if (!room.isHost || !seat || (p && !p.bot && p.on)) return li;
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: p ? '×' : T('+ Computer') });
      b.dataset.seat = seat;
      b.setAttribute('aria-label', p ? T`${p.name || figure} vom Tisch nehmen` : T`Computer hinzufügen: ${figure}`);
      b.onclick = () => {
        if (p) room.clear(seat); else room.fill(seat);
        $('fSeats').querySelector(`[data-seat="${seat}"]`)?.focus({ preventScroll: true });
      };
      li.append(b);
      return li;
    }
    // Neben jedem Mitspieler, der das auch kann: Freund werden. Erst wenn beide getippt haben, kommen Einladungen an.
    function palButton(p, seat) {
      if (!pals.id || !p || p.bot || !p.on || !p.pal || p.pal === pals.id || seat === Math.max(0, room.me)) return null;
      const asked = (p.asks || []).includes(pals.id);
      if (pals.has(p.pal)) return { text: asked ? T('Freund') : T('angefragt') };
      const button = Object.assign(document.createElement('button'), { type: 'button', className: asked ? 'btn gold' : 'btn', textContent: asked ? T('Annehmen') : T('+ Freund') });
      button.dataset.pal = seat;
      button.setAttribute('aria-label', asked ? T`Freundschaft mit ${p.name} annehmen` : T`${p.name} als Freund hinzufügen`);
      button.onclick = async () => {
        if (pals.full) { note(pals.full); return; }
        const mine = room;
        const ok = pals.add(p.pal, p.name); // fragt auch nach Mitteilungen, deshalb ohne Umweg aus dem Tipp
        if (room) room.beat();
        note(asked ? T`${p.name} und du seid jetzt Freunde.` : T`Jetzt muss ${p.name} noch auf „Annehmen“ tippen, unter „Tisch“.`);
        if (!await ok && mine === room) note(T('Gespeichert, aber der Dienst für Einladungen antwortet gerade nicht. Das Spiel versucht es beim nächsten Start wieder.'));
        else if (pals.muted && mine === room) note(T('Gespeichert. Ohne Mitteilungen bekommst du selbst aber keine Einladungen.'));
      };
      return { button };
    }
    let drawn = ''; // wofür die Liste zuletzt gebaut wurde. Sie jede Sekunde neu zu bauen, schluckte sonst Tipps auf die Knöpfe.
    function showSeats() {
      const { roster } = room;
      const called = [...new Set(roster.flatMap((p) => p.called || []))].filter((name) => !roster.some((p) => p.on && !p.bot && p.name === name));
      const rows = [0, 1, 2, 3, 4].map((seat) => seatRow(seat, roster.some((p) => p.seat === seat) ? '' : called.shift()));
      const now = rows.map((r) => r.outerHTML).join();
      if (now === drawn && $('fSeats').children.length) return;
      drawn = now;
      $('fSeats').replaceChildren(...rows);
    }
    function stateText() {
      if (!room.up && navigator.onLine === false) return T('Kein Internet. Gemeinsam spielen geht nur mit Verbindung, allein geht alles auch ohne.');
      if (room.up && !enough(next || room.game)) return T(playing ? 'Für die nächste Runde fehlt ein Mitspieler.' : 'Verbunden. Gib den anderen den Code oder füg Computer hinzu.');
      if (next && room.up) return T('Damit endet das laufende Spiel für alle, das neue beginnt von vorn.');
      if (!room.up) return Date.now() - since > 12000 ? T('Keine Verbindung. Prüfe dein Internet, manche WLANs sperren so etwas. Im Mobilfunk klappt es meist.') : T('Verbinde …');
      if (room.isHost) return room.guests.length ? '' : T('Verbunden. Gib den anderen den Code.');
      if (room.me < 0 && room.slot) return Date.now() - since > 9000 ? T('An diesem Tisch antwortet gerade niemand. Bleib sitzen, gleich wird er frei und gehört dir.') : T('Suche den Tisch …');
      if (room.me < 0) return Date.now() - since > 12000 ? T('Unter diesem Code meldet sich niemand. Stimmt er, und ist das Spiel beim Spielleiter offen?') : T('Suche den Tisch …');
      return room.linked ? T`Du sitzt am Tisch. ${room.hostName} startet ${T(games[room.game]?.label || 'das Spiel')}.` : away();
    }
    // Ohne Server wartet der Tisch auf den Spielleiter.
    const away = () => (room.keeper ? T`${room.hostName} ist gerade weg. Gleich übernimmt ein anderer.` : T`${room.hostName} ist weg. Das Spiel wartet.`);
    function show() {
      $('showTable').hidden = !playing;
      showLink();
      // Ohne Mitspieler geht es am gemeinsamen Tisch nicht weiter.
      for (const id of NEXT) $(id).disabled = playing && !enough(room.game);
      $('fStart').hidden = !!room;
      $('fTable').hidden = !room;
      box.className = `panel${pals.usable ? ' tabbed' : ''} ${tab}`;
      $('fTabs').hidden = !pals.usable;
      for (const b of tabs) { b.setAttribute('aria-pressed', b.dataset.tab === tab); $(b.dataset.tab).hidden = b.dataset.tab !== tab; }
      $('withNew').textContent = $('mailNew').textContent = pals.waiting ? ` (${pals.waiting})` : '';
      $('fHint').hidden = !pals.hint;
      pals.show();
      $('fClose').textContent = playing ? T('Weiterspielen') : T('Zurück');
      $('fClose').hidden = !!room && !playing;
      if (!room || !room.isHost) $('fGames').close();
      if (!room) {
        const saved = stored('host') || stored('guest');
        $('fBack').hidden = !saved;
        if (saved) $('fBack').textContent = T`Zurück an Tisch ${saved.slot || saved.code}`;
        showRooms();
        return;
      }
      $('fShow').textContent = room.slot || room.code;
      $('fOpenSeat').hidden = !room.slot;
      showSeats();
      $('fSeats').hidden = !room.roster.length;
      const text = stateText();
      $('fState').textContent = text;
      $('fState').hidden = !text;
      const game = next || room.game;
      const label = T(games[game]?.label);
      $('fGo').hidden = !room.isHost || (playing && !next);
      $('fGo').disabled = !ready(game);
      $('fGo').textContent = !playing && room.states[game] ? T`${label} fortsetzen` : T`${label} starten`;
      $('fPick').hidden = !room.isHost;
      $('fPick').setAttribute('aria-label', T`Spiel: ${label}`);
      $('fGame').textContent = label;
      for (const b of $('fGames').children) b.setAttribute('aria-pressed', b.dataset.id === game);
      $('fShare').hidden = !room.isHost && room.me < 0;
      $('fLeave').hidden = playing;
      $('fLeave').textContent = room.heirs || (room.slot && (room.isHost || room.me > 0)) ? T('Aufstehen') : room.isHost ? T('Tisch schließen') : T('Abbrechen');
    }
    const watching = () => !!room.lineup && !room.lineup.includes(Math.max(0, room.me));
    // Streifen oben im Spiel, wenn etwas hakt
    function showLink() {
      const text = !room || !playing ? '' : !room.up ? T('Keine Verbindung, versuche es weiter …') : !room.linked ? away()
        : news ? news : !enough(room.game) ? T('Für die nächste Runde fehlt ein Mitspieler. Füg unter „Tisch“ einen Computer hinzu.')
          : watching() ? T('Du bist ab der nächsten Runde dabei.') : '';
      $('link').classList.toggle('calm', !!room && room.up && room.linked);
      $('link').textContent = text;
      $('link').hidden = !text;
    }

    // --- Einladen ---
    async function share() {
      const url = `${location.href.split('#')[0]}${HASH}${room.code}`;
      const text = T`Komm an meinen Tisch bei Siebzehn & Vier. Code: ${room.code}`;
      try {
        if (navigator.share) { await navigator.share({ title: T('Siebzehn & Vier'), text, url }); return; }
        await navigator.clipboard.writeText(`${text}\n${url}`);
        note(T('Einladung kopiert.'));
        setTimeout(note, 2500);
      } catch (e) { if (e.name !== 'AbortError') note(T`Teilen geht hier nicht. Sag den anderen den Code ${room.code}.`); }
    }
    function join(code) {
      if (code.length < CODE_LENGTH) { note(T`Der Code hat ${CODE_LENGTH} Zeichen.`); $('fCode').focus(); return; }
      const old = stored('guest');
      enter({ host: false, code, saved: old && old.code === code ? old : null });
    }
    function openTab(to) {
      document.activeElement?.blur(); // Tastatur zu
      tab = to;
      note();
      show();
      box.scrollTop = 0;
      pals.open();
      lobby();
    }
    function openBox(to = 'fPlay') {
      next = null;
      if (!$('fName').value) $('fName').value = cleanName((load(NAME_KEY) || {}).name);
      if (!box.open) box.showModal();
      openTab(to);
    }
    // Solange ein Tisch offen ist, soll das Handy nicht von selbst dunkel werden.
    async function awake() {
      if (!room || document.hidden) return;
      try { lock = await navigator.wakeLock.request('screen'); } catch { lock = null; }
      if (!room) dim();
    }
    // Ohne Tisch darf es wieder dunkel werden, egal wer ihn geschlossen hat.
    function dim() {
      if (lock) lock.release().catch(() => {});
      lock = null;
    }
    function leave() {
      if (room) room.leave();
      dim();
    }

    const pals = BJ.pals({
      load, keep, signal, language, share,
      name: () => cleanName($('fName').value) || cleanName((load(NAME_KEY) || {}).name),
      // Eine neue Anfrage: auf dem Startbild als Tafel, sonst steht sie im Postfach.
      asked({ name }, answer) {
        if (room || box.open || document.body.dataset.view !== 'title' || !$('sheet').hidden) return false;
        sheet({ title: 'Anfrage', text: T`${name} möchte mit dir befreundet sein.`, primary: 'Annehmen', onPrimary: () => answer(true), secondary: 'Ablehnen', onSecondary: () => answer(false) });
        return true;
      },
      table: () => (room && (room.isHost || room.me > 0) ? { code: room.code, name: room.name, ids: room.roster.filter((p) => p.on && p.pal).map((p) => p.pal) } : null),
      changed() { if (room) room.beat(); show(); }, // Wer eingeladen ist, sehen alle am Tisch.
      join: (code) => come(code),
      // Lag eine Einladung bereit, zeigt das Startbild sie an, sonst steht sie im Postfach. Wer schon auf die Mitteilung getippt hat, sitzt längst.
      arrived({ name, code }) {
        if (room || code === came || box.open || document.body.dataset.view !== 'title' || !$('sheet').hidden) return false;
        sheet({ title: 'Einladung', text: T`${name} lädt dich an den Tisch ein.`, primary: 'Mitspielen', onPrimary: () => come(code), secondary: 'Später' });
        return true;
      },
    });
    // Mitten in einem Spiel allein stört die Mitteilung nicht, die Anfrage wartet im Postfach.
    function openPals() {
      if (!room && document.body.dataset.view !== 'title') return;
      if (!$('sheet').hidden) return;
      openBox(pals.waiting ? 'mail' : 'pals');
      pals.sync().then(() => { if (box.open && tab === 'pals' && pals.waiting) openTab('mail'); });
    }
    let came = '';
    // Eine Einladung angenommen: gleich dazusetzen. Ein Spiel allein bleibt gespeichert.
    function come(raw) {
      const code = cleanCode(raw);
      if (code.length < CODE_LENGTH) return;
      came = code;
      if (room) {
        openBox();
        if (room.code !== code) note(T`Du sitzt schon an einem Tisch. Steh dort zuerst auf, dann komm mit dem Code ${code} dazu.`);
        return;
      }
      if (document.body.dataset.view !== 'title') { swap(() => come(code)); return; }
      $('sheet').hidden = true;
      openBox();
      $('fCode').value = code;
      join(code);
    }

    const menu = choice($('fGames'), Object.entries(games).map(([id, { label }]) => ({ id, label })), ({ id }) => choose(id), true);
    $('fPick').onclick = () => menu.show($('fPick'));
    box.addEventListener('close', () => { next = null; $('fGames').close(); }, { signal });
    for (const b of tabs) b.onclick = () => openTab(b.dataset.tab);
    for (const id of ['withFriends', 'showTable']) $(id).onclick = () => openBox();
    $('fClose').onclick = () => box.close();
    $('fStart').onsubmit = (e) => { e.preventDefault(); if (cleanCode($('fCode').value)) join(cleanCode($('fCode').value)); else if (document.activeElement) document.activeElement.blur(); };
    $('fJoin').onclick = () => join(cleanCode($('fCode').value));
    $('fOpen').onclick = () => enter({ host: true });
    $('fBack').onclick = () => {
      const saved = stored('host') || stored('guest');
      if (!saved) { show(); return; }
      if (!cleanName($('fName').value)) $('fName').value = saved.name;
      enter({ host: saved.host, code: saved.code, saved });
    };
    $('fShare').onclick = () => { if (pals.usable) openTab('pals'); else share(); };
    $('fGo').onclick = go;
    $('fLeave').onclick = leave;
    box.addEventListener('cancel', (e) => { if (room && !playing) e.preventDefault(); }, { signal }); // Escape soll keinen offenen Tisch verstecken.
    document.addEventListener('visibilitychange', () => { if (room) { room.visible(document.hidden); awake(); } else lobby(); }, { signal });
    signal.addEventListener('abort', () => { if (room) room.end('pause'); });

    const invited = () => {
      if (location.hash === FRIENDS) { history.replaceState(null, '', location.href.split('#')[0]); openPals(); return; }
      if (location.hash.startsWith(COME)) {
        const code = location.hash.slice(COME.length);
        history.replaceState(null, '', location.href.split('#')[0]);
        come(code);
        return;
      }
      if (!location.hash.startsWith(HASH)) return;
      const code = cleanCode(location.hash.slice(HASH.length));
      history.replaceState(null, '', location.href.split('#')[0]);
      openBox();
      $('fCode').value = code;
    };
    // Der Link kann auch in ein schon offenes Spiel kommen. Mitten in einer Runde stört er nicht.
    window.addEventListener('hashchange', () => { if (location.hash === FRIENDS || location.hash.startsWith(COME) || (!room && document.body.dataset.view === 'title')) invited(); }, { signal });
    // Die Mitteilung wurde angetippt, während das Spiel offen war (offline.js).
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (e) => {
      const hash = `#${(e.data && e.data.hash) || ''}`;
      if (hash === FRIENDS) openPals();
      if (hash.startsWith(COME)) come(hash.slice(COME.length));
    }, { signal });

    return {
      get room() { return playing ? room : null; },
      leave,
      // Kam jemand über einen Einladungslink? Beitreten tut er selbst.
      invited,
    };
  }

  Object.assign(BJ, { together });
}
