// Stil "Agenten-Casino": Smoking, Filz und Jetons. Alle Figuren sind frei erfunden.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, RAMPS, raster, ell, cap, plate, blob, poly, head, torso, wear, both, seeded, CARD_W: CW, CARD_H: CH, dithered, wallXs, wallY, lampX, lampY, propX, dealer } = BJ;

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
        const a = L.rim ? L.rim(x - cx, y) : Math.abs(u);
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
      const mx = propX(L);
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

  const sleeves = (f, amp) => (u, v) => ({ bias: folds(f, amp)(u, v) });
  const strands = (f, amp, slope = 0) => (u, v) => Math.sin(u * f + v * slope) * amp;

  function marcel() {
    const face = head('rose', { w: 15.5, top: -80, jaw: 10, chin: -39, nose: 2.8, noseY: -53, cheek: 1.8 });
    const hair = blob([[0, -66, 0, -63, 17, 17], [-2, -77, 6, -76, 7, 7]], [], 'raven', { bevel: 14, melt: 5 });
    const body = torso('shirt', { y: -16, half: 28, r: 10, neck: 8, belly: 23, arm: 10, detail: sleeves(0.45, 0.6) });
    const vest = (u, v) => Math.abs(u) < 19 + (v + 20) * 0.12 && v > -34 && Math.abs(u) > (-8 - v) * 0.42;
    const s = [
      body,
      wear(body, vest, 'tux', { bias: 1, detail: folds(0.3, 0.4) }),
      // Revers der Weste
      ...both((k) => poly([[k * 9, -32], [k * 15, -29], [k * 13, -19], [k * 1, -5], [k * 1, -9]], 'tux', { cx: k * 8, span: 14, bias: k < 0 ? 2 : 1.3 })),
      ...[-3, 2].map((y) => ell(0, y, 1.5, 1.5, 'brass', { soft: true, bias: 1 })),
      // Einstecktuch
      poly([[12, -13], [14, -17], [16, -14], [18, -17], [19, -12]], 'red', { cx: 15, span: 6, bias: 0.8 }),
      cap(0, -42, 0, -36, 7.5, 7.5, 'rose', { bias: -1.4 }),
      ...both((k) => poly([[k * 9, -38], [k * 1, -31], [k * 8, -27], [k * 11, -32]], 'shirt', { cx: k * 6, span: 14, bias: k < 0 ? 0.8 : 0.2 })),
      ...bowtie('red', -30),
      ...both((k) => ell(k * 15.8, -57, 3, 4.8, 'rose', { bias: k > 0 ? -0.6 : 0 })),
      face,
      // Nach hinten gekämmt, Scheitel links
      wear(hair, (u, v) => v < -69 + Math.abs(u + 6) * 0.34 || (Math.abs(u) > 13.2 && v < -57), 'raven', { line: -0.8, bias: 0.7, detail: (u, v) => strands(1.1, 0.8, u < -6 ? 0.8 : -0.8)(u, v) + (Math.abs(v + 78 - Math.abs(u) * 0.2) < 1.3 && Math.abs(u) < 11 ? 1.6 : 0) }),
      cap(-6, -80, -7, -70, 0.5, 0.5, 'raven', { soft: true, bias: -3 }),
      cap(-11, -64.5, -5, -65.5, 0.9, 1.1, 'raven', { soft: true }), cap(5, -65.5, 11, -66.8, 1.1, 0.9, 'raven', { soft: true }),
      // Gezwirbelter Schnurrbart
      ...both((k) => cap(k * 1, -48.6, k * 6, -47.6, 1.4, 1, 'raven', { soft: true, bias: -1.2 })), ...both((k) => cap(k * 6, -47.6, k * 9, -49.6, 0.9, 0.5, 'raven', { soft: true })),
    ];
    return { s, eyes: [[-8, -59], [6, -59]], eye: '#1c1218', iris: '#4a3040', lid: '#d98f78', mouth: [0, -45, 6, '#7a2c38', '#d07a70'] };
  }

  function valentina() {
    const face = head('rose', { w: 15, top: -79, jaw: 9.5, chin: -38, nose: 1.8, noseY: -52, cheek: 1.6, brow: 0.6, socket: 1.2 });
    const wave = (k, bias) => blob([[k * 4, -72, k * 18, -61, 13, 9.5], [k * 19, -62, k * 19, -46, 8, 8], [k * 19, -46, k * 25, -34, 8, 8], [k * 25, -34, k * 20, -22, 8, 5], [k * 20, -22, k * 25, -15, 5, 1.5]], [], 'raven', { bevel: 9, melt: 5, detail: (u, v) => ({ bias: bias + Math.sin(u * 0.9 * k + Math.sin(v * 0.16) * 3.2) * 0.9 }) });
    const crown = blob([[0, -66, 0, -64, 19, 18.5]], [], 'raven', { bevel: 15 });
    const body = torso('rose', { y: -20, half: 23, r: 8, neck: 7, belly: 20, arm: 7.5 });
    const top = (u) => -13 - 5.5 * Math.exp(-(((Math.abs(u) - 11) / 7) ** 2));
    const s = [
      ell(0, -48, 21, 32, 'raven', { bias: -1 }),
      body,
      // Schlüsselbeine
      ...both((k) => cap(k * 4, -25, k * 14, -27.5, 0.6, 0.6, 'rose', { soft: true, bias: k < 0 ? 0.4 : -1.4 })),
      wear(body, (u, v) => v > top(u) && Math.abs(u) < 21 + v * 0.1, 'red', { bias: 0.4, detail: (u, v) => folds(0.5, 0.7)(u, v) + (v - top(u) < 2.2 ? 1.2 : 0) }),
      ...both((k) => cap(k * 17, -15, k * 14, -29, 1.3, 1.1, 'red', { bias: k < 0 ? 1 : 0.4 })),
      cap(0, -43, 0, -35, 6.8, 7.4, 'rose', { soft: true, bias: -1.3 }),
      ...[-10, -6, -2, 2, 6, 10].map((x) => ell(x, -27 + (100 - x * x) * 0.045, 1.9, 1.9, 'silver', { bias: 0.8 })),
      ell(0, -20, 2.6, 3.4, 'petrol', { bias: 2 }),
      wave(-1, 0.7), wave(1, 0.2),
      face,
      // Seitenscheitel, Strähnen fallen zu beiden Seiten
      wear(crown, (u, v) => v < -70 + (u < 5 ? (5 - u) * 0.62 : (u - 5) * 1.1) && v < -54, 'raven', { line: -1, bias: 0.8, detail: (u, v) => strands(0.75, 0.9, u < 5 ? 0.9 : -0.9)(u, v) + (Math.abs(v + 77 - Math.abs(u) * 0.3) < 1.4 ? 1.3 : 0) }),
      ...both((k) => cap(k * 13.5, -47, k * 13.5, -40, 1.2, 2, 'petrol', { bias: k < 0 ? 2.2 : 1.6 })),
      cap(-10, -63.5, -6, -65, 0.5, 0.8, 'raven', { soft: true }), cap(-6, -65, -3, -64, 0.8, 0.5, 'raven', { soft: true }),
      cap(5, -64, 8, -65, 0.5, 0.8, 'raven', { soft: true }), cap(8, -65, 12, -63.5, 0.8, 0.5, 'raven', { soft: true }),
      ell(0, -44.8, 4.6, 2.1, 'red', { bias: 1, soft: true }), ell(-0.6, -44, 1.6, 0.8, 'red', { bias: 2.4, soft: true }),
    ];
    return { s, eyes: [[-8, -58], [6, -58]], eye: '#170f18', iris: '#2f7a5c', lid: '#a8586a', lash: true, mouth: [0, -46, 7, '#5c1220'], smile: true };
  }

  function krall() {
    const face = head('rose', { w: 17.5, top: -80, jaw: 14.5, chin: -36, nose: 3.4, noseY: -52.5, cheek: 2.4, brow: 2, detail: (u, v) => (v > -44 && Math.abs(v + 58) > 4 && (Math.floor(u) + Math.floor(v)) & 1 ? { bias: -0.6 } : null) });
    const body = torso('uniform', { y: -17, half: 31, r: 11, neck: 13, belly: 27, arm: 11.5, detail: sleeves(0.33, 0.6) });
    // Schulterstück mit Fransen
    const board = (k) => [
      ...Array.from({ length: 7 }, (_, i) => cap(k * (30 + i * 2.1), -17 + i * 0.7, k * (31 + i * 2.2), -10 + i * 1.1, 1.1, 1, 'brass', { soft: true, bias: (i & 1 ? -1.4 : 0.2) + (k < 0 ? 0.3 : 0) })),
      blob([[k * 21, -25, k * 36, -19, 3.4, 5]], [], 'brass', { bevel: 4, detail: (u) => ({ bias: (k < 0 ? 0.6 : 0.1) + Math.sin(u * 2.1) * 0.5 }) }),
    ];
    const s = [
      body,
      ...lapels('uniform'),
      poly([[-9, -35], [0, -30], [9, -35], [4, -8], [-4, -8]], 'shirt', { bias: -0.4 }),
      poly([[-2.6, -31], [2.6, -31], [3.6, -10], [0, -6], [-3.6, -10]], 'tux', { bias: 1 }),
      ...both((k) => poly([[k * 13, -30], [k * 17, -28], [k * 14, -22], [k * 10, -25]], 'red', { cx: k * 13, span: 8, bias: k < 0 ? 0.8 : 0.2 })),
      ...board(-1), ...board(1),
      // Ordensspange und Orden
      ...[0, 1, 2].map((i) => poly([[11 + i * 5, -16], [15 + i * 5, -16], [15 + i * 5, -12], [11 + i * 5, -12]], ['red', 'brass', 'petrol'][i], { cx: 13 + i * 5, span: 8, bias: 1.4 })),
      ...[0, 1, 2].map((i) => ell(13 + i * 5, -8, 2.5, 2.5, i === 1 ? 'silver' : 'brass', { bias: 1 })),
      cap(0, -44, 0, -40, 11, 11, 'rose', { bias: -1.6 }),
      ...both((k) => poly([[k * 13, -37], [k * 1, -30], [k * 9, -27], [k * 15, -31]], 'shirt', { cx: k * 9, span: 16, bias: k < 0 ? 0.2 : -0.6 })),
      ...both((k) => ell(k * 18, -56, 3.4, 5.2, 'rose', { bias: k < 0 ? -0.2 : -0.6 })),
      face,
      ...both((k) => cap(k * 16.8, -67, k * 16.6, -57, 2, 1.4, 'silver', { soft: true, bias: k < 0 ? -0.8 : -1.6 })),
      // Schirmmütze: Teller, Band, Schirm, Abzeichen
      blob([[-17, -82, 17, -82, 7, 7], [0, -85, 0, -80, 11, 9]], [], 'uniform', { bevel: 9, melt: 8, detail: (u, v) => ({ bias: 0.6 + (Math.abs(v + 78 - (u / 24) ** 2 * -3) < 0.6 ? -1.2 : 0) }) }),
      plate(0, -76, -69, 35, 34, 'red', { lip: false, bias: 0.2 }),
      cap(-16, -70, 16, -70, 0.9, 0.9, 'brass', { soft: true, bias: 0.6 }),
      ell(0, -67, 19, 4.2, 'tux', { bias: 1 }), cap(-11, -68.5, 1, -69, 0.7, 0.6, 'tux', { soft: true, bias: 3 }),
      ell(0, -77, 4.5, 5, 'brass', { bias: 0.8 }), ell(0, -77, 1.9, 2.2, 'red', { soft: true, bias: 1 }),
      ...both((k) => cap(k * 4, -76, k * 9, -79, 1, 0.6, 'brass', { soft: true, bias: 0.6 })),
      cap(4, -61.5, 12, -62.5, 1.3, 1, 'silver', { soft: true, bias: -0.8 }),
      // Augenklappe und Narbe
      cap(-17, -64, 17, -57, 0.6, 0.6, 'tux', { soft: true, bias: -1 }),
      poly([[-13.5, -62.5], [-2, -61], [-2.6, -56], [-7, -52.5], [-12, -55]], 'tux', { cx: -8, span: 9, bias: 1.2 }),
      cap(-9.5, -51, -12, -44, 0.7, 0.5, 'red', { soft: true, bias: 0.6 }), cap(-12, -49, -9, -47.6, 0.4, 0.4, 'red', { soft: true, bias: 0.4 }),
      // Borstiger Schnurrbart
      blob([[-8, -45.6, 0, -47, 1.8, 2.4], [0, -47, 8, -45.6, 2.4, 1.8]], [], 'silver', { bevel: 3, melt: 1, detail: (u) => ({ bias: -0.4 + Math.sin(u * 2.4) * 0.9 }) }),
    ];
    return { s, eyes: [[6, -58]], eye: '#141822', iris: '#3a6484', lid: '#a85e54', mouth: [0, -42, 9, '#5e2a33', '#b8685c'] };
  }

  function zero() {
    const face = head('pale', { w: 14.8, top: -80, jaw: 9.5, chin: -37.5, nose: 3, noseY: -51.5, cheek: 2.8, brow: 1, detail: (u, v) => (v > -52 && (Math.abs(u) > 3 || v > -47) ? { bias: 0.9 } : null) });
    const hair = blob([[0, -66, 0, -64, 16.5, 16.5], [-6, -79, 8, -79, 4, 4]], [], 'silver', { bevel: 14, melt: 5 });
    const lens = (x) => [
      ell(x, -58, 6.2, 5.6, 'silver', { bias: 0.4 }), ell(x, -58, 5, 4.4, 'night', { bias: 0.4 }),
      cap(x - 3, -56.5, x, -60.5, 0.7, 0.7, 'petrol', { soft: true, bias: 2 }),
    ];
    const body = torso('shirt', { y: -16, half: 28, r: 10, neck: 7, belly: 24, arm: 10.5, detail: (u, v) => ({ bias: folds(0.3, 0.5)(u, v) - 0.3 }) });
    const s = [
      body,
      poly([[-9, -35], [9, -35], [4.5, -4], [-4.5, -4]], 'tux', { bias: 1 }),
      ...lapels('shirt'),
      ell(0, 0, 1.6, 1.6, 'silver', { bias: 0.4 }),
      // Rose im Knopfloch
      cap(14, -14, 13, -9, 0.8, 0.6, 'uniform', { soft: true, bias: 0.6 }), ell(15, -17, 3.6, 3.4, 'red', { bias: 0.6 }), ell(14, -18, 1.8, 1.6, 'red', { bias: 2.2, soft: true }), cap(14, -15.6, 17, -17, 0.5, 0.5, 'red', { soft: true, bias: -1.6 }),
      cap(0, -42, 0, -37, 7, 7, 'pale', { bias: -1.4 }),
      ...both((k) => poly([[k * 9.5, -39], [k * 1, -31], [k * 8, -27], [k * 11, -32]], 'tux', { cx: k * 6, span: 14, bias: k < 0 ? 2 : 1.3 })),
      cap(0, -30, 0, -8, 1.4, 2.2, 'silver', { bias: -0.4 }),
      ...both((k) => ell(k * 15, -56, 2.9, 4.8, 'pale', { bias: k < 0 ? 0.2 : -0.4 })),
      face,
      // Streng zurückgekämmtes Silberhaar mit Spitze in der Stirn
      wear(hair, (u, v) => v < -69 - 3 * Math.min(1, Math.abs(u) / 7) + Math.max(0, Math.abs(u) - 7) * 1.1 && v < -59, 'silver', { line: -1.6, detail: (u, v) => strands(1.15, 0.9, 0)(u + u * (v + 80) * -0.012, v) }),
      cap(-15, -59, -12, -58.6, 0.7, 0.7, 'silver', { soft: true }), cap(12, -58.6, 15, -59, 0.7, 0.7, 'silver', { soft: true, bias: -1 }),
      ...lens(-7), ...lens(7),
      cap(-1.5, -59, 1.5, -59, 0.9, 0.9, 'silver', { soft: true, bias: 1 }),
      ...both((k) => cap(k * 4, -65.4, k * 11, -65.8, 0.9, 0.6, 'silver', { soft: true, bias: -0.6 })),
    ];
    return { s, glow: [[-9, -60], [5, -60]], glowColors: ['#4fa8d0', '#e8fbff'], mouth: [0, -45, 7, '#6a2f38', '#c98a7c'] };
  }

  // --- Karten und Jetons ---
  // Klassisches weißes Blatt: Zahl und Symbol in zwei Ecken, Figuren gespiegelt
  const INK = '#14141c';
  const PAPER = '#fbfaf6';
  const RED = '#cc1830';
  const GOLD = '#e6b040';
  const FRENCH = { herz: 'herz', schellen: 'karo', laub: 'pik', eichel: 'kreuz' };
  const SMALL = {
    herz: ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
    schellen: ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
    laub: ['...#...', '..###..', '.#####.', '#######', '#######', '##.#.##', '..###..'],
    eichel: ['..###..', '..###..', '##.#.##', '#######', '#######', '...#...', '..###..'],
  };
  const paper = () => BJ.blankCard(INK, PAPER, '#ffffff', '#c9c7cc');

  // Legt eine Zeichnung zweimal auf: einmal gerade, einmal um 180 Grad gedreht. halo räumt den Platz rundherum frei.
  function twice(p, draw, halo) {
    const q = new Pix(CW, CH);
    draw(q);
    const drawn = (x, y) => q.d[(y * CW + x) * 4 + 3] > 0;
    const put = (x, y, color) => { p.set(CW - 1 - x, CH - 1 - y, color); };
    if (halo) {
      for (let y = 2; y < CH - 2; y++) {
        for (let x = 2; x < CW - 2; x++) {
          let near = false;
          for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) near = near || drawn(x + i, y + j);
          if (near) { put(x, y, halo); p.set(x, y, halo); }
        }
      }
    }
    const copy = (from, to) => { for (let c = 0; c < 4; c++) p.d[to + c] = q.d[from + c]; };
    for (const turned of [true, false]) {
      for (let y = 0; y < CH; y++) {
        for (let x = 0; x < CW; x++) if (drawn(x, y)) copy((y * CW + x) * 4, (turned ? (CH - 1 - y) * CW + CW - 1 - x : y * CW + x) * 4);
      }
    }
  }

  function face(suit, rank) {
    const p = paper();
    const red = suit === 'herz' || suit === 'schellen';
    const color = red ? RED : INK;
    const court = BJ.isFigure(rank);
    if (court) {
      twice(p, (q) => {
        BJ.figure(q, rank, 5, 2, { k: INK, y: GOLD, h: '#ffe9a0', R: red ? RED : '#25408a', H: '#b87430' }, 19);
        for (let x = 5; x < 26; x++) q.set(x, 21, x % 4 < 2 ? GOLD : INK);
      });
    } else BJ.symbol(p, FRENCH[suit], 9, 14, 13, 15, red ? ['#a80f26', '#b81229', '#d61c36', '#f0596a'] : ['#0c0c12', INK, '#22222e', '#565a70']);
    twice(p, (q) => {
      q.bitmap(2, 3, BJ.GLYPHS[rank], { '#': color });
      q.bitmap(2, 11, SMALL[suit], { '#': color });
    }, court && PAPER);
    return p;
  }

  function back() {
    const p = paper();
    p.rect(3, 3, CW - 6, CH - 6, '#8e1226');
    for (let y = 4; y < CH - 4; y++) {
      for (let x = 4; x < CW - 4; x++) {
        const a = Math.abs(x - 15);
        const b = Math.abs(y - 21);
        const d = (a + b) % 6;
        const e = (a - b + 60) % 6;
        p.set(x, y, d === 0 || e === 0 ? '#e8a0a0' : d === 3 && e === 3 ? PAPER : '#b01a32');
      }
    }
    BJ.symbol(p, 'karo', 6, 10, 19, 23, ['#8e1226', PAPER, PAPER, PAPER]);
    BJ.symbol(p, 'pik', 11, 16, 9, 10, ['#8e1226', '#b01a32', '#b01a32', RED]);
    return p;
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
    bank: { draw: () => dealer({ skin: 'rose', hair: 'hair', shirt: 'shirt', vest: 'tux', tie: 'tux', eyes: { iris: '#3a5a7c', lid: '#d98f78' } }) },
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
    cards: () => BJ.makeCards(face, back),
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
    arsch: {
      suits: { schellen: 'Karo', herz: 'Herz', laub: 'Pik', eichel: 'Kreuz' },
      win: ['Ihre besten Karten, bitte.', 'Unten ist es kühl, nicht wahr?', 'Holen Sie mir einen Drink, Arschloch.'],
      lose: ['Lange sitzen Sie da oben nicht.', 'Eure Majestät. Vorläufig.', 'Das merke ich mir.'],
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
      double: 'Verdoppeln',
      doubleName: 'Verdoppeln',
      broke: 'Pleite!',
      last: 'deine letzten Chips',
      loot: (prize) => `verlässt den Tisch und ${prize} Chips bleiben liegen`,
      victory: 'Mission erfüllt',
      home: (money) => `Du verlässt das Casino mit ${money} Chips.`,
    },
  };
}
