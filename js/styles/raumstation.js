// Stil "Raumstation": die Bar „Zur letzten Boje“ und drei Decks dahinter, Bordausweise als Karten, Raumanzug. Alle Figuren sind frei erfunden.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, RAMPS, raster, ell, cap, seeded, CARD_W: CW, CARD_H: CH, dithered, wallXs, wallY, lampX, lampY, propX } = BJ;
  const { rostbert, jette, ulumo, ilse, bank, milo } = BJ.FIGURES.raumstation;
  Object.assign(RAMPS, {
    hull: ['#080b16', '#141a2c', '#222b44', '#364463', '#56688a', '#8fa4bf'],
    suit: ['#1a2032', '#4a546e', '#828da5', '#b6bfcd', '#dfe5e8', '#ffffff'],
    orange: ['#2a0f0e', '#692616', '#a8441c', '#de6c2a', '#f79c48', '#ffd48a'],
    rust: ['#1a0c0f', '#42201c', '#743a26', '#a65a32', '#cc8346', '#edba78'],
    umber: ['#1a0a12', '#3f201f', '#673629', '#8f5638', '#b87a50', '#e0a878'],
    violet: ['#140a28', '#2c1a4c', '#4a2e74', '#6c44a0', '#9468cc', '#c8a0f4'],
    coral: ['#2e0e22', '#6e2342', '#b33f60', '#e8697e', '#ffa09e', '#ffd8ca'],
    neon: ['#04202a', '#0a4a5a', '#14849a', '#2cc4d4', '#86f0ee', '#e8fffc'],
    teal: ['#081a26', '#10364a', '#1a5a70', '#2b8a9b', '#58bcc2', '#a8eade'],
    void: ['#03050c', '#070b18', '#0c1326', '#141d38', '#20305a', '#40609a'],
    lime: ['#0f2410', '#24541c', '#4a8a28', '#80c038', '#bcec5c', '#f0ffb0'],
  });

  // --- Vier Räume derselben Station ---
  const THEMES = [
    { neon: ['#ff4f9a', '#ffc2dc'], wall: 'hull', planet: 'ring', sky: ['#070716', '#0e0d28', '#1b1540', '#33205c'], prop: 'bar' },
    { neon: ['#ff9a3c', '#ffe6b0'], wall: 'hull', planet: 'rock', sky: ['#080612', '#160c1c', '#2c1426', '#4c2230'], prop: 'cargo' },
    { neon: ['#8ae04a', '#ecffc0'], wall: 'hull', planet: 'gas', sky: ['#040c14', '#07182a', '#0c2a40', '#14465a'], prop: 'plants' },
    { neon: ['#38d8f0', '#e0ffff'], wall: 'hull', planet: 'sun', sky: ['#04040c', '#080a1a', '#0e1230', '#181c4a'], prop: 'core' },
  ];

  const PLANETS = {
    ring: ['#2a1430', '#5c2648', '#a04460', '#e07c70', '#ffc090', '#ffeabc'],
    rock: ['#1c1016', '#40242a', '#744238', '#ac6c48', '#dca468', '#f8dca0'],
    gas: ['#06222c', '#0d4850', '#1b7c74', '#48b48c', '#98dca4', '#e0ffcc'],
    sun: ['#0a1c44', '#143a7c', '#2468b8', '#4ca4e4', '#a0dcfc', '#f4ffff'],
  };
  function planet(p, kind, cx, cy, r, clip) {
    const ramp = PLANETS[kind];
    const put = (x, y, c) => { if (clip(x, y)) p.set(x, y, c); };
    const ring = (front) => {
      if (kind !== 'ring') return;
      for (let y = -r * 1.2; y <= r * 1.2; y++) for (let x = -r * 2.3; x <= r * 2.3; x++) {
        const yy = y + x * 0.28;
        if ((yy > 0) !== front) continue;
        const d = Math.hypot(x / 2.1, yy / 0.5) / r;
        if (d < 0.68 || d > 1.02 || (d > 0.84 && d < 0.88)) continue;
        put(Math.round(cx + x), Math.round(cy + y), dithered(ramp, d < 0.84 ? 3.6 + (x < 0 ? 0.6 : -0.6) : 2.4 + (x < 0 ? 0.5 : -0.5), Math.round(x), Math.round(y)));
      }
    };
    ring(false);
    for (let y = Math.floor(-r); y <= r; y++) for (let x = Math.floor(-r); x <= r; x++) {
      const d = Math.hypot(x, y) / r;
      if (d > 1) continue;
      const nz = Math.sqrt(1 - d * d);
      let l = (-x * 0.62 - y * 0.5) / r + nz * 0.55;
      l = l * 4.4 + 0.8;
      if (kind === 'rock') for (const [a, b, q] of [[-0.3, -0.2, 0.2], [0.25, 0.3, 0.26], [0.1, -0.55, 0.13], [-0.55, 0.35, 0.14], [0.55, -0.15, 0.12]]) { const e = Math.hypot(x / r - a, y / r - b) / q; if (e < 1) l += e > 0.75 ? (x / r < a ? -1 : 0.9) : -0.7; }
      else l += Math.sin(y * (kind === 'gas' ? 0.42 : 0.3) + Math.sin(x * 0.09) * 1.2) * 0.65;
      if (kind === 'gas' && Math.hypot((x / r - 0.1) / 0.3, (y / r - 0.3) / 0.14) < 1) l += 1.3;
      put(cx + x, cy + y, dithered(ramp, l, x, y));
    }
    ring(true);
  }

  function backdrop(L, index) {
    const T = THEMES[index];
    const { W, horizon: h, cx } = L;
    const p = new Pix(W, h);
    const posts = wallXs(L);
    const top = L.wide ? 13 : Math.max(20, h - 172);
    const sill = h - 26;
    const half = 11;
    // Streben: neben den Neonröhren, weiter außen noch einmal
    const isPost = (x) => posts.some((q) => Math.abs(x - q) <= half);
    const inWin = (x, y) => y >= top && y < sill && !isPost(x) && x >= 0 && x < W && !(y - top < 7 && posts.some((q) => Math.abs(x - q) <= half + 7 - (y - top))) && !(sill - y < 7 && posts.some((q) => Math.abs(x - q) <= half + 7 - (sill - y)));
    const rnd = seeded(40 + index);
    for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
      if (inWin(x, y)) {
        const fog = 0.9 + Math.sin(x * 0.021 + y * 0.034 + index) * 1.1 + Math.sin(x * 0.05 - y * 0.06 + index * 2) * 0.7;
        p.set(x, y, dithered(T.sky, fog + 0.4, x, y));
        continue;
      }
      let light = 0.9;
      for (const q of posts) light += 2.7 / (1 + ((x - q) ** 2 + (y - wallY(L) + 8) ** 2) / 700);
      const up = h - y;
      const near = inWin(x + 2, y) || inWin(x - 2, y) || inWin(x, y + 2) || inWin(x, y - 2);
      const rim = inWin(x + 1, y) || inWin(x - 1, y) || inWin(x, y + 1) || inWin(x, y - 1);
      let k = 0;
      if (rim) k = -2; else if (near) k = 1.1;
      else if (y >= sill) { const q = (x - cx + 600) % 42; k = up === 25 ? 1.2 : q === 0 ? -1.3 : q === 1 ? 0.6 : up === 9 ? -1 : up === 8 ? 0.6 : (q === 5 || q === 37) && (up === 20 || up === 13) ? 1.4 : 0; } else if (y < top) { const q = (x - cx + 600) % 28; k = q === 0 ? -1 : q === 1 ? 0.5 : (top - y) % 11 === 6 ? -0.8 : 0; }
      p.set(x, y, dithered(RAMPS.hull, light + k, x, y));
    }
    for (let i = 0; i < W * h / 170; i++) {
      const x = Math.floor(rnd() * W); const y = Math.floor(rnd() * h); const b = rnd();
      if (!inWin(x, y)) continue;
      p.set(x, y, b > 0.75 ? '#ffffff' : b > 0.4 ? '#a8b4dc' : '#5c6494');
      if (b > 0.95) for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inWin(x + a, y + c)) p.set(x + a, y + c, '#7c88c0');
    }
    if (L.wide) {
      planet(p, T.planet, cx - 88, top + 30, 22, inWin);
      if (index) planet(p, index === 1 ? 'gas' : 'rock', cx + 104, top + 14, 6, inWin);
    } else {
      planet(p, T.planet, cx - 28, top + 34, 26, inWin);
      planet(p, index === 1 ? 'gas' : 'rock', cx + 48, top + 18, 6, inWin);
    }
    props(p, L, T, index, sill, top);
    // Fassungen der Neonröhren
    for (const x of posts) {
      const y = wallY(L);
      p.rect(x - 5, y + 1, 11, 4, '#141a2c'); p.rect(x - 5, y + 1, 11, 1, '#56688a');
      p.rect(x - 5, y - 25, 11, 4, '#141a2c'); p.rect(x - 5, y - 25, 11, 1, '#56688a');
    }
    return p.canvas();
  }

  function props(p, L, T, index, sill, top) {
    const { cx, W } = L;
    const spots = L.wide ? [cx - 92, cx + 92] : [cx - 70, cx + 70];
    if (L.wide && W > 430) spots.push(cx - 190, cx + 190);
    if (T.prop === 'bar') {
      for (const s of L.wide ? spots : []) for (let i = -3; i < 4; i++) {
        const [c, hi] = [['#c03a78', '#ffa8d0'], ['#2a90a8', '#a0f4f4'], ['#c08030', '#ffe090'], ['#5a48a8', '#c0b0ff'], ['#5a9a38', '#d0ff90']][(i + 10 + s) % 5 | 0];
        const x = s + i * 8; const bh = [12, 9, 14, 10, 12, 8, 13][i + 3];
        p.rect(x - 2, sill - bh + 3, 5, bh - 3, c); p.rect(x - 1, sill - bh + 3, 1, bh - 4, hi); p.rect(x - 1, sill - bh - 1, 3, 4, c); p.rect(x - 1, sill - bh - 2, 3, 1, '#dfe5e8');
      }
      if (L.wide) sign(p, cx + 92, top + 20, T);
    } else if (T.prop === 'cargo') {
      for (const s of spots) for (const [dx, dy, w, h, c] of [[-20, 0, 20, 17, 'orange'], [1, 0, 18, 13, 'teal'], [-13, 17, 16, 12, 'rust']]) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const e = x === 0 || y === 0 || x === w - 1 || y === h - 1;
          p.set(s + dx + x, sill - dy - h + y, e ? RAMPS[c][0] : dithered(RAMPS[c], 2.5 - x / w - (y < 2 ? -1 : 0) - (x % 6 === 0 ? 0.9 : 0), x, y));
        }
        p.rect(s + dx + 4, sill - dy - h + 5, 6, 3, '#f0e6c8');
      }
    } else if (T.prop === 'plants') {
      for (const s of spots) {
        p.rect(s - 20, sill - 6, 41, 6, '#364463'); p.rect(s - 20, sill - 6, 41, 1, '#8fa4bf');
        const r = seeded(s + 900);
        for (let i = 0; i < 13; i++) {
          const x0 = s - 17 + i * 2.9; const len = 10 + r() * 17; const lean = (r() - 0.5) * 0.7; const c = Math.floor(r() * 2);
          for (let t = 0; t < len; t++) {
            const x = Math.round(x0 + lean * t + Math.sin(t * 0.3) * 0.6); const y = Math.round(sill - 7 - t);
            p.set(x, y, RAMPS.lime[2]);
            if (t > 3 && t % 3 === 0) { p.rect(x - 2, y, 2, 1, RAMPS.lime[3 - c]); p.rect(x + 1, y - 1, 2, 1, RAMPS.lime[3]); }
          }
          if (i % 3 === 1) { const x = Math.round(x0 + lean * len); const y = Math.round(sill - 7 - len); p.rect(x - 1, y - 1, 4, 3, '#e8697e'); p.rect(x, y - 2, 2, 5, '#e8697e'); p.rect(x, y, 2, 1, '#ffe6b0'); }
        }
      }
    } else {
      for (const s of spots) {
        const w = L.wide ? 40 : 22; const t = sill - 30;
        p.rect(s - w / 2, t, w, sill - t, '#0b0f1e'); p.rect(s - w / 2, t, w, 1, '#56688a'); p.rect(s - w / 2, t, 1, sill - t, '#364463');
        const r = seeded(s + 70);
        for (let y = t + 4; y < sill - 3; y += 4) { p.rect(s - w / 2 + 3, y + 2, w - 6, 1, '#1c2440'); for (let x = s - w / 2 + 3; x < s + w / 2 - 3; x += 3) { const b = r(); if (b > 0.35) p.rect(x, y, 2, 1, b > 0.93 ? '#ff6a5a' : b > 0.7 ? '#e0ffff' : b > 0.5 ? '#38d8f0' : '#1a6a88'); } }
      }
    }
  }
  // Leuchtschild mit einer Boje
  function sign(p, x, y, T) {
    p.rect(x - 15, y - 13, 31, 29, '#0b0d1c'); p.rect(x - 15, y - 13, 31, 1, '#364463');
    p.bitmap(x - 11, y - 10, [
      '..........nnn..........', '.........n...n.........', '..........nnn..........', '...........n...........', '.c........nnn........c.', 'c........n...n........c', 'c..c.....n...n.....c..c', 'c..c....n.....n....c..c', '.c......nnnnnnn......c.', '.......n.......n.......', '.......n.......n.......', '......nnnnnnnnnnn......', '.....n...........n.....', '.....n...........n.....', '......nnnnnnnnnnn......',
    ], { n: T.neon[0], c: '#38d8f0' });
    for (let i = 0; i < 4; i++) p.rect(x - 11 + i * 6, y + 9 + (i & 1), 5, 1, '#38d8f0');
  }

  // --- Tisch: dunkles Glas mit Sternkarte, Leuchtkante, Metall ---
  function table(L, index) {
    const T = THEMES[index];
    const { W, H, cx, horizon } = L;
    const h = H - horizon;
    const p = new Pix(W, h);
    const vanish = 210;
    const nn = [T.neon[0], T.neon[1]];
    const rnd = seeded(5);
    const orbitY = h * 0.42;
    for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
      const u = ((x - cx) / (y + vanish)) * vanish;
      const a = L.rim ? L.rim(x - cx, y) : Math.abs(u);
      const near = Math.hypot((x - cx) / (W * 0.62), (y - h * 0.38) / (h * 0.95));
      const light = 3.6 - near * near * 2.2;
      const e = L.runner - a;
      let c;
      if (y < 3) c = [nn[1], nn[0], '#080b16'][y];
      else if (e > 0) {
        const o = Math.hypot(u, (y - orbitY) * 1.35);
        c = dithered(RAMPS.void, 1.9 + (light - 2.6) * 0.7, x, y);
        if ([30, 58, 86].some((r) => Math.abs(o - r) < 0.6)) c = RAMPS.void[4];
        if (e < 1.2 || (e > 3 && e < 4)) c = e < 1.2 ? RAMPS.hull[4] : '#080b16';
        else if (e < 3) c = e < 2.2 ? nn[1] : nn[0];
        else if (e < 8 && (x + y) & 1) c = RAMPS.void[4];
      } else {
        const seam = ((y + 6) % 38);
        const s2 = Math.floor(a - L.runner);
        const k = seam === 0 ? -1.3 : seam === 1 ? 0.8 : s2 === 14 ? -1 : s2 === 15 ? 0.6 : s2 > 5 && s2 < 8 && (seam === 6 || seam === 32) ? 1.3 : Math.sin(y * 2.3 + Math.sin(u * 0.05)) * 0.15;
        c = dithered(RAMPS.hull, light - 0.5 + k - (s2 < 3 ? 1.2 : 0), x, y);
      }
      p.set(x, y, c);
    }
    for (let i = 0; i < 46; i++) { const u = (rnd() * 2 - 1) * (L.runner - 12); const y = 6 + Math.floor(rnd() * (h - 8)); p.set(Math.round(cx + u * (y + vanish) / vanish), y, i % 5 ? '#33508a' : '#8fb0e0'); }
    for (const [r, a, c] of [[30, 2.6, '#e07c70'], [58, 0.5, '#48b48c'], [86, 3.6, '#4ca4e4']]) { const y = Math.round(orbitY + Math.sin(a) * r / 1.35); const x = Math.round(cx + Math.cos(a) * r * (y + vanish) / vanish); p.rect(x - 1, y - 1, 3, 3, c); p.set(x - 1, y - 1, '#ffffff'); }
    if (L.wide) {
      // Kugelglas mit Leuchtgetränk
      raster(p, [
        ell(6, 16, 16, 4.5, 'hull', { soft: true, bias: -3 }), ell(0, 15, 9, 3, 'suit', { bias: -0.6 }), cap(0, 6, 0, 14, 1.6, 1.8, 'suit', { bias: 0.2 }),
        ell(0, -6, 14, 14, 'neon', { bias: -1.4 }), ell(0, -3, 12, 10.6, 'lime', { bias: 0.4, soft: true }), ell(0, -7, 11.4, 3, 'lime', { bias: 1.6, soft: true }),
        cap(4, -6, 12, -25, 1, 1, 'coral', { bias: 1, soft: true }), ell(-4, 0, 1.6, 1.6, 'lime', { bias: 3, soft: true }), ell(3, 3, 1.2, 1.2, 'lime', { bias: 3, soft: true }), cap(-10, -10, -7, -15, 0.9, 0.7, 'suit', { bias: 3, soft: true }),
      ], { ox: propX(L), oy: 36 });
      raster(p, [ell(6, 14, 16, 5, 'hull', { soft: true, bias: -3 }), ell(0, 12, 13, 5, 'hull', { bias: 0.6 }), ell(0, 10, 9, 3, 'neon', { bias: 1 })], { ox: lampX(L), oy: lampY(L) + 12 - horizon - 6 });
    }
    return p.canvas();
  }
  // Neonröhre und kleiner Holoplanet als Tischlicht
  function tube([c, hi], flick) {
    const p = new Pix(7, 22);
    p.rect(1, 0, 5, 22, c); p.rect(2, 0, 3, 22, hi); if (!flick) p.rect(3, 1, 1, 20, '#ffffff');
    return p.canvas();
  }
  function holo(f) {
    const p = new Pix(23, 26);
    for (let y = 14; y < 26; y++) for (let x = 0; x < 23; x++) if (Math.abs(x - 11) < 3 + (25 - y) * 0.5 && (y + f) % 3 === 0 && (x + y) & 1) p.set(x, y, '#14849a');
    for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) if (Math.hypot(x, y) <= 8) p.set(11 + x, 9 + y, (y + 9 + f) % 4 === 0 ? '#0a4a5a' : dithered(RAMPS.neon, 3.4 - (x + y) * 0.16 + Math.sin(x * 0.7 + f * 0.8 + y * 0.4) * 0.8, x, y));
    return p.canvas();
  }

  // --- Karten: Bordausweise mit farbigem Kopf, Passbild und Strichcode ---
  const EDGE = '#101830';
  const SHAPES = { herz: 'herz', schellen: 'karo', laub: 'pik', eichel: 'kreuz' };
  const SMALL = {
    herz: ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'], schellen: ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
    laub: ['...#...', '..###..', '.#####.', '#######', '#######', '##.#.##', '..###..'], eichel: ['..###..', '..###..', '##.#.##', '#######', '#######', '...#...', '..###..'],
  };
  // Besatzung: linke Hälfte mit Mittelspalte. w Anzug, W Schatten, R Farbe, k Linie, s Haut, H Haar, y Metall
  const mirror = (rows) => rows.map((r) => r + [...r.slice(0, -1)].reverse().join(''));
  const CREW = {
    B: mirror([ // Pilot im Helm
      '.......kkkk', '.....kkwwwR', '....kwwwwwR', '...kwwwwwwR', '...kwwkkkkk', '..kwwkvvvvv', '..kwwkvhhvv', '..kwkkkkkkk', '..kwkssssss', '..kwksskkss', '..kWksskkss',
      '..kWkssssss', '..kWkssssSS', '...kWksssrr', '...kWkkssss', '....kWWkkkk', '.....kkWWWW', '...kkykkkkk', '..kRRyyyyyy', '.kRRRRkkkkk', 'kRRRRRRRRRw', 'kRRwwRRRRRw', 'kRRwwRRRRRw', 'kRRRRRRRRRw', 'kRRRRRRRRRw', 'kRRRRRRRRRw',
    ]),
    D: mirror([ // Kommandantin mit Dutt und Sprechgarnitur
      '........kkk', '.......kHHH', '.......kHhH', '......kkkkk', '....kkHHHHH', '...kHHHhHHH', '...kHHhHHHH', '..kHHHHHHss', '..kHHHsssss', '..kHsskksss', '..yysskksss',
      '..yyspsssss', '..kHsssssSS', '...kHsssrrr', '...kkkssssS', '.....kkkSSS', '.......kSSS', '....kkkywww', '..kkRRRkyww', '.kRRRRRRkyw', 'kRRyRyRRRky', 'kRRRRRRRRRk', 'kRRRRRRRRRk', 'kRRwRRRRRRk', 'kRRwRRRRRRk', 'kRRwRRRRRRk',
    ]),
    K: mirror([ // Kapitän mit Schirmmütze und Bart
      '......kkkkk', '....kkRRRRR', '...kRRRRRRy', '..kRRRRRRyh', '..kRRRRRRRy', '...kyyyyyyy', '..kkkkkkkkk', '....kkkkkkk', '...kgssssss', '...kgsskkss', '...kgsskkss', '...kggsssss',
      '...kgggsSSS', '...kggggggg', '....kgggrrr', '....kgggggg', '.....kggggg', '...kkkkgggg', '.kkyyyRkkgg', 'kyyyyyRRRkk', 'kyykykRRRRw', 'kRRRRRRRRRw', 'kRRRRRRRRyw', 'kRRRRRRRRRw', 'kRRRRRRRRyw', 'kRRRRRRRRRw',
    ]),
  };
  const PEOPLE = { k: '#0c1024', w: '#f4f8fa', W: '#a8b6c8', v: '#2b6f9c', h: '#a8ecff', s: '#eab48c', S: '#c48460', p: '#e88f7a', r: '#a83c48', H: '#3c2440', y: '#f0b848', g: '#d4dce4' };
  // Brustbild, auf das Passbild beschnitten
  function crew(p, rank, robe) {
    const shine = { D: '#7a4a7c', K: '#fff4c0' }[rank] || PEOPLE.h; // Haar, Mützenstern oder Visier
    p.bitmap(11, 15, CREW[rank].slice(0, 25).map((row) => row.slice(2, 20)), { ...PEOPLE, R: robe, h: shine });
  }
  // Höhere Ziffern: zwei Zeilen doppelt
  const tall = (g) => g.flatMap((r, i) => (i === 1 || i === 5 ? [r, r] : [r]));

  // Je Farbe: Kopf, Glanz, Schatten, Hintergrund im Passbild
  const PASS = {
    herz: ['#b81448', '#e03868', '#6c0828', '#f8d4dc'], schellen: ['#d05800', '#f48420', '#7c3000', '#fce0c0'],
    laub: ['#1c3c9c', '#3c68d0', '#0c1c58', '#d0dcf8'], eichel: ['#08703c', '#20a058', '#04401f', '#cceed4'],
  };
  function blankPass(top, hi, dark) {
    const p = BJ.blankCard(EDGE, '#eef4f6', '#ffffff', '#a8b8c8');
    for (let y = 2; y < CH - 2; y++) for (let x = 2; x < CW - 2; x++) p.set(x, y, (x + y * 2) % 7 === 0 ? '#e2eaee' : '#eef4f6');
    p.rect(1, 1, CW - 2, 13, top); p.rect(1, 1, CW - 2, 1, hi); p.rect(1, 13, CW - 2, 1, dark);
    // Abgeschrägte Ecke oben rechts
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5 - i; j++) { const at = ((i) * CW + CW - 1 - j) * 4; p.d[at + 3] = 0; }
    for (let i = 0; i < 6; i++) p.set(CW - 6 + i, i, EDGE);
    return p;
  }
  const emblem = (p, suit) => { const [top, hi, dark] = PASS[suit]; BJ.symbol(p, SHAPES[suit], 11, 16, 17, 19, [dark, top, top, hi]); };
  function face(suit, rank) {
    const [top, hi, dark, soft] = PASS[suit];
    const p = blankPass(top, hi, dark);
    if (BJ.isFigure(rank)) {
      // Passbild
      p.rect(10, 15, 20, 26, EDGE); p.rect(11, 16, 18, 24, soft);
      for (let y = 16; y < 40; y += 4) p.rect(11, y, 18, 1, '#ffffff');
      crew(p, rank, top);
    } else {
      emblem(p, suit);
      [...'11010011010111001'].forEach((c, i) => { if (c === '1') p.rect(11 + i, 37, 1, 3, EDGE); }); // Strichcode
    }
    // Leuchtpunkte am Rand
    for (const y of [26, 30, 34, 38]) p.rect(4, y, 3, 2, y === 26 ? top : '#b8c6d2');
    const digits = tall(BJ.glyph(rank));
    p.bitmap(4, 4, digits, { '#': dark });
    p.bitmap(3, 3, digits, { '#': '#ffffff' });
    p.bitmap(2, 16, SMALL[suit], { '#': top });
    for (let x = 15; x < 24; x += 3) p.rect(x, 6, 2, 2, hi);
    return p;
  }
  function back() {
    const p = blankPass('#22304c', '#5c7098', EDGE);
    for (let y = 14; y < CH - 2; y++) for (let x = 2; x < CW - 2; x++) p.set(x, y, (x + y) % 8 < 4 ? '#e4ecf0' : '#d2dee6');
    // Goldener Chip, Boje, Warnstreifen
    p.rect(4, 4, 9, 7, '#7c4c14'); p.rect(5, 5, 7, 5, '#f0b848'); p.rect(8, 5, 1, 5, '#7c4c14'); p.rect(5, 7, 7, 1, '#7c4c14');
    for (let x = 15; x < 24; x += 3) p.rect(x, 6, 2, 2, '#38d0e0');
    p.bitmap(8, 17, ['......kkk......', '......kyk......', '......kkk......', '.c.....k.....c.', 'c..c..kkk..c..c', 'c..c.kwwwk.c..c', 'c..c.kwwwk.c..c', '.c..kooooook.c.', '....kooooook...', '...kwwwwwwwk...', '...kwwwwwwwk...', '..koooooooook..', '..koooooooook..', '..kkkkkkkkkkk..', '.b.bbb.bbb.bb.b'], { k: EDGE, y: '#ffe08c', w: '#ffffff', o: '#f06020', c: '#1890a8', b: '#1890a8' });
    for (let x = 2; x < CW - 2; x++) for (let y = 36; y < CH - 2; y++) p.set(x, y, (x + y) % 8 < 4 ? '#f0a820' : EDGE);
    return p;
  }

  function credits() {
    return [['#ff9a34', '#c85c10', '#a8461a'], ['#38c4ff', '#1470b0', '#14609a'], ['#ff4f9a', '#b01c60', '#98205a'], ['#8ae04a', '#3c8c28', '#2c7a28']].map(([y, Y, b]) => {
      const p = new Pix(11, 7);
      p.bitmap(0, 0, ['..kkkkkkk..', '.kwyyyyyyk.', 'kyyYwwwYyyk', 'kyyYwYYYyyk', 'kkyyyyyyykk', 'kbbbbbbbbbk', '.kkkkkkkkk.'], { k: '#060814', w: '#ffffff', y, Y, b });
      return p.canvas();
    });
  }

  BJ.STYLES = BJ.STYLES || [];
  BJ.STYLES[2] = {
    id: 'raumstation',
    label: 'Raumstation',
    hand: { main: 'suit', sleeve: 'suit', trim: 'orange', glove: true, suit: true, r: 6 },
    bank: { draw: bank },
    host: { name: 'Astronaut Milo', short: 'Milo', draw: milo },
    rivals: [
      {
        name: 'Rostbert', short: 'Rostbert', draw: rostbert, hand: { main: 'rust', trim: 'steel', armor: true, r: 4.8 },
        lines: {
          start: ['Kochwäsche oder Karten?', 'Ich war mal eine Waschmaschine. Lach nicht.'],
          win: ['Sauber gewonnen.', 'Dich habe ich durchgeschleudert.', 'Vorwaschgang beendet.'],
          lose: ['Mir ist eine Schraube locker.', 'Fehler E18. Pumpe verstopft.', 'Hast du meine zweite Socke?'],
          push: ['Pause im Schongang.'],
        },
      },
      {
        name: 'Schmugglerin Jette', short: 'Jette', draw: jette, hand: { main: 'umber', sleeve: 'orange', cuff: 'foam', trim: 'foam', r: 4.3 },
        lines: {
          start: ['Die Kisten hast du nie gesehen.', 'Schnell, mein Schiff steht im Halteverbot.'],
          win: ['Das verbuche ich als Fracht.', 'Zollfrei gewonnen.', 'Danke, das zahlt den Treibstoff.'],
          lose: ['Das war geliehenes Geld!', 'Mist. Ich nehme den Hinterausgang.', 'Du spielst wie der Zoll.'],
          push: ['Wir teilen. Diesmal.'],
        },
      },
      {
        name: 'Ulumo Vierhand', short: 'Ulumo', draw: ulumo, hand: { main: 'violet', sleeve: 'teal', r: 4.4 },
        lines: {
          start: ['Zwei Hände spielen, zwei trinken.', 'Mein drittes Auge schaut weg. Versprochen.'],
          win: ['Dafür klatsche ich doppelt.', 'Meine Kiemen kribbeln vor Freude.', 'Vier Daumen hoch. Für mich.'],
          lose: ['Eine Hand wusste es vorher.', 'Alle drei Augen zu und durch.', 'Darauf gieße ich erst die Blumen.'],
          push: ['Gleichstand. Wie in meinen Armen.'],
        },
      },
      {
        name: 'Bord-KI ILSE', short: 'ILSE', draw: ilse, hand: { main: 'suit', trim: 'neon', armor: true, r: 4.6 },
        lines: {
          start: ['Setz dich gerade hin, Kind.', 'Ich steuere hier auch die Luft. Nur so.'],
          win: ['Das habe ich berechnet, Schätzchen.', 'Iss etwas, dann spielst du besser.', 'Ich rechne schon seit gestern mit dir.'],
          lose: ['Ich muss kurz neu starten.', 'Das war sicher ein Rundungsfehler.', 'Wer hat an meinem Kaktus gewackelt?'],
          push: ['Unentschieden. Ich rechne nach.'],
        },
      },
    ],
    cards: () => BJ.makeCards(face, back),
    coins: credits,
    backdrop,
    table,
    lights: (i) => ({ wall: [tube(THEMES[i].neon)], table: [0, 1, 2, 3].map(holo), wallGlow: THEMES[i].neon[0], tableGlow: '#2cc4d4', steady: true }),
    tunes: {
      win: [[[523, 0, 0.2], [784, 0.08, 0.2], [1047, 0.16, 0.2], [1568, 0.24, 0.5]], 'triangle', 0.09],
      blackjack: [[[523, 0, 0.16], [659, 0.07, 0.16], [784, 0.14, 0.16], [1047, 0.21, 0.16], [1319, 0.28, 0.16], [2093, 0.38, 0.7]], 'triangle', 0.09],
      lose: [[[392, 0, 0.3], [311, 0.16, 0.3], [233, 0.32, 0.3], [156, 0.48, 0.7]], 'triangle', 0.1],
      victory: [[[392, 0, 0.2], [523, 0.18, 0.2], [784, 0.36, 0.4], [698, 0.72, 0.2], [784, 0.9, 0.2], [1047, 1.08, 1]], 'triangle', 0.1],
    },
    dice: {
      die: { face: '#101a38', light: '#86f0ee', side: '#0a1024', line: '#2cc4d4', pip: '#e8fffc', one: '#ff4f9a' },
      bigDie: { ramp: ['#071228', '#0d2040', '#14345c', '#1c5078', '#2c86a4', '#86f0ee'], line: '#2cc4d4', pip: ['#86f0ee', '#e8fffc', '#ffffff'], one: ['#ff4f9a', '#ffb0d4', '#ffffff'], glass: true },
      cup: { body: 'hull', rim: 'neon' },
      lid: { face: '#dfe5e8', ring: '#ff9a34', line: '#141a2c', side: '#828da5' },
    },
    knack: {
      win: ['Ein Leben weniger an Bord.', 'Gleich schwebst du im Freien.', 'Dein Schild ist durch.'],
      lose: ['Treffer, aber kein Hüllenbruch.', 'Die Reserve läuft.', 'Nur ein Sensorfehler.'],
    },
    arsch: {
      suits: { schellen: 'Karo', herz: 'Herz', laub: 'Pik', eichel: 'Kreuz' },
      win: ['Ab in den Frachtraum, Arschloch!', 'Deine besten Karten schweben zu mir.', 'Putz die Luftschleuse, Arschloch.'],
      lose: ['Genieß die Umlaufbahn da oben.', 'Kapitän auf Zeit, mehr nicht.', 'Der Absturz kommt noch.'],
    },
    mau: {
      emblem, ground: () => '#eef4f6', // Farbzeichen wie auf der Karte und der Grund dahinter, für die Farbwahl
      peek: 24, // So viel der Karte braucht es, um Zahl und Farbzeichen zu sehen.
      win: ['Mau Mau! Alle Karten von Bord.', 'Meine Hand ist leer wie das All.', 'Mau Mau! Landung geglückt.'],
      lose: ['Sauber angedockt.', 'Diese Runde funke ich lieber nicht nach Hause.', 'Noch ein Start, dann hab ich dich.'],
    },
    luegen: {
      win: ['Lügendetektor aus, Sieg an.', 'Leere Hände, voller Erfolg.', 'Meine Sensoren sahen alles.'],
      lose: ['Dein Puls hat nichts verraten!', 'So lügt nicht mal der Bordcomputer.', 'Diese Ansagen waren nicht von dieser Welt.'],
      caught: ['Alarm! Alles in deinen Frachtraum.', 'Der Scanner lügt nie.', 'Diese Daten waren gefälscht.'],
    },
    schock: {
      dark: ['Dunkel im Ersten!', 'Dunkel wie da draußen.', 'Licht aus: Dunkel!'],
      win: ['Der Deckel ist in deine Umlaufbahn geraten.', 'Die Runde geht auf dich, Raumfahrer.', 'Prost! Schwerelos trinkt es sich leichter.', 'Noch einer für deine Sammlung.'],
    },
    roulette: {
      wheel: { wood: 'hull', red: ['#d8283c', '#7a1024'], black: ['#1c2444', '#0a0e20'], green: ['#3cac3c', '#1a6424'], ink: '#ffffff' },
      start: ['Rot, Schwarz oder schwarzes Loch?', 'Der Kessel dreht sich, die Station auch.'],
      spin: ['Nichts geht mehr!', 'Kugel in der Umlaufbahn!'],
      win: ['Sauberer Landeanflug!', 'Du hast ja Sternenglück!'],
      lose: ['Ins schwarze Loch damit.', 'Die Boje dankt.'],
    },
    text: BJ.spoken({
      money: 'Credits',
      double: 'Verdoppeln',
      doubleName: 'Verdoppeln',
      broke: 'Konto leer!',
      last: 'deine letzten Credits',
      loot: (prize) => BJ.T`verlässt den Tisch und lässt ${prize} Credits zurück`,
      victory: 'Station erobert',
      home: (money) => BJ.T`Du fliegst mit ${money} Credits nach Hause.`,
    }),
  };
}
