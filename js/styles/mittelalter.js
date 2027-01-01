// Stil "Mittelalter": Tavernen und Burgen, Panzerhand, altdeutsche Karten, Goldmünzen.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, RAMPS, raster, ell, cap, plate, blob, poly, textured, mail, seeded, head, torso, wear, both, CARD_W: CW, CARD_H: CH, dithered, wallXs, wallY, lampX, lampY, propX, dealer } = BJ;

  // --- Räume und Tisch ---
  const THEMES = [
    { wall: ['#120d14', '#211820', '#36262b', '#513a37', '#745445', '#99755a'], flame: ['#b8361f', '#f08a2c', '#ffdc7a', '#fff8d8'], prop: 'barrels' },
    { wall: ['#0f0e16', '#1c1b26', '#302e38', '#4a4649', '#6b645c', '#938873'], flame: ['#b8501f', '#f0a03c', '#ffe48a', '#fffbe4'], prop: 'glass' },
    { wall: ['#0c0b14', '#181724', '#292838', '#3d3b4f', '#565468', '#7c7a8a'], flame: ['#9c1f24', '#e8542c', '#ffb457', '#ffefc0'], prop: 'banner' },
    { wall: ['#080a12', '#10151f', '#1b2530', '#2a3944', '#3f5660', '#5d7d80'], flame: ['#1d6b62', '#3fb894', '#a4f0c4', '#f0fff0'], prop: 'moon' },
  ];

  function buildWall(L, theme) {
    const { W, horizon } = L;
    const p = new Pix(W, horizon);
    const rnd = seeded(7);
    const tone = new Map();
    const lights = wallXs(L).map((x) => [x, wallY(L) - 8]);
    for (let y = 0; y < horizon; y++) {
      for (let x = 0; x < W; x++) {
        const row = Math.floor((horizon - y) / 12);
        const sx = x + (row & 1 ? 13 : 0) + ((row * 7) % 5);
        const col = Math.floor(sx / 26);
        const bx = sx % 26;
        const by = (horizon - y) % 12;
        const id = row * 1000 + col;
        if (!tone.has(id)) tone.set(id, rnd() * 0.9 - 0.45);
        let light = 0.75;
        for (const [lx, ly] of lights) light += 3.1 / (1 + ((x - lx) ** 2 + (y - ly) ** 2) / 1500);
        light -= Math.max(0, (Math.abs(x - L.cx) / (W / 2) - 0.75)) * 2;
        if (bx === 0 || by === 0) light = Math.min(light - 1.4, 1.4);
        else if (by === 11 || bx === 1) light += 0.55;
        else if (by === 1) light -= 0.5;
        p.set(x, y, dithered(theme.wall, light + tone.get(id), x, y));
      }
    }
    return p;
  }

  function addProp(p, L, x, theme, i) {
    const base = L.horizon;
    if (theme.prop === 'barrels') {
      const barrel = (bx, by, s) => {
        raster(p, [
          ell(0, 0, 15 * s, 17 * s, 'leather', { clip: (_u, v) => Math.abs(v) < 14 * s }),
          ...[-9, 0, 9].map((v) => plate(0, v * s - 1.4, v * s + 1.4, 30 * s * Math.sqrt(1 - (v / 17) ** 2), 30 * s * Math.sqrt(1 - (v / 17) ** 2), 'black', { bias: 0.8 })),
        ], { ox: bx, oy: by });
      };
      barrel(x - 14, base - 13, 1);
      barrel(x + 14, base - 13, 1);
      barrel(x, base - 39, 1);
    } else if (theme.prop === 'banner') {
      const top = base - 78;
      p.rect(x - 16, top - 2, 33, 2, '#a8692a');
      for (let y = 0; y < 62; y++) {
        for (let dx = -13; dx <= 13; dx++) {
          if (y > 48 && Math.abs(dx) < (y - 48) * 0.95) continue;
          const fold = Math.sin(dx * 0.5 + y * 0.04) * 0.9 + 2.2 - y * 0.012;
          const edge = Math.abs(dx) > 11;
          p.set(x + dx, top + y, dithered(edge ? RAMPS.brass : i % 2 ? RAMPS.black : RAMPS.red, fold, x + dx, y));
        }
      }
      p.bitmap(x - 8, top + 14, ['##..###..###..##', '##..###..###..##', '################', '.##############.', '...##########...', '...##########...', '...####..####...', '...###....###...', '...###....###...', '..############..', '.##############.', '.##############.'], { '#': i % 2 ? '#a52a35' : '#14141f' });
    } else {
      // Spitzbogenfenster: buntes Glas im Kloster, Mond in der Gruft
      const top = base - 80;
      const glass = ['#7d1c30', '#c9862c', '#2c5a78', '#3d7434', '#5a3a78'];
      for (let y = 0; y < 66; y++) {
        const half = y < 20 ? Math.sqrt(Math.max(0, 1 - ((20 - y) / 20) ** 1.7)) * 15 : 15;
        for (let dx = -18; dx <= 18; dx++) {
          const a = Math.abs(dx);
          if (a > half + 3) continue;
          let c;
          if (a > half) c = theme.wall[a > half + 1.5 ? 2 : 4];
          else if (theme.prop === 'glass') {
            const lead = Math.floor(a) === 0 || y % 11 === 0 || (dx + y + 88) % 11 === 0 || (dx - y + 88) % 11 === 0;
            const g = glass[(Math.floor((dx + y + 88) / 11) * 2 + Math.floor((y - dx + 88) / 11) * 3) % 5];
            c = lead ? '#15121c' : g;
          } else {
            const m = Math.hypot(dx - (i ? -3 : 4), y - 26);
            c = m < 7 ? (m < 5.5 && (dx * 3 + y) % 7 ? '#f0f6d8' : '#c2d8c0') : m < 11 && (dx + y) & 1 ? '#24485a' : y > 50 - Math.abs(((dx + 40) % 9) - 4) * 2 ? '#0a0f18' : '#14283a';
            if (a === 0 || y === 34) c = '#0a0c14';
          }
          p.set(x + dx, top + y, c);
        }
      }
      p.rect(x - 20, top + 66, 41, 3, theme.wall[4]);
      p.rect(x - 20, top + 69, 41, 1, theme.wall[1]);
    }
  }

  function buildBackdrop(L, theme) {
    const p = buildWall(L, theme);
    if (L.wide) {
      const xs = [L.cx - 92, L.cx + 92];
      if (L.W > 430 && L.horizon >= 105) xs.push(L.cx - 206, L.cx + 206);
      xs.forEach((x, i) => addProp(p, L, x, theme, i));
    } else if (L.horizon > 140) {
      // Hochformat: ein Mittelstück über dem Gegner wäre verdeckt, daher Deckenbalken
      for (let y = 0; y < 30; y++) for (let x = 0; x < L.W; x++) p.set(x, y, dithered(RAMPS.wood, 1.8 - Math.abs(y - 8) * 0.06 + Math.sin(x * 0.07 + Math.sin(y) * 2) * 0.5, x, y));
      p.rect(0, 29, L.W, 2, '#0a0609');
    }
    // Wandhalter
    for (const x of wallXs(L)) {
      const y = wallY(L);
      p.rect(x - 1, y + 2, 3, 13, '#3a1d1a');
      p.rect(x - 1, y + 2, 1, 13, '#7a4a2c');
      p.rect(x - 4, y, 9, 3, '#232433');
      p.rect(x - 4, y, 9, 1, '#5d6078');
      p.rect(x - 2, y + 9, 5, 2, '#393b50');
    }
    return p.canvas();
  }

  // Bierkrug, schräg von oben: Dauben, zwei Eisenreifen und Boden wölben sich nach vorn, also nach unten.
  const MUG_W = 14.5;
  const MUG = [
    ell(8, 15, 21, 5, 'wood', { soft: true, bias: -3 }),
    cap(12, -6, 20, -5, 2.7, 2.7, 'wood', { bias: 0.4 }), cap(20, -5, 20, 5, 2.7, 2.7, 'wood', { bias: 0.4 }), cap(20, 5, 12, 8, 2.7, 2.7, 'wood', { bias: 0.4 }),
    {
      ramp: 'leather',
      at(u, v) {
        const a = u / MUG_W;
        if (Math.abs(a) >= 1) return null;
        const h = v - 4.4 * Math.sqrt(1 - a * a); // Höhe am Krug, die Wölbung herausgerechnet
        if (h < -13 || h > 12) return null;
        const hoop = [-6.5, 7].find((at) => Math.abs(h - at) < 2.3);
        if (hoop !== undefined) return { ramp: 'steel', nx: a * 0.93, ny: 0, edge: Math.abs(h - hoop) > 1.4 || MUG_W - Math.abs(u) < 1.2, bias: -0.3 };
        const stave = Math.abs(((Math.asin(a) / 0.44 + 10.5) % 1) - 0.5) > 0.42;
        return { nx: a * 0.93, ny: 0, edge: MUG_W - Math.abs(u) < 1.2 || h > 11, bias: h < -11 ? 1.4 : stave ? -1.6 : 0.2 };
      },
    },
    ell(0, -13, MUG_W, 4.6, 'leather', { bias: 1.2 }),
    ell(0, -13, MUG_W - 2, 3.4, 'linen', { soft: true, bias: 0.4 }),
    // Schaum: ein Haufen, der vorn über den Rand läuft
    blob([[-8.5, -15, 8.5, -15, 4.6, 4.6], [-3, -18, 4, -18, 4, 3.4], [-7, -12, -7, -4, 2.6, 2], [3, -11, 3, -8, 2.4, 1.8]], [[-6, -17, 4, 2], [1, -20, 4, 2], [7, -16, 4, 2]], 'foam', { bevel: 5, melt: 4 }),
  ];

  function buildTable(L) {
    const { W, H, cx, horizon } = L;
    const h = H - horizon;
    const p = new Pix(W, h);
    const rnd = seeded(21);
    const planks = Array.from({ length: 80 }, () => [rnd() * 0.8 - 0.4, rnd() * 50]);
    const vanish = 210;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < W; x++) {
        const u = ((x - cx) / (y + vanish)) * vanish;
        const near = Math.hypot((x - cx) / (W * 0.62), (y - h * 0.38) / (h * 0.95));
        let light = 3.9 - near * near * 2.3;
        const a = L.rim ? L.rim(x - cx, y) : Math.abs(u);
        let c;
        if (y < 2) c = dithered(RAMPS.wood, light + 1.4 - y, x, y);
        else if (a < L.runner) {
          const seam = L.runner - a;
          if (seam < 3) c = RAMPS.brass[seam < 1.2 ? 1 : Math.max(2, Math.min(4, Math.floor(light)))];
          else if (seam > 5 && seam < 6.5) c = RAMPS.brass[light > 2.6 ? 2 : 1];
          else {
            // Gewebe: ruhige Fläche mit eingewebten Rauten, zum Rand hin dunkler
            const du = Math.abs(((u + 700) % 28) - 14);
            const dv = Math.abs(((y + 700) % 28) - 14);
            const dia = du + dv < 2.5 ? 1 : 0;
            const shade = near > 0.98 ? 1 : near > 0.86 && (x + y) & 1 ? 1 : 2;
            c = RAMPS.red[shade + dia];
          }
        } else {
          const i = Math.floor((u + 1000) / 27);
          const e = u + 1000 - i * 27;
          const [t, off] = planks[i % 80];
          const grain = Math.sin(e * 1.3 + Math.sin(y * 0.06 + off) * 2.2 + off) * 0.35 + Math.sin(e * 3.1 + y * 0.02 + off) * 0.25;
          if (a < L.runner + 2.5) light -= 1.3;
          c = e < 1 ? RAMPS.wood[0] : dithered(RAMPS.wood, light - 0.4 + t + grain + (e < 2 ? 0.7 : 0), x, y);
        }
        p.set(x, y, c);
      }
    }
    if (L.wide) {
      // Bierkrug und Kerze
      const mx = propX(L);
      raster(p, [...MUG], { ox: mx, oy: 38 });
      raster(p, [
        ell(5, 15, 17, 5, 'wood', { soft: true, bias: -3 }),
        ell(0, 13, 13, 5, 'brass'), ell(0, 11, 9, 3, 'brass', { bias: -1 }),
        plate(0, -10, 12, 9, 10, 'linen', { bow: 1, bias: 0.8 }),
        cap(-3, -9, -3, 1, 1.6, 2, 'linen', { bias: 1.4, soft: true }),
      ], { ox: lampX(L), oy: lampY(L) + 12 - horizon });
      p.rect(lampX(L), lampY(L) - 2 - horizon, 1, 4, '#1a1016');
    }
    return p.canvas();
  }

  // Flammenbilder: drei ineinander liegende Tropfen, die pro Bild anders züngeln.
  function buildFlames(colors, size) {
    return [0, 1, 2, 3, 4, 5].map((f) => {
      const w = Math.ceil(size * 1.6) | 1;
      const h = Math.ceil(size * 2.4);
      const p = new Pix(w, h);
      const mid = (w - 1) / 2;
      for (let y = 0; y < h; y++) {
        const t = 1 - y / h;
        const sway = Math.sin(f * 1.05 + t * 4) * t * size * 0.28;
        for (let x = 0; x < w; x++) {
          const d = Math.abs(x - mid - sway);
          const top = 0.86 + Math.sin(f * 2.1) * 0.12;
          const shape = (s) => (t < top * s ? Math.sqrt(Math.min(1, t * 7 / s)) * (1 - t / (top * s)) ** 0.7 * size * 0.62 * s : -1);
          const k = d < shape(0.4) ? 3 : d < shape(0.68) ? 2 : d < shape(0.86) ? 1 : d < shape(1) ? 0 : -1;
          if (k >= 0) p.set(x, y, colors[k]);
        }
      }
      return p.canvas();
    });
  }

  // --- Gegner ---
  const folds = (f, amp) => (u, v) => Math.sin(u * f + Math.sin(v * 0.12) * 1.5) * amp;

  function wirt() {
    const face = head('skin', {
      w: 19.5, top: -82, jaw: 15.5, chin: -35, nose: 1.5, cheek: 2.6, brow: 1.8,
      detail(u, v) {
        const c = Math.hypot((Math.abs(u) - 12) / 5.6, (v + 51.5) / 4);
        return c < 0.75 || (c < 1 && (Math.floor(u) + Math.floor(v)) & 1) ? { ramp: 'blush', bias: 0.4 } : null;
      },
    });
    const body = torso('linen', { y: -17, half: 31, r: 11, neck: 12, belly: 27, arm: 11.5, detail: (u, v) => ({ bias: folds(0.42, 0.55)(u, v) }) });
    const bib = (u, v) => v > -21 - Math.max(0, Math.abs(u) - 11) * 1.6 && Math.abs(u) < 18 + (v + 20) * 0.28 && !(v < -21 && Math.abs(u) < 11);
    const s = [
      // Haarkranz hinter den Ohren
...both((k) => blob([[k * 17, -65, k * 19.5, -56, 2.6, 4], [k * 19.5, -56, k * 15, -45, 4, 2.4]], [], 'hair', { bevel: 5, detail: (u, v) => ({ bias: (k < 0 ? 0.5 : 0) + Math.sin(v * 1.2 + u * 0.7 * k) * 0.9 }) })),
      body,
      cap(0, -42, 0, -29, 12, 12, 'skin', { bias: -1.6 }),
      wear(body, (u, v) => v > -33 && v < -20 && Math.abs(u) < (-20 - v) * 0.7, 'skin', { bias: -0.2 }),
      // Offener Kragen
      ...both((k) => poly([[k * 11, -36], [k * 1.5, -21], [k * 11, -23], [k * 17, -32]], 'linen', { cx: k * 9, span: 16, bias: k < 0 ? 1 : 0.2 })),
      wear(body, bib, 'leather', { bias: 0.3, detail: (u, v) => (Math.abs(v + 18) < 0.6 && Math.floor(u) & 1 ? 1.2 : 0) }),
      ...both((k) => ell(k * 15, -19, 1.7, 1.7, 'brass', { bias: 0.8 })),
      wear(body, (u, v) => v > -8 && Math.abs(u) < 11, 'leather', { bias: -0.3 }),
      // Geschirrtuch über der Schulter
      wear(body, (u, v) => u > 21 + v * 0.12 && u < 31 + v * 0.05 && v < -2, 'foam', { bias: 0.3, detail: (u, v) => (v > -8 && v < -5 ? -1.6 : Math.floor(u) % 4 === 0 ? -0.5 : 0) }),
      ...both((k) => ell(k * 19.5, -56, 3.6, 5.4, 'skin')), ...both((k) => ell(k * 19.8, -56, 1.6, 3, 'blush', { soft: true, bias: -0.6 })),
      face,
      // Kräftige Nase und Schnauzbart
      blob([[0, -45, -9, -42, 3, 3.8], [-9, -42, -18, -45.5, 3.4, 1]], [], 'hair', { bevel: 4, melt: 2, detail: (u, v) => ({ bias: Math.sin(u * 1.1 + v * 1.4) * 0.7 + 0.5 }) }),
      blob([[0, -45, 9, -42, 3, 3.8], [9, -42, 18, -45.5, 3.4, 1]], [], 'hair', { bevel: 4, melt: 2, detail: (u, v) => ({ bias: Math.sin(u * 1.1 - v * 1.4) * 0.7 + 0.3 }) }),
      ell(-4, -50.5, 2.6, 2.4, 'blush', { soft: true }), ell(4, -50.5, 2.6, 2.4, 'blush', { soft: true }),
      ell(0, -51.5, 4.8, 4.4, 'blush', { soft: true, bias: 0.9 }), cap(-3, -47.6, 3, -47.6, 0.6, 0.6, 'blush', { soft: true, bias: -2.4 }),
      cap(-13, -66.5, -5, -66, 1.7, 1.9, 'hair', { soft: true, bias: 0.4 }), cap(5, -66, 13, -68, 1.9, 1.7, 'hair', { soft: true }),
      // Glanz und Stirnfalte
      cap(-7, -70.5, 6, -70.5, 0.6, 0.6, 'skin', { soft: true, bias: -1 }),
    ];
    return { s, eyes: [[-9, -60], [7, -60]], eye: '#1a1016', iris: '#5a3420', lid: '#d98f67', mouth: [0, -39, 7, '#471520', '#c9675a'] };
  }

  function moench() {
    const face = head('pale', { w: 17, top: -81, jaw: 12.5, chin: -38.5, nose: 3, noseY: -52, cheek: 1.8, brow: 1 });
    const crown = blob([[0, -64, 0, -61, 18.5, 18]], [], 'hair', { bevel: 15 });
    const body = torso('habit', { y: -15, half: 31, r: 11.5, neck: 11, belly: 28, arm: 12, detail: (u, v) => ({ bias: folds(0.34, 0.9)(u, v) }) });
    const s = [
      ell(0, -38, 25, 10, 'habit', { bias: -0.6 }),
      body,
      ell(0, -36, 17, 8, 'habit', { bias: -3 }),
      cap(0, -44, 0, -32, 10, 10.5, 'pale', { bias: -1 }),
      // Kapuze liegt als weicher Kragen auf den Schultern
      blob([[-24, -36, -17, -27, 6, 7], [-17, -27, 0, -22, 7, 7], [0, -22, 17, -27, 7, 7], [17, -27, 24, -36, 7, 6]], [], 'habit', { bevel: 7, melt: 3, detail: (u, v) => ({ bias: 0.7 + folds(0.55, 0.6)(u, v) }) }),
      ...both((k) => ell(k * 17.5, -56, 3, 4.8, 'pale')),
      face,
      // Tonsur: Haarkranz mit Fransen
      wear(crown, (u, v) => v < -63 + Math.abs(u) * 0.55 - (Math.abs(u) < 15 ? 4.5 + (Math.floor(Math.abs(u) / 2) % 2) * 1.6 : 0) && Math.hypot(u / 19, (v + 78) / 7.5) > 1, 'hair', { line: -1.2, bias: 0.4, detail: (u, v) => Math.sin(u * 1.7 + v * 0.2) * 0.9 }),
      cap(-12, -65.2, -5, -66.4, 0.9, 1.1, 'hair', { soft: true }), cap(5, -66.4, 12, -65.2, 1.1, 0.9, 'hair', { soft: true }),
      // Kordel mit Holzkreuz
      ...both((k) => cap(k * 11, -19, 0, -7, 1.1, 1.1, 'brass', { soft: true })),
      cap(0, -8, 0, 4, 2, 2, 'wood', { bias: 1.4 }), cap(-4.5, -4, 4.5, -4, 2, 2, 'wood', { bias: 1.4 }),
      ell(0, -7.5, 1.6, 1.6, 'brass', { bias: 1 }),
    ];
    return { s, eyes: [[-8, -58], [6, -58]], eye: '#2a1a24', iris: '#4a5a50', lid: '#cf9d7e', heavy: true, mouth: [0, -46, 7, '#6e3438', '#d99a86'], smile: true };
  }

  function ritter() {
    const slit = (u, v) => Math.abs(v + 58) < 2 && Math.abs(u) < 12 && Math.abs(u) > 1.6;
    const helm = plate(0, -78, -38, 27, 32, 'black', { bow: 5, bias: 0.4 });
    const body = torso('black', { y: -20, half: 31, r: 11, neck: 13, belly: 29, arm: 10.5, detail: (u, v) => ({ bias: mail(u, v) }) });
    // Schulterplatten aus drei überlappenden Schienen
    const pauldron = (k) => [2, 1, 0].map((i) => blob([[k * (22 + i * 5), -25 + i * 7, k * (34 + i * 1.6), -21 + i * 8, 9 - i * 0.6, 11 - i * 0.9]], [], 'black', {
      bevel: 9,
      detail: (_u, _v, d) => (d > 1 && d < 2.6 ? { ramp: i ? 'black' : 'brass', bias: i ? 1.2 : 0.2 } : { bias: 0.6 - i * 0.2 }),
    }));
    const s = [
      // Helmbusch aus drei geschwungenen Federn
      ...[[2, 0], [1, 0.3], [0, 0.6]].map(([i, bias]) => blob([[2, -80, 10 + i * 4, -91 + i * 3, 2.5, 5], [10 + i * 4, -91 + i * 3, 21 + i * 6, -86 + i * 9, 5, 4.5], [21 + i * 6, -86 + i * 9, 24 + i * 7, -76 + i * 11, 4.5, 1.6]], [], 'red', { bevel: 6, melt: 2, detail: (u, v) => ({ bias: bias + Math.sin(u * 0.5 - v * 1.3) * 0.5 }) })),
      body,
      wear(body, (u, v) => v > -34 && Math.abs(u) < 22 + (v + 30) * 0.06, 'red', { bias: 0.2, detail: folds(0.33, 0.5) }),
      // Wappen: schwarzer Turm mit hellem Rand
      ...[['brass', 1.2, -0.4], ['black', 0, -0.6]].map(([ramp, g, bias]) => poly([[-8 - g, -20 - g], [-4 + g, -20 - g], [-4 + g, -17 - g], [-2 - g, -17 - g], [-2 - g, -20 - g], [2 + g, -20 - g], [2 + g, -17 - g], [4 - g, -17 - g], [4 - g, -20 - g], [8 + g, -20 - g], [6 + g, -13], [6 + g, 4], [-6 - g, 4], [-6 - g, -13]], ramp, { bias, soft: ramp === 'brass' })),
      poly([[-1.6, 4], [-1.6, -4], [0, -6], [1.6, -4], [1.6, 4]], 'red', { soft: true, bias: 0.8 }),
      ...both(pauldron).flat(),
      textured(plate(0, -42, -29, 32, 46, 'black', { bow: 4 }), mail),
      {
        ramp: 'black',
        at(u, v, px) {
          const h = helm.at(u, v, px);
          if (!h) return null;
          if (slit(u, v)) return { ...h, edge: true };
          if (Math.abs(v + 58) < 4 && !h.edge) return { ...h, ramp: 'brass', edge: Math.abs(v + 58) > 3.2 };
          if (Math.abs(u) < 1.8 && v > -75 && !h.edge) return { ...h, ramp: 'brass', bias: 0.4 };
          // Kanten des Topfhelms, Nieten und Luftlöcher
          if (Math.abs(v + 69 + (1 - (u / 15) ** 2) * 4) < 0.6 && !h.edge) return { ...h, bias: -1.6 };
          if (Math.abs(v + 68 + (1 - (u / 15) ** 2) * 4) < 0.6 && !h.edge) return { ...h, bias: 1.4 };
          if (v > -52 && v < -41 && Math.abs(u) > 4 && Math.abs(u) < 11 && Math.floor(u) % 3 === 0 && Math.floor(v) % 3 === 0) return { ...h, edge: true };
          // Schein der Fackel an der linken Kante, Beule rechts
          if (u < -10.5 && u > -12.5 && !h.edge) return { ...h, bias: 1.5 };
          return h;
        },
      },
      ...[-11, 11].flatMap((x) => [-65, -41].map((y) => ell(x, y, 1.3, 1.3, 'brass', { soft: true, bias: 0.6 }))),
    ];
    return { s, glow: [[-8, -59], [7, -59]], glowColors: ['#ff5a3c', '#ffd08a'] };
  }

  function tod() {
    const body = torso('shroud', { y: -15, half: 28, r: 12, neck: 12, belly: 26, arm: 13, detail: (u, v) => ({ bias: folds(0.3, 1.1)(u, v) }) });
    const skull = blob([[0, -66, 0, -62, 14.5, 14.5], [0, -56, 0, -46, 10, 7]], [
      ...both((k) => [k * 7, -59, 4.2, -7]), ...both((k) => [k * 10.5, -52.5, 3.6, 2.6]), ...both((k) => [k * 8, -47, 3, -2.6]), ...both((k) => [k * 7, -66, 4, 1.4]), [0, -53, 2, -2.5],
    ], 'bone', { bevel: 13, melt: 4 });
    const hood = [[1, -98], [12, -92], [22, -77], [26, -56], [22, -36], [11, -27], [0, -24], [-11, -27], [-22, -36], [-26, -56], [-22, -77], [-9, -93]];
    const s = [
      // Sense hinter der Schulter
      cap(39, 6, 33, -88, 1.7, 1.7, 'wood', { bias: 0.9 }),
      { ramp: 'steel', at: (u, v, px) => { const a = Math.hypot((u - 24) / 30, (v + 62) / 34); const b = Math.hypot((u - 25) / 30, (v + 55) / 34); return a < 1 && b > 1 && u < 34 && u > -14 && v < -70 ? { nx: 0.1, ny: b < 1.05 ? -0.9 : -0.2, edge: a > 1 - px / 30, bias: 0.6 } : null; } },
      body,
      textured(poly(hood, 'shroud', { span: 27, bias: 0.6 }), (u, v) => folds(0.3, 0.7)(u, v) + (Math.abs(Math.hypot(u / 21, (v + 57) / 28) - 1) < 0.05 ? 1.3 : 0)),
      // Das Dunkel in der Kapuze
      { ramp: 'shroud', at: (u, v) => (Math.hypot(u / 18.5, (v + 58) / 25.5) < 1 ? { nx: 0, ny: 0, edge: true } : null) },
      skull,
      ...both((k) => ell(k * 6.8, -58.6, 4.8, 4.9, 'shroud', { bias: -4 })),
      poly([[0, -55], [2.6, -50], [0, -51], [-2.6, -50]], 'shroud', { bias: -4 }),
      // Zähne
      { ramp: 'bone', at: (u, v) => (v > -48 && v < -41 && Math.abs(u) < 6.5 - (v + 48) * 0.2 ? { nx: 0, ny: 0, edge: Math.floor(v) === -45 || ((Math.floor(u) % 3) + 3) % 3 === 0, bias: v < -45 ? 0.8 : 0.2 } : null) },
      // Sprung im Schädel
      cap(5, -78, 8, -72, 0.5, 0.5, 'bone', { soft: true, bias: -4 }), cap(8, -72, 6.5, -68, 0.5, 0.5, 'bone', { soft: true, bias: -4 }),
      // Schließe
      ell(0, -21, 4, 4, 'steel', { bias: 0.4 }), ell(0, -21, 1.8, 1.8, 'red', { soft: true, bias: 1 }),
    ];
    return { s, glow: [[-8, -59], [6, -59]], glowColors: ['#4fb8a0', '#d4ffe6'] };
  }

  // --- Karten und Münzen ---
  // Farbiger Streifen mit Zahl und kleinem Symbol, daneben ein Wappenschild oder eine Figur
  const INK = '#1c1218';
  const SMALL = {
    herz: ['.rr.rr.', 'rhrrrrr', 'rhrrrrd', 'rrrrrrd', '.rrrrd.', '..rrd..', '...d...'],
    laub: ['...g...', '..ghg..', '.ghggG.', 'ghggggG', 'ghggggG', 'gggGgGG', '.G.G.G.', '...G...'],
    eichel: ['...b...', '.bbbbb.', 'bcbcbcb', 'bbbbbbb', '.kyyyk.', '.kyyyk.', '..kyk..', '...k...'],
    schellen: ['..kkk..', '.kyyyk.', 'kyyyyyk', 'krrrrrk', 'kyykyyk', '.kykyk.', '..kkk..'],
  };
  const SUIT = {
    herz: { ink: '#b01c2c', ramp: ['#6a0f1e', '#a81e30', '#d2343c', '#ee6a58'], shield: ['#f6e3b4', '#ead09a'], robe: '#35589a' },
    laub: { ink: '#1f5a2c', ramp: ['#173f24', '#2a6a30', '#468f3c', '#78b84e'], shield: ['#f6e3b4', '#ead09a'], robe: '#a82434' },
    eichel: { ink: '#5a2e16', ramp: ['#4a2414', '#b06e20', '#e0a030', '#f8cc58'], shield: ['#35589a', '#294680'], stripes: ['#8a5a30', '#a8703c'], robe: '#a82434' },
    schellen: { ink: '#a8590c', ramp: ['#4a2414', '#c07a22', '#ecae34', '#ffdc70'], shield: ['#a82434', '#861827'], robe: '#a82434' },
  };
  const SMALL_PAL = { r: '#cf2f38', h: '#ff9a86', d: '#8c1626', g: '#3f8a3a', G: '#1f5a2c', b: '#6a3a1e', c: '#a86c38', k: '#4a2414', y: '#f0b232' };
  const CAP = ['#3a1c10', '#5a3018', '#83502a', '#b07a40'];
  const SYMBOL_W = 13;
  const SYMBOL_H = 14;
  const MID = (SYMBOL_W - 1) / 2;
  const DETAIL = {
    // Adern im Blatt
    laub: (i, j, tone) => {
      if (!tone) return null;
      if (i === MID && j > 2) return SUIT.laub.ramp[0];
      return j > 4 && j < SYMBOL_H - 4 && Math.abs(i - MID) < MID - 1 && (j + Math.abs(i - MID)) % 4 === 0 ? SUIT.laub.ramp[1] : null;
    },
    // Schuppen auf dem Hütchen
    eichel: (i, j, tone) => {
      const rim = Math.floor(SYMBOL_H * 0.49);
      if (j > rim) return null;
      if (j === rim || !tone) return CAP[0];
      return (i + j) % 3 === 0 ? CAP[1] : (i - j + 30) % 3 === 0 ? CAP[3] : CAP[2];
    },
    // Rotes Band und Schlitz
    schellen: (i, j, tone) => {
      const band = SYMBOL_H / 2;
      const dark = SUIT.schellen.ramp[0];
      if (j === band - 1 || j === band + 1) return dark;
      if (j === band) return tone ? '#e0453e' : dark;
      return (j > band && i === MID) || (j === band + 3 && Math.abs(i - MID) <= 1) ? dark : null;
    },
  };

  function shield(p, x, y, w, h, [left, right]) {
    const mid = (w - 1) / 2;
    const inside = (i, j) => {
      if (j < 0 || j >= h || i < 0 || i >= w) return false;
      const t = j / (h - 1);
      return Math.abs(i - mid) <= (t < 0.45 ? mid : (mid + 0.4) * Math.sqrt(Math.max(0, 1 - ((t - 0.45) / 0.57) ** 2)));
    };
    const near = (i, j, test) => test(i - 1, j) || test(i + 1, j) || test(i, j - 1) || test(i, j + 1);
    const edge = (i, j) => inside(i, j) && near(i, j, (a, b) => !inside(a, b));
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        if (inside(i, j)) p.set(x + i, y + j, edge(i, j) ? INK : near(i, j, edge) ? '#d9a441' : i < mid ? left : right);
      }
    }
  }
  const parchment = () => BJ.blankCard(INK, '#efe3cb', '#fdf7e6', '#bfa987');

  function face(suit, rank) {
    const { ink, ramp, shield: field, robe, stripes = ramp.slice(2) } = SUIT[suit];
    const p = parchment();
    if (BJ.isFigure(rank)) {
      for (let y = 1; y < CH - 1; y++) for (let x = 12; x < CW - 1; x++) p.set(x, y, stripes[(x + y) % 6 < 3 ? 0 : 1]);
      BJ.figure(p, rank, 10, 16, { k: INK, R: robe });
      p.rect(1, CH - 1, CW - 2, 1, INK);
      p.rect(CW - 1, 1, 1, CH - 2, INK);
    } else {
      for (let y = 2; y < CH - 2; y += 4) for (let x = y % 8 === 2 ? 13 : 15; x < CW - 2; x += 4) p.set(x, y, '#dcc9a2');
      shield(p, 12, 9, 17, 25, field);
      BJ.symbol(p, suit, 14, 13, SYMBOL_W, SYMBOL_H, ramp, DETAIL[suit]);
    }
    // Streifen über die linke Schulter der Figur
    p.rect(1, 1, 10, CH - 2, ink);
    p.rect(1, 1, 10, 1, ramp[2]);
    p.rect(1, 1, 1, CH - 2, ramp[2]);
    p.rect(11, 1, 1, CH - 2, INK);
    p.rect(2, 11, 9, 10, '#fdf7e6');
    p.bitmap(rank === '10' ? 2 : 4, 3, BJ.GLYPHS[rank], { '#': '#fff6dc' });
    p.bitmap(3, 12, SMALL[suit], { ...SMALL_PAL, h: suit === 'laub' ? '#8cc860' : '#ff9a86' });
    return p;
  }

  // Gevierter Grund, in der Mitte der Adler
  const EAGLE = ['k....k....k', 'kk..kkk..kk', 'kkk.kkk.kkk', '.kkkkkkkkk.', '..kkkkkkk..', '...kkrkk...', '...kkkkk...', '..kkkkkkk..', '..kk.k.kk..', '.....k.....', '....kkk....'];
  function back() {
    const p = parchment();
    for (let y = 3; y < CH - 3; y++) {
      for (let x = 3; x < CW - 3; x++) {
        const red = x < CW / 2 === y < CH / 2;
        p.set(x, y, !red ? '#26231f' : (x + y) % 4 === 0 ? '#a82434' : '#8c1626');
      }
    }
    shield(p, 7, 11, 17, 21, ['#efc458', '#d9a441']);
    p.bitmap(10, 14, EAGLE, { k: INK, r: '#c8323a' });
    return p;
  }

  function coin() {
    const p = new Pix(11, 7);
    p.bitmap(0, 0, BJ.COIN, { k: '#2b1410', h: '#fff0a8', y: '#e6b440', Y: '#a8692a', b: '#7a4620' });
    return p.canvas();
  }

  BJ.STYLES = BJ.STYLES || [];
  BJ.STYLES[0] = {
    id: 'mittelalter',
    label: 'Mittelalter',
    hand: { main: 'steel', trim: 'brass', armor: true, r: 5.1 },
    bank: { draw: () => dealer({ skin: 'pale', hair: 'hair', shirt: 'linen', vest: 'habit', tie: 'red', eyes: { iris: '#4a5a30', lid: '#cf9d7e' }, hat: [
      // Samtbarett mit Feder
      blob([[-13, -78, 13, -80, 7, 7], [-15, -75, -19, -72, 6, 4]], [], 'red', { bevel: 8, melt: 4, detail: (u, v) => ({ bias: Math.sin(u * 0.5 + v * 0.3) * 0.5 + 0.3 }) }),
      cap(-15, -72.5, 15, -74, 1.8, 1.8, 'brass', { bias: 0.4 }),
      blob([[11, -78, 20, -89, 2.4, 3.6], [20, -89, 31, -90, 3.6, 1.4]], [], 'foam', { bevel: 4, melt: 2, detail: (u, v) => ({ bias: Math.sin(u * 1.5 - v) * 0.6 }) }),
    ] }) },
    rivals: [
    {
      name: 'Wirt Kunibert', short: 'Wirt', der: true, draw: wirt, hand: { main: 'skin', sleeve: 'linen', r: 4.8 },
      lines: {
        start: ['Setz dich. Und zeig mir dein Gold.', 'Hände auf den Tisch, Blechmann!'],
        win: ['Ha! Das Haus gewinnt.', 'Noch einen Krug auf den Schreck?', 'Mit Handschuhen spielt sichs schlecht, was?'],
        lose: ['Beim Barte meiner Frau!', 'Das kostet mich Nerven.', 'Hast du Karten im Ärmel?'],
        push: ['Unentschieden. Wie langweilig.'],
      },
    },
    {
      name: 'Bruder Anselm', short: 'Anselm', draw: moench, hand: { main: 'pale', sleeve: 'habit', r: 4.2 },
      lines: {
        start: ['Der Herr lenkt meine Karten.', 'Ich spiele nur zur inneren Einkehr.'],
        win: ['Demut, mein Sohn.', 'Mein Gebet wurde erhört.', 'Hochmut kommt vor dem Fall.'],
        lose: ['Verflixt! Äh … gesegnet seist du.', 'Eine Prüfung, gewiss.', 'Das beichte ich lieber nicht.'],
        push: ['Geteiltes Leid, geteilte Freude.'],
      },
    },
    {
      name: 'Der Schwarze Ritter', short: 'Ritter', der: true, draw: ritter, hand: { main: 'black', trim: 'red', armor: true, r: 4.7 },
      lines: {
        start: ['Dein Banner fällt heute.', 'Zieh. Die Karten, meine ich.'],
        win: ['Schwach.', 'Dein Harnisch klappert vor Angst.', 'Das war erst der Anfang.'],
        lose: ['Nur ein Kratzer.', 'Das wirst du bereuen!', 'Grrr.'],
        push: ['Ein ebenbürtiger Hieb.'],
      },
    },
    {
      name: 'Gevatter Tod', short: 'Tod', der: true, draw: tod, hand: { main: 'bone', sleeve: 'shroud', bone: true, r: 2.7 },
      lines: {
        start: ['Ich habe Zeit. Du auch?', 'Alle spielen einmal gegen mich.'],
        win: ['Der Sand rinnt.', 'Du bist blass geworden.', 'Tick. Tack.'],
        lose: ['Wie … lebendig von dir.', 'Aufgeschoben ist nicht aufgehoben.', 'Das ist mir lange nicht passiert.'],
        push: ['Weder hier noch drüben.'],
      },
    },
    ],
    cards: () => BJ.makeCards(face, back),
    coins: () => [coin()],
    backdrop: (L, i) => buildBackdrop(L, THEMES[i]),
    table: (L) => buildTable(L),
    lights: (i) => ({
      wall: buildFlames(THEMES[i].flame, 11),
      table: buildFlames(THEMES[0].flame, 5),
      wallGlow: THEMES[i].flame[1],
      tableGlow: THEMES[0].flame[1],
    }),
    dice: {
      die: { face: '#eadfbd', light: '#fbf6dc', side: '#a08f6c', line: '#2a1a22', pip: '#2a1a22', one: '#a5242f' },
      // Knochen: warm, an den Kanten abgegriffen, die Augen eingebrannt
      bigDie: { ramp: ['#6d543f', '#98795a', '#bf9f74', '#dcc497', '#efe0b9', '#fdf6da'], line: '#2a1a22', pip: ['#1a0a12', '#38222a', '#7a5a48'], one: ['#5c0f1a', '#a5242f', '#d8604a'] },
      cup: { body: 'leather', rim: 'brass' },
      lid: { face: '#f3e4bb', ring: '#a5242f', line: '#3a1d1a', side: '#8b7568' },
    },
    arsch: {
      suits: { schellen: 'Schellen (Karo)', herz: 'Herz', laub: 'Laub (Pik)', eichel: 'Eichel (Kreuz)' },
      win: ['Knie nieder, Arschloch!', 'Deine besten Karten nehme ich gern.', 'Hol mir einen Krug, Arschloch!'],
      lose: ['Genieß die Krone. Nicht lange.', 'Das zahle ich dir heim, Majestät.', 'Ein König aus Blech.'],
    },
    schock: {
      dark: ['Dunkel im Ersten!', 'Dunkel. Traust du dich?', 'Augen zu, Becher hoch: Dunkel!'],
      win: ['Der Deckel steht dir gut.', 'Noch einer für deine Sammlung.', 'Prost, Blechmann!', 'Die Runde geht auf dich.'],
    },
    roulette: {
      wheel: { wood: 'wood', red: ['#a5242f', '#641420'], black: ['#2a2030', '#140e18'], green: ['#3d7434', '#1f4020'], ink: '#f7e9c4' },
      start: ['Rot oder Schwarz, Blechmann?', 'Der Kessel ist ehrlich. Meistens.'],
      spin: ['Nichts geht mehr!', 'Finger weg vom Kessel!'],
      win: ['Beim Barte meiner Frau!', 'Du hast ja Glück!'],
      lose: ['Das wandert in meine Truhe.', 'Der Kessel hat immer Durst.'],
    },
    text: {
      money: 'Gold',
      double: 'Doppelschlag',
      doubleName: 'Doppelschlag',
      broke: 'Beutel leer!',
      last: 'dein letztes Gold',
      loot: (prize) => `räumt den Platz und lässt ${prize} Gold Beute da`,
      victory: 'Dem Tod entwischt',
      home: (money) => `Du gehst mit ${money} Gold nach Hause.`,
    },
  };
}
