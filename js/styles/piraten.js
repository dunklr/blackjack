// Stil "Piratenschiff": unter Deck bei Laternenlicht. Alle Figuren sind frei erfunden.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, RAMPS, raster, ell, cap, plate, blob, poly, seeded, CARD_W: CW, CARD_H: CH, dithered, wallXs, wallY, lampX, lampY, propX } = BJ;
  const { smutje, wiebke, blacky, ebbe, bank, jasper } = BJ.FIGURES.piraten;

  Object.assign(RAMPS, {
    bilge: ['#0d0a0f', '#1e1519', '#372521', '#553a2b', '#785438', '#a67a4e'],
    sail: ['#06101c', '#0c2033', '#12324c', '#1a4564', '#2c6484', '#5c97ad'],
    navy: ['#070a18', '#101732', '#1c2850', '#2c3d72', '#47609a', '#7e9ac8'],
    cocoa: ['#1a0c0e', '#331a14', '#4e2c1e', '#6c4029', '#8c583a', '#b88458'],
    copper: ['#23100c', '#4c2012', '#7c361a', '#aa5424', '#d07c38', '#f0ae64'],
    ropes: ['#24170f', '#59401f', '#8c6a38', '#b8925a', '#dcbd84', '#f6e4b8'],
    macaw: ['#26060c', '#641019', '#9c1c22', '#cf3229', '#ee5c3c', '#ff9c70'],
    ghost: ['#0a2027', '#1a4a4e', '#34787a', '#62aca2', '#a0dcc6', '#e4fff0'],
    drowned: ['#050d14', '#0b1c26', '#14303a', '#20474e', '#346468', '#5e9590'],
    verdigris: ['#0c1f1c', '#1f4a40', '#3f7a62', '#74a87c', '#b4cf98', '#eef4c4'],
    tattoo: ['#0c1a2c', '#12263c', '#1a3650', '#244a66', '#325c78', '#4a7890'],
  });

  // --- Räume: Kombüse, Heck, Laderaum, Geisterkajüte ---
  const FIRE = ['#b8461f', '#f0942c', '#ffdc7a', '#fff8d8'];
  const THEMES = [
    { wall: RAMPS.bilge, prop: 'galley', flame: FIRE, glow: '#e88a30' },
    { wall: ['#0e0b12', '#201a20', '#3a2c2c', '#594338', '#7c6048', '#a88862'], prop: 'stern', flame: FIRE, glow: '#e88a30', sky: 'night' },
    { wall: ['#0a0b10', '#17181c', '#2b2825', '#443b30', '#625240', '#8c7656'], prop: 'hold', flame: FIRE, glow: '#e08430', sky: 'night' },
    { wall: ['#060a10', '#0d161c', '#18262b', '#26393c', '#3b5452', '#5d7e74'], prop: 'stern', flame: ['#1d6b62', '#3fb894', '#a4f0c4', '#f0fff0'], glow: '#3fb894', sky: 'ghost', broken: true },
  ];

  function wall(L, theme) {
    const { W, horizon } = L;
    const p = new Pix(W, horizon);
    const rnd = seeded(5);
    const tone = Array.from({ length: 400 }, () => rnd() * 0.8 - 0.4);
    const lights = wallXs(L).map((x) => [x, wallY(L) - 9]);
    const ribs = [56, 129, 171, 246, 320];
    for (let y = 0; y < horizon; y++) {
      for (let x = 0; x < W; x++) {
        const off = x - L.cx;
        const bend = (off / 190) ** 2 * 9; // Rumpf: Die Planken ziehen zu den Seiten hoch
        const up = horizon - y - bend + 60;
        const row = Math.floor(up / 11);
        const by = up - row * 11;
        const seam = (off + 2000 + row * 61) % 118;
        const col = Math.floor((off + 2000 + row * 61) / 118);
        let light = 0.65;
        for (const [lx, ly] of lights) light += 3.2 / (1 + ((x - lx) ** 2 + (y - ly) ** 2) / 1500);
        light -= Math.max(0, Math.abs(off) / (W / 2) - 0.75) * 2;
        const rib = ribs.map((r) => Math.abs(off) - r).find((d) => Math.abs(d) < 5);
        if (rib !== undefined) {
          const side = off < 0 ? -rib : rib;
          light += side < -4 ? -1.2 : side < -2 ? 0.95 : side > 4 ? -1.5 : side > 2 ? -0.35 : 0.35;
          if (Math.abs(side) < 1 && (y + 4) % 22 < 2) light -= 1.5;
        } else {
          const grain = Math.sin(up * 1.9 + Math.sin(x * 0.045 + row * 2.3) * 1.8) * 0.28;
          light += tone[(row * 17 + col * 5) % 400] + grain;
          if (by < 1 || seam < 1) light = Math.min(light - 1.4, 1.3);
          else if (by > 10) light += 0.5;
          else if (seam > 3 && seam < 5 && by > 4 && by < 6) light -= 1.4;
        }
        p.set(x, y, dithered(theme.wall, light, x, y));
      }
    }
    return p;
  }

  // Meer mit Mond, durchs Fenster gesehen. Das Schiff rollt: Je Bild liegt der Horizont etwas höher oder tiefer und schief.
  const SKIES = {
    night: { sky: ['#0a1128', '#101c3c', '#1a2c54', '#2a466c'], sea: ['#081426', '#142a44', '#9fb6c8'], moon: '#fdf4d0' },
    ghost: { sky: ['#071519', '#0d2a2c', '#17463f', '#2f7462'], sea: ['#06191c', '#123a38', '#a4f0c4'], moon: '#dcffe4' },
  };
  function view(p, w, h, kind, inside, shift, roll) {
    const s = SKIES[kind];
    const mx = w * 0.62 - shift + roll * 0.7;
    const my = h * 0.27 + roll * 1.1;
    const level = Math.round(h * 0.6);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!inside(x, y)) continue;
        const sea = level + roll * 1.8 + (x - w / 2) * roll * 0.07;
        const deep = y - Math.round(sea); // Wellen und Glitzern hängen am Meer, nicht am Fenster
        const m = Math.hypot(x - mx, y - my);
        let c;
        if (deep >= Math.sin(x * 0.6) * 0.6) {
          const glint = (deep + 99) % 3 === 0 && Math.abs(x - mx + Math.sin(deep * 1.7) * 2) < 1 + deep * 0.18;
          c = glint ? s.sea[2] : (deep + 99 + Math.round(Math.sin(x * 0.5 + deep) * 1.2)) % 4 === 0 ? s.sea[1] : s.sea[0];
        } else if (m < 4.6) c = m > 3.6 && x > mx ? s.sky[3] : s.moon;
        else if (m < 8 && (x + y) & 1) c = s.sky[3];
        else c = dithered(s.sky, (y / level) * 3.4 + 0.3, x, y);
        if (y < level * 0.7 && m > 9 && (x * 37 + y * 53) % 97 === 0) c = '#c8d4e0';
        p.set(x, y, c);
      }
    }
  }

  // Heckfenster aus vielen Scheiben, im Laderaum nur eine Stückpforte. inside(a, b) begrenzt das Glas.
  function opening(theme) {
    const port = theme.prop === 'hold';
    const w = port ? 27 : 33;
    const mid = (w - 1) / 2;
    return {
      port, w, mid, h: port ? 25 : 58, up: port ? 54 : 70,
      inside: port ? () => true : (a, b) => b >= 10 || Math.abs(a - mid) <= mid * Math.sqrt(Math.max(0, 1 - ((10 - b) / 11) ** 2)),
    };
  }
  const hasView = (theme, i) => theme.prop === 'stern' || (theme.prop === 'hold' && i % 2 === 1);
  const propXs = (L) => [L.cx - 92, L.cx + 92, ...(L.W > 430 && L.horizon >= 105 ? [L.cx - 209, L.cx + 209] : [])];

  const ROLL = 12; // Bilder für einmal hin und her
  const HOLD = 3; // so viele Takte steht jedes davon
  function windows(L, index) {
    const theme = THEMES[index];
    if (!L.wide) return [];
    const { w, h, up, port, inside } = opening(theme);
    return propXs(L).flatMap((x, i) => {
      if (!hasView(theme, i)) return [];
      const views = Array.from({ length: ROLL }, (_, f) => {
        const p = new Pix(w, h);
        view(p, w, h, theme.sky, inside, i % 2 ? 8 : 0, Math.sin((f / ROLL) * 2 * Math.PI));
        if (!port) {
          for (let b = 0; b < h; b++) for (const a of [10, 21]) if (inside(a, b)) p.set(a, b, RAMPS.ropes[1]);
          for (const b of [14, 29, 44]) p.rect(0, b, w, 1, RAMPS.ropes[1]);
        }
        if (theme.broken) {
          // Gesprungene Scheiben, Algen hängen herein
          for (const [a, b] of [[4, 18], [5, 19], [6, 20], [6, 21], [7, 22], [5, 21], [4, 22], [15, 33], [16, 34], [17, 34], [18, 35], [16, 36], [15, 37]]) p.set(a, b, '#c8f4dc');
          for (let k = 0; k < 5; k++) for (let b = 0; b < 9 + (k * 7) % 12; b++) { const a = 2 + k * 7 + Math.round(Math.sin(b * 0.6 + k)); if (inside(a, b)) p.set(a, b, RAMPS.verdigris[b % 3 ? 1 : 2]); }
        }
        return p.canvas();
      });
      return [{ x: x - (w >> 1), y: L.horizon - up, frames: views.flatMap((v) => Array(HOLD).fill(v)) }];
    });
  }

  function barrel(p, bx, by) {
    raster(p, [
      ell(0, 0, 15, 17, 'leather', { clip: (_u, v) => Math.abs(v) < 14 }),
      ...[-9, 0, 9].map((v) => plate(0, v - 1.4, v + 1.4, 30 * Math.sqrt(1 - (v / 17) ** 2), 30 * Math.sqrt(1 - (v / 17) ** 2), 'black', { bias: 0.8 })),
    ], { ox: bx, oy: by });
  }

  function prop(p, L, x, theme, i) {
    const base = L.horizon;
    if (theme.prop === 'galley') {
      // Kombüse: Kupferpfannen am Balken, darunter Fass und Zwiebelzopf
      const top = base - 76;
      p.rect(x - 21, top, 43, 3, RAMPS.bilge[4]);
      p.rect(x - 21, top + 3, 43, 1, RAMPS.bilge[0]);
      const s = [
        cap(-13, 3, -13, 14, 1.3, 1.3, 'black', { bias: 1 }), ell(-13, 21, 8, 8, 'copper', { bias: 0.4 }), ell(-13, 21, 5.6, 5.6, 'copper', { soft: true, bias: -1 }),
        cap(3, 3, 3, 8, 1.1, 1.1, 'black', { bias: 1 }), ell(3, 13, 5.4, 5.4, 'steel', { bias: 0 }), ell(3, 13, 3.6, 3.6, 'steel', { soft: true, bias: -1.3 }),
        cap(16, 3, 16, 34, 0.8, 0.8, 'ropes', { soft: true }),
        ...[10, 16, 22, 28, 34].flatMap((y, k) => [ell(16 + (k & 1 ? 2.4 : -2.4), y, 3.6, 3.5, 'ropes', { bias: 0.5 })]),
      ];
      raster(p, s, { ox: x, oy: top });
      barrel(p, x - (i % 2 ? -3 : 3), base - 13);
    } else if (hasView(theme, i)) {
      // Nur der Rahmen, das Glas liefert windows
      const { port, w, h, up, mid, inside } = opening(theme);
      const x0 = x - (w >> 1);
      const y0 = base - up;
      for (let b = -4; b < h + 4; b++) {
        for (let a = -4; a < w + 4; a++) {
          const A = Math.max(0, Math.min(w - 1, a));
          const near = b < 0 || b >= h || a < 0 || a >= w || !inside(a, b);
          if (!near) continue;
          const d = port ? 0 : b < 10 ? Math.hypot((a - mid) / (mid + 4), (10 - b) / 14) : 0;
          if (d > 1) continue;
          const lit = a < 0 || b < 0 ? 4 : 2;
          p.set(x0 + a, y0 + b, a === -4 || b === h + 3 || a === w + 3 ? theme.wall[0] : RAMPS.ropes[Math.max(1, lit - 1 - (A === a && b >= h ? 1 : 0))]);
        }
      }
      if (!port) {
        p.rect(x0 - 5, y0 + h + 3, w + 10, 2, theme.wall[4]);
        p.rect(x0 - 5, y0 + h + 5, w + 10, 1, theme.wall[0]);
      } else {
        // Klappe der Pforte, an zwei Tauen hochgezogen
        p.rect(x0 - 3, y0 - 17, w + 6, 13, RAMPS.bilge[0]);
        p.rect(x0 - 2, y0 - 16, w + 4, 11, RAMPS.bilge[3]);
        p.rect(x0 - 2, y0 - 16, w + 4, 1, RAMPS.bilge[4]);
        p.rect(x0 - 2, y0 - 11, w + 4, 1, RAMPS.bilge[1]);
        for (const a of [3, w - 6]) { p.rect(x0 + a, y0 - 16, 3, 13, RAMPS.black[2]); p.rect(x0 + a, y0 - 16, 1, 13, RAMPS.black[4]); }
        raster(p, [ell(0, 0, 13, 5, 'ropes', { bias: -1 }), ell(0, -4, 12, 5, 'ropes', { bias: -0.4 }), ell(0, -8, 11, 4.6, 'ropes'), ell(0, -9, 6, 2.2, 'ropes', { bias: -2.4 })], { ox: x, oy: base - 5 });
      }
    } else {
      // Kisten mit Netz und Siegel
      const crate = (cx, cy, w, h) => {
        p.rect(cx, cy, w, h, RAMPS.bilge[0]);
        for (let b = 1; b < h - 1; b++) for (let a = 1; a < w - 1; a++) {
          const edge = a < 5 || a > w - 6 || b < 5 || b > h - 6;
          const cross = Math.abs(a / w - b / h) < 0.09;
          const line = a === 5 || b === 5 || a === w - 6 || b === h - 6 || (!edge && b % 6 === 0);
          p.set(cx + a, cy + b, line ? RAMPS.bilge[1] : dithered(RAMPS.leather, (edge ? 3.7 : cross ? 3.5 : 2.4) - a * 0.018 - b * 0.012 + (a === 1 || b === 1 ? 0.9 : 0), cx + a, cy + b));
        }
        for (const [a, b] of [[2, 2], [w - 4, 2], [2, h - 4], [w - 4, h - 4]]) p.set(cx + a, cy + b, RAMPS.leather[0]);
      };
      crate(x - 21, base - 32, 38, 32);
      crate(x - 14, base - 59, 30, 27);
      raster(p, [ell(0, 0, 5, 5, 'linen'), ell(3, 3, 5, 6, 'linen', { bias: -0.4 })], { ox: x + 19, oy: base - 5 });
    }
  }

  function backdrop(L, index) {
    const theme = THEMES[index];
    const p = wall(L, theme);
    const deep = L.wide ? 13 : L.horizon > 140 ? 28 : 0;
    if (L.wide) propXs(L).forEach((x, i) => prop(p, L, x, theme, i));
    // Decksbalken, zur Mitte leicht gewölbt
    for (let x = 0; x < L.W && deep; x++) {
      const low = deep + Math.round(((x - L.cx) / (L.W / 2)) ** 2 * 4);
      for (let y = 0; y < low; y++) p.set(x, y, dithered(theme.wall, (y > low - 2 ? 0.6 : 2.5 - Math.abs(y - low * 0.4) * 0.07) + Math.sin(x * 0.06 + Math.sin(y * 0.9) * 2) * 0.45, x, y));
      p.set(x, low, '#07060a');
      p.set(x, low + 1, '#07060a');
    }
    for (const x of wallXs(L)) { const y = wallY(L) - 30; p.rect(x - 2, y - 2, 5, 3, RAMPS.black[2]); p.rect(x - 2, y - 2, 5, 1, RAMPS.black[4]); }
    return p.canvas();
  }

  // --- Tisch: Bohlen, darüber blaues Segeltuch mit Tau als Saum und verblasster Windrose ---
  function table(L) {
    const { W, H, cx, horizon } = L;
    const h = H - horizon;
    const p = new Pix(W, h);
    const rnd = seeded(33);
    const planks = Array.from({ length: 80 }, () => [rnd() * 0.8 - 0.4, rnd() * 50]);
    const vanish = 210;
    const roseY = (L.wide ? L.dealerY + 43 + (L.playerY + 43 - L.dealerY - 43) / 2 : L.playerY - 6) - horizon;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < W; x++) {
        const u = ((x - cx) / (y + vanish)) * vanish;
        const a = L.rim ? L.rim(x - cx, y) : Math.abs(u);
        const near = Math.hypot((x - cx) / (W * 0.62), (y - h * 0.38) / (h * 0.95));
        let light = 3.8 - near * near * 2.3;
        let c;
        if (y < 2) c = dithered(RAMPS.bilge, light + 1.2 - y, x, y);
        else if (a < L.runner) {
          const seam = L.runner - a;
          if (seam < 5) {
            // gedrehtes Tau
            const twist = (((y + (u > 0 ? seam : -seam) * 1.4) % 6) + 6) % 6;
            c = RAMPS.ropes[seam < 0.8 || seam > 4.2 ? 1 : twist < 1.3 ? 1 : twist < 4 ? (light > 2.6 ? 4 : 3) : 2];
          } else {
            const shade = near > 0.98 ? 1 : near > 0.86 && (x + y) & 1 ? 1 : 2;
            const dx = u;
            const dy = (y - roseY) * 1.05;
            const r = Math.hypot(dx, dy);
            const ang = Math.atan2(dy, dx);
            const k = Math.abs(((ang / (Math.PI / 4)) % 1 + 1) % 1 - 0.5) * 2; // 1 auf den Spitzen
            const main = Math.abs(Math.cos(ang * 2)) > 0.7;
            const R = main ? 52 : 31;
            const star = r < R && r * Math.sin((1 - k) * Math.PI / 8) < 9 * (1 - r / R);
            const ring = Math.abs(r - 58) < 0.7 || Math.abs(r - 62) < 0.6 || (r > 58 && r < 62 && Math.round(ang * 24 / Math.PI) % 2 === 0);
            const cloth = (x * 5 + y * 3) % 11 === 0 && y % 2 ? -1 : 0;
            c = RAMPS.sail[Math.max(1, shade + (star || ring ? 1 : cloth))];
          }
        } else {
          const i = Math.floor((u + 1000) / 24);
          const e = u + 1000 - i * 24;
          const [t, off] = planks[i % 80];
          const grain = Math.sin(e * 1.2 + Math.sin(y * 0.06 + off) * 2.2 + off) * 0.4;
          if (a < L.runner + 2.5) light -= 1.3;
          c = e < 1 ? RAMPS.bilge[0] : dithered(RAMPS.bilge, light - 0.7 + t + grain + (e < 2 ? 0.7 : 0), x, y);
          if (e > 11 && e < 13 && (y + i * 31) % 74 < 2) c = RAMPS.bilge[0];
        }
        p.set(x, y, c);
      }
    }
    if (L.wide) {
      // Bauchige Rumflasche mit Korken
      const mx = propX(L);
      raster(p, [
        ell(6, 17, 19, 5, 'bilge', { soft: true, bias: -4 }),
        blob([[0, 4, 0, 8, 13, 12.5], [0, -8, 0, -20, 4.4, 3.6]], [], 'verdigris', { bevel: 11, melt: 5, detail: (u) => ({ bias: u < -6 && u > -9 ? 1.6 : -1.2 }) }),
        plate(0, -19, -16, 9, 9, 'verdigris', { bias: 0.4 }),
        plate(0, -27, -19.5, 5.5, 5, 'leather', { bias: 1 }),
        plate(0, 0, 13, 21, 22, 'linen', { bow: 2, bias: 0.4 }),
        cap(-5, 5, 5, 8, 1, 1, 'red', { soft: true, bias: 0.4 }), cap(5, 5, -5, 8, 1, 1, 'red', { soft: true, bias: 0.4 }),
      ], { ox: mx, oy: 34 });
      raster(p, [ell(5, 13, 16, 5, 'bilge', { soft: true, bias: -4 })], { ox: lampX(L), oy: lampY(L) - 13 - horizon });
    }
    return p.canvas();
  }

  // Laterne mit flackernder Flamme. swing lässt sie am Haken pendeln, im selben Takt, in dem das Meer schwankt.
  function lantern(colors, { swing = 0, chain = 0, w = 8, h = 21 }) {
    return Array.from({ length: swing ? ROLL * HOLD : 6 }, (_, f) => {
      const W = w * 2 + 3 + swing * 2;
      const p = new Pix(W, h + chain);
      const mid = (W - 1) / 2;
      const lean = Math.round(Math.sin((f / (ROLL * HOLD)) * 2 * Math.PI) * swing);
      for (let y = 0; y < chain; y++) p.set(Math.round(mid + (lean * y) / chain), y, RAMPS.black[y % 3 === 2 ? 2 : 4]);
      const s = [
        ell(0, 2, 3.4, 3, 'brass', { bias: 0 }), ell(0, 2, 1.8, 1.4, 'black', { soft: true, bias: -2 }),
        poly([[-3, 3], [3, 3], [w - 0.5, 8], [-w + 0.5, 8]], 'brass', { span: w, bias: 0.2 }),
        plate(0, h - 4, h, w * 2, w * 2 + 1, 'brass', { bias: 0 }),
      ];
      raster(p, s, { ox: mid + 0.5 + lean, oy: chain });
      const x0 = mid + lean;
      for (let y = 8; y < h - 4; y++) {
        for (let dx = -w + 1; dx <= w - 1; dx++) {
          const t = 1 - (y - 8) / (h - 12);
          const sway = Math.sin(f * 1.05 + t * 4) * t * 1.6;
          const d = Math.hypot((dx - sway) / (w * 0.62), (t - 0.36) / (0.58 + Math.sin(f * 2.1) * 0.08));
          const frame = Math.abs(dx) === w - 1 || dx === Math.round(-w * 0.45) || dx === Math.round(w * 0.45);
          const c = d < 0.42 ? colors[3] : d < 0.74 ? colors[2] : d < 1 ? colors[1] : colors[0];
          p.set(x0 + dx, chain + y, frame ? RAMPS.brass[d < 1 ? 2 : 1] : c);
        }
      }
      return p.canvas();
    });
  }

  // --- Karten ---
  const INK = '#1a1420';
  const HATS = {
    // Dreispitz, Kopftuch, breiter Hut mit Feder
    K: ['..........hhh..........', '.......kkkyyykkk.......', '.....kkTTTTTTTTTkk.....', 'kkk.kTTTTkkwkkTTTTk.kkk', 'kyykTTTTTkwwwkTTTTTkyyk', '.kTyyTTTTTkwkTTTTTyyTk.', '..kkTyyyTTTTTTTyyyTkk..', '....kkkkyyyyyyykkkk....'],
    D: ['.................ww....', '......kkkkkkkkk.wwW....', '.....kRRRRRRRRRkwW.....', '.....kRRRRRRRRRwWk.....', '.....kyyyyyyyyywyk.....', '..kkkkkkkkkkkkkkkkkkk..', '.kRRRRRRRRRRRRRRRRRRRk.', '..kkkkkkkkkkkkkkkkkkk..'],
    B: ['.......................', '.......kkkkkkkkk.......', '.....kkRRRRRRRRRkk.....', '....kRRwRRRwRRRwRRk....', '....kRRRRRRRRRRRRRkk...', '....kRwRRRwRRRwRRRkRk..', '....kkkkkkkkkkkkkkkRRk.', '...................kk..'],
  };
  function pirate(p, rank, x, y, robe, rows = 26) {
    const q = new Pix(CW, CH + 10);
    BJ.figure(q, rank, 5, 2, { k: INK, R: robe, H: rank === 'B' ? '#8a4b26' : '#3a2230', ...(rank === 'K' && { w: '#8a5a38', W: '#6a4028', e: '#f0dcb0' }) }, rows);
    for (let j = 9; j < q.h; j++) for (let i = 0; i < CW; i++) { const o = (j * CW + i) * 4; if (q.d[o + 3] && x + i < p.w && y + j - 2 < p.h - 1) { const t = ((y + j - 2) * p.w + x + i - 5) * 4; for (let c = 0; c < 4; c++) p.d[t + c] = q.d[o + c]; } }
    if (rank === 'B') p.bitmap(x + 8, y + 9, ['kk', 'kk'], { k: '#2a1a22' });
    p.bitmap(x - 1, y, HATS[rank], { k: INK, T: '#2c3d72', y: '#e8b43c', w: '#fff6dc', W: '#cbbda6', h: '#d8453a', R: robe });
  }
  // Abgegriffenes Papier: dunkle Ränder, Flecken, angestoßene Ecken
  function worn(light, mid, dark, seed) {
    const p = BJ.blankCard(INK, mid, light, dark);
    const rnd = seeded(seed);
    for (let y = 2; y < CH - 2; y++) for (let x = 2; x < CW - 2; x++) {
      const e = Math.min(x, y, CW - 1 - x, CH - 1 - y);
      if ((e < 4 && rnd() < 0.42 - e * 0.09) || rnd() < 0.02) p.set(x, y, dark);
    }
    return p;
  }

  // Vier eigene Farben: Herz mit Dolch, Anker, Totenkopf und Dublone
  const SIGNS = {
    laub: { ink: '#1d3f78', pal: { k: '#0e1c3c', b: '#1d3f78', c: '#3a68ac', h: '#86b0e0' }, big: ['.....kkk.....', '....kcckk....', '....kc.bk....', '....kkbkk....', '.kkkkkbkkkkk.', '.kcccccbbbbk.', '.kkkkkbkkkkk.', '.....kcbk....', '.k...kcbk..k.', 'kck..kcbk.kbk', 'kcckkkcbkkbbk', '.kcccccbbbbk.', '..kkcccbbkk..', '....kkkkk....'], small: ['..kkk..', '..k.k..', '.kkkkk.', '...k...', 'k..k..k', 'kk.k.kk', '.kkkkk.'] },
    eichel: { ink: '#26222c', pal: { k: '#1a1420', w: '#e2d6b8', h: '#fff8e2', d: '#a8987c' }, big: ['...kkkkkkk...', '.kkhhhhwwwkk.', 'khhhhwwwwwwdk', 'khhwwwwwwwwdk', 'khkkkwwwkkkdk', 'khkkkwwwkkkdk', 'kwkkkwkwkkkdk', '.kwwwkkkwwdk.', '..kwwwwwwdk..', '...kwkwkwk...', 'kk.kwkwkwk.kk', 'khkkkkkkkkkwk', '.kkhhwkwwwkk.', '..kkkk.kkkk..'], small: ['.kkkkk.', 'kkkkkkk', 'k.kkk.k', 'k.kkk.k', 'kkk.kkk', '.kkkkk.', '.k.k.k.'] },
    schellen: { ink: '#a8640c', pal: { k: '#4a2410', y: '#eab432', Y: '#c0801e', h: '#fff0a4' }, big: ['....kkkkk....', '..kkhhhyykk..', '.khhkkkkkyYk.', '.hhkyykyykYk.', 'khkyyykyyykYk', 'khkyyykyyykYk', 'hhkkkkkkkkkYk', 'khkyyykyyykYk', 'khkyyykyyykYk', '.hhkyykyykYk.', '.khykkkkkYYk.', '..kkyyYYYkk..', '....kkkkk....'], small: ['..kkk..', '.kyyyk.', 'kyyYyyk', 'kyYYYyk', 'kyyYyyk', '.kyyyk.', '..kkk..'] },
    herz: { ink: '#b01c2c', ramp: ['#5c0c1c', '#a01c30', '#d2343c', '#f07860'], small: ['.kk.kk.', 'kkkkkkk', 'kkkkkkk', 'kkkkkkk', '.kkkkk.', '..kkk..', '...k...'] },
  };
  const ROBE = { herz: '#a82434', laub: '#1d3f78', eichel: '#3c3644', schellen: '#b8761c' };
  function emblem(p, suit) {
    const sign = SIGNS[suit];
    if (suit !== 'herz') { p.bitmap(13, 17, sign.big, sign.pal); return; }
    BJ.symbol(p, 'herz', 11, 15, 17, 18, sign.ramp);
    for (let i = 0; i < 21; i++) { if (i > 4 && i < 16) continue; const x = 9 + i; const y = 31 - Math.round(i * 0.7); p.set(x, y, i < 5 ? '#f2f6f2' : '#b87a34'); p.set(x, y + 1, i < 5 ? '#5a6480' : '#5a3418'); }
  }
  function face(suit, rank) {
    const sign = SIGNS[suit];
    const p = worn('#fbf0d0', '#f0dfb6', '#d2b684', 3 + rank.charCodeAt(0));
    p.bitmap(rank === '10' ? 2 : 3, 3, BJ.glyph(rank), { '#': sign.ink });
    p.bitmap(3, 12, sign.small, { ...(suit === 'schellen' ? sign.pal : {}), k: suit === 'schellen' ? '#4a2410' : sign.ink });
    // Wellen am unteren Rand
    const crest = (x) => 34 + Math.round(Math.sin(x * 0.75) * 1.3);
    for (let x = 2; x < CW - 2; x++) for (let y = crest(x); y < CH - 2; y++) p.set(x, y, y === crest(x) ? '#eaf2e2' : (y - crest(x)) % 4 === 3 ? '#a8ccc4' : '#6aa0ac');
    if (BJ.isFigure(rank)) pirate(p, rank, 7, 20, ROBE[suit]);
    else emblem(p, suit);
    return p;
  }
  function back() {
    const p = BJ.blankCard(INK, '#e8d4a4', '#fbf0d0', '#b8965c');
    for (let y = 3; y < CH - 3; y++) for (let x = 3; x < CW - 3; x++) {
      const dx = x - 15; const dy = (y - 21);
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const k = Math.abs(((ang / (Math.PI / 4)) % 1 + 1) % 1 - 0.5) * 2;
      const R = Math.abs(Math.cos(ang * 2)) > 0.7 ? 11.5 : 7;
      const wave = (y + Math.round(Math.sin(x * 0.8) * 1.2) + 60) % 5 === 0;
      p.set(x, y, r < R && r * Math.sin((1 - k) * Math.PI / 8) < 3.4 * (1 - r / R) + 0.2 ? (dx * dy > 0 ? '#e8b43c' : '#fbe7a4') : Math.abs(r - 12.4) < 0.6 ? '#c08c34' : r > 13 && wave ? '#3c78a0' : '#173a5c');
    }
    return p;
  }

  function coins() {
    const make = (h, y, Y, b, k) => {
      const p = new Pix(11, 7);
      p.bitmap(0, 0, ['....kkkk...', '.kkkhhhykk.', 'khhyYYhyyYk', 'khyYYYYYyYk', 'kYkkyYyyYkk', 'kbYYkkkkbk.', '.kkbbbbkk..'], { k, h, y, Y, b });
      return p.canvas();
    };
    const gold = make('#fff0a8', '#e6b440', '#a8692a', '#7a4620', '#2b1410');
    return [gold, make('#ffffff', '#b8c4cc', '#74808e', '#4c5464', '#14161f')];
  }

  BJ.STYLES = BJ.STYLES || [];
  BJ.STYLES[3] = {
    id: 'piraten',
    label: 'Piratenschiff',
    hand: { main: 'skin', sleeve: 'linen', stripes: 'red', band: 'leather', tattoo: true, trim: 'brass', r: 5 },
    bank: { draw: bank },
    host: { name: 'Freibeuter Jasper', short: 'Jasper', draw: jasper },
    rivals: [
      { name: 'Smutje Pökel', short: 'Smutje', der: true, draw: smutje, hand: { main: 'skin', sleeve: 'linen', stripes: 'navy', r: 4.9 },
        lines: {
          start: ['Dreimal auf Holz geklopft. Fang an.', 'Pfeif bloß nicht an Bord!'],
          win: ['Der Knoblauch wirkt!', 'Das gibt eine Extraportion Zwieback.', 'Hufeisen lügen nicht.'],
          lose: ['Ich wusste es, heute ist Freitag!', 'Wer hat hier gepfiffen?', 'Dafür kriegst du die alte Suppe.'],
          push: ['Unentschieden. Das bringt Unglück.'],
        } },
      { name: 'Steuerfrau Wiebke', short: 'Wiebke', draw: wiebke, hand: { main: 'cocoa', sleeve: 'navy', cuff: 'foam', trim: 'brass', r: 4.3 },
        lines: {
          start: ['Ich seh mit einem Auge mehr als du mit zweien.', 'Halt dich fest, es wird rau.'],
          win: ['Kurs gehalten.', 'Du treibst ab, Matrose.', 'Das war Rückenwind.'],
          lose: ['Gegenwind. Mehr nicht.', 'Da war wohl eine Untiefe.', 'Hart backbord, das hole ich auf.'],
          push: ['Flaute.'],
        } },
      { name: 'Papagei Blacky', short: 'Blacky', draw: blacky, hand: { main: 'ropes', sleeve: 'macaw', claw: true, r: 3.4 },
        lines: {
          start: ['Karten her! Karten her!', 'Krah! Ich hab in deine Karten geguckt!'],
          win: ['Verloren! Verloren! Krah!', 'Dublonen für Blacky!', 'Kielholen! Kielholen!'],
          lose: ['Schummler! Schummler!', 'Das petz ich dem Kapitän!', 'Krah! Meine schönen Kekse!'],
          push: ['Langweilig! Krah!'],
        } },
      { name: 'Kapitän Ebbe', short: 'Ebbe', draw: ebbe, hand: { main: 'ghost', sleeve: 'drowned', cuff: 'verdigris', trim: 'verdigris', hook: true, r: 4 },
        lines: {
          start: ['Mein Schiff sank. Ich spielte weiter.', 'Setz dich. Hier unten ist noch Platz.'],
          win: ['Die See holt sich alles zurück.', 'Kalt, nicht wahr?', 'Willkommen in der Mannschaft.'],
          lose: ['Die Flut kommt wieder.', 'So warm war mir seit hundert Jahren nicht.', 'Das spült die nächste Welle fort.'],
          push: ['Stille See.'],
        } },
    ],
    cards: () => BJ.makeCards(face, back),
    coins,
    backdrop,
    windows,
    table,
    lights: (i) => ({ wall: lantern(THEMES[i].flame, { swing: 3, chain: 9 }), table: lantern(THEMES[0].flame, { w: 7, h: 24 }), wallGlow: THEMES[i].glow, tableGlow: '#e88a30' }),
    dice: {
      die: { face: '#eadfbd', light: '#fbf6dc', side: '#a08f6c', line: '#1a1420', pip: '#1a1420', one: '#a5242f' },
      bigDie: { ramp: ['#6d543f', '#98795a', '#bf9f74', '#dcc497', '#efe0b9', '#fdf6da'], line: '#1a1420', pip: ['#0c1a2c', '#1d3048', '#5a6a7a'], one: ['#5c0f1a', '#a5242f', '#d8604a'] },
      cup: { body: 'leather', rim: 'ropes' },
      lid: { face: '#f0dfb6', ring: '#1d3f78', line: '#1a1420', side: '#8b7568' },
    },
    knack: {
      win: ['Ein Leben über Bord!', 'Gleich schwimmst du, Landratte!', 'Die Haie warten schon.'],
      lose: ['Nur ein Loch im Rumpf!', 'Ich kann schwimmen, du auch?', 'Verflucht sei dieses Blatt!'],
    },
    arsch: {
      suits: { schellen: 'Dublone (Karo)', herz: 'Herz', laub: 'Anker (Pik)', eichel: 'Totenkopf (Kreuz)' },
      win: ['Schrubb das Deck, Arschloch!', 'Deine besten Karten in meine Kiste.', 'Ab in die Bilge mit dir, Arschloch!'],
      lose: ['Genieß die Koje. Bis zur Meuterei.', 'Ay, Majestät. Vorerst.', 'Das wird dir noch heimgezahlt.'],
    },
    mau: {
      emblem, ground: () => '#f0dfb6', // Farbzeichen wie auf der Karte und der Grund dahinter, für die Farbwahl
      peek: 20, // So viel der Karte braucht es, um Zahl und Farbzeichen zu sehen.
      win: ['Mau Mau! Alle Karten über Bord.', 'Leere Hände, volles Herz.', 'Mau Mau! Das nenn ich klar Schiff.'],
      lose: ['Du hast Wind in den Segeln.', 'Beim Klabautermann, schon fertig?', 'Nächste Runde dreht der Wind.'],
    },
    luegen: {
      win: ['Ehrlich wie ein Pirat!', 'Kein Blatt mehr an Bord!', 'Gelogen? Ich? Niemals!'],
      lose: ['Du lügst wie ein Kapitän!', 'Seemannsgarn vom Feinsten.', 'Dir kaufe ich kein Schiff ab.'],
      caught: ['Das war Seemannsgarn!', 'Alles in deine Kajüte damit!', 'Erwischt, du Landratte!'],
    },
    schock: {
      dark: ['Dunkel im Ersten!', 'Dunkel wie im Laderaum!', 'Becher drauf: Dunkel!'],
      win: ['Der Deckel geht über Bord zu dir.', 'Noch ein Leck in deinem Boot.', 'Prost, Matrose!', 'Die nächste Buddel zahlst du.'],
    },
    roulette: {
      wheel: { wood: 'wood', red: ['#a5242f', '#641420'], black: ['#1c2030', '#0c0e18'], green: ['#1f7a6c', '#0d403a'], ink: '#f7e9c4' },
      start: ['Rot oder Schwarz, Matrose?', 'Erst auf Holz klopfen, dann setzen.'],
      spin: ['Nichts geht mehr!', 'Finger weg vom Ruder!'],
      win: ['Du hast Wind in den Segeln!', 'Das muss dein Tattoo sein.'],
      lose: ['Über Bord damit.', 'Die See nimmt, die See gibt.'],
    },
    tunes: {
      win: [[[392, 0, 0.16], [494, 0.12, 0.16], [587, 0.24, 0.16], [784, 0.36, 0.35]], 'triangle', 0.1],
      blackjack: [[[392, 0, 0.12], [440, 0.1, 0.12], [494, 0.2, 0.12], [587, 0.3, 0.12], [784, 0.4, 0.14], [988, 0.52, 0.5]], 'triangle', 0.1],
      lose: [[[330, 0, 0.22], [294, 0.18, 0.22], [247, 0.36, 0.22], [165, 0.54, 0.6]], 'triangle', 0.1],
      victory: [[[294, 0, 0.16], [392, 0.18, 0.3], [392, 0.5, 0.1], [440, 0.62, 0.1], [494, 0.74, 0.3], [440, 1.06, 0.14], [494, 1.22, 0.14], [587, 1.38, 0.14], [784, 1.54, 0.8]], 'triangle', 0.11],
    },
    text: BJ.spoken({
      money: 'Dublonen',
      double: 'Verdoppeln',
      doubleName: 'Verdoppeln',
      broke: 'Kiste leer!',
      last: 'deine letzten Dublonen',
      loot: (prize) => BJ.T`geht von Bord und lässt ${prize} Dublonen Beute da`,
      victory: 'Freie See!',
      home: (money) => BJ.T`Du gehst mit ${money} Dublonen an Land.`,
    }),
  };
}
