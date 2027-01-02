// Freunde: wen du kennst, und Einladungen als Push-Nachricht. Wer am gemeinsamen Tisch sitzt, lässt sich hinzufügen.
// Verschickt werden sie vom Server aus server/worker.js. Er kennt nur Kennungen, die Namen bleiben auf dem Gerät.
// Ohne Server, in alten Browsern und im Safari-Tab auf dem iPhone (Push gibt es dort nur vom Homescreen) bleibt alles wie vorher.
globalThis.BJ = globalThis.BJ || {};
{
  const { T } = BJ;
  BJ.POST ??= 'https://siebzehn-und-vier.dunklr.workers.dev/'; // Adresse des Servers, leer schaltet die Freundesliste ab
  const KEY = 'siebzehn-und-vier-freunde';
  const MOST = 50;
  const $ = (id) => document.getElementById(id);
  const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const isId = (s) => typeof s === 'string' && /^[0-9a-f]{32}$/.test(s);
  const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const soon = (promise, ms) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error('dauert zu lange')), ms))]);

  // language: 'de' oder 'en'. table(): { code, name, ids } oder null, wenn du an keinem Tisch sitzt.
  // name(): wie du heißt. asked(anfrage, antwort): Jemand möchte befreundet sein, true, wenn das gleich gezeigt wird.
  // stats(): deine Zahlen fürs Profil. openProfile(name, laden): zeigt ein Profil, beides aus js/profile.js.
  // share: der bisherige Weg über Link und Code. arrived({ name, code }): Eine Einladung wartet, true, wenn das gleich gezeigt wird. join(code): an den Tisch setzen.
  // Freunde und Postfach sind Reiter im Fenster „Mit Freunden“, das Umschalten macht together.js.
  function pals({ load, keep, signal, language, table, share, name, changed, arrived, asked, join, stats, openProfile }) {
    const home = top === self && location.protocol.startsWith('http') && !!BJ.POST;
    const usable = home && !!navigator.serviceWorker && 'PushManager' in window && 'Notification' in window && !!globalThis.crypto?.subtle;
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const seen = () => $('friends').open && !($('pals').hidden && $('mail').hidden); // Ist einer der beiden Reiter zu sehen?
    const old = load(KEY) || {};
    // secret: kennt nur dieses Gerät und der Server. id: daraus berechnet, damit laden dich andere ein. key: Schlüssel des Servers für die Push-Adresse.
    const me = { secret: '', id: '', key: '', code: '', told: '', ...old, list: (Array.isArray(old.list) ? old.list : []).filter((p) => p && isId(p.id) && p.name) };
    const store = () => keep(KEY, me);
    const has = (id) => me.list.some((p) => p.id === id);
    let hoping = false; // Wartet eine eigene Anfrage auf Antwort? Dann auch mit leerer Liste weiter nachfragen.
    let asks = []; // offene Anfragen an dich
    let invites = []; // Einladungen von Freunden: { id, name, code }
    let out = []; // deine eigenen: { id, code, no }, mine: wann hier verschickt
    const shown = new Set(); // Anfragen und Einladungen, die schon auf dem Startbild standen
    const full = () => me.list.length >= MOST;
    const FULL = () => T`Deine Freundesliste ist voll, mehr als ${MOST} passen nicht hinein. Entferne zuerst jemanden.`;
    let sure = ''; // diesen Freund fragt „Entfernen?“ gerade ab
    let online = []; // Freunde, deren Spiel gerade offen ist
    let linked = false; // Ist dein eigenes Gerät gerade beim Server gemeldet?
    const sent = new Map(); // Freund: was aus der letzten Einladung wurde

    const ready = (async () => {
      if (!usable || (me.secret && isId(me.id))) return;
      const secret = hex(crypto.getRandomValues(new Uint8Array(32)));
      const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
      Object.assign(me, { secret, id: hex(sum.slice(0, 16)) });
      store();
      changed();
    })();

    // --- Server ---
    async function call(body) {
      const res = await soon(fetch(BJ.POST, { method: 'POST', body: JSON.stringify({ ...body, secret: me.secret }) }), 10000);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      return data;
    }
    // Die Push-Adresse dieses Geräts, passend zum Schlüssel des Servers. null, wenn Mitteilungen nicht erlaubt sind.
    async function address() {
      if (Notification.permission !== 'granted' || !me.key) return null;
      const { pushManager } = await soon(navigator.serviceWorker.ready, 10000);
      let sub = await pushManager.getSubscription();
      const key = unb64(me.key);
      const was = sub?.options?.applicationServerKey;
      if (was && hex(new Uint8Array(was)) !== hex(key)) { await sub.unsubscribe(); sub = null; }
      sub ||= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      return sub.toJSON();
    }
    let addressed = false; // Hat der Server eine Adresse von uns?
    async function report() {
      await ready;
      for (let go = 0; go < 2; go++) {
        const sub = await address().catch(() => null);
        const start = Date.now();
        const { key, code, ...wait } = await call({ act: 'sync', sub, lang: language(), friends: me.list.map((p) => p.id) });
        addressed = !!sub;
        if (code && code !== me.code) { me.code = code; store(); }
        arrive(wait, start);
        if (key === me.key) break;
        Object.assign(me, { key, told: '' }); // zum ersten Mal hier, oder der Server wurde neu aufgesetzt
        store();
      }
      show();
    }
    // Was beim Server wartet: neue Anfragen, wer deine angenommen hat, und Einladungen. start: wann wir gefragt haben.
    function arrive({ asks: open = [], yes = [], invites: come = [], sent: mine = [] }, start) {
      const before = JSON.stringify([asks, invites, out]);
      asks = open.filter((p) => !has(p.id));
      for (const p of open) if (has(p.id)) call({ act: 'answer', to: p.id, yes: true, name: name() }).catch(() => {}); // steht schon auf deiner Liste
      const room = table()?.code;
      invites = come.filter((i) => i.code !== room);
      // Was erst nach der Frage verschickt wurde, kennt diese Antwort noch nicht.
      const young = out.filter((o) => o.mine > start);
      for (const o of mine) if (o.no && out.some((q) => q.id === o.id && q.code === o.code && !q.no && !young.includes(q))) refused(o.id);
      out = [...mine.filter((o) => !young.some((q) => q.id === o.id)), ...young];
      const fresh = yes.filter((p) => isId(p.id) && p.id !== me.id && !has(p.id)).slice(0, MOST - me.list.length); // der Rest wartet beim Server, bis Platz ist
      if (fresh.length) {
        hoping = false;
        me.list = [...me.list, ...fresh];
        store();
        note(T`${fresh[0].name} und du seid jetzt Freunde.`);
      }
      if (yes.some((p) => has(p.id))) setTimeout(sync); // erst mit der neuen Liste räumt der Server die Zusage weg
      if (fresh.length || before !== JSON.stringify([asks, invites, out])) changed();
      const call = invites.findLast((i) => !shown.has(i.id + i.code));
      if (call && arrived(call)) shown.add(call.id + call.code);
      const next = asks.find((p) => !shown.has(p.id));
      if (next && asked(next, (ok) => answer(next, ok))) shown.add(next.id);
    }
    async function answer(p, ok) {
      if (ok && full()) { note(FULL()); return; }
      asks = asks.filter((q) => q.id !== p.id);
      const job = ok ? add(p.id, p.name) : Promise.resolve(); // fragt auch nach Mitteilungen, deshalb gleich aus dem Tipp
      changed();
      show();
      try {
        await job;
        await call({ act: 'answer', to: p.id, yes: ok, name: name() });
        if (ok) note(T`${p.name} und du seid jetzt Freunde.`);
      } catch { note(T('Der Dienst für Einladungen antwortet nicht. Versuch es später noch einmal.')); }
      beat();
    }
    const ASK = {
      da: 'Anfrage ist raus. Sobald sie angenommen wird, steht dein Freund in der Liste.',
      wartet: 'Deine Anfrage wartet dort schon auf eine Antwort.',
      zurück: 'Von dort liegt schon eine Anfrage bei dir. Sie steht im Postfach.',
      unbekannt: 'Diesen Freundescode gibt es nicht. Er hat fünf Ziffern und steht beim anderen in der Freundesliste.',
      selbst: 'Das ist dein eigener Code.',
      langsam: 'Das waren viele Anfragen. Versuch es in einer Stunde noch einmal.',
    };
    async function ask() {
      const code = $('palCode').value.replace(/\D/g, '');
      if (code.length !== 5) { note(T('Der Freundescode hat fünf Ziffern.')); $('palCode').focus(); return; }
      if (full()) { note(FULL()); return; }
      if (!name()) { note(T('Trag zuerst unter „Spielen“ deinen Namen ein, damit der andere weiß, wer fragt.')); return; }
      document.activeElement?.blur(); // Tastatur zu
      const job = allow(); // fragt nach Mitteilungen, deshalb gleich aus dem Tipp
      $('palAsk').disabled = true;
      let result = 'fehler';
      try { await job; ({ result } = await call({ act: 'ask', code, name: name() })); } catch { /* unten steht, was los ist */ }
      $('palAsk').disabled = false;
      note(ASK[result] ? T(ASK[result]) : T('Der Dienst für Einladungen antwortet nicht. Versuch es später noch einmal.'));
      if (result === 'da' || result === 'wartet') hoping = true;
      if (result === 'da') $('palCode').value = '';
      beat();
    }
    async function tellCode() {
      const url = location.href.split('#')[0];
      const text = T`Mein Freundescode bei Siebzehn & Vier: ${me.code}`;
      try {
        if (navigator.share) { await navigator.share({ title: T('Siebzehn & Vier'), text, url }); return; }
        await navigator.clipboard.writeText(`${text}\n${url}`);
        note(T('Code kopiert.'));
      } catch (e) { if (e.name !== 'AbortError') note(T`Teilen geht hier nicht. Dein Code ist ${me.code}.`); }
    }
    let tail = Promise.resolve();
    let last = 0;
    // Immer eins nach dem anderen, sonst überholt eine alte Liste die neue.
    function sync() {
      if (!usable) return Promise.resolve(false);
      last = Date.now();
      const job = tail.then(report).then(() => true, () => false);
      tail = job;
      return job;
    }
    // Muss direkt aus einem Tipp kommen, sonst fragt das Handy nicht.
    async function allow() {
      if (Notification.permission === 'default') await Notification.requestPermission();
      return sync();
    }

    // --- Lämpchen ---
    // Solange das Spiel zu sehen ist, meldet es sich alle 20 Sekunden, bei offener Freundesliste öfter. So kommen auch Einladungen ohne Mitteilung von selbst an. Weggelegt meldet es sich ab und ruht.
    let pulse = 0;
    async function beat() {
      clearTimeout(pulse);
      if (!usable || signal.aborted || document.hidden || !(me.list.length || seen() || hoping)) return;
      const code = table()?.code;
      pulse = setTimeout(beat, seen() || out.some((o) => !o.no && o.code === code) ? 10000 : 20000); // schneller, solange am Tisch jemand erwartet wird
      try {
        await tail;
        const start = Date.now();
        const got = await call({ act: 'here' });
        [online, linked] = [got.online, true];
        arrive(got, start);
        await tell();
      } catch { [online, linked] = [[], false]; }
      show();
    }
    // Deine Zahlen für die Freunde, nur wenn sich etwas geändert hat. told: was der Server zuletzt bekam.
    async function tell() {
      const profile = stats();
      const now = JSON.stringify(profile);
      if (!me.list.length || now === me.told) return;
      try { await call({ act: 'publish', profile }); } catch { return; }
      me.told = now;
      store();
    }
    // Der Name in der Liste öffnet das Profil.
    function face(text, label, name, load) {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'face', textContent: text, onclick: () => openProfile(name, load) });
      b.setAttribute('aria-label', label);
      return b;
    }
    function lamp(on, label) {
      const i = Object.assign(document.createElement('i'), { className: on ? 'lamp on' : 'lamp' });
      i.setAttribute('role', 'img');
      i.setAttribute('aria-label', label);
      return i;
    }

    // --- Liste ---
    function add(id, name) {
      if (!isId(id) || id === me.id || has(id) || full()) return Promise.resolve(false);
      me.list = [...me.list, { id, name }];
      store();
      changed();
      const job = allow();
      job.then(beat);
      return job;
    }
    function remove(id) {
      me.list = me.list.filter((p) => p.id !== id);
      store();
      changed();
      show();
      sync();
    }
    const RESULT = { da: 'eingeladen', stumm: 'Mitteilung ging nicht', fremd: 'nicht befreundet', langsam: 'gleich nochmal', nein: 'abgesagt', fehler: 'ging nicht' };
    function result(id, text) {
      sent.set(id, text);
      setTimeout(() => { if (sent.get(id) === text) { sent.delete(id); show(); } }, 20000);
    }
    function refused(id) {
      const p = me.list.find((q) => q.id === id);
      if (!p) return;
      result(id, 'nein');
      note(T`${p.name} hat abgesagt.`);
    }
    // Einladungen an dich. Zusagen heißt hinsetzen, aus dem Postfach verschwindet sie, sobald du sitzt.
    function decline({ code }) {
      invites = invites.filter((i) => i.code !== code);
      call({ act: 'reply', code, yes: false }).catch(() => {});
      changed();
    }
    function seated(code) {
      invites = invites.filter((i) => i.code !== code);
      if (usable) ready.then(() => call({ act: 'reply', code, yes: true })).catch(() => {});
    }
    // Der eigene Tisch ist zu.
    function recall(code) {
      if (!out.some((o) => o.code === code)) return;
      out = out.filter((o) => o.code !== code);
      call({ act: 'recall', code }).catch(() => {});
    }
    // Namen der Eingeladenen, die noch nicht am Tisch sitzen. ids: wer schon da ist.
    function calling(code, ids) {
      return out.filter((o) => o.code === code && !o.no && !ids.includes(o.id)).map((o) => me.list.find((p) => p.id === o.id)?.name).filter(Boolean).slice(0, 4);
    }
    async function invite(p) {
      const at = table();
      if (!at) return;
      sent.set(p.id, 'läuft');
      show();
      let got = 'fehler';
      try {
        await tail; // erst muss der Server uns kennen
        ({ result: got } = await call({ act: 'invite', to: p.id, name: at.name, code: at.code }));
      } catch { got = 'fehler'; }
      if (got === 'da' || got === 'stumm') out = [...out.filter((o) => o.id !== p.id), { id: p.id, code: at.code, no: 0, mine: Date.now() }];
      if (got === 'fremd') sent.set(p.id, got); else result(p.id, got);
      const why = {
        stumm: T`${p.name} hat gerade keine Mitteilungen an. Die Einladung erscheint, sobald dort das Spiel aufgeht.`,
        fremd: T`${p.name} hat dich nicht als Freund. Setzt euch einmal zusammen an einen Tisch und fügt euch dort beide hinzu.`,
        langsam: T('Das war zu schnell hintereinander. Warte kurz.'),
        fehler: T('Die Einladung kam nicht weg. Prüfe dein Internet oder teile den Code.'),
      };
      note(why[got]);
      changed();
      beat();
    }

    // --- Fenster ---
    function note(text = '') { $('palNote').textContent = text; $('palNote').hidden = !text; }
    function row(p, at) {
      const li = document.createElement('li');
      const button = (text, label, act, kind = 'btn') => {
        const b = Object.assign(document.createElement('button'), { type: 'button', className: kind, textContent: text, onclick: act });
        b.setAttribute('aria-label', label);
        return b;
      };
      const on = online.includes(p.id) || !!at?.ids.includes(p.id);
      li.append(lamp(on, on ? T('online') : T('offline')), face(p.name, T`Profil von ${p.name}`, p.name, async () => (await call({ act: 'profile', of: p.id })).profile));
      if (sure === p.id) {
        li.append(button(T('Entfernen'), T`${p.name} entfernen`, () => { sure = ''; remove(p.id); }), button(T('Behalten'), T`${p.name} behalten`, () => { sure = ''; show(); }));
        return li;
      }
      const state = sent.get(p.id);
      if (at?.ids.includes(p.id)) li.append(Object.assign(document.createElement('span'), { textContent: T('dabei') }));
      else if (at && state) li.append(Object.assign(document.createElement('span'), { textContent: state === 'läuft' ? '…' : T(RESULT[state] || RESULT.fehler) }));
      else if (at) li.append(button(out.some((o) => o.id === p.id && o.code === at.code && !o.no) ? T('Nochmal') : T('Einladen'), T`${p.name} einladen`, () => invite(p), 'btn gold'));
      li.append(button('×', T`${p.name} entfernen`, () => { sure = p.id; show(); }));
      return li;
    }
    // Du selbst stehst oben: Ist dein Lämpchen grün, sehen dich deine Freunde.
    function myself() {
      const li = document.createElement('li');
      const text = linked ? T('online') : T('nicht verbunden');
      li.append(lamp(linked, text), face(T('Du'), T('Dein Profil'), name() || T('Du'), stats), Object.assign(document.createElement('span'), { textContent: text }));
      return li;
    }
    // Eine Zeile im Postfach. yes, no: [Aufschrift, Ansage, was dann passiert]
    function letter(name, yes, no) {
      const li = document.createElement('li');
      li.append(Object.assign(document.createElement('span'), { textContent: name }));
      for (const [textContent, label, onclick] of [yes, no]) {
        const b = Object.assign(document.createElement('button'), { type: 'button', className: onclick === yes[2] ? 'btn gold' : 'btn', textContent, onclick });
        b.setAttribute('aria-label', label);
        li.append(b);
      }
      return li;
    }
    const asking = (p) => letter(p.name, [T('Annehmen'), T`Freundschaft mit ${p.name} annehmen`, () => answer(p, true)], [T('Ablehnen'), T`Anfrage von ${p.name} ablehnen`, () => answer(p, false)]);
    const inviting = (i) => letter(i.name, [T('Mitspielen'), T`Bei ${i.name} mitspielen`, () => join(i.code)], [T('Absagen'), T`${i.name} absagen`, () => decline(i)]);
    const drawn = {}; // Nur bei Änderungen neu bauen, sonst verschluckt der Umbau Tipps auf die Knöpfe.
    function draw(id, rows) {
      const now = rows.map((r) => r.outerHTML).join();
      if (now !== drawn[id]) { drawn[id] = now; $(id).replaceChildren(...rows); }
    }
    function show() {
      if (!seen()) return;
      const at = table();
      const here = (p) => online.includes(p.id) || !!at?.ids.includes(p.id);
      draw('palList', [myself(), ...[...me.list].sort((a, b) => here(b) - here(a)).map((p) => row(p, at))]); // Wer da ist, steht oben.
      draw('mailInvites', invites.map(inviting));
      draw('mailAsks', asks.map(asking));
      $('mailGames').hidden = $('mailInvites').hidden = !invites.length;
      $('mailPeople').hidden = $('mailAsks').hidden = !asks.length;
      $('mailNone').hidden = !!(invites.length || asks.length);
      $('palNone').hidden = !!me.list.length;
      $('palMine').hidden = !me.code;
      $('palId').textContent = me.code;
      const granted = Notification.permission === 'granted';
      $('palBell').hidden = granted && addressed;
      $('palBell').disabled = Notification.permission === 'denied';
      $('palState').textContent = Notification.permission === 'denied' ? T('Mitteilungen sind für das Spiel gesperrt. Du kannst einladen, bekommst aber selbst keine Einladung. Erlauben geht nur in den Einstellungen deines Geräts.')
        : granted && addressed ? T('Mitteilungen sind an. Freunde können dich einladen.') : T('Damit du Einladungen bekommst, müssen Mitteilungen an sein.');
      $('palShare').hidden = !at;
    }
    // Ein Reiter wurde gewechselt.
    function open() { sure = ''; note(); show(); if (seen()) beat(); }
    $('palForm').onsubmit = (e) => { e.preventDefault(); ask(); };
    $('palTell').onclick = tellCode;
    $('palBell').onclick = async () => {
      const ok = await allow();
      if (!ok) note(T('Der Dienst für Einladungen antwortet nicht. Versuch es später noch einmal.'));
      else if (Notification.permission === 'granted' && !addressed) note(T('Dein Browser gibt gerade keine Adresse für Mitteilungen heraus.'));
      show();
    };
    $('palShare').onclick = share;

    if (usable) {
      sync().then(beat);
      navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.news) beat(); }, { signal }); // gerade kam eine Mitteilung an (offline.js)
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          clearTimeout(pulse);
          if (linked) navigator.sendBeacon(BJ.POST, JSON.stringify({ act: 'here', away: true, secret: me.secret }));
          [online, linked] = [[], false];
          return;
        }
        if (Date.now() - last > 20000) sync();
        beat();
      }, { signal });
    }
    return {
      usable, has, add, open, show, sync, seated, recall, calling,
      hint: home && !usable && apple, // im Safari-Tab: nur vom Homescreen aus
      get id() { return usable ? me.id : ''; },
      get waiting() { return asks.length + invites.length; }, // so viel liegt im Postfach
      get full() { return full() ? FULL() : ''; },
      get muted() { return usable && Notification.permission === 'denied'; },
    };
  }
  Object.assign(BJ, { pals });
}
