// Zeichnet einen Gegner als Brustbild, die Formen liefert der Stil. Ursprung unten in der Mitte (Tischkante), nach oben negativ.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, raster } = BJ;
  const W = 96;
  const H = 98;
  const X = 48;

  // Liefert Bilder für offen, geblinzelt und sprechend. (ox, oy) ist die Mitte der Tischkante.
  function makeRival(spec) {
    const make = (blink, talk) => {
      const pix = new Pix(W, H);
      raster(pix, spec.s, { ox: X, oy: H });
      for (const [ex, ey] of spec.eyes || []) {
        const x = X + ex;
        const y = H + ey;
        if (blink) { pix.rect(x - 1, y, 4, 2, spec.lid); pix.rect(x - 1, y + 1, 4, 1, spec.eye); }
        else {
          pix.rect(x - 1, y - 1, 4, 3, '#f6ecd6');
          pix.rect(x, y - 1, 2, 3, spec.eye);
          pix.rect(x - 1, y - 2, 4, 1, spec.eye);
          pix.set(x, y - 1, '#ffffff');
        }
      }
      for (const [ex, ey] of spec.glow || []) {
        if (blink) { pix.rect(X + ex, H + ey + 1, 2, 1, spec.glowColors[0]); continue; }
        pix.rect(X + ex - 1, H + ey, 4, 2, spec.glowColors[0]);
        pix.rect(X + ex, H + ey, 2, 2, spec.glowColors[1]);
      }
      if (spec.mouth) {
        const [mx, my, mw, col] = spec.mouth;
        pix.rect(X + mx - Math.floor(mw / 2), H + my, mw, talk ? 3 : 1, col);
      }
      return pix.canvas();
    };
    return { open: make(false, false), blink: make(true, false), talk: make(false, true), ox: X, oy: H };
  }

  BJ.makeRival = makeRival;
}
