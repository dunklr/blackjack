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
  // share: der bisherige Weg über Link und Code. arrived({ name, code }): Eine Einladung hat gewartet.
  function pals({ load, keep, signal, language, table, share, changed, arrived }) {
    const home = top === self && location.protocol.startsWith('http') && !!BJ.POST;
    const usable = home && !!navigator.serviceWorker && 'PushManager' in window && 'Notification' in window && !!globalThis.crypto?.subtle;
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const box = $('pals');
    const old = load(KEY) || {};
    // secret: kennt nur dieses Gerät und der Server. id: daraus berechnet, damit laden dich andere ein. key: Schlüssel des Servers für die Push-Adresse.
    const me = { secret: '', id: '', key: '', ...old, list: (Array.isArray(old.list) ? old.list : []).filter((p) => p && isId(p.id) && p.name) };
    const store = () => keep(KEY, me);
    const has = (id) => me.list.some((p) => p.id === id);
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
        const { key, invite } = await call({ act: 'sync', sub, lang: language(), friends: me.list.map((p) => p.id) });
        addressed = !!sub;
        if (invite) arrived(invite);
        if (key === me.key) break;
        me.key = key; // zum ersten Mal hier, oder der Server wurde neu aufgesetzt
        store();
      }
      show();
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
    // Solange das Spiel zu sehen ist, meldet es sich jede Minute, bei offener Freundesliste öfter. Weggelegt meldet es sich ab und ruht.
    let pulse = 0;
    async function beat() {
      clearTimeout(pulse);
      if (!usable || signal.aborted || document.hidden || !(me.list.length || box.open)) return;
      pulse = setTimeout(beat, box.open ? 15000 : 60000);
      try {
        await tail;
        const answer = await call({ act: 'here' });
        [online, linked] = [answer.online, true];
      } catch { [online, linked] = [[], false]; }
      show();
    }
    function lamp(on, label) {
      const i = Object.assign(document.createElement('i'), { className: on ? 'lamp on' : 'lamp' });
      i.setAttribute('role', 'img');
      i.setAttribute('aria-label', label);
      return i;
    }

    // --- Liste ---
    function add(id, name) {
      if (!isId(id) || id === me.id || has(id)) return Promise.resolve(false);
      me.list = [...me.list, { id, name }].slice(-MOST);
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
    const RESULT = { da: 'eingeladen', stumm: 'Mitteilung ging nicht', fremd: 'nicht befreundet', langsam: 'gleich nochmal', fehler: 'ging nicht' };
    async function invite(p) {
      const at = table();
      if (!at) return;
      sent.set(p.id, 'läuft');
      show();
      let result = 'fehler';
      try {
        await tail; // erst muss der Server uns kennen
        ({ result } = await call({ act: 'invite', to: p.id, name: at.name, code: at.code }));
      } catch { result = 'fehler'; }
      sent.set(p.id, result);
      const why = {
        stumm: T`${p.name} hat gerade keine Mitteilungen an. Die Einladung erscheint, sobald dort das Spiel aufgeht.`,
        fremd: T`${p.name} hat dich nicht als Freund. Setzt euch einmal zusammen an einen Tisch und fügt euch dort beide hinzu.`,
        langsam: T('Das war zu schnell hintereinander. Warte kurz.'),
        fehler: T('Die Einladung kam nicht weg. Prüfe dein Internet oder teile den Code.'),
      };
      note(why[result]);
      show();
      if (result !== 'fremd') setTimeout(() => { sent.delete(p.id); show(); }, 20000);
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
      li.append(lamp(on, on ? T('online') : T('offline')), Object.assign(document.createElement('span'), { textContent: p.name }));
      if (sure === p.id) {
        li.append(button(T('Entfernen'), T`${p.name} entfernen`, () => { sure = ''; remove(p.id); }), button(T('Behalten'), T`${p.name} behalten`, () => { sure = ''; show(); }));
        return li;
      }
      const state = sent.get(p.id);
      if (at?.ids.includes(p.id)) li.append(Object.assign(document.createElement('span'), { textContent: T('dabei') }));
      else if (at && state) li.append(Object.assign(document.createElement('span'), { textContent: state === 'läuft' ? '…' : T(RESULT[state] || RESULT.fehler) }));
      else if (at) li.append(button(T('Einladen'), T`${p.name} einladen`, () => invite(p), 'btn gold'));
      li.append(button('×', T`${p.name} entfernen`, () => { sure = p.id; show(); }));
      return li;
    }
    // Du selbst stehst oben: Ist dein Lämpchen grün, sehen dich deine Freunde.
    function myself() {
      const li = document.createElement('li');
      const text = linked ? T('online') : T('nicht verbunden');
      li.append(lamp(linked, text), Object.assign(document.createElement('span'), { textContent: T('Du') }), Object.assign(document.createElement('span'), { textContent: text }));
      return li;
    }
    let drawn = ''; // Nur bei Änderungen neu bauen, sonst verschluckt der Umbau Tipps auf die Knöpfe.
    function show() {
      if (!box.open) return;
      const at = table();
      const rows = [myself(), ...me.list.map((p) => row(p, at))];
      const now = rows.map((r) => r.outerHTML).join();
      if (now !== drawn) { drawn = now; $('palList').replaceChildren(...rows); }
      $('palNone').hidden = !!me.list.length;
      const granted = Notification.permission === 'granted';
      $('palBell').hidden = granted && addressed;
      $('palBell').disabled = Notification.permission === 'denied';
      $('palState').textContent = Notification.permission === 'denied' ? T('Mitteilungen sind für das Spiel gesperrt. Du kannst einladen, bekommst aber selbst keine Einladung. Erlauben geht nur in den Einstellungen deines Geräts.')
        : granted && addressed ? T('Mitteilungen sind an. Freunde können dich einladen.') : T('Damit du Einladungen bekommst, müssen Mitteilungen an sein.');
      $('palShare').hidden = !at;
    }
    function open() { sure = ''; note(); box.showModal(); show(); beat(); }
    $('palBell').onclick = async () => {
      const ok = await allow();
      if (!ok) note(T('Der Dienst für Einladungen antwortet nicht. Versuch es später noch einmal.'));
      else if (Notification.permission === 'granted' && !addressed) note(T('Dein Browser gibt gerade keine Adresse für Mitteilungen heraus.'));
      show();
    };
    $('palShare').onclick = () => { box.close(); share(); };
    $('palClose').onclick = () => box.close();

    if (usable) {
      sync().then(beat);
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
      usable, has, add, open, show, sync,
      hint: home && !usable && apple, // im Safari-Tab: nur vom Homescreen aus
      get id() { return usable ? me.id : ''; },
      get size() { return me.list.length; },
      get muted() { return usable && Notification.permission === 'denied'; },
    };
  }
  Object.assign(BJ, { pals });
}
