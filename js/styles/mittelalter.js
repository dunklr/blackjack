// Stil "Mittelalter": Tavernen und Burgen, Panzerhand, altdeutsche Karten, Goldmünzen.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, RAMPS, raster, ell, cap, plate, blob, poly, textured, mail, seeded, CARD_W: CW, CARD_H: CH, dithered, wallXs, wallY, lampX, lampY } = BJ;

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
          ell(0, 0, 15 * s, 17 * s, 'leather', { clip: (u, v) => Math.abs(v) < 14 * s }),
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
        const a = Math.abs(u);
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
      const mx = cx - Math.min(L.propX || 172, cx - 26);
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
    const s = [
      textured(ell(0, 6, 44, 46, 'linen'), folds(0.45, 0.6)),
      cap(-37, -14, -41, 8, 10, 11, 'linen'), cap(37, -14, 41, 8, 10, 11, 'linen'),
      poly([[-20, -36], [-13, -36], [-10, -22], [10, -22], [13, -36], [20, -36], [27, 4], [-27, 4]], 'leather', { span: 34, bias: 0.3 }),
      plate(0, -44, -32, 24, 28, 'skin', { open: true, lip: false, bias: -0.8 }),
      ell(-20, -56, 4, 6, 'skin'), ell(20, -56, 4, 6, 'skin'),
      ell(0, -58, 20, 23, 'skin'),
      ell(-18, -61, 4.5, 8, 'hair', { clip: (u) => u < -15 }), ell(18, -61, 4.5, 8, 'hair', { clip: (u) => u > 15 }),
      ell(0, -41, 13, 7, 'skin', { bias: -0.2, soft: true }),
      ell(-10, -52, 5, 4, 'red', { soft: true, bias: 1.6 }), ell(11, -52, 5, 4, 'red', { soft: true, bias: 1.6 }),
      cap(-3, -47, -15, -43, 4.4, 2, 'hair', { bias: 0.4 }), cap(3, -47, 15, -43, 4.4, 2, 'hair', { bias: 0.4 }),
      cap(-15, -43, -18, -47, 2, 1.3, 'hair', { bias: 0.4 }), cap(15, -43, 18, -47, 2, 1.3, 'hair', { bias: 0.4 }),
      ell(0, -53, 5, 5, 'red', { bias: 1.7 }),
      cap(-12, -67, -5, -66, 1.8, 1.4, 'hair', { soft: true }), cap(5, -66, 12, -67, 1.4, 1.8, 'hair', { soft: true }),
    ];
    return { s, eyes: [[-9, -61], [7, -61]], eye: '#1a1016', lid: '#d98f67', mouth: [0, -40, 5, '#471520'] };
  }

  function moench() {
    const s = [
      textured(ell(0, 8, 42, 46, 'habit'), folds(0.35, 0.9)),
      textured(ell(0, -30, 29, 14, 'habit', { bias: 0.6 }), folds(0.5, 0.6)),
      ell(0, -36, 18, 8, 'habit', { bias: -2 }),
      plate(0, -46, -32, 17, 19, 'pale', { open: true, lip: false, bias: -0.9 }),
      ell(-16, -57, 3.4, 5, 'pale'), ell(16, -57, 3.4, 5, 'pale'),
      ell(0, -59, 16.5, 21, 'pale'),
      textured(ell(0, -65, 18.5, 13, 'hair', { clip: (u, v) => v < -61 + Math.abs(u) * 0.16 && !(v < -70 && Math.abs(u) < 13) && !(v > -68 + ((u * u) % 7) * 0.3 && Math.abs(u) < 13) }), (u) => Math.sin(u * 2.2) * 0.9),
      ell(0, -73, 12, 5.5, 'pale', { bias: 0.8, soft: true }),
      cap(0, -60, 0.5, -52, 1.8, 2.8, 'pale', { bias: 0.5 }),
      cap(-10, -64, -4, -65, 1.1, 1, 'hair', { soft: true }), cap(4, -65, 10, -64, 1, 1.1, 'hair', { soft: true }),
      cap(-12, -24, 0, -8, 1.2, 1.2, 'brass', { soft: true }), cap(12, -24, 0, -8, 1.2, 1.2, 'brass', { soft: true }),
      cap(0, -9, 0, 3, 1.9, 1.9, 'brass'), cap(-4, -5, 4, -5, 1.9, 1.9, 'brass'),
    ];
    return { s, eyes: [[-8, -60], [6, -60]], eye: '#2a1a24', lid: '#cf9d7e', mouth: [0, -47, 6, '#5e2a33'] };
  }

  function ritter() {
    const slit = (u, v) => Math.abs(v + 58) < 2 && Math.abs(u) < 14 && Math.abs(u) > 1.6;
    const helm = plate(0, -78, -36, 33, 37, 'black', { bow: 5, bias: 0.4 });
    const s = [
      // Helmbusch
      ...[0, 1, 2, 3, 4, 5].map((i) => cap(2 + i * 1.5, -80, 14 + i * 4, -90 + i * i * 1.4, 4, 5 - i * 0.3, 'red', { bias: 0.8 - i * 0.15 })),
      textured(ell(0, 10, 38, 48, 'black'), mail),
      ell(-32, -14, 15, 17, 'black', { bias: 0.4 }), ell(32, -14, 15, 17, 'black', { bias: 0.4 }),
      ell(-34, -8, 14, 12, 'black', { bias: 0.2 }), ell(34, -8, 14, 12, 'black', { bias: 0.2 }),
      poly([[-20, -30], [20, -30], [25, 6], [-25, 6]], 'red', { span: 36, bias: 0.2 }),
      // Wappen: schwarzer Turm
      poly([[-8, -21], [-4, -21], [-4, -18], [-2, -18], [-2, -21], [2, -21], [2, -18], [4, -18], [4, -21], [8, -21], [6, -14], [6, 2], [-6, 2], [-6, -14]], 'black', { bias: -0.5 }),
      textured(plate(0, -40, -28, 40, 48, 'black', { bow: 3 }), mail),
      {
        ramp: 'black',
        at(u, v, px) {
          const h = helm.at(u, v, px);
          if (!h) return null;
          if (slit(u, v)) return { ...h, edge: true };
          if (Math.abs(v + 58) < 4 && !h.edge) return { ...h, ramp: 'brass', edge: Math.abs(v + 58) > 3.2 };
          if (Math.abs(u) < 1.8 && v > -76 && !h.edge) return { ...h, ramp: 'brass', bias: 0.4 };
          if (v > -52 && v < -41 && Math.abs(u) > 4 && Math.abs(u) < 13 && Math.floor(u) % 3 === 0 && Math.floor(v) % 3 === 0) return { ...h, edge: true };
          return h;
        },
      },
    ];
    return { s, glow: [[-8, -59], [7, -59]], glowColors: ['#ff5a3c', '#ffd08a'] };
  }

  function tod() {
    const s = [
      textured(ell(0, 12, 44, 52, 'shroud'), folds(0.3, 1)),
      textured(ell(0, -30, 32, 18, 'shroud', { bias: 0.5 }), folds(0.4, 0.8)),
      textured(poly([[0, -97], [12, -91], [22, -76], [26, -54], [21, -34], [0, -26], [-21, -34], [-26, -54], [-22, -76], [-10, -92]], 'shroud', { span: 27, bias: 0.7 }), folds(0.28, 0.6)),
      ell(0, -57, 19, 25, 'shroud', { bias: -4 }),
      ell(0, -39, 9.5, 7.5, 'bone', { bias: -0.4 }),
      ell(0, -61, 16, 16, 'bone'),
      ell(-10, -52, 5, 4, 'bone', { soft: true, bias: 0.4 }), ell(10, -52, 5, 4, 'bone', { soft: true, bias: 0.1 }),
      plate(0, -52, -44, 17, 15, 'bone', { lip: false, open: true }),
      ell(-7, -59, 5, 5.3, 'shroud', { bias: -4 }), ell(7, -59, 5, 5.3, 'shroud', { bias: -4 }),
      poly([[0, -55], [2.8, -49], [-2.8, -49]], 'shroud', { bias: -4 }),
      { ramp: 'bone', at: (u, v) => (v > -47 && v < -40 && Math.abs(u) < 7.5 && (Math.floor(v) === -44 || ((Math.floor(u) % 3) + 3) % 3 === 0) ? { nx: 0, ny: 0, edge: true } : null) },
    ];
    return { s, glow: [[-8, -60], [6, -60]], glowColors: ['#4fb8a0', '#d4ffe6'] };
  }

  // --- Karten und Münzen ---
  const SMALL = {
    herz: ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..'],
    laub: ['..g..', '.ggg.', 'ggggg', '.ggg.', '..g..'],
    eichel: ['.b.b.', 'bbbbb', '.yyy.', '.yyy.', '..y..'],
    schellen: ['..y..', '.yyy.', 'yyyyy', 'ybkby', '.yyy.'],
  };
  const LARGE = {
    herz: [
      '..kkk...kkk..', '.krrrk.krrrk.', 'krhrrrkrrrrrk', 'krhrrrrrrrrdk', 'krrrrrrrrrrdk', 'krrrrrrrrrrdk',
      '.krrrrrrrrdk.', '..krrrrrrdk..', '...krrrrdk...', '....krrdk....', '.....kdk.....', '......k......'],
    laub: [
      '......k......', '.....khk.....', '....khggk....', '...khggngk...', '..khgggngGk..', '.khggggngggGk',
      '.kgggggngggGk', '.kggnggngngGk', '..kggnnnnGGk.', '...kkggnGkk..', '.....kknk....', '.......kk....'],
    eichel: [
      '......kk.....', '......knk....', '...kkknkkk...', '..knbnbnbnk..', '.kbnbnbnbnbk.', '.knbnbnbnbnk.',
      '.kkkkkkkkkkk.', '..kyhyyyyYk..', '..kyhyyyyYk..', '...kyyyyYk...', '....kyyYk....', '.....kkk.....'],
    schellen: [
      '.....kkk.....', '.....kyk.....', '...kkyyykk...', '..kyhyyyyYk..', '.kyhyyyyyyYk.', '.krrrrrrrrrk.',
      '.krrrrrrrrrk.', '.kyyyykyyyYk.', '.kyyyykyyyYk.', '..kyykkkyYk..', '...kkyyYkk...', '.....kkk.....'],
  };

  function paper(p) {
    p.rect(1, 1, CW - 2, CH - 2, '#f3e4bb');
    p.rect(1, 1, CW - 2, 1, '#fff8df');
    p.rect(1, 1, 1, CH - 2, '#fff8df');
    p.rect(1, CH - 2, CW - 2, 1, '#cfae7c');
    p.rect(CW - 2, 1, 1, CH - 2, '#cfae7c');
    // Stockflecken im Pergament
    for (const [x, y] of [[24, 5], [25, 6], [5, 36], [27, 33], [18, 39], [6, 24]]) p.set(x, y, '#e2cc98');
  }

  function back() {
    const p = BJ.blankCard('#2a1a22');
    p.rect(1, 1, CW - 2, CH - 2, '#d8a24a');
    p.rect(2, 2, CW - 4, CH - 4, '#4a1020');
    for (let y = 3; y < CH - 3; y++) {
      for (let x = 3; x < CW - 3; x++) {
        const a = (x + y) % 6;
        const b = (x - y + 60) % 6;
        p.set(x, y, a === 0 || b === 0 ? '#7d1c30' : a === 3 && b === 3 ? '#e0ae58' : '#5e1526');
      }
    }
    // Schild in der Mitte
    const shield = ['ooooooooooo', 'oyyyyoyyyyo', 'oyyyyoyyyyo', 'oyyyyoyyyyo', 'ooooooooooo', 'oyyyyoyyyyo', 'oyyyyoyyyyo', '.oyyyoyyyo.', '..oyyoyyo..', '...oyoyo...', '....ooo....'];
    p.bitmap(10, 16, shield, { o: '#2b0a14', y: '#e8bb5e' });
    return p.canvas();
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
    rivals: [
    {
      name: 'Wirt Kunibert', short: 'Wirt', draw: wirt, hand: { main: 'skin', sleeve: 'linen', r: 4.8 },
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
      name: 'Der Schwarze Ritter', short: 'Ritter', draw: ritter, hand: { main: 'black', trim: 'red', armor: true, r: 4.7 },
      lines: {
        start: ['Dein Banner fällt heute.', 'Zieh. Die Karten, meine ich.'],
        win: ['Schwach.', 'Dein Harnisch klappert vor Angst.', 'Das war erst der Anfang.'],
        lose: ['Nur ein Kratzer.', 'Das wirst du bereuen!', 'Grrr.'],
        push: ['Ein ebenbürtiger Hieb.'],
      },
    },
    {
      name: 'Gevatter Tod', short: 'Tod', draw: tod, hand: { main: 'bone', sleeve: 'shroud', bone: true, r: 2.7 },
      lines: {
        start: ['Ich habe Zeit. Du auch?', 'Alle spielen einmal gegen mich.'],
        win: ['Der Sand rinnt.', 'Du bist blass geworden.', 'Tick. Tack.'],
        lose: ['Wie … lebendig von dir.', 'Aufgeschoben ist nicht aufgehoben.', 'Das ist mir lange nicht passiert.'],
        push: ['Weder hier noch drüben.'],
      },
    },
    ],
    cards: () => BJ.makeCards({ ink: '#2a1a22', red: '#a5242f', small: SMALL, large: LARGE, smallPal: { r: '#c23a3a', g: '#3d7434', b: '#6d4426', y: '#c9862c', k: '#2a1a22' }, paper, back }),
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
      double: '<u>D</u>oppelschlag',
      doubleName: 'Doppelschlag',
      broke: 'Beutel leer!',
      last: 'dein letztes Gold',
      loot: (prize) => `räumt den Platz und lässt ${prize} Gold Beute da`,
      victory: 'Dem Tod entwischt',
      home: (money) => `Du gehst mit ${money} Gold nach Hause.`,
    },
  };
}
