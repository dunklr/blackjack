// Dein Charakter für den gemeinsamen Tisch: Vorlagen durchwischen, Teile einzeln ändern. Gezeichnet wird in js/figures/eigene.js.
// Gespeichert ist er nur auf diesem Gerät, die anderen am Tisch bekommen ihn als Text mit acht Ziffern.
globalThis.BJ = globalThis.BJ || {};
{
  const { T, LOOK_PARTS: PARTS, readLook, writeLook, ownFigure, isLook } = BJ;
  const KEY = 'siebzehn-und-vier-charakter';
  // Rasse, Farbe, Gesicht, Frisur, Haarfarbe, Kopfbedeckung, Oberkörper, Hände
  const TEMPLATES = [
    { name: 'Sterngarde', look: '04110543' }, { name: 'Burgwache', look: '00213101' }, { name: 'Blechdiener', look: '10000320' }, { name: 'Seebär', look: '44200430' },
    { name: 'Hofdame', look: '02061250' }, { name: 'Tiefseeprinz', look: '22200630' }, { name: 'Abendgast', look: '01314322' }, { name: 'Knochenkönig', look: '30100630' },
    { name: 'Punk im All', look: '00455045' }, { name: 'Weltraumbote', look: '21100540' }, { name: 'Fuchs auf Reisen', look: '40100210' }, { name: 'Lockenrobo', look: '11124050' },
    { name: 'Freibeuter', look: '05520430' }, { name: 'Blütenschädel', look: '31262250' }, { name: 'Dorfkater', look: '41000310' }, { name: 'Feuerkopf', look: '03433010' },
  ];
  const $ = (id) => document.getElementById(id);

  // changed(look): Der Charakter ist jetzt ein anderer.
  function looks({ load, keep, signal, changed }) {
    const box = $('looks');
    const stored = (load(KEY) || {}).look;
    // Beim ersten Mal eine Vorlage nach Zufall, damit nicht alle gleich aussehen.
    let look = isLook(stored) ? stored : TEMPLATES[crypto.getRandomValues(new Uint8Array(1))[0] % TEMPLATES.length].look;
    let before = look;
    if (look !== stored) keep(KEY, { look });

    const paint = (canvas, img, x = 0, y = 0, scale = 1) => {
      const g = canvas.getContext('2d');
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.imageSmoothingEnabled = false;
      g.drawImage(img, x, y, img.width * scale, img.height * scale);
    };
    const face = () => BJ.makeRival(ownFigure(look).draw).open;
    function showButton() { paint($('fFace'), face()); }
    const rows = PARTS.map(({ id, label, list }, i) => {
      const li = document.createElement('li');
      const text = document.createElement('span');
      const turn = (by) => {
        const c = readLook(look);
        const n = list(c).length;
        c[id] = (c[id] + by + n) % n;
        PARTS.forEach((p) => { if (c[p.id] >= p.list(c).length) c[p.id] = 0; }); // andere Rassen haben weniger Gesichter
        set(writeLook(c));
      };
      const button = (sign, by) => Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: sign, onclick: () => turn(by) });
      const [back, next] = [button('‹', -1), button('›', 1)];
      li.append(back, text, next);
      li.dataset.part = id;
      return { li, show(c) {
        const name = Object.assign(document.createElement('b'), { textContent: T(list(c)[c[id]].name) });
        text.replaceChildren(Object.assign(document.createElement('small'), { textContent: T(PARTS[i].label) }), name);
        back.setAttribute('aria-label', T`${T(label)}: zurück`);
        next.setAttribute('aria-label', T`${T(label)}: weiter`);
      } };
    });
    $('lookParts').replaceChildren(...rows.map((r) => r.li));
    function show() {
      const c = readLook(look);
      for (const r of rows) r.show(c);
      const at = TEMPLATES.find((t) => t.look === look);
      $('lookName').textContent = at ? T(at.name) : T('Selbst gemacht');
      paint($('lookFace'), face());
      const hand = BJ.makeHand(ownFigure(look).hand, 'rest', { angle: 0, scale: 0.62, arm: 0 });
      paint($('lookHand'), hand.img, 18 - hand.ox, 30 - hand.oy);
    }
    function set(next) { look = next; show(); }
    function template(by) {
      const at = TEMPLATES.findIndex((t) => t.look === look);
      set(TEMPLATES[at < 0 ? (by > 0 ? 0 : TEMPLATES.length - 1) : (at + by + TEMPLATES.length) % TEMPLATES.length].look);
    }
    function dice() {
      const c = {};
      for (const { id, list } of PARTS) c[id] = Math.floor(Math.random() * list(c).length);
      set(writeLook(c));
    }

    $('fLook').onclick = () => { before = look; show(); if (document.activeElement) document.activeElement.blur(); box.showModal(); };
    $('lookBack').onclick = () => template(-1);
    $('lookNext').onclick = () => template(1);
    $('lookDice').onclick = dice;
    $('lookDone').onclick = () => box.close();
    // Auch Escape und die Zurück-Geste behalten, was zu sehen ist.
    box.addEventListener('close', () => {
      if (look === before) return;
      keep(KEY, { look });
      showButton();
      changed(look);
    }, { signal });
    let from = null;
    const stage = $('lookStage');
    stage.onpointerdown = (e) => { from = { x: e.clientX, y: e.clientY }; stage.setPointerCapture(e.pointerId); };
    stage.onpointerup = (e) => {
      const dx = from ? e.clientX - from.x : 0;
      if (from && Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(e.clientY - from.y)) template(dx < 0 ? 1 : -1);
      from = null;
    };
    stage.onpointercancel = () => { from = null; };
    showButton();
    return { get look() { return look; } };
  }

  Object.assign(BJ, { looks, LOOK_TEMPLATES: TEMPLATES });
}
