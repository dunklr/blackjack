// Zeichnet einen Gegner als Brustbild, die Formen liefert der Stil. Ursprung unten in der Mitte (Tischkante), nach oben negativ.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, RAMPS, raster, blob } = BJ;
  const W = 96;
  const H = 98;
  const X = 48;

  // Gerötete Haut für Nasen, Wangen und Lippen
  RAMPS.blush = ['#3b1a1c', '#7d2f30', '#b9503f', '#dd7a5b', '#f0a07f', '#fccbaa'];

  // --- Baukasten für die Figuren ---
  const both = (fn) => [fn(-1), fn(1)];

  // Kopf aus einem Stück. w: halbe Breite, top: Scheitel, jaw: halbe Kieferbreite, chin: Kinnspitze.
  function head(ramp, { w = 15, top = -80, jaw = 10, chin = -39, nose = 2.6, noseY = -53, cheek = 1.4, brow = 1.2, socket = 2, detail } = {}) {
    const limbs = [[0, top + w, 0, -61, w - 1, w - 1], [0, -58, 0, -53, w - 2, jaw + 1.5], [0, -53, 0, chin - jaw * 0.72, jaw + 0.5, jaw * 0.72]];
    const bumps = [
      [0, noseY - 6, 2.4, nose * 0.7], [0, noseY - 2, 2.6, nose], [0, noseY + 0.5, 3, nose * 0.9],
      [0, chin - 3, 4, 1.4], [0, -47, 4.5, 0.7],
      ...both((k) => [k * 8, -65, 4.6, brow]), ...both((k) => [k * 8, -58.5, 4, -socket]), ...both((k) => [k * 10, -52, 4.6, cheek]),
    ];
    return blob(limbs, bumps, ramp, {
      bevel: w * 0.95, melt: 4,
      detail(u, v, d) {
        // Schatten unter Nase und Unterlippe
        const under = v - noseY - 2.6;
        const shade = under > 0 && under < 1.3 && Math.abs(u) < 2.8 ? { bias: -1.7 } : Math.abs(v - chin + 6) < 0.6 && Math.abs(u) < 3 ? { bias: -0.8 } : null;
        return (detail && detail(u, v, d)) || shade;
      },
    });
  }

  // Oberkörper mit Nacken, Schultern und Armen als eine weiche Form. y: Höhe der Schultern, half: halbe Schulterbreite.
  function torso(ramp, { y = -18, half = 29, r = 10, neck = 7, belly = 24, arm = 10.5, detail } = {}) {
    const limbs = [
      [0, y + 6, 0, 14, belly - 2, belly], [0, y - 16, 0, y + 2, neck, neck + 6],
      ...both((k) => [k * 5, y - 7, k * half, y + 5, 7, r - 1]), ...both((k) => [k * half, y + 5, k * (half + 7), 16, r - 1, arm]),
    ];
    const bumps = [...both((k) => [k * 13, y + 8, 9, 1.6]), ...both((k) => [k * (half - 5), 0, 4, -3])];
    return blob(limbs, bumps, ramp, {
      bevel: 13, melt: 6,
      detail(u, v, d) {
        // Falte zwischen Arm und Brust
        const off = Math.abs(u) - (half - 6) - (v - y) * 0.1;
        if (v > y + 9 && Math.abs(off) < 0.7) return { bias: -2.2 };
        return detail ? detail(u, v, d) : null;
      },
    });
  }

  // Legt Stoff oder Haar auf eine Form: Wölbung wie base, aber nur wo inside(u, v) gilt.
  const wear = (base, inside, ramp, { bias = 0, line = true, detail } = {}) => ({
    ramp,
    at(u, v, px) {
      if (!inside(u, v)) return null;
      const hit = base.at(u, v, px);
      if (!hit) return null;
      const rim = !inside(u - px, v) || !inside(u + px, v) || !inside(u, v - px) || !inside(u, v + px);
      if (hit.edge || (rim && line === true)) return { nx: 0, ny: 0, edge: true };
      return { nx: hit.nx, ny: hit.ny, edge: false, bias: bias + (rim ? line || 0 : 0) + (detail ? detail(u, v) : 0) };
    },
  });

  // Auge 6 x 3 mit Lidstrich. heavy: das Lid hängt eine Zeile tiefer.
  function eye(pix, x, y, spec, blink) {
    const { eye: dark, iris = dark, lid, heavy, lash } = spec;
    if (blink) { pix.rect(x - 2, y - 1, 6, 2, lid); pix.rect(x - 2, y + 1, 6, 1, dark); return; }
    pix.rect(x - 2, y - 1, 6, 3, '#f2e6d2');
    pix.rect(x - 2, y - 1, 6, 1, '#cbb3a4'); // Schatten des Lids
    pix.rect(x, y - 1, 3, 3, iris);
    pix.rect(x + 1, y, 1, 1, dark);
    pix.set(x, y - 1, '#ffffff');
    pix.rect(x - 2, y - 2, 6, 1, dark);
    if (heavy) { pix.rect(x - 2, y - 2, 6, 1, lid); pix.rect(x - 2, y - 1, 6, 1, dark); }
    if (lash) pix.set(x + (x < X ? -3 : 4), y - 3, dark);
    pix.set(x - 2, y + 1, lid);
    pix.set(x + 3, y + 1, lid);
  }

  // Liefert Bilder für offen, geblinzelt und sprechend. (ox, oy) ist die Mitte der Tischkante.
  function makeRival(spec) {
    const base = new Pix(W, H);
    raster(base, spec.s, { ox: X, oy: H });
    const make = (blink, talk) => {
      const pix = new Pix(W, H);
      pix.d.set(base.d);
      for (const [ex, ey] of spec.eyes || []) eye(pix, X + ex, H + ey, spec, blink);
      for (const [ex, ey] of spec.glow || []) {
        if (blink) { pix.rect(X + ex, H + ey + 1, 2, 1, spec.glowColors[0]); continue; }
        pix.rect(X + ex - 1, H + ey, 4, 2, spec.glowColors[0]);
        pix.rect(X + ex, H + ey, 2, 2, spec.glowColors[1]);
      }
      if (spec.mouth) {
        // [Mitte, Höhe, Breite, Farbe, Lippe]
        const [mx, my, mw, col, lip] = spec.mouth;
        const x = X + mx - Math.floor(mw / 2);
        const y = H + my;
        if (talk) {
          pix.rect(x, y, mw, 3, col);
          pix.rect(x + 1, y, mw - 2, 1, '#e8dcc6');
          pix.rect(x + 1, y + 3, mw - 2, 1, lip || col);
        } else {
          pix.rect(x, y, mw, 1, col);
          if (lip) pix.rect(x + 1, y + 1, mw - 2, 1, lip);
          if (spec.smile) { pix.set(x - 1, y - 1, col); pix.set(x + mw, y - 1, col); }
        }
      }
      return pix.canvas();
    };
    return { open: make(false, false), blink: make(true, false), talk: make(false, true), ox: X, oy: H };
  }

  // Wie ein Gegner in Meldungen heißt: „der Ritter“, aber „Anselm“. big: am Satzanfang.
  const upper = (s) => s[0].toUpperCase() + s.slice(1);
  const called = (rival, big) => (rival.der ? `${big ? 'Der' : 'der'} ${rival.short}` : rival.short);

  Object.assign(BJ, { upper, called, makeRival, head, torso, wear, both });
}
