// Stil "Agenten-Casino": Smoking, Filz und Jetons. Alle Figuren sind frei erfunden.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, RAMPS, raster, ell, cap, plate, poly, textured, seeded, CARD_W: CW, CARD_H: CH, dithered, wallXs, wallY, lampX, lampY } = BJ;

  Object.assign(RAMPS, {
    tux: ['#040509', '#0c0e16', '#161925', '#242938', '#383f52', '#596179'],
    shirt: ['#3a3f52', '#767d92', '#aab0bf', '#d3d6dd', '#eff0f0', '#ffffff'],
    felt: ['#03130d', '#08271a', '#0d3a27', '#145238', '#23704e', '#4f9c76'],
    petrol: ['#04101a', '#091f30', '#0e3046', '#15445f', '#24617f', '#4b8ea8'],
    night: ['#05060d', '#0b0e1c', '#131830', '#1d2546', '#2e3a64', '#566693'],
    mahogany: ['#0b0507', '#1b0b0d', '#321314', '#4e1f1b', '#703326', '#98523a'],
    leather2: ['#050507', '#101014', '#1c1b21', '#2d2b33', '#49454f', '#746d78'],
    glass: ['#1b2f36', '#365660', '#5d8b92', '#92bfc2', '#c9e7e4', '#f6fffb'],
    olive: ['#12180b', '#2b371a', '#46572a', '#66793b', '#8d9f57', '#bccb88'],
    raven: ['#07060b', '#120f18', '#201a28', '#33293c', '#4f4058', '#7b6680'],
    silver: ['#25272f', '#4f5462', '#7f8696', '#aeb4c0', '#d6dae0', '#ffffff'],
    uniform: ['#0c120f', '#1a2620', '#2a3b31', '#3e5546', '#587360', '#829c86'],
    rose: ['#3a1622', '#7c3a40', '#b8685c', '#e09a80', '#f5c7a6', '#ffe6cd'],
  });

  // --- Räume ---
  const THEMES = [
    { wall: ['#0d0a10', '#1d1218', '#331b22', '#4e2a2e', '#6f403c', '#96604f'], wood: 'mahogany', felt: 'felt', kind: 'damask', prop: 'window', glow: '#d99a4a' },
    { wall: ['#0a0c14', '#141a28', '#1f293d', '#2f3c55', '#465672', '#6a7c98'], wood: 'mahogany', felt: 'petrol', kind: 'stripe', prop: 'drapes', glow: '#e0a860' },
    { wall: ['#0b0d0b', '#161c17', '#232d25', '#344237', '#4b5d4e', '#6f8370'], wood: 'mahogany', felt: 'felt', kind: 'panel', prop: 'bottles', glow: '#d99a4a' },
    { wall: ['#07090f', '#10141d', '#1b212d', '#2a3240', '#404a5a', '#667284'], wood: 'leather2', felt: 'night', kind: 'steel', prop: 'tank', glow: '#4aa8c8' },
  ];
  const SKIRT = 24; // Höhe der Holzverkleidung

  function pattern(kind, x, y) {
    if (kind === 'damask') {
      const row = Math.floor(y / 14);
      const dx = Math.abs(((x + (row & 1) * 9) % 18) - 9);
      const dy = Math.abs((y % 14) - 7);
      return dx + dy < 4 ? 0.75 : dx + dy === 6 ? 0.35 : 0;
    }
    if (kind === 'stripe') return x % 12 < 6 ? 0.45 : x % 12 === 6 ? -0.5 : 0;
    if (kind === 'panel') {
      const px = x % 46;
      const py = y % 58;
      if (px < 2 || py < 2) return -0.9;
      if (px === 2 || py === 2) return 0.7;
      return px > 6 && px < 42 && py > 6 && py < 54 && (px === 7 || py === 7 || px === 41 || py === 53) ? -0.5 : 0;
    }
    const px = x % 40;
    const py = y % 26;
    if (!px || !py) return -1.2;
    if (px === 1 || py === 1) return 0.8;
    return (px === 5 || px === 36) && (py === 5 || py === 22) ? 1.2 : Math.sin(y * 2.1) * 0.12;
  }

  function buildWall(L, theme) {
    const { W, horizon } = L;
    const p = new Pix(W, horizon);
    const lights = wallXs(L).map((x) => [x, wallY(L) - 8]);
    const offset = 460 - L.cx; // Muster mittig ausrichten
    for (let y = 0; y < horizon; y++) {
      for (let x = 0; x < W; x++) {
        let light = 0.7;
        for (const [lx, ly] of lights) light += 3 / (1 + ((x - lx) ** 2 + (y - ly) ** 2 * 0.7) / 1600);
        light -= Math.max(0, Math.abs(x - L.cx) / (W / 2) - 0.75) * 2;
        const up = horizon - y;
        if (up > SKIRT) p.set(x, y, dithered(theme.wall, light + pattern(theme.kind, x + offset, y + 400 - horizon + 6), x, y));
        else if (up > SKIRT - 2) p.set(x, y, dithered(RAMPS.brass, light * 0.7 + (up === SKIRT ? 1 : 0), x, y));
        else {
          const px = (x + offset) % 34;
          const edge = px === 0 ? -1.2 : px === 5 || up === SKIRT - 6 ? 0.7 : px === 29 ? -0.7 : 0;
          p.set(x, y, dithered(RAMPS[theme.wood], light + 0.6 + edge, x, y));
        }
      }
    }
    return p;
  }

  // Nachthimmel über einer Bucht, mit Lichtern am Ufer und ihrem Schimmer im Wasser
  function bay(p, x0, y0, w, h, seed) {
    const rnd = seeded(seed);
    const sea = Math.floor(h * 0.62);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const hill = sea - 3 - Math.sin(x * 0.17 + seed) * 3 - Math.sin(x * 0.4) * 1.5;
        const m = Math.hypot(x - w * 0.7, y - h * 0.2);
        let c = y < h * 0.3 ? '#0a1226' : (x + y) & 1 && y < h * 0.42 ? '#0a1226' : '#111d38';
        if (m < 4.2) c = m < 3.2 ? '#fdf6d8' : '#cfd3c4';
        else if (y >= sea) c = Math.abs(x - w * 0.7) < 4 && (y + x) % 3 === 0 ? '#8fa3b8' : (y % 3 === 0 && (x * 7 + y) % 5 < 2) ? '#1c3454' : '#0c1a30';
        else if (y > hill) c = '#060a14';
        p.set(x0 + x, y0 + y, c);
      }
    }
    for (let i = 0; i < w / 3; i++) {
      const x = Math.floor(rnd() * w);
      const c = rnd() > 0.3 ? '#ffd27a' : '#ff8a5a';
      p.set(x0 + x, y0 + sea - 1 - Math.floor(rnd() * 3), c);
      if (rnd() > 0.4) p.set(x0 + x, y0 + sea + 2 + Math.floor(rnd() * 4), '#7a5f3c');
    }
    for (let i = 0; i < 7; i++) p.set(x0 + Math.floor(rnd() * w * 0.55), y0 + Math.floor(rnd() * h * 0.35), '#b8c4dc');
  }

  function frame(p, x, y, w, h, light = 3, dark = 1) {
    p.rect(x, y, w, 2, RAMPS.brass[light]);
    p.rect(x, y, 2, h, RAMPS.brass[light]);
    p.rect(x + w - 2, y, 2, h, RAMPS.brass[dark + 1]);
    p.rect(x, y + h - 2, w, 2, RAMPS.brass[dark]);
  }

  function addProp(p, L, x, theme, i) {
    const base = L.horizon - SKIRT;
    if (theme.prop === 'window' || theme.prop === 'drapes') {
      const h = 54;
      const top = base - h - 1;
      bay(p, x - 17, top, 35, h, 11 + i * 5);
      frame(p, x - 19, top - 2, 39, h + 3);
      p.rect(x, top, 1, h, '#8a5a26');
      p.rect(x - 17, top + 20, 35, 1, '#8a5a26');
      if (theme.prop === 'drapes') {
        for (let y = -6; y < h + 2; y++) {
          for (let d = 0; d < 40; d++) {
            const side = d < 20 ? d : 39 - d;
            // Schals: oben breit, in der Mitte gerafft, unten wieder weiter
            const open = 17 - 9 * Math.exp(-(((y - h * 0.62) / 16) ** 2)) * -1 - (y > h * 0.62 ? 6 : Math.max(0, y) * 0.12) - 5;
            if (y < 5 || side < Math.max(4, 20 - open)) p.set(x - 20 + d, top + y, dithered(RAMPS.red, 2.3 + Math.sin(d * 1.25 + y * 0.05) * 1.2 - (y > 4 && y < 7 ? 1.3 : 0), x + d, y));
          }
        }
        p.rect(x - 22, top - 8, 45, 2, RAMPS.brass[4]);
      }
    } else if (theme.prop === 'bottles') {
      const top = base - 58;
      p.rect(x - 21, top, 43, 58, '#0b0608');
      const rnd = seeded(30 + i);
      const colors = [['#2f6b3f', '#7fc08a'], ['#8a4a18', '#e8a452'], ['#7a1c2c', '#d8606a'], ['#6d7f92', '#dbe8f0'], ['#b08a2c', '#ffe08a']];
      for (let r = 0; r < 3; r++) {
        const floor = top + 18 + r * 19;
        p.rect(x - 19, floor - 15, 39, 15, '#1c100f');
        p.rect(x - 19, floor, 39, 2, '#7a4a2c');
        for (let bx = x - 17; bx < x + 15; bx += 6) {
          const [c, hi] = colors[Math.floor(rnd() * colors.length)];
          const bh = 7 + Math.floor(rnd() * 3);
          p.rect(bx, floor - bh, 5, bh, c);
          p.rect(bx + 1, floor - bh, 1, bh - 1, hi);
          p.rect(bx + 1, floor - bh - 4, 3, 4, c);
          p.rect(bx, floor - bh + 3, 5, 2, '#e9ddc0');
        }
      }
      frame(p, x - 21, top - 1, 43, 59, 3, 1);
    } else {
      // Aquarium des Schurken, natürlich mit Hai
      const top = base - 56;
      for (let y = 0; y < 52; y++) {
        for (let dx = -19; dx <= 19; dx++) {
          const ray = Math.sin((dx + y * 0.5) * 0.42 + i) > 0.55 && y < 38;
          p.set(x + dx, top + y, dithered(['#061a2c', '#0b3148', '#125069', '#1f7a8f', '#4fb0b8'], 3 - y * 0.045 + (ray ? 0.7 : 0), x + dx, y));
        }
      }
      const shark = ['...........kk.........', '..........kkk.........', 'k.......kkkkkkkk......', 'kk...kkkkkkkkkkkkkk...', '.kkkkkkkkkkkkkkkkwkkk.', 'kk..kkkkkkkkkkkkkkkkkk', 'k......ggggkkggggkk...', '...........kk.........', '..........kk..........'];
      p.bitmap(x - 12, top + (i % 2 ? 26 : 14), shark, { k: '#0a1c2a', g: '#48707e', w: '#d8f4f0' }, i % 2 === 1);
      for (const [bx, by] of [[-12, 40], [-11, 34], [9, 8], [11, 43], [10, 37]]) p.set(x + bx, top + by, '#a8e4e0');
      p.rect(x - 19, top + 47, 39, 5, '#2b2a30');
      for (let dx = -18; dx < 19; dx += 3) p.set(x + dx, top + 47, '#5a5660');
      frame(p, x - 21, top - 2, 43, 56, 3, 1);
    }
  }

  function backdrop(L, index) {
    const theme = THEMES[index];
    const p = buildWall(L, theme);
    if (L.wide) {
      const xs = [L.cx - 92, L.cx + 92];
      if (L.W > 430 && L.horizon >= 105) xs.push(L.cx - 206, L.cx + 206);
      xs.forEach((x, i) => addProp(p, L, x, theme, i));
    } else if (L.horizon > 140) {
      for (let y = 0; y < 28; y++) for (let x = 0; x < L.W; x++) p.set(x, y, dithered(RAMPS[theme.wood], 1.7 + (x % 24 === 0 ? -1 : x % 24 === 1 ? 0.8 : 0) - (y > 24 ? 0.8 : 0), x, y));
      p.rect(0, 28, L.W, 1, RAMPS.brass[3]);
      p.rect(0, 29, L.W, 1, RAMPS.brass[1]);
    }
    for (const x of wallXs(L)) {
      const y = wallY(L);
      p.rect(x - 1, y + 1, 3, 9, RAMPS.brass[2]);
      p.rect(x - 1, y + 1, 1, 9, RAMPS.brass[4]);
      p.rect(x - 3, y + 1, 7, 2, RAMPS.brass[3]);
      p.rect(x - 2, y + 10, 5, 2, RAMPS.brass[1]);
    }
    return p.canvas();
  }

  // --- Tisch: Filz mit Goldlinie, gepolsterte Bande, poliertes Holz ---
  function table(L, index) {
    const theme = THEMES[index];
    const { W, H, cx, horizon } = L;
    const h = H - horizon;
    const p = new Pix(W, h);
    const vanish = 210;
    const pad = 11;
    const arcY = L.playerY - horizon - 3;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < W; x++) {
        const u = ((x - cx) / (y + vanish)) * vanish;
        const a = Math.abs(u);
        const near = Math.hypot((x - cx) / (W * 0.62), (y - h * 0.38) / (h * 0.95));
        const light = 3.7 - near * near * 2.2;
        let c;
        if (y < 3) c = RAMPS[theme.wood][y === 0 ? 4 : y === 1 ? 3 : 1];
        else if (a < L.runner) {
          const felt = RAMPS[theme.felt];
          const arc = Math.hypot(u, y + 170) - (arcY + 170);
          const shade = near > 0.98 ? 2 : near > 0.84 && (x + y) & 1 ? 2 : 3;
          if (Math.abs(arc) < 0.7 || (arc > 3 && arc < 3.9)) c = RAMPS.brass[shade];
          else if (L.runner - a < 2) c = felt[1];
          else c = felt[shade - ((x * 7 + y * 13) % 17 === 0 ? 1 : 0)];
        } else if (a < L.runner + pad) {
          const t = ((a - L.runner) / pad) * 2 - 1;
          const lit = Math.sqrt(1 - t * t) * 2.6 + (u < 0 ? -t : t) * -0.5;
          c = Math.abs(t) > 0.9 ? RAMPS.leather2[0] : dithered(RAMPS.leather2, lit + light * 0.35, x, y);
          if ((y + 3) % 17 === 0 && Math.abs(t) < 0.8) c = RAMPS.leather2[1];
        } else {
          const grain = Math.sin(u * 0.5 + Math.sin(y * 0.05 + u * 0.03) * 2) * 0.4;
          const sheen = Math.max(0, 1 - Math.abs(a - 150 - y * 0.2) / 14) * 0.9;
          c = dithered(RAMPS[theme.wood], light - 1.1 + grain + sheen, x, y);
        }
        p.set(x, y, c);
      }
    }
    if (L.wide) {
      const mx = cx - Math.min(L.propX || 172, cx - 26);
      raster(p, [
        ell(5, 18, 15, 4, 'leather2', { soft: true, bias: -3 }),
        ell(0, 16, 10, 3.5, 'glass', { bias: -0.6 }),
        cap(0, 2, 0, 15, 1.3, 1.3, 'glass', { bias: 0.6, soft: true }),
        poly([[-15, -15], [15, -15], [1.5, 4], [-1.5, 4]], 'glass', { span: 18, bias: -0.8 }),
        poly([[-11, -10], [11, -10], [1, 2.5], [-1, 2.5]], 'glass', { span: 14, bias: 0.6, soft: true }),
        cap(-7, -19, 5, -5, 0.8, 0.8, 'brass', { soft: true, bias: 1 }),
        ell(3, -7, 3.4, 3, 'olive', { bias: 1 }), ell(4.4, -6.6, 1, 1, 'red', { soft: true, bias: 1.5 }),
        ell(0, -15, 15, 2.2, 'glass', { bias: 0.8 }),
      ], { ox: mx, oy: 34 });
      raster(p, [
        ell(6, 15, 17, 5, 'leather2', { soft: true, bias: -3 }),
        ell(0, 13, 11, 4.5, 'brass'), ell(0, 11, 7, 2.6, 'brass', { bias: 0.6 }),
        cap(0, -12, 0, 11, 1.5, 1.8, 'brass', { bias: 0.4 }),
      ], { ox: lampX(L), oy: lampY(L) + 12 - horizon });
    }
    return p.canvas();
  }

  // Lampen brennen ruhig, deshalb genügt je ein Bild.
  function sconce(cold) {
    const p = new Pix(17, 13);
    const tones = cold ? ['#e8fbff', '#a8e4f0', '#5cb4cc', '#2b7088'] : ['#fffbe6', '#ffe6a8', '#f2bd66', '#b8783a'];
    for (let y = 0; y < 13; y++) {
      for (let x = 0; x < 17; x++) {
        const d = Math.hypot(x - 8, (12 - y) * 0.95);
        const spread = Math.abs(x - 8) <= (12 - y) * 0.75 + 1.5;
        if (!spread || d > 12) continue;
        const rib = Math.abs(Math.atan2(x - 8, 13 - y) * 6) % 1.6 < 0.35 && d > 3;
        p.set(x, y, d > 11 ? tones[3] : rib ? tones[2] : d < 5 ? tones[0] : tones[1]);
      }
    }
    return p.canvas();
  }
  function shade() {
    const p = new Pix(29, 13);
    const rows = [7, 9, 10, 11, 12, 13, 13, 14, 14, 14];
    rows.forEach((half, y) => {
      for (let x = -half; x <= half; x++) {
        const t = x / half;
        p.set(14 + x, y, Math.abs(t) > 0.93 || y === 0 ? '#0b2a1c' : dithered(['#0f4a30', '#1a6b45', '#2f9160', '#66c08c', '#c4f0cc'], 2.4 - t * 1.4 - Math.abs(t) * 0.8, x, y));
      }
    });
    p.rect(1, 10, 27, 1, '#fff2b8');
    p.rect(2, 11, 25, 1, '#ffd878');
    return p.canvas();
  }

  // --- Gegner ---
  const folds = (f, amp) => (u, v) => Math.sin(u * f + Math.sin(v * 0.12) * 1.5) * amp;
  const lapels = (ramp) => [
    poly([[-9, -35], [-3, -30], [-2, 4], [-22, 4], [-20, -24]], ramp, { cx: -14, span: 14, bias: 0.8 }),
    poly([[9, -35], [3, -30], [2, 4], [22, 4], [20, -24]], ramp, { cx: 14, span: 14, bias: 0.5 }),
  ];
  const bowtie = (ramp, y) => [
    poly([[-1, y], [-9, y - 4], [-9, y + 5]], ramp, { cx: -6, span: 8, bias: 0.8 }),
    poly([[1, y], [9, y - 4], [9, y + 5]], ramp, { cx: 6, span: 8, bias: 0.4 }),
    ell(0, y, 2.4, 2.8, ramp, { bias: 0.9 }),
  ];

  function marcel() {
    const s = [
      textured(ell(0, 8, 40, 45, 'shirt', { bias: -0.6 }), folds(0.4, 0.5)),
      cap(-34, -13, -38, 8, 9, 10, 'shirt', { bias: -0.6 }), cap(34, -13, 38, 8, 9, 10, 'shirt', { bias: -0.6 }),
      poly([[-19, -33], [-8, -34], [0, -10], [8, -34], [19, -33], [25, 6], [-25, 6]], 'tux', { span: 30, bias: 0.8 }),
      ell(0, -5, 1.4, 1.4, 'brass', { soft: true, bias: 1 }), ell(0, 0, 1.4, 1.4, 'brass', { soft: true, bias: 1 }),
      plate(0, -44, -32, 16, 18, 'rose', { open: true, lip: false, bias: -1 }),
      poly([[-10, -39], [0, -32], [-9, -29]], 'shirt', { bias: 0.6 }), poly([[10, -39], [0, -32], [9, -29]], 'shirt', { bias: 0.2 }),
      ...bowtie('red', -31),
      ell(-16, -57, 3.4, 5, 'rose'), ell(16, -57, 3.4, 5, 'rose'),
      ell(0, -58, 16, 21, 'rose'),
      ell(0, -66, 17.5, 15, 'raven', { clip: (u, v) => v < -66 + Math.abs(u + 5) * 0.32 || (Math.abs(u) > 14 && v < -57) }),
      cap(-5, -80, -12, -69, 1, 1, 'raven', { soft: true, bias: 1.6 }), cap(-3, -80, 10, -72, 1.2, 1, 'raven', { soft: true, bias: 1.8 }),
      cap(0, -59, 0.5, -52, 1.6, 2.4, 'rose', { bias: 0.6 }),
      cap(-10, -65, -4, -64, 1.1, 1, 'raven', { soft: true }), cap(4, -65, 10, -67, 1, 1.1, 'raven', { soft: true }),
      cap(-1, -48.5, -8, -47, 1.2, 0.6, 'raven', { soft: true }), cap(1, -48.5, 8, -47, 1.2, 0.6, 'raven', { soft: true }),
    ];
    return { s, eyes: [[-8, -59], [6, -59]], eye: '#2a1a24', lid: '#e09a80', mouth: [0, -44, 6, '#8a3440'] };
  }

  function valentina() {
    const s = [
      ell(0, -56, 27, 31, 'raven', { bias: 0.4 }),
      ell(-20, -38, 12, 17, 'raven', { bias: 0.6 }), ell(20, -38, 12, 17, 'raven', { bias: 0.2 }),
      ell(0, 4, 36, 35, 'rose', { bias: -0.2 }),
      textured(poly([[-31, -10], [-14, -14], [0, -6], [14, -14], [31, -10], [36, 6], [-36, 6]], 'red', { span: 36, bias: 0.8 }), folds(0.5, 0.6)),
      cap(-31, -11, -18, -28, 2, 1.6, 'red', { bias: 0.8 }), cap(31, -11, 18, -28, 2, 1.6, 'red', { bias: 0.4 }),
      plate(0, -44, -26, 13, 17, 'rose', { open: true, lip: false, bias: -0.8 }),
      ...[-10, -6, -2, 2, 6, 10].map((x) => ell(x, -24 + (100 - x * x) * 0.05, 2.1, 2.1, 'silver', { bias: 0.8 })),
      ell(0, -17, 2.6, 3.4, 'petrol', { bias: 1.8 }),
      ell(0, -56, 15, 20, 'rose', { bias: 0.3 }),
      ell(0, -70, 19, 13, 'raven', { bias: 0.8, clip: (u, v) => v < -69 + Math.abs(u - 5) * 0.75 }),
      cap(-14, -66, -17, -46, 4, 5, 'raven', { bias: 0.8 }), cap(15, -65, 18, -46, 4, 5, 'raven', { bias: 0.3 }),
      cap(5, -80, -13, -68, 1.4, 1, 'raven', { soft: true, bias: 2 }),
      cap(-14, -45, -14, -39, 1.4, 2.2, 'petrol', { bias: 1.8 }), cap(14, -45, 14, -39, 1.4, 2.2, 'petrol', { bias: 1.2 }),
      cap(0, -57, 0.3, -51, 1.1, 1.7, 'rose', { bias: 0.9 }),
      cap(-10, -64, -4, -64, 0.8, 0.8, 'raven', { soft: true }), cap(4, -64, 10, -65, 0.8, 0.8, 'raven', { soft: true }),
      ell(0, -44.5, 4.6, 2.3, 'red', { bias: 1.4, soft: true }),
      ell(-9, -50, 3.4, 2.4, 'red', { bias: 2, soft: true, clip: (u, v) => (Math.floor(u) + Math.floor(v)) & 1 }),
    ];
    return { s, eyes: [[-8, -58], [6, -58]], eye: '#1c3a30', lid: '#8a4a5a', mouth: [0, -45, 7, '#470f1c'] };
  }

  function krall() {
    const s = [
      textured(ell(0, 6, 43, 44, 'uniform'), folds(0.3, 0.4)),
      ell(-33, -17, 13, 8, 'uniform', { bias: 0.4 }), ell(33, -17, 13, 8, 'uniform', { bias: 0.2 }),
      cap(-42, -19, -24, -25, 3, 3, 'brass', { bias: 0.6 }), cap(42, -19, 24, -25, 3, 3, 'brass', { bias: 0.2 }),
      ...lapels('uniform'),
      poly([[-8, -35], [0, -30], [8, -35], [4, -8], [-4, -8]], 'shirt', { bias: -0.4 }),
      poly([[-2.6, -31], [2.6, -31], [3.6, -10], [0, -6], [-3.6, -10]], 'tux', { bias: 0.8 }),
      // Ordensspange und Orden
      ...[0, 1, 2].map((i) => poly([[13 + i * 5, -18], [17 + i * 5, -18], [17 + i * 5, -14], [13 + i * 5, -14]], ['red', 'brass', 'petrol'][i], { cx: 15 + i * 5, span: 8, bias: 1.4 })),
      ...[0, 1, 2].map((i) => ell(15 + i * 5, -10, 2.4, 2.4, i === 1 ? 'silver' : 'brass', { bias: 1 })),
      plate(0, -44, -32, 22, 25, 'rose', { open: true, lip: false, bias: -1.2 }),
      ell(-18, -56, 3.6, 5.5, 'rose', { bias: -0.4 }), ell(18, -56, 3.6, 5.5, 'rose', { bias: -0.6 }),
      ell(0, -58, 18, 21, 'rose', { bias: -0.4 }), plate(0, -52, -38, 34, 25, 'rose', { lip: false, open: true, bias: -0.5 }),
      ell(-16.5, -62, 3, 7, 'silver', { bias: -1, clip: (u) => u < -14 }), ell(16.5, -62, 3, 7, 'silver', { bias: -1, clip: (u) => u > 14 }),
      // Schirmmütze
      ell(0, -80, 25, 10, 'uniform', { bias: 0.5 }), plate(0, -76, -69, 35, 34, 'red', { lip: false }),
      ell(0, -68, 19, 4, 'tux', { bias: 1 }), ell(0, -77, 4.5, 5, 'brass', { bias: 0.8 }), ell(0, -77, 1.8, 2, 'red', { soft: true, bias: 1 }),
      cap(0, -59, 0.5, -51, 2, 3.2, 'rose', { bias: 0.4 }),
      cap(5, -62, 11, -62, 1.4, 1.2, 'silver', { soft: true, bias: -0.8 }),
      // Augenklappe und Narbe
      cap(-17, -65, 16, -55, 0.9, 0.9, 'tux', { soft: true, bias: -1 }), ell(-7.5, -59, 5.6, 5, 'tux', { bias: 0.6 }),
      cap(-9, -53, -12, -45, 0.8, 0.6, 'red', { soft: true, bias: 1.2 }),
      cap(-7, -47.5, 7, -47.5, 1.9, 1.9, 'silver', { bias: -0.6 }),
    ];
    return { s, eyes: [[6, -59]], eye: '#1a2a3a', lid: '#b8685c', mouth: [0, -43, 9, '#5e2a33'] };
  }

  function zero() {
    const lens = (x) => [ell(x, -58, 6.2, 5.8, 'silver', { bias: 0.6 }), ell(x, -58, 4.8, 4.4, 'night', { bias: 0.2 })];
    const s = [
      textured(ell(0, 8, 42, 46, 'shirt', { bias: -0.5 }), folds(0.3, 0.35)),
      poly([[-9, -37], [9, -37], [5, 4], [-5, 4]], 'tux', { bias: 0.4 }),
      ...lapels('shirt'),
      ell(15, -17, 3, 3, 'red', { bias: 1 }), ell(13, -19, 2, 2, 'red', { bias: 1.8, soft: true }),
      plate(0, -44, -33, 16, 18, 'pale', { open: true, lip: false, bias: -1 }),
      poly([[-10, -40], [0, -32], [-9, -29]], 'tux', { bias: 1.4 }), poly([[10, -40], [0, -32], [9, -29]], 'tux', { bias: 1 }),
      plate(0, -33, 4, 4, 6, 'silver', { lip: false, bias: 0.2 }),
      ell(-15.5, -57, 3.2, 5, 'pale', { bias: 0.3 }), ell(15.5, -57, 3.2, 5, 'pale'),
      ell(0, -58, 15.5, 22, 'pale', { bias: 0.5 }), plate(0, -50, -37, 25, 13, 'pale', { lip: false, open: true, bias: 0.2 }),
      textured(ell(0, -67, 17, 15.5, 'silver', { clip: (u, v) => v < -70 + Math.abs(u) * 0.45 }), (u, v) => Math.sin(u * 1.1 + v * 0.1) * 0.7),
      cap(0, -57, 0.3, -50, 1.2, 1.8, 'pale', { bias: 0.8 }),
      ...lens(-7), ...lens(7),
      cap(-1.5, -59, 1.5, -59, 0.9, 0.9, 'silver', { soft: true, bias: 1 }),
      cap(-6, -44.5, 5, -45.5, 0.8, 0.8, 'red', { soft: true, bias: -0.2 }),
    ];
    return { s, glow: [[-9, -60], [5, -60]], glowColors: ['#4fa8d0', '#e8fbff'], mouth: [0, -43, 6, '#5e2a33'] };
  }

  // --- Karten und Jetons ---
  const shape = (ch, inside) => Array.from({ length: 12 }, (_, y) => Array.from({ length: 13 }, (_, x) => (inside(x - 6, y - 5.5) ? ch : '.')).join(''));
  const circle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) <= r;
  const heart = (x, y) => circle(x, y, -2.9, -2.4, 3.3) || circle(x, y, 2.9, -2.4, 3.3) || (y > -2.4 && Math.abs(x) <= (5.6 - y) * 0.78 && Math.abs(x) <= 6);
  const stem = (x, y) => y > 1 && Math.abs(x) <= (y > 4.4 ? 2.6 : 0.9);
  const LARGE = {
    herz: shape('r', heart),
    schellen: shape('r', (x, y) => Math.abs(x) / 5.2 + Math.abs(y) / 6 <= 1),
    laub: shape('k', (x, y) => heart(x, -y - 0.6) || stem(x, y)),
    eichel: shape('k', (x, y) => circle(x, y, 0, -2.8, 2.9) || circle(x, y, -3.3, 1, 2.8) || circle(x, y, 3.3, 1, 2.8) || (Math.abs(x) < 2 && Math.abs(y) < 2) || stem(x, y)),
  };
  const SMALL = {
    herz: ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..'],
    schellen: ['..r..', '.rrr.', 'rrrrr', '.rrr.', '..r..'],
    laub: ['..k..', '.kkk.', 'kkkkk', 'k.k.k', '..k..'],
    eichel: ['.kkk.', '.kkk.', 'kk.kk', 'kkkkk', '..k..'],
  };

  function paper(p) {
    p.rect(1, 1, CW - 2, CH - 2, '#f4f2ec');
    p.rect(1, 1, CW - 2, 1, '#ffffff');
    p.rect(1, 1, 1, CH - 2, '#ffffff');
    p.rect(1, CH - 2, CW - 2, 1, '#bfbdc2');
    p.rect(CW - 2, 1, 1, CH - 2, '#bfbdc2');
  }

  function back() {
    const p = BJ.blankCard('#08090f');
    p.rect(1, 1, CW - 2, CH - 2, '#f4f2ec');
    p.rect(3, 3, CW - 6, CH - 6, '#11141f');
    for (let y = 4; y < CH - 4; y++) {
      for (let x = 4; x < CW - 4; x++) {
        // Fächer im Stil der Dreißigerjahre
        const row = Math.floor((y - 4) / 6);
        const fx = ((x - 4 + (row & 1) * 6) % 12) - 6;
        const d = Math.hypot(fx + 0.5, 6 - ((y - 4) % 6));
        p.set(x, y, Math.floor(d) === 6 ? '#e0b450' : Math.floor(d) === 4 ? '#8a6a2c' : Math.floor(d) === 2 ? '#5a4522' : '#11141f');
      }
    }
    return p.canvas();
  }

  function chips() {
    const rows = ['...kkkkk...', '.kkwyyywkk.', 'kyyyYYYyyyk', 'kwyyYYYyywk', 'kkkywwwykkk', 'kbwbkkkbwbk', '.kkwbbbwkk.'];
    return [['#c8283a', '#8a1626', '#5c0f1a'], ['#23283a', '#d8a840', '#0f121c'], ['#2c5fa8', '#1b3f78', '#122a52'], ['#1f7a4c', '#135233', '#0c3822']].map(([y, Y, b]) => {
      const p = new Pix(11, 7);
      p.bitmap(0, 0, rows, { k: '#07080d', w: '#f4f2ec', y, Y, b });
      return p.canvas();
    });
  }

  const skinHand = { main: 'rose', sleeve: 'tux', cuff: 'shirt', trim: 'brass', r: 4.6 };
  BJ.STYLES = BJ.STYLES || [];
  BJ.STYLES[1] = {
    id: 'casino',
    label: 'Agenten-Casino',
    hand: { ...skinHand, watch: true, r: 4.9 },
    rivals: [
      {
        name: 'Croupier Marcel', short: 'Marcel', draw: marcel, hand: { ...skinHand, sleeve: 'shirt', r: 4.3 },
        lines: {
          start: ['Faites vos jeux, der Herr.', 'Ihr Wagen steht im Halteverbot.'],
          win: ['Die Bank dankt.', 'Bedauerlich. Noch ein Spiel?', 'Rien ne va plus.'],
          lose: ['Der Herr hat Fortune.', 'Ich muss kurz telefonieren.', 'Das sehe ich hier selten.'],
          push: ['Unentschieden. Sehr diskret.'],
        },
      },
      {
        name: 'Contessa Valentina', short: 'Valentina', draw: valentina, hand: { main: 'red', sleeve: 'rose', glove: true, r: 4.3 },
        lines: {
          start: ['Sie bluffen schlecht, Darling.', 'Ihr Drink ist übrigens nicht vergiftet.'],
          win: ['Wie charmant Sie verlieren.', 'Ich nehme die Jetons. Und Ihren Zimmerschlüssel.', 'Zu leicht, Darling.'],
          lose: ['Frechheit steht Ihnen.', 'Das war mein Lieblingsjeton.', 'Wer hat Sie geschickt?'],
          push: ['Wir passen zu gut zusammen.'],
        },
      },
      {
        name: 'Oberst Krall', short: 'Krall', draw: krall, hand: { ...skinHand, sleeve: 'uniform', cuff: 'brass', r: 5 },
        lines: {
          start: ['Ich habe Ihre Akte gelesen.', 'Agenten wie Sie frühstücke ich.'],
          win: ['Abführen!', 'Schwache Ausbildung.', 'Ihre Tarnung ist dünn.'],
          lose: ['Das kommt in den Bericht.', 'Sabotage!', 'Wer hat hier gemischt?'],
          push: ['Waffenstillstand. Vorläufig.'],
        },
      },
      {
        name: 'Monsieur Zéro', short: 'Zéro', draw: zero, hand: { main: 'leather2', sleeve: 'shirt', glove: true, r: 4.6 },
        lines: {
          start: ['Ich habe Sie erwartet.', 'Der Hai hat heute noch nichts gegessen.'],
          win: ['Alles läuft nach Plan.', 'Sie enttäuschen mich.', 'Noch dreißig Sekunden.'],
          lose: ['Unmöglich. Mein Plan war perfekt.', 'Das kostet Sie die Heimreise.', 'Notieren: neuer Croupier.'],
          push: ['Ein Patt. Wie amüsant.'],
        },
      },
    ],
    cards: () => BJ.makeCards({ ink: '#16161e', red: '#c01f33', small: SMALL, large: LARGE, smallPal: { r: '#c01f33', k: '#16161e' }, paper, back }),
    coins: chips,
    backdrop,
    table,
    lights: (i) => ({ wall: [sconce(i === 3)], table: [shade()], wallGlow: THEMES[i].glow, tableGlow: '#d9b860', steady: true }),
    tunes: {
      win: [[[440, 0, 0.3], [554, 0.09, 0.3], [659, 0.18, 0.3], [831, 0.27, 0.6]], 'sine', 0.09],
      blackjack: [[[440, 0, 0.25], [554, 0.08, 0.25], [659, 0.16, 0.25], [831, 0.24, 0.25], [988, 0.32, 0.25], [1319, 0.44, 0.8]], 'sine', 0.09],
      lose: [[[330, 0, 0.35], [294, 0.18, 0.35], [247, 0.36, 0.7]], 'triangle', 0.09],
      victory: [[[330, 0, 0.18], [440, 0.18, 0.18], [523, 0.36, 0.18], [659, 0.54, 0.4], [587, 0.9, 0.18], [659, 1.08, 0.18], [880, 1.26, 0.9]], 'sine', 0.1],
    },
    dice: {
      die: { face: '#c01f33', light: '#ee7a70', side: '#7a1020', line: '#1a0509', pip: '#fff8ec', one: '#ffffff' },
      // Durchsichtiges Rot mit weißen Augen
      bigDie: { ramp: ['#4a0812', '#7a1020', '#a5162a', '#c9243a', '#e2485a', '#ff9d9a'], line: '#1a0509', pip: ['#d9c3c0', '#fff8ec', '#ffffff'], one: ['#d9c3c0', '#fff8ec', '#ffffff'], glass: true },
      cup: { body: 'black', rim: 'brass' },
      lid: { face: '#f4f2ec', ring: '#c9a24a', line: '#11141f', side: '#8a8d98' },
    },
    schock: {
      dark: ['Dunkel im Ersten.', 'Dunkel. Verdeckt arbeite ich am besten.', 'Dunkel. Nervös?'],
      win: ['Der Deckel geht an Sie.', 'Setzen Sie es auf die Spesen.', 'Auf Ihr Wohl. Und Ihre Rechnung.', 'Wie gewonnen, so zerronnen.'],
    },
    roulette: {
      wheel: { wood: 'mahogany', red: ['#c01f33', '#6e0f1e'], black: ['#1d2030', '#0b0d16'], green: ['#1f7a4c', '#0d4028'], ink: '#ffffff' },
      start: ['Faites vos jeux, der Herr.', 'Der Herr spielt nach System?'],
      spin: ['Rien ne va plus.', 'Nichts geht mehr.'],
      win: ['Der Herr hat Fortune.', 'Das sehe ich hier selten.'],
      lose: ['Die Bank dankt.', 'Bedauerlich. Noch ein Spiel?'],
    },
    text: {
      money: 'Chips',
      double: 'Ver<u>d</u>oppeln',
      doubleName: 'Verdoppeln',
      broke: 'Pleite!',
      last: 'deine letzten Chips',
      loot: (prize) => `verlässt den Tisch und ${prize} Chips bleiben liegen`,
      victory: 'Mission erfüllt',
      home: (money) => `Du verlässt das Casino mit ${money} Chips.`,
    },
  };
}
