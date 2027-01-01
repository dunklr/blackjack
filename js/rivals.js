// Zeichnet die Gegner als Brustbild aus einfarbigen Flächen mit hartem Licht von der Seite, in die sie schauen.
// Die Figuren stehen je Stil in js/figures/. x: -48..47 (Mitte 0), y: 0 (oben) .. 97 (Tischkante), darunter verschwindet alles.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix } = BJ;
  const W = 96;
  const H = 98;
  const P = 16; // Rand um das Bild, damit Kanten am Bildrand nicht als Umriss zählen
  const GW = W + 2 * P;
  const GH = H + 2 * P;

  // Weiche Kurve durch alle Punkte
  const curve = (pts, closed = true) => {
    const out = [], n = pts.length, at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let k = 0; k < 8; k++) {
        const t = k / 8, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
        out.push([q(0), q(1)]);
      }
    }
    if (!closed) out.push(pts[n - 1]);
    return out;
  };

  // Eine Form ist eine Liste von Punkten oder eine Funktion (x, y) => innen?
  class Art {
    // state: { blink, talk }
    constructor(state = {}) { this.st = state; this.b = new Array(GW * GH).fill(null); }
    mask(shape, smooth = true) {
      const m = new Uint8Array(GW * GH);
      let inside = shape;
      let box = [-Infinity, Infinity, -Infinity, Infinity];
      if (Array.isArray(shape)) {
        const p = smooth ? curve(shape) : shape;
        const [xs, ys] = [p.map((q) => q[0]), p.map((q) => q[1])];
        box = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        inside = (x, y) => {
          let io = false;
          for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) io = !io;
          return io;
        };
      } else if (shape.box) box = shape.box;
      const from = (v, off) => Math.max(0, Math.floor(v + off) - 1);
      const to = (v, off, max) => Math.min(max, Math.ceil(v + off) + 1);
      for (let j = from(box[2], P); j < to(box[3], P, GH); j++) {
        for (let i = from(box[0], P + W / 2); i < to(box[1], P + W / 2, GW); i++) if (inside(i + 0.5 - P - W / 2, j + 0.5 - P)) m[j * GW + i] = 1;
      }
      return m;
    }
    // Fläche füllen. o.s: false lässt die Kanten gerade, o.m: nur innerhalb dieser Maske, o.l: Farbe des Umrisses
    F(shape, color, o = {}) {
      const m = this.mask(shape, o.s !== false);
      if (o.l) this.outline(m, o.l);
      for (let i = 0; i < m.length; i++) if (m[i] && (!o.m || o.m[i])) this.b[i] = color;
      return m;
    }
    // Linie mit Breite w
    L(pts, w, color, o = {}) {
      const p = o.s === false ? pts : curve(pts, false);
      const [xs, ys] = [p.map((q) => q[0]), p.map((q) => q[1])];
      const line = (x, y) => {
        for (let i = 1; i < p.length; i++) {
          const dx = p[i][0] - p[i - 1][0];
          const dy = p[i][1] - p[i - 1][1];
          const t = Math.max(0, Math.min(1, ((x - p[i - 1][0]) * dx + (y - p[i - 1][1]) * dy) / (dx * dx + dy * dy || 1)));
          if (Math.hypot(x - p[i - 1][0] - dx * t, y - p[i - 1][1] - dy * t) <= w / 2) return true;
        }
        return false;
      };
      line.box = [Math.min(...xs) - w, Math.max(...xs) + w, Math.min(...ys) - w, Math.max(...ys) + w];
      return this.F(line, color, o);
    }
    // Rechteck aus ganzen Bildpunkten
    R(x, y, w, h, color, m) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const q = (j + P) * GW + i + P + W / 2; if (!m || m[q]) this.b[q] = color; } }
    get shape() { return Uint8Array.from(this.b, (c) => (c ? 1 : 0)); }
    outline(m, color) { for (let i = GW + 1; i < m.length - GW - 1; i++) if (!m[i] && (m[i - 1] || m[i + 1] || m[i - GW] || m[i + GW])) this.b[i] = color; }
    // Dunkler Umriss um die ganze Figur
    hull() { this.outline(this.shape, '#08060c'); }
    // Farbiges Gegenlicht an der Schattenkante, ab Höhe top
    rim(color, top) {
      const m = this.shape;
      for (let i = 0; i < m.length; i++) if (m[i] && !m[i + 1] && Math.floor(i / GW) - P >= top && i % GW - P - W / 2 > -2) this.b[i] = color;
    }
    // Nach unten hin in Nebel auflösen
    fog(top) { for (let y = top; y < 100; y++) for (let x = -48; x < 48; x++) if (((x * 7 + y * 13) % 11 + 11) % 11 < (y - top + 1) * 0.5) this.b[(y + P) * GW + x + P + W / 2] = null; }
    // down: so viel tiefer sitzt die Figur, flip: gespiegelt
    canvas() {
      const p = new Pix(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = this.b[(y - (this.down || 0) + P) * GW + x + P]; if (c) p.set(this.flip ? W - 1 - x : x, y, c); }
      return p.canvas();
    }
  }

  // --- Baukasten für die Figuren ---
  const f = { s: false }; // gerade Kanten
  const ell = (cx, cy, rx, ry = rx) => Object.assign((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, { box: [cx - rx, cx + rx, cy - ry, cy + ry] });
  const sym = (half) => [...half, ...half.slice().reverse().filter(([x]) => x !== 0).map(([x, y]) => [-x, y])]; // rechte Hälfte ergänzen
  const two = (fn) => { fn(-1); fn(1); };
  const mirrored = (draw) => (a) => { a.flip = true; draw(a); };

  // Kopf, halb nach links gedreht. r: Farbreihe aus fünf Tönen. soft: weichere Züge. wd: Breite, tilt: Neigung der Brauen.
  function faceSide(a, r, { wd = 1, dy = 0, chin = 0, soft = false, jaw = soft ? -2 : 0, nose = 1, iris = '#f4e2c0', lip, brow = r[0], tilt = 0, gaunt = 0, neck = true, far = true, near = true, lid = 0, line = 0 } = {}) {
    const X = (x) => x * wd, t = (pts) => pts.map(([x, y]) => [X(x), y + dy + (y > 50 ? chin * (y - 50) / 11 : 0)]);
    const f = (pts, c, o) => a.F(t(pts), c, { s: false, ...o });
    if (neck) { f([[-6, 54], [11, 46], [15, 66], [3, 77], [-7, 67]], r[1]); f([[-6, 54], [11, 46], [13, 56], [3, 65], [-7, 65]], r[0]); f([[-7, 66], [-3, 66], [0, 75], [-7, 67]], r[2]); }
    // Kopf
    const m = f([[-8, 15], [4, 12], [14, 18], [17, 29], [14, 42], [11 + jaw, 50], [2 + jaw, 58], [-4, 61], [-9, 60], [-12, 54], [-14, 49], [-16, 42], [-14.5, 37], [-15.5, 32], [-14, 23]], r[2]);
    const on = { m };
    // Schattenseite
    f([[6, 10], [7, 24], [4.5, 33], [7, 40], [4, 46], [6, 51], [0, 57], [-4, 63], [20, 66], [24, 10]], r[1], on);
    f([[11, 36], [13, 46], [6, 55], [0, 59], [-2, 64], [22, 64], [22, 30]], soft ? r[1] : r[0], on); if (soft) f([[12, 47], [6, 55.5], [0, 59.5], [-2, 64], [22, 64], [22, 44]], r[0], on);
    // Licht auf Stirn, Wange, Kinn
    f([[-11, 20], [-1, 17], [2, 25], [-1, 31], [-13, 31]], r[3], on);
    f([[-3, 41], [3, 42], [0, 47], [-3, 49]], r[3], on);
    f([[-15, 41], [-11, 42], [-12, 48], [-15, 46]], r[3], on);
    f([[-9, 55], [-5, 55.5], [-5, 59], [-8, 59]], r[3], on);
    if (gaunt) f([[-2, 47], [5, 43], [3, 51], [-3, 56]], r[1], on);
    // Ohr
    f([[9, 36], [13, 34], [14, 39], [11, 45], [9, 43]], r[2]); f([[10.5, 38], [12.5, 37], [11.5, 42]], r[0]);
    // Augenhöhlen
    if (far && !soft) f(soft ? [[-14, 35], [-9.5, 35], [-9.5, 39], [-13, 39]] : [[-15, 33], [-8.5, 34], [-9, 40], [-13.5, 40]], r[1], on);
    if (near && !soft) f(soft ? [[-4, 35], [4, 34], [5, 38], [-3, 39.5]] : [[-5, 34], [5, 33], [6, 38], [2, 41], [-4, 40]], r[1], on);
    // Nase
    if (soft) {
      f([[-8, 35], [-6.4, 35], [-5.6, 42], [-5, 45], [-8, 46.4], [-11.2, 45], [-9.4, 41]], r[3]);
      f([[-6.6, 38], [-5.4, 41], [-4, 45], [-6, 46.6], [-10, 46.6], [-7, 45]], r[1]);
      a.R(Math.round(X(-10.2)), Math.round(43 + dy), 1, 2, r[4]);
    } else {
    const n = nose;
    f([[-8.5, 33], [-5, 33], [-4, 41], [-3, 46.5], [-9, 48], [-10 - 2.6 * n, 46], [-9.5 - n, 42]], r[3]);
    f([[-6, 33], [-4.4, 33], [-3.5, 41], [-1.8, 46], [-4, 48.3], [-9 - n, 47.6], [-5.5, 45]], r[1]);
    f([[-4, 46], [-3, 48.5], [-9 - n, 48.6], [-8, 47.2]], r[0]);
    a.R(Math.round(X(-9.6 - n)), Math.round(43 + dy), 2, 2, r[4]);
    }
    // Augen
    const ey = 37 + dy, e = (x, w) => {
      const x0 = Math.round(X(x));
      a.R(x0, ey - 1, w, 1, r[0]);
      if (!a.st.blink) { a.R(x0, ey, w, soft ? 3 : 2, '#f4e8d4'); a.R(x0 + (w > 4 ? 1 : 0), ey, soft && w > 4 ? 3 : 2, soft ? 3 : 2, iris); a.R(x0 + (w > 4 ? 1 : 0), ey, 1, 1, '#140b14'); if (lid) a.R(x0, ey, w, 1, r[1]); if (soft) a.R(x0 + w, ey - 2, 2, 1, r[0]); }
      a.R(x0, ey + (soft && !a.st.blink ? 3 : 2), w - 1, 1, soft ? r[1] : r[0]);
    };
    if (far) e(-13, 4); if (near) e(-3, 6);
    // Brauen
    const b = tilt, bw = soft ? 1.3 : 2.4;
    if (far) a.L(t([[-15, 33 - b * 0.4], [-9, 33 + b]]), bw, brow, { s: false });
    if (near) a.L(t([[-4.5, 33 + b], [0, 32], [6, 33 - b * 0.4]]), bw, brow, { s: false });
    // Mund
    const my = Math.round(52 + dy + chin * 0.2);
    if (a.st.talk) { a.R(Math.round(X(-11)), my - 1, 8, 4, r[0]); a.R(Math.round(X(-10)), my - 1, 5, 1, '#e9dcc4'); }
    else {
      if (lip) { f([[-12, 52], [-9, 50.3], [-7.5, 51], [-6, 50.3], [-2, 52], [-6, 55], [-9.5, 55]], lip); }
      a.L([[X(-12), my], [X(-8), my + 0.6 + line], [X(-2), my]], 1.2, r[0], { s: false });
      if (!lip) a.L([[X(-10), my + 2.4], [X(-5), my + 2.4]], 1, r[1], { s: false });
    }
    return m;
  }
  // Oberkörper dazu
  function bodySide(a, r, { w = 42, y = 70, slope = 0 } = {}) {
    const m = a.F([[-9, y - 7], [-22, y - 2 + slope], [-w + 4, y + 7 + slope], [-w, y + 18], [-w - 1, 112], [w, 112], [w - 1, y + 16], [w - 8, y + 4 + slope], [18, y - 4], [10, y - 9]], r[2], { s: false });
    const on = { m, s: false };
    a.F([[8, y - 12], [6, y + 8], [12, 112], [60, 112], [60, y - 12]], r[1], on);
    a.F([[w - 12, y + 12], [w - 16, 112], [60, 112], [60, y + 8]], r[0], on);
    a.F([[-22, y - 2 + slope], [-w + 4, y + 7 + slope], [-w, y + 18], [-w + 4, y + 20], [-w + 9, y + 11 + slope], [-16, y + 4]], r[3], on);
    a.F([[-w + 12, y + 16], [-w + 14, 112], [-w + 8, 112]], r[0], on);
    return m;
  }
  // Kopf von vorn, das Licht kommt von links
  function faceFront(a, r, { wd = 1, chin = 0, jaw = 0, soft = false, nose = 1, iris, lip, brow = r[0], tilt = 0, left = true, right = true, ears = true } = {}) {
    const t = (p) => p.map(([x, y]) => [x * wd, y + (y > 50 ? chin * (y - 50) / 11 : 0)]), F = (p, c, o) => a.F(t(p), c, { s: false, ...o });
    F([[-9, 50], [9, 50], [11, 67], [1, 79], [-9, 67]], r[1]); F([[-9, 50], [9, 50], [10, 61], [2, 69], [-9, 62]], r[0]); F([[-9, 64], [-5, 66], [-1, 76], [-9, 67]], r[2]);
    if (ears) { F([[-14, 36], [-18, 35], [-18.5, 41], [-15, 47]], r[3]); F([[14, 36], [18, 35], [18.5, 41], [15, 47]], r[1]); a.R(Math.round(-17 * wd), 38, 1, 5, r[1]); }
    const j = jaw, m = F(sym([[0, 12], [9, 14], [14.5, 21], [16, 32], [15, 43], [11.5 + j, 53], [5.5 + j, 60], [0, 61]]), r[2]), on = { m };
    F([[3, 8], [5, 24], [2, 33], [3, 41], [7, 46], [5, 55], [1, 64], [24, 64], [24, 8]], r[1], on);
    F([[14, 20], [12, 34], [13, 44], [7, 55], [3, 58], [0, 64], [24, 64], [24, 20]], soft ? r[1] : r[0], on); if (soft) F([[16, 40], [8, 55], [3, 59], [0, 64], [24, 64], [24, 40]], r[0], on);
    F([[-12, 20], [-2, 16], [1, 24], [-1, 31], [-15, 31]], r[3], on); F([[-15, 42], [-5, 42], [-6, 47], [-12, 50]], r[3], on); F([[-5, 56], [0, 55.5], [0, 60], [-4, 60]], r[3], on); F([[5, 42], [11, 41], [8, 47]], r[2], on);
    if (!soft) two((k) => F([[k * 3, 34], [k * 13, 33], [k * 12, 40], [k * 5, 41]], k < 0 ? r[1] : r[0], on));
    if (soft) { F([[-1.5, 36], [0.5, 36], [1, 44], [0, 46], [-3, 45.4], [-2.4, 42]], r[3]); F([[0.5, 37], [1.4, 37], [3.2, 45], [0, 47], [-2.5, 46.2], [0.4, 45]], r[1]); a.R(-2, 43, 1, 2, r[4]); }
    else { F([[-2.5, 33], [0.3, 33], [0.3, 47], [-4 * nose, 46.5], [-3.4 * nose, 43]], r[3]); F([[0.3, 33], [2, 33], [4 * nose, 45], [3, 48], [0.3, 48]], r[0]); F([[-4 * nose, 46.5], [0, 46.6], [0, 48.6], [-2, 48.6]], r[1]); a.R(-2, 43, 2, 2, r[4]); }
    const eye = (k) => {
      const x = k < 0 ? Math.round(-10.5 * wd) : Math.round(10.5 * wd) - 6, h = soft ? 3 : 2;
      a.R(x, 36, 6, 1, r[0]); if (soft) a.R(k < 0 ? x - 1 : x + 6, 35, 1, 1, r[0]);
      if (!a.st.blink) { a.R(x, 37, 6, h, '#f4e8d4'); a.R(x + 2, 37, soft ? 3 : 2, h, iris); a.R(x + 2, 37, 1, 1, '#140b14'); } else a.R(x, 37, 6, h, r[1]);
      a.R(x + (k < 0 ? 1 : 0), 37 + h, 5, 1, soft ? r[1] : r[0]);
      a.L(t([[k * 3.6, 33 + tilt], [k * 8, 31.6], [k * 13, 33 - tilt * 0.4]]), soft ? 1.3 : 2.4, brow, f);
    };
    if (left) eye(-1); if (right) eye(1);
    if (a.st.talk) { a.R(-4, 51, 8, 4, r[0]); a.R(-3, 51, 5, 1, '#e9dcc4'); }
    else { if (lip) { a.F([[-5, 52], [-2, 50.3], [0, 51], [2, 50.3], [5, 52], [2, 55], [-2, 55]], lip, f); a.F([[0, 53], [5, 52], [2, 55], [0, 55]], r[1], f); } a.L([[-5, 52], [0, 52.6], [5, 51.6]], 1.2, r[0], f); }
    return m;
  }
  const bodyFront = (a, r, { w = 40, y = 70 } = {}) => {
    const m = a.F(sym([[0, y - 8], [10, y - 7], [20, y - 3], [w - 5, y + 6], [w, y + 16], [w + 1, 112], [0, 112]]), r[2], f), on = { m, s: false };
    a.F([[3, y - 9], [6, y + 10], [5, 112], [60, 112], [60, y - 9]], r[1], on); a.F([[w - 10, y + 12], [w - 12, 112], [60, 112], [60, y + 6]], r[0], on);
    a.F([[-20, y - 3], [-w + 5, y + 6], [-w, y + 16], [-w + 5, y + 19], [-w + 10, y + 10], [-15, y + 4]], r[3], on); a.F([[-w + 12, y + 16], [-w + 14, 112], [-w + 8, 112]], r[0], on); return m;
  };
  // Weste, Kragen und Fliege von vorn
  const vest = (a, r, y = 66) => { a.F([[-13, y], [-21, y + 9], [-22, 112], [22, 112], [21, y + 9], [13, y], [3, y + 24], [-3, y + 24]], r[2], f); a.F([[13, y], [21, y + 9], [22, 112], [1, 112], [1, y + 24], [3, y + 24]], r[1], f); a.F([[-13, y], [-21, y + 9], [-20, y + 14], [-9, y + 14]], r[3], f); };
  const collar = (a, r, y = 64) => { a.F([[-13, y], [-8, y - 2], [0, y + 13], [-4, y + 20], [-13, y + 10]], r[3], f); a.F([[13, y], [8, y - 2], [0, y + 13], [4, y + 20], [13, y + 10]], r[1], f); };
  const bow = (a, r, y = 79) => { a.F([[0, y], [-10, y - 6], [-10, y + 6]], r[3], f); a.F([[0, y], [10, y - 6], [10, y + 6]], r[1], f); a.R(-2, y - 3, 4, 6, r[2]); };


  // Liefert Bilder für offen, geblinzelt und sprechend. (ox, oy) ist die Mitte der Tischkante.
  function makeRival(draw) {
    const make = (state) => { const a = new Art(state); draw(a); return a.canvas(); };
    return { open: make({}), blink: make({ blink: true }), talk: make({ talk: true }), ox: W / 2, oy: H };
  }

  // Halb so groß, für die Köpfe am Tischrand: je vier Bildpunkte gemittelt, der Umriss bleibt hart.
  function halve(img) {
    const from = img.getContext('2d').getImageData(0, 0, img.width, img.height).data;
    const [w, h] = [img.width >> 1, img.height >> 1];
    const out = new Pix(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const four = [0, 4, img.width * 4, img.width * 4 + 4].map((d) => (y * 2 * img.width + x * 2) * 4 + d).filter((i) => from[i + 3]);
        if (four.length < 2) continue;
        out.d.set([0, 1, 2].map((c) => four.reduce((n, i) => n + from[i + c], 0) / four.length).concat(255), (y * w + x) * 4);
      }
    }
    return out.canvas();
  }

  // Wie ein Gegner in Meldungen heißt: „der Ritter“, aber „Anselm“. big: am Satzanfang.
  const upper = (s) => s[0].toUpperCase() + s.slice(1);
  const called = (rival, big) => (rival.der ? `${big ? 'Der' : 'der'} ${rival.short}` : rival.short);

  Object.assign(BJ, { upper, called, makeRival, halve, PORTRAIT: { ell, sym, two, mirrored, faceSide, bodySide, faceFront, bodyFront, vest, collar, bow } });
}
