// Würfel, Becher und Deckel fürs Schocken. Die Farben liefert der Stil.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, raster, ell } = BJ;
  const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  const SMALL_DIE = 12;
  const BIG_DIE = 19;

  // Würfel schräg von oben: Oberseite mit Augen, darunter ein Streifen Vorderseite.
  function die(value, size, { face, light, side, line, pip, one }) {
    const deep = size > 14 ? 4 : 2;
    const p = new Pix(size, size + deep);
    p.rect(1, 0, size - 2, size + deep, line);
    p.rect(0, 1, size, size + deep - 2, line);
    p.rect(1, size - 1, size - 2, deep, side);
    p.rect(1, 1, size - 2, size - 2, face);
    p.rect(1, 1, size - 2, 1, light);
    p.rect(1, 1, 1, size - 2, light);
    const mid = Math.floor(size / 2);
    const step = size > 14 ? 5 : 3;
    const dot = size > 14 ? 3 : 2;
    for (const [dx, dy] of PIPS[value]) {
      const d = value === 1 ? dot + (size > 14 ? 2 : 1) : dot;
      const x = mid + dx * step - (d >> 1);
      const y = mid + dy * step - (d >> 1);
      const color = value === 1 ? one : pip;
      if (d > 2) { p.rect(x + 1, y, d - 2, d, color); p.rect(x, y + 1, d, d - 2, color); } else p.rect(x, y, d, d, color);
    }
    return p.canvas();
  }

  // Umgestülpter Becher: Boden oben, Rand unten auf dem Tisch.
  function cup(scale, { body, rim }) {
    const w = Math.ceil(27 * scale);
    const h = Math.ceil(33 * scale);
    const p = new Pix(w, h);
    const wall = {
      ramp: body,
      at(u, v, px) {
        const t = v / 25;
        const half = 9 + 3.6 * t;
        const a = u / half;
        if (Math.abs(a) >= 1) return null;
        const y = v - 3.6 * Math.sqrt(1 - a * a);
        if (y < 0 || y > 25) return null;
        const side = half - Math.abs(u) < px;
        const band = y > 21;
        const seam = Math.abs(y - 4) < 0.5 && Math.floor(u) & 1;
        return { ramp: band ? rim : body, nx: a * 0.93, ny: 0, edge: side || 25 - y < px || (y > 20.4 && y <= 21), bias: band ? 0.3 : seam ? 1.6 : 0 };
      },
    };
    raster(p, [wall, ell(0, 0, 9, 3.6, body, { bias: 1.1 })], { ox: 13.5 * scale, oy: 4 * scale, scale });
    return { img: p.canvas(), ox: Math.round(13.5 * scale), h };
  }

  // Bierdeckel, flach auf dem Tisch
  function lid({ face, ring, line, side }) {
    const p = new Pix(17, 12);
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 17; x++) {
        const d = (cy) => Math.hypot((x - 8) / 8.4, (y - cy) / 4.9);
        const top = d(4.5);
        if (top <= 1) p.set(x, y, top > 0.87 ? line : top > 0.62 ? ring : face);
        else if (d(6.5) <= 1) p.set(x, y, d(6.5) > 0.9 ? line : side);
      }
    }
    p.rect(7, 4, 3, 1, line);
    p.rect(8, 3, 1, 3, line);
    return p.canvas();
  }

  function makeDice(pal) {
    const set = (size) => Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [n, die(n, size, pal.die)]));
    return { small: set(SMALL_DIE), big: set(BIG_DIE), cup: cup(1, pal.cup), bigCup: cup(1.55, pal.cup), lid: lid(pal.lid) };
  }

  Object.assign(BJ, { makeDice, SMALL_DIE, BIG_DIE });
}
