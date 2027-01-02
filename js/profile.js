// Spielerprofil: zählt je Spiel, was du gespielt und gewonnen hast, allein und mit Freunden getrennt, und zeigt das Profil eines Spielers.
// Gezählt wird auf dem Gerät. Gegenseitige Freunde bekommen die Zahlen über den Server (js/pals.js).
globalThis.BJ = globalThis.BJ || {};
{
  const KEY = 'siebzehn-und-vier-profil';
  const LOOK = 'siebzehn-und-vier-charakter';
  const WAYS = ['friends', 'solo'];
  // Ein Eintrag je Spiel: gespielt, gewonnen, Rekord, leer gespielte Pokertische
  const FIELDS = 4;
  const SAFE = 1e9;
  const num = (n) => (Number.isInteger(n) && n > 0 ? Math.min(n, SAFE) : 0);

  // Zahlen von einem anderen Gerät oder aus dem Speicher: nur übernehmen, was eine Zahl zu einem Spiel ist.
  // look: der eigene Charakter als acht Ziffern (js/looks.js), fehlt, solange es keinen gibt.
  const isLook = (s) => typeof s === 'string' && /^\d{8}$/.test(s);
  const cleanProfile = (data) => ({ ...(isLook(data?.look) && { look: data.look }), ...Object.fromEntries(WAYS.map((way) => {
    const from = data?.[way];
    const list = from && typeof from === 'object' ? Object.entries(from) : [];
    return [way, Object.fromEntries(list.filter(([id, row]) => /^[a-z]{2,12}$/.test(id) && Array.isArray(row)).slice(0, 20).map(([id, row]) => [id, Array.from({ length: FIELDS }, (_, i) => num(row[i]))]))];
  })) });

  // Gemeinsam zählt nur, wenn außer dir noch ein Mensch am Tisch sitzt, sonst ließen sich Siege gegen Computer sammeln.
  const company = (net) => net.room.roster.some((p) => !p.bot && p.seat !== Math.max(0, net.room.me));

  function tally({ load, keep }) {
    const old = load(KEY) || {};
    const all = cleanProfile(old);
    const runs = Object.fromEntries(Object.entries(old.runs || {}).map(([id, n]) => [id, num(n)])); // laufende Serien mit Freunden
    return {
      // net: der gemeinsame Tisch oder null. played: Ist eine Runde oder Partie zu Ende?
      // Rekorde gibt es hier nur mit Freunden, allein führt sie jedes Spiel selbst.
      // gold: höchster Stand. streak: true verlängert die Serie, false beendet sie, undefined lässt sie stehen. table: ganzen Pokertisch gewonnen.
      count(id, net, { played = true, won = false, gold = 0, streak, table = false }) {
        if (net && !company(net)) return;
        const row = (all[net ? 'friends' : 'solo'][id] ||= Array(FIELDS).fill(0));
        row[0] += played;
        row[1] += won;
        row[3] += table;
        if (net) {
          if (streak !== undefined) runs[id] = streak ? (runs[id] || 0) + 1 : 0;
          row[2] = Math.max(row[2], gold, streak ? runs[id] : 0);
        }
        keep(KEY, { ...all, runs });
      },
      // bests: Rekorde der Spiele allein, { spiel: wert }
      get(bests = {}) {
        const out = cleanProfile({ ...all, look: load(LOOK)?.look });
        for (const [id, best] of Object.entries(bests)) if (best) (out.solo[id] ||= Array(FIELDS).fill(0))[2] = num(best);
        return out;
      },
    };
  }

  // Das Fenster. games: [{ id, label }], money(): Währung des Stils.
  function profileBox({ games, money, signal }) {
    const { T } = BJ;
    const $ = (id) => document.getElementById(id);
    const box = $('profile');
    const GOLD = ['blackjack', 'roulette', 'poker']; // hier ist der Rekord ein Goldstand, sonst eine Serie
    let way = WAYS[0];
    let now = null; // { name, data, text }, text statt Zahlen, wenn es keine gibt
    function cell(tag, text) { return Object.assign(document.createElement(tag), { textContent: text }); }
    // Der Charakter, sonst bleibt der Schattenriss.
    function picture(look) {
      const img = look && BJ.ownFigure ? BJ.makeRival(BJ.ownFigure(look).draw).open : null;
      $('profilePicture').classList.toggle('drawn', !!img);
      $('profilePicture').replaceChildren(...(img ? [img] : []));
    }
    function show() {
      $('profileTitle').textContent = now.name;
      for (const id of WAYS) $(`profile-${id}`).setAttribute('aria-pressed', id === way);
      const rows = now.data ? games.filter(({ id }) => now.data[way][id]?.some(Boolean)) : [];
      $('profileTable').hidden = !rows.length;
      $('profileRows').replaceChildren(...rows.map(({ id, label }) => {
        const [played, won, best] = now.data[way][id];
        const tr = document.createElement('tr');
        tr.dataset.id = id;
        const head = cell('th', T(label));
        head.scope = 'row';
        tr.append(head, cell('td', played), cell('td', won), cell('td', !best ? '–' : GOLD.includes(id) ? `${best} ${T(money())}` : T`${best} in Folge`));
        return tr;
      }));
      const tables = now.data?.[way].poker?.[3] || 0;
      $('profileTables').hidden = !tables;
      $('profileTables').textContent = T`Ganze Pokertische gewonnen: ${tables}`;
      const text = now.data ? (rows.length ? '' : T(way === 'solo' ? 'Allein noch nichts gespielt.' : 'Mit Freunden noch nichts gespielt.')) : now.text;
      $('profileText').textContent = text;
      $('profileText').hidden = !text;
      $('profileFine').hidden = !rows.length;
    }
    for (const id of WAYS) $(`profile-${id}`).onclick = () => { way = id; show(); };
    $('profileClose').onclick = () => box.close();
    box.addEventListener('close', () => { now = null; }, { signal });
    // load(): Zahlen oder ein Versprechen darauf. null heißt, der andere hat noch keine.
    return async function open(name, load) {
      const mine = { name, data: null, text: T('Lade …') };
      now = mine;
      way = WAYS[0];
      picture();
      show();
      if (!box.open) box.showModal();
      try {
        const data = await load();
        if (data) mine.data = cleanProfile(data);
        else mine.text = T`Von ${name} gibt es noch keine Statistik. Sie erscheint, sobald ihr euch gegenseitig als Freunde habt und dort die neue Fassung des Spiels läuft.`;
      } catch { mine.text = T('Die Statistik lässt sich gerade nicht laden. Prüfe dein Internet.'); }
      if (now !== mine) return;
      picture(mine.data?.look);
      show();
    };
  }
  Object.assign(BJ, { tally, profileBox, cleanProfile });
}
