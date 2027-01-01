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

  // --- Stoffe: soft ist die Weichheit der Übergänge, at(x, y) hellt auf oder dunkelt ab ---
  const wave = (v) => Math.sin(v);
  const noise = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5; return n - Math.floor(n) - 0.5; };
  const fold = (x, y) => wave(x * 0.34 + wave(y * 0.13) * 1.6) * 0.3;
  const GRAIN = {
    skin: { soft: 0.75, at: (x, y) => noise(x >> 1, y >> 1) * 0.22 },
    hair: { soft: 0.6, at: (x, y) => wave(x / (y + 40) * 80 + wave(y * 0.16) * 0.9) * 0.5 }, // Strähnen fallen vom Scheitel nach unten
    beard: { soft: 0.6, at: (x, y) => wave(x * 1.35 + wave(y * 0.28) * 1.3) * 0.45 },
    cloth: { soft: 0.7, at: (x, y) => fold(x, y) + (y % 2 && x % 2 ? -0.1 : 0) },
    wool: { soft: 0.7, at: (x, y) => fold(x, y) * 1.2 + noise(x, y) * 0.5 },
    fur: { soft: 0.6, at: (x, y) => wave(x * 1.1 + y * 0.7) * wave(y * 0.8 - x * 0.2) * 0.6 },
    leather: { soft: 0.7, at: (x, y) => noise(x, y >> 1) * 0.55 },
    metal: { soft: 0.85, at: (x, y, t) => (t > 2.7 ? 0.35 : 0) + (noise(3, y) > 0.34 ? 0.25 : 0) + noise(x, y) * 0.15 },
    wood: { soft: 0.6, at: (x, y) => wave(x * 1.7 + wave(y * 0.15) * 2) * 0.4 },
    bone: { soft: 0.8, at: (x, y) => noise(x >> 1, y) * 0.3 },
    rust: { soft: 0.75, at: (x, y) => noise(x >> 1, y >> 1) * 0.6 + noise(x, y) * 0.3 },
    scales: { soft: 0.75, at: (x, y) => ((x + (Math.floor(y / 3) & 1) * 2) % 4 === 0 && y % 3 !== 0 ? -0.35 : y % 3 === 0 ? -0.2 : 0.15) },
    feather: { soft: 0.6, at: (x, y) => { const row = Math.floor(y / 4); const u = ((x + (row & 1) * 3) % 6 + 6) % 6 - 2.5; return y % 4 === Math.round(3 - Math.abs(u) * 0.9) ? -0.5 + noise(x >> 2, y >> 2) * 0.7 : 0.1 + noise(x, y) * 0.3; } },
    enamel: { soft: 0.85, at: (x, y) => noise(x, y) * 0.18 + (noise(x >> 2, y >> 2) > 0.44 ? -0.3 : 0) },
    curls: { soft: 0.8, at: (x, y) => wave(x * 1.2) * wave(y * 1.2) * 0.35 },
    gills: { soft: 0.6, at: (x, y) => wave(x * 1.5 + y) * 0.25 },
    petal: { soft: 0.8, at: () => 0 },
    down: { soft: 0.7, at: (x, y) => wave(x * 0.9 - y * 1.4) * 0.35 },
    beak: { soft: 0.85, at: (x, y) => wave(y * 1.1 + x * 0.3) * 0.18 },
    clay: { soft: 0.8, at: (x, y) => noise(x, y) * 0.3 },
    cactus: { soft: 0.7, at: (x) => (x % 3 === 0 ? -0.5 : 0.1) },
    glass: { soft: 0.9, at: () => 0 },
  };
  // Umkreis, über den finish() mittelt: Abstand im Puffer, Gewicht für den nahen und den weiten Verlauf
  const [REACH, NEAR, FAR] = [[], [], []];
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) { const d = x * x + y * y; if (d <= 38) { REACH.push(y * GW + x); NEAR.push(Math.exp(-d / 3.5)); FAR.push(Math.exp(-d / 30)); } }
  const mixed = new Map();
  function between(a, b) {
    const id = a + b;
    if (!mixed.has(id)) mixed.set(id, '#' + [1, 3, 5].map((i) => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join(''));
    return mixed.get(id);
  }

  // Eine Form ist eine Liste von Punkten oder eine Funktion (x, y) => innen?
  class Art {
    // state: { blink, talk }
    constructor(state = {}) { this.st = state;
      this.b = new Array(GW * GH).fill(null); // Farbe je Bildpunkt
      this.k = new Array(GW * GH).fill(null); // Stoff je Bildpunkt, siehe GRAIN
      this.kind = null;
      this.tones = new Map(); // Farbe => [Farbreihe, Stufe, Stoff]
    }
    // Welche Farbreihe aus welchem Stoff ist: { cloth: [LINEN], skin: [SKIN] }. Nur diese Farben schattiert finish().
    wear(stuff) { for (const kind in stuff) for (const row of stuff[kind]) row.forEach((c, i) => { if (c && !this.tones.has(c)) this.tones.set(c, [row, i, kind]); }); }
    // Ab hier ein anderer Stoff in denselben Farben, ohne Angabe wieder der übliche
    as(kind = null) { this.kind = kind; }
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
      for (let i = 0; i < m.length; i++) if (m[i] && (!o.m || o.m[i])) { this.b[i] = color; this.k[i] = this.kind || this.tones.get(color)?.[2] || null; }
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
    R(x, y, w, h, color, m) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const q = (j + P) * GW + i + P + W / 2; if (!m || m[q]) { this.b[q] = color; this.k[q] = null; } } }
    get shape() { return Uint8Array.from(this.b, (c) => (c ? 1 : 0)); }
    outline(m, color) { for (let i = GW + 1; i < m.length - GW - 1; i++) if (!m[i] && (m[i - 1] || m[i + 1] || m[i - GW] || m[i + GW])) { this.b[i] = color; this.k[i] = null; } }
    // Dunkler Umriss um die ganze Figur
    hull() { this.outline(this.shape, '#08060c'); }
    // Farbiges Gegenlicht an der Schattenkante, ab Höhe top
    rim(color, top) {
      const m = this.shape;
      for (let i = 0; i < m.length; i++) if (m[i] && !m[i + 1] && Math.floor(i / GW) - P >= top && i % GW - P - W / 2 > -2) { this.b[i] = color; this.k[i] = null; }
    }
    // Nach unten hin in Nebel auflösen
    fog(top) { for (let y = top; y < 100; y++) for (let x = -48; x < 48; x++) if (((x * 7 + y * 13) % 11 + 11) % 11 < (y - top + 1) * 0.5) this.b[(y + P) * GW + x + P + W / 2] = null; }
    // Feinarbeit: weiche Übergänge zwischen den Flächen, Schatten unter Kanten und die Struktur des Stoffs, gerastert wie bei den Händen.
    // Linien, Augen und alles aus R() bleiben, wie sie sind.
    finish() {
      const { b, k } = this;
      const look = b.map((c) => (c && this.tones.get(c)) || null);
      const same = (i, j) => b[i] === b[j] && k[i] === k[j];
      const stuffs = []; // Farbreihe und Stoff zusammen, ihr Platz hier ist die Nummer in area
      const area = new Int16Array(b.length).fill(-1); // -1: keine Fläche, bleibt unberührt
      const tone = new Float32Array(b.length);
      for (let i = 0; i < b.length; i++) {
        if (!look[i] || !k[i] || ![1, -1].some((h) => [GW, -GW].some((v) => same(i, i + h) && same(i, i + v) && same(i, i + h + v)))) continue;
        const [row, step] = look[i];
        let n = stuffs.findIndex((s) => s[0] === row && s[1] === k[i]);
        if (n < 0) n = stuffs.push([row, k[i]]) - 1;
        area[i] = n;
        tone[i] = step;
      }
      const out = b.slice();
      for (let i = 0; i < b.length; i++) {
        const mine = area[i];
        if (mine < 0) continue;
        const row = stuffs[mine][0];
        const step = tone[i];
        const x = i % GW - P - W / 2;
        const y = Math.floor(i / GW) - P;
        if (y > H) break;
        let [near, nearW, far, farW] = [0, 0, 0, 0];
        for (let n = 0; n < REACH.length; n++) {
          const j = i + REACH[n];
          if (area[j] !== mine) continue;
          near += tone[j] * NEAR[n]; nearW += NEAR[n];
          far += tone[j] * FAR[n]; farW += FAR[n];
        }
        const grain = GRAIN[k[i]];
        let t = step * (1 - grain.soft) + (near / nearW * 0.55 + far / farW * 0.45) * grain.soft;
        // Licht von links oben: Oberkanten fangen es ein, unter fremden Kanten liegt Schatten
        const other = (j) => area[j] >= 0 && area[j] !== mine;
        if (other(i - GW) || other(i - 1)) t -= 0.7;
        else if (other(i - 2 * GW) || other(i - GW - 1)) t -= 0.35;
        else if (other(i + GW) || other(i + 1) || !b[i - GW]) t += 0.4;
        t += grain.at(x, y, t);
        const q = Math.max(0, Math.min(row.length - 1, Math.round((t + ((x + y) & 1 ? 0.14 : -0.14)) * 2) / 2));
        out[i] = q % 1 ? between(row[q - 0.5], row[q + 0.5]) : row[q];
      }
      this.b = out;
    }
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
  // Feine Striche als flache Listen [x, y, x, y, …] und einzelne Punkte, beides nur auf schon Gemaltem
  const lines = (a, color, ...strokes) => strokes.forEach((s) => a.L(s.flatMap((v, i) => (i % 2 ? [] : [[v, s[i + 1]]])), 1, color, { m: a.b.slice() }));
  const dots = (a, color, ...spots) => spots.forEach(([x, y]) => a.R(x, y, 1, 1, color, a.b.slice()));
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
    const make = (state) => { const a = new Art(state); draw(a); a.finish(); return a.canvas(); };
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
  const called = (rival, big) => { const name = BJ.T(rival.der ? `der ${rival.short}` : rival.short); return big ? upper(name) : name; };

  Object.assign(BJ, { upper, called, makeRival, halve, PORTRAIT: { ell, sym, lines, dots, two, mirrored, faceSide, bodySide, faceFront, bodyFront, vest, collar, bow } });
}
