// Kleiner Pixel-Zeichner: Formen werden pro Pixel berechnet und auf feste Farbreihen gerundet.
// So bleiben auch gedrehte Hände scharf, weil nie ein fertiges Bild gedreht oder geglättet wird.
globalThis.BJ = globalThis.BJ || {};
{
  const RAMPS = {
    steel: ['#12131f', '#262a40', '#454d6d', '#7480a0', '#adbacb', '#eef4f0'],
    black: ['#07070d', '#14141f', '#232433', '#393b50', '#5d6078', '#a3a6b8'],
    nightsteel: ['#0a0a14', '#181a2a', '#2c304a', '#474e6a', '#717c9a', '#c0cede'],
    brass: ['#2b1410', '#6b3a1c', '#a8692a', '#dba043', '#f7d777', '#fff6c4'],
    skin: ['#3b1a1c', '#7a3b33', '#b3654a', '#d98f67', '#f0b88a', '#fbdcb0'],
    pale: ['#2c1a22', '#6a4146', '#a4705f', '#cf9d7e', '#e8c3a0', '#f8e2c4'],
    bone: ['#1b1722', '#4b4246', '#857866', '#bcae8c', '#e2d8b2', '#fbf6dc'],
    linen: ['#2a2026', '#574548', '#8b7568', '#bba68a', '#ddccaa', '#f3e8cb'],
    foam: ['#4a3a38', '#a08a78', '#cbb596', '#e6d6b4', '#f6ecd0', '#fffbec'],
    leather: ['#1a0d10', '#3a1d1a', '#5e3324', '#85502f', '#ab7440', '#cf9c5b'],
    habit: ['#150d12', '#2a1a1c', '#432a26', '#5f3e32', '#7d5640', '#9d7350'],
    shroud: ['#06060c', '#0f0f1a', '#1b1c2b', '#2b2d41', '#3f425b', '#5b5f7b'],
    red: ['#20070f', '#470f1c', '#75182a', '#a52a35', '#cf4a41', '#ec8060'],
    wood: ['#170b0e', '#2a1416', '#43221d', '#5f3426', '#7d4a30', '#9f6a3f'],
  };
  const rgbCache = new Map();
  function rgb(hex) {
    if (!rgbCache.has(hex)) {
      const n = parseInt(hex.slice(1), 16);
      rgbCache.set(hex, [n >> 16, (n >> 8) & 255, n & 255]);
    }
    return rgbCache.get(hex);
  }

  class Pix {
    constructor(w, h) {
      this.w = Math.round(w);
      this.h = Math.round(h);
      this.d = new Uint8ClampedArray(this.w * this.h * 4);
    }
    set(x, y, hex) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      const c = rgb(hex);
      const i = (y * this.w + x) * 4;
      this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = 255;
    }
    rect(x, y, w, h, hex) {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, hex);
    }
    // Muster aus Textzeilen; pal ordnet Zeichen Farben zu.
    bitmap(x, y, rows, pal, flip = false) {
      rows.forEach((row, j) => [...row].forEach((ch, i) => {
        if (pal[ch]) this.set(x + (flip ? row.length - 1 - i : i), y + j, pal[ch]);
      }));
    }
    canvas() {
      const c = document.createElement('canvas');
      c.width = this.w; c.height = this.h;
      c.getContext('2d').putImageData(new ImageData(this.d, this.w, this.h), 0, 0);
      return c;
    }
  }

  const LIGHT = [-0.52, -0.6, 0.61];

  // Zeichnet Formen in lokalen Koordinaten. (ox, oy) ist der Ursprung im Bild, angle die Drehung.
  // Jede Form liefert pro Punkt null oder { nx, ny, edge, bias }.
  function raster(pix, shapes, { ox, oy, angle = 0, scale = 1, halfWidth = Infinity, grain = 0.28 }) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const lx = LIGHT[0] * cos + LIGHT[1] * sin;
    const ly = -LIGHT[0] * sin + LIGHT[1] * cos;
    for (let y = 0; y < pix.h; y++) {
      for (let x = 0; x < pix.w; x++) {
        const dx = (x + 0.5 - ox) / scale;
        const dy = (y + 0.5 - oy) / scale;
        const u = dx * cos + dy * sin;
        const v = -dx * sin + dy * cos;
        if (Math.abs(u) > halfWidth) continue;
        for (let s = shapes.length - 1; s >= 0; s--) {
          const hit = shapes[s].at(u, v, 1 / scale);
          if (!hit) continue;
          const ramp = RAMPS[hit.ramp || shapes[s].ramp];
          let k = 0;
          if (!hit.edge) {
            const nz = Math.sqrt(Math.max(0, 1 - hit.nx * hit.nx - hit.ny * hit.ny));
            const l = hit.nx * lx + hit.ny * ly + nz * LIGHT[2];
            const dither = ((x + y) & 1) * grain;
            k = 1 + Math.floor(Math.max(0, l) * 4.5 + (hit.bias || 0) + dither);
            k = Math.max(1, Math.min(5, k));
          }
          pix.set(x, y, hit.color || ramp[k]);
          break;
        }
      }
    }
  }

  const ell = (cx, cy, rx, ry, ramp, o = {}) => ({
    ramp,
    at(u, v, px) {
      if (o.clip && !o.clip(u, v)) return null;
      const a = (u - cx) / rx;
      const b = (v - cy) / ry;
      const d = Math.hypot(a, b);
      if (d > 1) return null;
      const edge = !o.soft && (1 - d) * Math.min(rx, ry) < px;
      return { nx: a * 0.95, ny: b * 0.95, edge, bias: o.bias };
    },
  });

  // Verjüngter Zylinder mit runden Enden: Finger, Arme, Bartsträhnen.
  const cap = (ax, ay, bx, by, ra, rb, ramp, o = {}) => {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-6;
    return {
      ramp,
      at(u, v, px) {
        if (o.clip && !o.clip(u, v)) return null;
        const t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / len2));
        const r = ra + (rb - ra) * t;
        const ex = u - ax - dx * t;
        const ey = v - ay - dy * t;
        const d = Math.hypot(ex, ey);
        if (d > r) return null;
        return { nx: (ex / r) * 0.95, ny: (ey / r) * 0.95, edge: !o.soft && r - d < px, bias: o.bias };
      },
    };
  };

  // Gewölbte Platte: Breite w0 oben, w1 unten, quer wie ein Zylinder schattiert.
  const plate = (cx, y0, y1, w0, w1, ramp, o = {}) => ({
    ramp,
    at(u, v, px) {
      if (o.clip && !o.clip(u, v)) return null;
      const bow = o.bow || 0;
      const vv = v + bow * (1 - Math.min(1.2, Math.abs(u - cx) / (Math.max(w0, w1) / 2)) ** 2);
      if (vv < y0 || vv > y1) return null;
      const t = (vv - y0) / (y1 - y0);
      const half = (w0 + (w1 - w0) * t) / 2;
      const a = (u - cx) / half;
      if (Math.abs(a) > 1) return null;
      const edge = half * (1 - Math.abs(a)) < px || (!o.open && y1 - vv < px);
      const lip = vv - y0 < px * 1.2 ? 1.3 : 0;
      return { nx: a * 0.93, ny: o.ny || 0, edge, bias: (o.bias || 0) + (o.lip === false ? 0 : lip) };
    },
  });

  // Weich verschmolzene Glieder [ax, ay, bx, by, ra, rb] mit Buckeln [x, y, Radius, Höhe] obendrauf.
  // detail(u, v, tiefe) darf Kante, Helligkeit oder Farbreihe überschreiben.
  const blob = (limbs, bumps, ramp, { bevel = 9, melt = 5, detail } = {}) => {
    const depth = (u, v) => {
      let sum = 0;
      for (const [ax, ay, bx, by, ra, rb] of limbs) {
        const dx = bx - ax;
        const dy = by - ay;
        const t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy)));
        sum += Math.exp((ra + (rb - ra) * t - Math.hypot(u - ax - dx * t, v - ay - dy * t)) * (4 / melt));
      }
      return Math.log(sum) / (4 / melt);
    };
    const height = (u, v) => {
      const e = 1 - Math.max(0, Math.min(1, depth(u, v) / bevel));
      let h = bevel * Math.sqrt(1 - e * e);
      for (const [x, y, size, up] of bumps) h += up * Math.exp(-((u - x) ** 2 + (v - y) ** 2) / (size * size));
      return h;
    };
    const normal = (u, v) => {
      const gx = height(u - 0.6, v) - height(u + 0.6, v);
      const gy = height(u, v - 0.6) - height(u, v + 0.6);
      const len = Math.hypot(gx, gy, 1.2);
      return [gx / len, gy / len];
    };
    return {
      ramp, depth, normal,
      at(u, v, px) {
        const d = depth(u, v);
        if (d <= 0) return null;
        const [nx, ny] = normal(u, v);
        const hit = { nx, ny, edge: d < px, bias: 0 };
        return hit.edge || !detail ? hit : Object.assign(hit, detail(u, v, d));
      },
    };
  };

  // Gebogener Finger entlang von Punkten. Die Wurzel geht ohne Kante in die Form root über.
  // merge: So tief in root verliert sich die Form ganz darin, nur am Rand bleibt eine Kante. Für den Daumen.
  // detail(länge, quer) liefert Zusätze; länge in Pixeln ab Wurzel, quer von -1 bis 1.
  const finger = (pts, radius, ramp, { root, blend = 9, merge = 0, detail } = {}) => {
    const total = pts.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
    const pad = radius(0) + 2;
    const box = [0, 1].map((k) => [Math.min(...pts.map((p) => p[k])) - pad, Math.max(...pts.map((p) => p[k])) + pad]);
    return {
      ramp,
      at(u, v, px) {
        if (u < box[0][0] || u > box[0][1] || v < box[1][0] || v > box[1][1]) return null;
        let best = Infinity;
        let along = 0;
        let run = 0;
        let ex = 0;
        let ey = 0;
        let side = 0;
        for (let i = 1; i < pts.length; i++) {
          const [ax, ay] = pts[i - 1];
          const dx = pts[i][0] - ax;
          const dy = pts[i][1] - ay;
          const len = Math.hypot(dx, dy);
          const t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (len * len)));
          const qx = u - ax - dx * t;
          const qy = v - ay - dy * t;
          const d = Math.hypot(qx, qy);
          if (d < best) { best = d; along = run + len * t; ex = qx; ey = qy; side = (dx * qy - dy * qx) / len; }
          run += len;
        }
        const r = radius(along / total);
        if (best > r) return null;
        const over = root ? root.depth(u, v) : 0;
        if (over > 0 && (along < 0.5 || (merge && over >= merge))) return null;
        const m = over > 0 ? Math.min(1, along / blend, merge ? 1 - over / merge : 1) : 1;
        const hit = { nx: (ex / r) * 0.93, ny: (ey / r) * 0.93, edge: r - best < px && (over <= 0 || (merge ? over < px * 1.5 : along > blend * 0.8)), bias: 0 };
        if (m < 1) {
          const [bx, by] = root.normal(u, v);
          hit.nx = bx + (hit.nx - bx) * m;
          hit.ny = by + (hit.ny - by) * m;
        }
        return hit.edge || !detail || (merge && m < 0.6) ? hit : Object.assign(hit, detail(along, side / r, total));
      },
    };
  };

  const poly = (pts, ramp, o = {}) => {
    const box = [0, 1].map((k) => [Math.min(...pts.map((p) => p[k])), Math.max(...pts.map((p) => p[k]))]);
    return {
      ramp,
      at(u, v, px) {
        if (u < box[0][0] || u > box[0][1] || v < box[1][0] || v > box[1][1]) return null;
        let inside = false;
        let near = 1e9;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i];
          const [xj, yj] = pts[j];
          if (yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) inside = !inside;
          const t = Math.max(0, Math.min(1, ((u - xi) * (xj - xi) + (v - yi) * (yj - yi)) / ((xj - xi) ** 2 + (yj - yi) ** 2)));
          near = Math.min(near, Math.hypot(u - xi - (xj - xi) * t, v - yi - (yj - yi) * t));
        }
        if (!inside) return null;
        const span = o.span || 40;
        return { nx: Math.max(-0.9, Math.min(0.9, (u - (o.cx || 0)) / span)), ny: o.ny || 0, edge: !o.soft && near < px, bias: o.bias };
      },
    };
  };

  // Verändert die Helligkeit einer Form nach Position: Kettengeflecht, Falten, Maserung.
  const textured = (shape, fn) => ({
    ramp: shape.ramp,
    at(u, v, px) {
      const h = shape.at(u, v, px);
      if (h && !h.edge) h.bias = (h.bias || 0) + fn(u, v);
      return h;
    },
  });
  const mail = (u, v) => {
    const row = Math.floor(v / 2);
    return ((Math.floor(u + (row & 1) * 1.5) % 3) + 3) % 3 === 0 ? -1.5 : (Math.floor(v) & 1 ? -0.5 : 0.5);
  };

  // Reproduzierbarer Zufall, damit die Taverne nicht bei jedem Fensterwechsel anders aussieht.
  function seeded(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  Object.assign(BJ, { RAMPS, Pix, raster, ell, cap, plate, blob, finger, poly, textured, mail, seeded });
}
