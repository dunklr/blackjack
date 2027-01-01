// Mit Freunden: Tisch öffnen, beitreten, wer sitzt wo. Die Verbindung selbst steckt in net.js, das Spiel in den Tischen.
globalThis.BJ = globalThis.BJ || {};
{
  const { Room, Link, cleanCode, cleanName, CODE_LENGTH, T } = BJ;
  const KEYS = { host: 'siebzehn-und-vier-tisch', guest: 'siebzehn-und-vier-gast' }; // zwei Spielstände, damit beides im selben Browser geht
  const NAME_KEY = 'siebzehn-und-vier-name';
  const KEPT = 12 * 3600 * 1000; // So lange lässt sich ein Tisch fortsetzen.
  const HASH = '#tisch=';
  const WHY = {
    voll: 'An diesem Tisch sind alle fünf Plätze besetzt.',
    fassung: 'Eure Spiele sind nicht auf demselben Stand. Ladet beide die Seite neu.',
    zu: 'Der Tisch wurde geschlossen.',
    fehler: 'Die Verbindung lässt sich hier nicht verschlüsseln. Öffne das Spiel über die Internetadresse oder nimm einen neueren Browser.',
  };
  const $ = (id) => document.getElementById(id);

  // games: je Spiel { label, open(room) }. changed: Mitspieler haben gewechselt. closed(text): Tisch zu, ohne dass du gegangen bist.
  // choice: baut das Auswahlmenü am Knopf, siehe main.js.
  // swap(open): das laufende Spiel verlassen und dann open aufrufen.
  function together({ load, keep, signal, choice, games, changed, closed, swap }) {
    let room = null;
    let playing = false;
    let link = null; // das laufende Spiel am Tisch
    let swapping = false;
    let next = null; // mitten im Spiel ausgewählt, gewechselt wird erst mit „starten“
    let since = 0; // seit wann ein Gast sucht
    let lock = null;
    const box = $('friends');
    const stored = (role) => { const s = load(KEYS[role]); return s && s.code && s.pair && games[s.game || 'arsch'] && Date.now() - s.at < KEPT ? s : null; };

    function note(text = '') { $('fNote').textContent = text; $('fNote').hidden = !text; }
    function enter(options) {
      const name = cleanName($('fName').value);
      if (!name) { note(T('Wie heißt du?')); $('fName').focus(); return; }
      keep(NAME_KEY, { name });
      note();
      if (document.activeElement) document.activeElement.blur(); // Tastatur zu
      const key = KEYS[options.host ? 'host' : 'guest'];
      since = Date.now();
      playing = false;
      room = new Room({ game: 'arsch', ...options, name, keep: (data) => keep(key, data || {}), onchange: update });
      const mine = room;
      // Ein Gast soll nicht ewig vor „Suche“ sitzen.
      const watch = setInterval(() => { if (mine !== room || mine.over) clearInterval(watch); else if (box.open) show(); else showLink(); }, 1000);
      awake();
      show();
    }
    function update(which) {
      if (which !== room) return;
      if (room.over) {
        const { why } = room;
        const was = playing;
        room = null;
        playing = swapping = false;
        next = null;
        dim();
        show();
        if (why === 'selbst' || why === 'pause') return;
        if (was) { box.close(); closed(WHY[why]); } else note(T(WHY[why]));
        return;
      }
      if (!playing && !room.isHost && room.me > 0 && room.started) play();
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
      if (!playing) { play(); return; }
      if (!next || swapping) return;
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
      if (room.isHost) room.states = states[game] ? { [game]: states[game] } : {};
      sit(game);
    }

    // --- Anzeige ---
    function stateText() {
      if (!room.up && navigator.onLine === false) return T('Kein Internet. Gemeinsam spielen geht nur mit Verbindung, allein geht alles auch ohne.');
      if (next && room.up) return T('Damit endet das laufende Spiel für alle, das neue beginnt von vorn.');
      if (!room.up) return Date.now() - since > 12000 ? T('Keine Verbindung. Prüfe dein Internet, manche WLANs sperren so etwas. Im Mobilfunk klappt es meist.') : T('Verbinde …');
      if (room.isHost) return room.guests.length ? '' : T('Verbunden. Gib den anderen den Code.');
      if (room.me < 0) return Date.now() - since > 12000 ? T('Unter diesem Code meldet sich niemand. Stimmt er, und ist das Spiel beim Spielleiter offen?') : T('Suche den Tisch …');
      return room.linked ? T`Du sitzt am Tisch. ${room.hostName} startet ${T(games[room.game]?.label || 'das Spiel')}.` : T`${room.hostName} ist gerade weg.`;
    }
    function show() {
      $('showTable').hidden = !playing;
      showLink();
      $('fStart').hidden = !!room;
      $('fTable').hidden = !room;
      $('fClose').textContent = playing ? T('Weiterspielen') : T('Zurück');
      $('fClose').hidden = !!room && !playing;
      if (!room || !room.isHost) $('fGames').close();
      if (!room) {
        const saved = stored('host') || stored('guest');
        $('fBack').hidden = !saved;
        if (saved) $('fBack').textContent = T`Zurück an Tisch ${saved.code}`;
        return;
      }
      $('fShow').textContent = room.code;
      const { roster } = room;
      $('fSeats').replaceChildren(...[0, 1, 2, 3, 4].map((seat) => {
        const p = roster.find((x) => x.seat === seat);
        const li = document.createElement('li');
        li.className = p ? '' : 'free';
        const right = !p ? T('Computer') : seat === Math.max(0, room.me) && (room.isHost || room.me > 0) ? T('du') : !p.on ? T('weg') : seat ? T('dabei') : T('Spielleiter');
        li.append(Object.assign(document.createElement('span'), { textContent: p ? p.name : T('frei') }), Object.assign(document.createElement('span'), { textContent: right }));
        return li;
      }));
      $('fSeats').hidden = !roster.length;
      const text = stateText();
      $('fState').textContent = text;
      $('fState').hidden = !text;
      const game = next || room.game;
      const label = T(games[game]?.label);
      $('fGo').hidden = !room.isHost || (playing && !next);
      $('fGo').textContent = !playing && room.states[game] ? T`${label} fortsetzen` : T`${label} starten`;
      $('fPick').hidden = !room.isHost;
      $('fPick').setAttribute('aria-label', T`Spiel: ${label}`);
      $('fGame').textContent = label;
      for (const b of $('fGames').children) b.setAttribute('aria-pressed', b.dataset.id === game);
      $('fShare').hidden = !room.isHost && room.me < 0;
      $('fLeave').hidden = playing;
      $('fLeave').textContent = room.isHost ? T('Tisch schließen') : T('Abbrechen');
    }
    // Streifen oben im Spiel, wenn etwas hakt
    function showLink() {
      const text = !room || !playing ? '' : !room.up ? T('Keine Verbindung, versuche es weiter …') : !room.linked ? T`${room.hostName} ist weg. Das Spiel wartet.` : '';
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
    function openBox() {
      next = null;
      note();
      show();
      if (!$('fName').value) $('fName').value = cleanName((load(NAME_KEY) || {}).name);
      box.showModal();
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

    const menu = choice($('fGames'), Object.entries(games).map(([id, { label }]) => ({ id, label })), ({ id }) => choose(id), true);
    $('fPick').onclick = () => menu.show($('fPick'));
    box.addEventListener('close', () => { next = null; $('fGames').close(); }, { signal });
    $('withFriends').onclick = openBox;
    $('showTable').onclick = openBox;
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
    $('fShare').onclick = share;
    $('fGo').onclick = go;
    $('fLeave').onclick = leave;
    box.addEventListener('cancel', (e) => { if (room && !playing) e.preventDefault(); }, { signal }); // Escape soll keinen offenen Tisch verstecken.
    document.addEventListener('visibilitychange', () => { if (room) { room.visible(document.hidden); awake(); } }, { signal });
    signal.addEventListener('abort', () => { if (room) room.end('pause'); });

    const invited = () => {
      if (!location.hash.startsWith(HASH)) return;
      const code = cleanCode(location.hash.slice(HASH.length));
      history.replaceState(null, '', location.href.split('#')[0]);
      if (!box.open) openBox();
      $('fCode').value = code;
    };
    // Der Link kann auch in ein schon offenes Spiel kommen. Mitten in einer Runde stört er nicht.
    window.addEventListener('hashchange', () => { if (!room && document.body.dataset.view === 'title') invited(); }, { signal });

    return {
      get room() { return playing ? room : null; },
      leave,
      // Kam jemand über einen Einladungslink? Beitreten tut er selbst.
      invited,
    };
  }

  Object.assign(BJ, { together });
}
