// Emotes am gemeinsamen Tisch: Menü mit vier Emotes und den Spielwünschen, dazu die Blasen neben den Figuren.
// Karo, Pik und Kreuz mit Gesicht und ein Panzerhandschuh, gezeichnet wie alles andere im Code. Verschickt wird in net.js.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, Limit, sound, T } = BJ;
  const SIZE = 32;
  const SHOWN = 2600; // ms, so lange bleibt ein Emote stehen
  const WISHED = 4200; // ein Spielwunsch will gelesen werden
  const $ = (id) => document.getElementById(id);

  // --- Zeichnungen ---
  const INK = '#1a0a12';
  const WHITE = '#fffaf0';
  const TEAR = '#9fe4ff';
  const DARK = '#5c1420';
  const disc = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  // tones: dunkel, mittel, hell, Glanz. in(x, y): gehört der Punkt zur Form?
  const DIAMOND = { tones: ['#9a5414', '#eda82c', '#ffd050', '#fff2b0'], in: (x, y) => (Math.abs(x - 12.5) / 11.4) ** 1.35 + (Math.abs(y - 12.5) / 11.8) ** 1.35 <= 1 };
  const CLUB = { tones: ['#1c4a24', '#3c8a3c', '#62b450', '#bce88c'], in: (x, y) => disc(x, y, 12.5, 7.5, 5.8) || disc(x, y, 6.5, 14.5, 5.8) || disc(x, y, 18.5, 14.5, 5.8) || disc(x, y, 12.5, 13, 5) || (y > 17 && y < 24 && Math.abs(x - 12.5) <= 1.5 + (y - 17) * 0.45) };
  const SPADE = { tones: ['#1c2c64', '#3c60b4', '#6490dc', '#b8d8ff'], in: (x, y) => disc(x, y, 7.5, 14.5, 5.8) || disc(x, y, 17.5, 14.5, 5.8) || (y > 1 && y <= 16 && Math.abs(x - 12.5) <= (y - 1) * 0.72) || (y > 16 && y < 24 && Math.abs(x - 12.5) <= 1.5 + Math.max(0, y - 18) * 0.5) };
  function body(p, { in: inside, tones }, ox = 3, oy = 3) {
    const at = (x, y) => inside(x + 0.5, y + 0.5);
    for (let y = 0; y < 26; y++) for (let x = 0; x < 26; x++) if (at(x, y)) p.set(x + ox, y + oy, tones[!at(x + 1, y + 2) || !at(x, y + 2) ? 0 : !at(x - 2, y - 2) ? 3 : !at(x - 4, y - 4) ? 2 : 1]);
  }
  const GLOVE = { x: INK, w: WHITE, g: '#c8b8b0', c: '#d8384a' };
  const FINGER = ['....xxxx......', ...Array(6).fill('...xwwwgx.....'), '.xxxwwwgxxx...', 'xwwxwwwgxwwxx.', 'xwwxwwwgxwwxwx', 'xwgxwwwgxwgxgx', 'xxwwwwwwwwwwwx', 'xwwwwwwwwwwwgx', '.xwwwwwwwwwgx.', '..xccccccccx..', '..xxxxxxxxxx..'];
  // Panzerhandschuh: Rollen von (ax, ay) nach (bx, by) mit eigener Kante, joint ist der Abstand eines Gelenks vom Anfang.
  const STEEL = ['#454d6d', '#7480a0', '#adbacb', '#eef4f0'];
  const BRASS = ['#a8692a', '#dba043', '#f7d777', '#fff6c4'];
  function roll(p, ax, ay, bx, by, r, tones, joint = -9) {
    const [dx, dy] = [bx - ax, by - ay];
    const len = Math.hypot(dx, dy);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const t = Math.max(0, Math.min(1, ((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / len ** 2));
      const [ex, ey] = [x + 0.5 - ax - dx * t, y + 0.5 - ay - dy * t];
      const d = Math.hypot(ex, ey);
      if (d > r + 1) continue;
      const light = -(ex + ey) / r;
      p.set(x, y, d > r || Math.abs(t * len - joint) < 0.5 ? INK : tones[light > 0.7 ? 3 : light > 0 ? 2 : light > -0.75 ? 1 : 0]);
    }
  }
  // draw(p, f): Bild f (0 oder 1), die Umrandung kommt danach
  const EMOTES = [
    { id: 'thumb', label: 'Daumen hoch', edged: true,
      draw(p, f) {
        const y = 1 - f;
        roll(p, 5, 16 + y, 5, 25 + y, 2, BRASS);
        roll(p, 13, 19 + y, 13, 22 + y, 5.5, STEEL);
        roll(p, 13.5, 5 + y, 12, 15 + y, 2.8, STEEL, 4);
        for (const [at, end] of [[14.5, 24], [18.5, 25], [22.5, 24.5], [26, 23]]) roll(p, 16, at + y, end, at + y, 1.6, STEEL, 5);
      } },
    { id: 'laugh', label: 'Lachen',
      draw(p, f) {
        body(p, DIAMOND);
        p.bitmap(9, 11 - f, ['xx..', '..xx', 'xx..'], { x: INK });
        p.bitmap(18, 11 - f, ['xx..', '..xx', 'xx..'], { x: INK }, true);
        p.bitmap(10, 15 - f, ['xxxxxxxxxxx', 'xwwwwwwwwwx', ...(f ? ['.xdddddddx.'] : []), '.xdrrrrrdx.', '..xxxxxxx..'], { x: INK, w: WHITE, d: DARK, r: '#e8505a' });
        for (const x of [6, 23]) p.rect(x, 12 - f, 2, 3, TEAR);
      } },
    { id: 'cry', label: 'Heulen',
      draw(p, f) {
        body(p, SPADE);
        for (const [x, flip] of [[9, false], [17, true]]) p.bitmap(x, 11, ['...xx', '.xx..', 'x....', '.....', 'xx.xx', '..x..'], { x: INK }, flip);
        p.bitmap(12, 17, ['.xxxxx.', 'xdddddx', 'xdddddx', 'xdrrrdx', 'xdrrrdx', '.xxxxx.'], { x: INK, d: DARK, r: '#e8505a' });
        // Fontänen zu beiden Seiten
        for (const [x, y] of f ? [[9, 16], [7, 15], [5, 15], [3, 17], [2, 20], [2, 24]] : [[9, 16], [7, 16], [5, 16], [4, 18], [3, 21], [3, 25]]) {
          for (const at of [x, 30 - x]) { p.rect(at, y, 2, 3, TEAR); p.set(at, y, WHITE); }
        }
      } },
    { id: 'finger', label: 'Mittelfinger',
      draw(p, f) {
        body(p, CLUB, 1, 5);
        for (const [x, flip] of [[5, false], [12, true]]) p.bitmap(x, 12, ['xx...', '.xxx.', 'wwxxx', 'wxww.'], { x: INK, w: WHITE }, flip);
        p.bitmap(6, 18, ['.xxxxxxx.', 'xwxwxwxwx', 'xxxxxxxxx'], { x: INK, w: WHITE });
        p.bitmap(17, 13 - f * 2, FINGER, GLOVE);
      } },
  ];
  // Das kleine Herz am Knopf
  function drawIcon() {
    const pix = new Pix(9, 8);
    pix.bitmap(0, 0, ['.hr...rr.', 'hrrr.rrrr', 'hrxrrrxrr', 'rrrrrrrrr', '.rxrrrxr.', '..rxxxr..', '...rrr...', '....r....'], { h: '#ffb4b0', r: '#f2606a', x: INK });
    return Object.assign(pix.canvas(), { className: 'icon' });
  }
  // Dicke Umrandung: alles Gezeichnete um einen Punkt erweitern, zweimal hintereinander
  function outline(p) {
    const old = p.d.slice();
    const on = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && old[(y * SIZE + x) * 4 + 3];
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) p.set(x, y, INK);
  }
  // Beide Bilder nebeneinander, das Umschalten macht das CSS.
  function drawEmote({ draw, edged }) {
    const pix = new Pix(SIZE * 2, SIZE);
    for (const f of [0, 1]) {
      const p = new Pix(SIZE, SIZE);
      draw(p, f);
      outline(p);
      if (!edged) outline(p); // Der Handschuh bringt seine Kante schon mit.
      for (let y = 0; y < SIZE; y++) pix.d.set(p.d.subarray(y * SIZE * 4, (y + 1) * SIZE * 4), (y * SIZE * 2 + f * SIZE) * 4);
    }
    return pix.canvas().toDataURL();
  }

  // games: [id, Name] je Spiel für die Wünsche. send(was): an die anderen schicken. who(platz): siehe main.js
  function emotes({ choice, games, send, who, signal }) {
    const names = Object.fromEntries(games);
    const faces = Object.fromEntries(EMOTES.map((e) => [e.id, e]));
    const art = {};
    const picture = (id) => {
      const el = Object.assign(document.createElement('i'), { className: 'emote' });
      el.style.backgroundImage = `url(${art[id] ||= drawEmote(faces[id])})`;
      return el;
    };
    const box = $('emotes');
    const button = $('showEmotes');
    const bubbles = new Map(); // je Platz eine Blase: { el, timer }
    const limit = new Limit(10, 20000, 5000); // Vorgabe von Max
    let ticking = 0;

    // --- Menü ---
    const menu = choice(box, [...EMOTES, ...games.map(([id, label]) => ({ id, label }))], ({ id }) => {
      if (!limit.pass()) return;
      show(0, id);
      send(id);
      showPause();
    });
    for (const { id, label } of EMOTES) {
      const b = box.querySelector(`[data-id=${id}]`);
      b.setAttribute('aria-label', label);
      b.replaceChildren(picture(id));
    }
    box.children[EMOTES.length].before(Object.assign(document.createElement('p'), { textContent: 'Ich will spielen:' }));
    button.onclick = () => { if (!limit.left()) menu.show(button); };
    // Nach zu vielen Emotes zählt der Knopf die Sekunden herunter.
    function showPause() {
      clearTimeout(ticking);
      const left = limit.left();
      button.disabled = left > 0;
      button.replaceChildren(left ? String(Math.ceil(left / 1000)) : drawIcon());
      if (left) ticking = setTimeout(showPause, left % 1000 || 1000);
    }
    showPause();
    signal.addEventListener('abort', () => { clearTimeout(ticking); clear(); });

    // --- Blasen ---
    function show(seat, what) {
      if (!Object.hasOwn(faces, what) && !Object.hasOwn(names, what)) return; // aus einer neueren Fassung
      drop(seat);
      const face = faces[what];
      const el = Object.assign(document.createElement('div'), { className: 'bubble' });
      el.dataset.seat = seat;
      const name = seat ? who(seat).name : T('Du');
      if (face) {
        const img = picture(what);
        img.setAttribute('role', 'img');
        img.setAttribute('aria-label', `${name}: ${T(face.label)}`);
        el.append(img);
      } else el.append(T`Ich will ${T(names[what])}!`);
      el.append(Object.assign(document.createElement('b'), { textContent: name }));
      $('bubbles').append(el);
      bubbles.set(seat, { el, timer: setTimeout(() => drop(seat), face ? SHOWN : WISHED) });
      place();
      if (face) sound[what](); else sound.click();
    }
    function drop(seat) {
      const old = bubbles.get(seat);
      if (!old) return;
      clearTimeout(old.timer);
      old.el.remove();
      bubbles.delete(seat);
    }
    function clear() {
      if (box.open) box.close();
      for (const seat of [...bubbles.keys()]) drop(seat);
    }
    // Die Blase der anderen sitzt über der Stirn der Figur, deine über den Knöpfen. Wo es kein Schild gibt,
    // beim Roulette und bei Zuschauern, steht sie oben und der Name dabei.
    function place() {
      if (!bubbles.size) return;
      const page = document.querySelector(`[data-page="${document.body.dataset.view}"]`);
      if (!page) return;
      const u = parseFloat(document.documentElement.style.getPropertyValue('--u')) || 2;
      const narrow = document.body.classList.contains('narrow');
      const shown = (el) => { const r = el && el.getBoundingClientRect(); return r && r.width ? r : null; };
      const min = $('clearTop').offsetHeight + 2 * u;
      for (const [seat, { el }] of bubbles) {
        const plate = seat && shown(page.querySelector(`.seat[id$="${seat}"]`));
        el.classList.toggle('named', !!seat && !plate);
        const [w, h] = [el.offsetWidth, el.offsetHeight];
        let [x, y] = [0, 0];
        if (plate) [x, y] = [plate.left + plate.width / 2 - w / 2, plate.top - (document.body.dataset.view === 'jack' ? 24 : 50) * u - h];
        else if (seat) [x, y] = [innerWidth * (seat / 5) - w / 2, page.querySelector('header').getBoundingClientRect().bottom + 3 * u];
        else if (narrow) {
          const tops = [...page.querySelectorAll('footer > *, #controls')].map(shown).filter(Boolean).map((r) => r.top);
          [x, y] = [0, Math.min(...tops, button.getBoundingClientRect().top) - 4 * u - h];
        } else [x, y] = [button.parentElement.getBoundingClientRect().right + 6 * u, button.getBoundingClientRect().bottom - h];
        el.style.left = `${Math.round(Math.max(4 * u, Math.min(x, innerWidth - w - 4 * u)))}px`;
        el.style.top = `${Math.round(Math.max(min, y))}px`;
      }
    }
    return { show, place, clear };
  }

  Object.assign(BJ, { emotes });
}
