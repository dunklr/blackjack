// Würfel, Becher und Deckel fürs Schocken. Die Farben liefert der Stil.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, raster, ell } = BJ;
  const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  const SMALL_DIE = 12;
  const BIG_DIE = 23;

  // Kleine Würfel der Gegner, schräg von oben: Oberseite mit Augen, darunter ein Streifen Vorderseite.
  function die(value, { face, light, side, line, pip, one }) {
    const size = SMALL_DIE;
    const p = new Pix(size, size + 2);
    p.rect(1, 0, size - 2, size + 2, line);
    p.rect(0, 1, size, size, line);
    p.rect(1, size - 1, size - 2, 2, side);
    p.rect(1, 1, size - 2, size - 2, face);
    p.rect(1, 1, size - 2, 1, light);
    p.rect(1, 1, 1, size - 2, light);
    for (const [dx, dy] of PIPS[value]) {
      const d = value === 1 ? 4 : 2;
      const x = 6 + dx * 3 - (d >> 1);
      const y = 6 + dy * 3 - (d >> 1);
      if (d > 2) { p.rect(x + 1, y, 2, 4, one); p.rect(x, y + 1, 4, 2, one); } else p.rect(x, y, d, d, pip);
    }
    return p.canvas();
  }

  // Deine großen Würfel: gewölbte Oberseite mit weichem Licht, dunklere Vorderseite, versenkte Augen.
  // ramp läuft von dunkel nach hell, glass gibt ihnen den Schimmer durchsichtiger Casinowürfel.
  const PIP = ['.###.', '#####', '#####', '#####', '.###.'];
  const EYE = ['..###..', '.#####.', '#######', '#######', '#######', '.#####.', '..###..'];
  function bigDie(value, { ramp, line, pip, one, glass }) {
    const size = BIG_DIE;
    const deep = 5;
    const p = new Pix(size, size + deep);
    // Abstand zum Rand eines abgerundeten Quadrats, das bei y0 beginnt
    const inside = (x, y, y0, r) => {
      const half = size / 2;
      const qx = Math.max(0, Math.abs(x + 0.5 - half) - (half - r));
      const qy = Math.max(0, Math.abs(y + 0.5 - y0 - half) - (half - r));
      return Math.min(r - Math.hypot(qx, qy), half - Math.abs(x + 0.5 - half), half - Math.abs(y + 0.5 - y0 - half));
    };
    const shade = (t, x, y) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(t + ((x + y) & 1 ? 0.2 : -0.2))))];
    for (let y = 0; y < size + deep; y++) {
      for (let x = 0; x < size; x++) {
        const top = inside(x, y, 0, 5);
        const base = inside(x, y, deep, 5);
        if (top <= 0 && base <= 0) continue;
        const slope = (x + y) / (2 * size); // Licht von links oben
        if (top <= 0) { p.set(x, y, base < 1 ? line : shade(1.7 - (x / size) * 1.2, x, y)); continue; }
        if (Math.min(top, y < size / 2 ? top : 9) < 1) { p.set(x, y, line); continue; }
        let t = 4.7 - slope * 1.5;
        if (top < 2.2) t = slope < 0.5 ? 5.5 : 2.6; // Kante: oben links hell, unten rechts dunkel
        else if (glass && slope > 0.62) t += (slope - 0.62) * 4; // Licht, das hinten wieder austritt
        p.set(x, y, shade(t, x, y));
      }
    }
    const stamp = (cx, cy, rows, [dark, mid, light]) => {
      const r = rows.length >> 1;
      rows.forEach((row, j) => [...row].forEach((ch, i) => {
        if (ch !== '#') return;
        const d = i + j - 2 * r;
        p.set(cx - r + i, cy - r + j, d < -r + 0.5 ? dark : d > r - 0.5 ? light : mid);
      }));
    };
    const mid = size >> 1;
    for (const [dx, dy] of PIPS[value]) stamp(mid + dx * 6, mid + dy * 6, value === 1 ? EYE : PIP, value === 1 ? one : pip);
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
    const set = (draw, colors) => Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [n, draw(n, colors)]));
    return { small: set(die, pal.die), big: set(bigDie, pal.bigDie), cup: cup(1, pal.cup), bigCup: cup(1.55, pal.cup), lid: lid(pal.lid) };
  }

  Object.assign(BJ, { makeDice, SMALL_DIE, BIG_DIE });
}
