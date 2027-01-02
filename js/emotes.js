// Emotes am gemeinsamen Tisch: Menü mit vier Gefühlen und den Spielwünschen, dazu die Blasen neben den Figuren.
// Die Gesichter sind die vier Kartenfarben, gezeichnet wie alles andere im Code. Verschickt wird in net.js.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, Limit, sound, T } = BJ;
  const SIZE = 26;
  const SHOWN = 2600; // ms, so lange bleibt ein Emote stehen
  const WISHED = 4200; // ein Spielwunsch will gelesen werden
  const $ = (id) => document.getElementById(id);

  // --- Zeichnungen ---
  const INK = '#1a0a12';
  const WHITE = '#fffaf0';
  const TEAR = '#9fe4ff';
  const disc = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  // in(x, y): gehört der Punkt zur Form? tones: dunkel, mittel, hell, Glanz. face(p, f): Gesicht im Bild f (0 oder 1)
  const EMOTES = [
    { id: 'joy', label: 'Freuen', tones: ['#8c1c30', '#d8384a', '#f2606a', '#ffb4b0'],
      in: (x, y) => disc(x, y, 7.5, 8.5, 5.8) || disc(x, y, 17.5, 8.5, 5.8) || (y >= 9 && Math.abs(x - 12.5) <= (23.5 - y) * 0.77),
      face(p) {
        p.bitmap(6, 7, ['.xx...', 'x..x..'], { x: INK });
        p.bitmap(15, 7, ['.xx...', 'x..x..'], { x: INK });
        p.rect(4, 10, 3, 1, '#ffb4b0'); p.rect(18, 10, 3, 1, '#ffb4b0');
        p.bitmap(8, 11, ['xxxxxxxxx', 'xwwwwwwwx', '.xrrrrrx.', '..xxxxx..'], { x: INK, w: WHITE, r: '#8c1c30' });
      } },
    { id: 'laugh', label: 'Lachen', tones: ['#9a5414', '#eda82c', '#ffd050', '#fff2b0'],
      in: (x, y) => (Math.abs(x - 12.5) / 11.4) ** 1.35 + (Math.abs(y - 12.5) / 11.8) ** 1.35 <= 1,
      face(p, f) {
        p.bitmap(6, 8, ['xx..', '..xx', 'xx..'], { x: INK });
        p.bitmap(15, 8, ['..xx', 'xx..', '..xx'], { x: INK });
        p.bitmap(7, 12, ['xxxxxxxxxxx', 'xwwwwwwwwwx', ...(f ? ['.xdddddddx.', '.xdrrrrrdx.', '..xxxxxxx..'] : ['.xdrrrrrdx.', '..xxxxxxx..'])], { x: INK, w: WHITE, d: '#5c1420', r: '#e8505a' });
        p.rect(3, 9 - f, 2, 2, TEAR); p.rect(20, 9 - f, 2, 2, TEAR);
      } },
    { id: 'anger', label: 'Ärgern', tones: ['#1c4a24', '#3c8a3c', '#62b450', '#bce88c'],
      in: (x, y) => disc(x, y, 12.5, 7.5, 5.8) || disc(x, y, 6.5, 14.5, 5.8) || disc(x, y, 18.5, 14.5, 5.8) || disc(x, y, 12.5, 13, 5) || (y > 17 && y < 24 && Math.abs(x - 12.5) <= 1.5 + (y - 17) * 0.45),
      face(p, f) {
        p.bitmap(6, 8, ['xx...', '.xxx.', 'wwxxx', 'wxww.', '.ww..'], { x: INK, w: WHITE });
        p.bitmap(14, 8, ['xx...', '.xxx.', 'wwxxx', 'wxww.', '.ww..'], { x: INK, w: WHITE }, true);
        p.bitmap(8, 15, ['.xxxxxxx.', 'xwxwxwxwx', 'xwxwxwxwx', 'xxxxxxxxx'], { x: INK, w: WHITE });
        // Dampf aus den Ohren
        p.bitmap(f ? 0 : 1, f ? 2 : 4, ['.oo.', 'oooo', '.oo.'], { o: '#c8b8b0' });
        p.bitmap(f ? 22 : 21, f ? 2 : 4, ['.oo.', 'oooo', '.oo.'], { o: '#c8b8b0' });
      } },
    { id: 'cry', label: 'Weinen', tones: ['#1c2c64', '#3c60b4', '#6490dc', '#b8d8ff'],
      in: (x, y) => disc(x, y, 7.5, 14.5, 5.8) || disc(x, y, 17.5, 14.5, 5.8) || (y > 1 && y <= 16 && Math.abs(x - 12.5) <= (y - 1) * 0.72) || (y > 16 && y < 24 && Math.abs(x - 12.5) <= 1.5 + Math.max(0, y - 18) * 0.5),
      face(p, f) {
        p.bitmap(6, 9, ['..xx', 'xx..', '....', 'x..x', '.xx.'], { x: INK });
        p.bitmap(15, 9, ['..xx', 'xx..', '....', 'x..x', '.xx.'], { x: INK }, true);
        p.bitmap(10, 15, ['.xxx.', 'xdddx', 'xxxxx'], { x: INK, d: '#5c1420' });
        for (const x of [7, 16]) { p.rect(x, 14, 2, 9, TEAR); p.rect(x, 15 + f * 3, 2, 1, WHITE); p.rect(x - 1, 22 + f, 4, 1, TEAR); }
      } },
  ];
  // Das kleine Herz am Knopf
  function drawIcon() {
    const pix = new Pix(9, 8);
    pix.bitmap(0, 0, ['.hr...rr.', 'hrrr.rrrr', 'hrxrrrxrr', 'rrrrrrrrr', '.rxrrrxr.', '..rxxxr..', '...rrr...', '....r....'], { h: '#ffb4b0', r: '#f2606a', x: INK });
    return Object.assign(pix.canvas(), { className: 'icon' });
  }
  // Beide Bilder nebeneinander, das Umschalten macht das CSS.
  function drawEmote({ in: inside, tones, face }) {
    const pix = new Pix(SIZE * 2, SIZE);
    for (const f of [0, 1]) {
      const p = new Pix(SIZE, SIZE);
      const at = (x, y) => inside(x + 0.5, y + 0.5);
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        if (at(x, y)) p.set(x, y, tones[!at(x + 1, y + 2) || !at(x, y + 2) ? 0 : !at(x - 2, y - 2) ? 3 : !at(x - 4, y - 4) ? 2 : 1]);
        else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) p.set(x, y, INK);
      }
      face(p, f);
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

  Object.assign(BJ, { emotes, EMOTES, drawEmote });
}
