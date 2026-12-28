// Bühne: rechnet das Layout in "Kunstpixeln", baut Hintergrund und Tisch und zeichnet jedes Bild.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, RAMPS, raster, ell, cap, plate, seeded, CARD_W, CARD_H } = BJ;

  const THEMES = {
    wirt: { wall: ['#120d14', '#211820', '#36262b', '#513a37', '#745445', '#99755a'], flame: ['#b8361f', '#f08a2c', '#ffdc7a', '#fff8d8'], prop: 'barrels' },
    moench: { wall: ['#0f0e16', '#1c1b26', '#302e38', '#4a4649', '#6b645c', '#938873'], flame: ['#b8501f', '#f0a03c', '#ffe48a', '#fffbe4'], prop: 'glass' },
    ritter: { wall: ['#0c0b14', '#181724', '#292838', '#3d3b4f', '#565468', '#7c7a8a'], flame: ['#9c1f24', '#e8542c', '#ffb457', '#ffefc0'], prop: 'banner' },
    tod: { wall: ['#080a12', '#10151f', '#1b2530', '#2a3944', '#3f5660', '#5d7d80'], flame: ['#1d6b62', '#3fb894', '#a4f0c4', '#f0fff0'], prop: 'moon' },
  };

  function layout(vw, vh, dpr) {
    const dw = vw * dpr;
    const dh = vh * dpr;
    const scale = Math.max(1, Math.floor(dw >= dh ? Math.min(dw / 280, dh / 216) : Math.min(dw / 180, dh / 300)));
    const W = Math.ceil(dw / scale);
    const H = Math.ceil(dh / scale);
    const cx = Math.floor(W / 2);
    const wide = W >= 280;
    const horizon = Math.max(84, Math.min(170, Math.round(H * 0.39)));
    const slack = Math.max(0, H - horizon - 132);
    const dealerY = horizon + 5 + Math.min(14, Math.round(slack * 0.12));
    const playerY = dealerY + CARD_H + 5 + Math.min(46, Math.round(slack * 0.3));
    const handX = wide ? cx : cx - 20;
    return {
      W, H, cx, wide, horizon, dealerY, playerY, handX, u: scale / dpr,
      deckX: Math.min(W - CARD_W - 6, cx + (wide ? 108 : 58)),
      deckY: wide ? dealerY + 2 : dealerY + 10,
      runner: wide ? 100 : 92,
    };
  }

  // hand ist null bei einer Hand, nach dem Teilen 0 (links) oder 1 (rechts).
  function slot(L, who, index, count, hand = null) {
    const split = hand !== null;
    const max = split ? (L.wide ? 84 : 68) : L.wide ? 150 : 104;
    const mid = !split ? L.handX : L.wide ? L.cx + [-60, 40][hand] : L.cx + [-52, 24][hand];
    const step = count > 1 ? Math.min(CARD_W + 3, Math.floor((max - CARD_W) / (count - 1))) : 0;
    const x0 = Math.round(mid - (step * (count - 1) + CARD_W) / 2);
    return { x: x0 + index * step, y: who === 'player' ? L.playerY : L.dealerY };
  }

  // Einsatz auf dem Tisch: bis zu vier Stapel mit je sechs Münzen.
  const MAX_COINS = 24;
  function coinSpot(L, i) {
    const [dx, dy] = [[0, 0], [11, 1], [5, 5], [16, 6]][Math.floor(i / 6) % 4];
    const x = L.wide ? L.cx - 126 : 8;
    const y = L.wide ? L.playerY + 14 : L.playerY - 14;
    return { x: x + dx, y: y + dy - (i % 6) * 2 };
  }

  function dithered(ramp, value, x, y) {
    const t = value + (((x & 1) ^ (y & 1)) ? 0.22 : -0.22);
    return ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(t)))];
  }

  const torchXs = (L) => (L.wide ? [L.cx - Math.min(150, L.cx - 24), L.cx + Math.min(150, L.W - L.cx - 24)] : [L.cx - 70, L.cx + 70]);
  const torchY = (L) => (L.wide ? L.horizon - 40 : L.horizon - 78);

  function buildWall(L, theme) {
    const { W, horizon } = L;
    const p = new Pix(W, horizon);
    const rnd = seeded(7);
    const tone = new Map();
    const lights = torchXs(L).map((x) => [x, torchY(L) - 8]);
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
    for (const x of torchXs(L)) {
      const y = torchY(L);
      p.rect(x - 1, y + 2, 3, 13, '#3a1d1a');
      p.rect(x - 1, y + 2, 1, 13, '#7a4a2c');
      p.rect(x - 4, y, 9, 3, '#232433');
      p.rect(x - 4, y, 9, 1, '#5d6078');
      p.rect(x - 2, y + 9, 5, 2, '#393b50');
    }
    return p.canvas();
  }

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
      const mx = cx - Math.min(172, cx - 26);
      raster(p, [
        ell(6, 13, 22, 7, 'wood', { soft: true, bias: -3 }),
        cap(12, -9, 20, -6, 2.6, 2.6, 'wood'), cap(20, -6, 19, 5, 2.6, 2.6, 'wood'), cap(19, 5, 11, 7, 2.6, 2.6, 'wood'),
        plate(0, -14, 14, 26, 29, 'leather', { bow: 3 }),
        plate(0, -10, -7, 27, 27, 'black', { bow: 3, bias: 1 }), plate(0, 7, 10, 29, 29, 'black', { bow: 3, bias: 1 }),
        ell(-6, -14, 6, 5, 'linen', { bias: 1 }), ell(6, -14, 7, 5, 'linen', { bias: 0.6 }), ell(0, -16, 7, 5, 'linen', { bias: 1.2 }),
      ], { ox: mx, oy: 38 });
      raster(p, [
        ell(5, 15, 17, 5, 'wood', { soft: true, bias: -3 }),
        ell(0, 13, 13, 5, 'brass'), ell(0, 11, 9, 3, 'brass', { bias: -1 }),
        plate(0, -10, 12, 9, 10, 'linen', { bow: 1, bias: 0.8 }),
        cap(-3, -9, -3, 1, 1.6, 2, 'linen', { bias: 1.4, soft: true }),
      ], { ox: candleX(L), oy: candleY(L) + 12 - horizon });
      p.rect(candleX(L), candleY(L) - 2 - horizon, 1, 4, '#1a1016');
    }
    return p.canvas();
  }
  const candleX = (L) => L.cx - 118;
  const candleY = (L) => L.dealerY + 10;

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

  function buildGlow(color, r) {
    const c = document.createElement('canvas');
    c.width = c.height = r * 2;
    const g = c.getContext('2d');
    const n = parseInt(color.slice(1), 16);
    const img = g.createImageData(r * 2, r * 2);
    for (let y = 0; y < r * 2; y++) {
      for (let x = 0; x < r * 2; x++) {
        const d = Math.hypot(x - r + 0.5, y - r + 0.5) / r;
        const step = Math.floor(Math.max(0, 1 - d) * 5 + ((x + y) & 1) * 0.5);
        img.data.set([n >> 16, (n >> 8) & 255, n & 255, step * 11], (y * r * 2 + x) * 4);
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  class Scene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.rivalId = 'wirt';
      this.showRival = true;
      this.art = BJ.makeCards();
      this.rivals = {};
      this.rivalHands = {};
      this.coin = BJ.makeCoin();
      this.coins = [];
      this.cards = [];
      this.deckCount = 52;
      this.hand = { x: 0, y: 0, pose: 'rest', card: null };
      this.rivalHand = { x: 0, y: 0, visible: false, pose: 'pinch', card: null };
      this.shake = 0;
      this.rivalHit = 0;
      this.talkUntil = 0;
    }

    resize(vw, vh, dpr) {
      const L = layout(vw, vh, dpr);
      const armLength = L.H + 40 - L.dealerY;
      if (!this.L || this.armLength < armLength) {
        this.armLength = armLength;
        this.knight = {};
        for (const pose of BJ.HAND_POSES) this.knight[pose] = BJ.makeHand('knight', pose, { angle: -0.3, arm: armLength });
      }
      this.L = L;
      this.canvas.width = L.W;
      this.canvas.height = L.H;
      this.canvas.style.width = `${L.W * L.u}px`;
      this.canvas.style.height = `${L.H * L.u}px`;
      this.table = buildTable(L);
      this.setRival(this.rivalId);
    }

    setRival(id) {
      this.rivalId = id;
      const theme = THEMES[id];
      this.backdrop = buildBackdrop(this.L, theme);
      this.rivals[id] = this.rivals[id] || BJ.makeRival(id);
      this.rivalHands[id] = this.rivalHands[id] || {
        pinch: BJ.makeHand(id, 'pinch', { angle: Math.PI + 0.12, scale: 0.8, arm: 40 }),
        flat: BJ.makeHand(id, 'flat', { angle: Math.PI + 0.12, scale: 0.8, arm: 40 }),
      };
      this.flames = buildFlames(theme.flame, 11);
      this.candle = buildFlames(THEMES.wirt.flame, 5);
      this.glow = buildGlow(theme.flame[1], 58);
      this.candleGlow = buildGlow(THEMES.wirt.flame[1], 44);
    }

    restSpot(count = 2, split = false) {
      const L = this.L;
      if (split) {
        const last = slot(L, 'player', Math.max(0, count - 1), Math.max(1, count), 1);
        return L.wide
          ? { x: Math.min(L.W - 34, last.x + CARD_W + 34), y: L.playerY + 20 }
          : { x: L.W - 40, y: L.playerY + CARD_H + 16 };
      }
      const s = slot(L, 'player', Math.max(0, count - 1), Math.max(1, count));
      return { x: Math.min(L.W - (L.wide ? 60 : 44), s.x + CARD_W + (L.wide ? 34 : 14)), y: L.playerY + (L.wide ? 14 : 24) };
    }

    render(now) {
      const { ctx: g, L } = this;
      const f = Math.floor(now / 110);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.imageSmoothingEnabled = false;
      if (this.shake > 0) g.translate(f & 1 ? this.shake : -this.shake, (f >> 1) & 1 ? this.shake : 0);
      g.drawImage(this.backdrop, 0, 0);

      torchXs(L).forEach((x, i) => {
        const img = this.flames[(f + i * 3) % 6];
        this.drawGlow(this.glow, x, torchY(L) - 8, f + i * 2);
        g.drawImage(img, x - (img.width >> 1), torchY(L) - img.height + 1);
      });

      if (this.showRival) {
        const r = this.rivals[this.rivalId];
        const breath = Math.round(Math.sin(now / 900) * 0.5 + 0.5);
        const jolt = this.rivalHit > now ? (f & 1 ? 3 : -3) : 0;
        const img = now < this.talkUntil && f & 1 ? r.talk : now % 4300 < 130 ? r.blink : r.open;
        g.drawImage(img, L.cx - r.ox + jolt, L.horizon - r.oy + breath + 1);
        if (this.rivalHit > now && f & 1) {
          g.globalCompositeOperation = 'lighter';
          g.drawImage(img, L.cx - r.ox + jolt, L.horizon - r.oy + breath + 1);
          g.globalCompositeOperation = 'source-over';
        }
      }

      g.drawImage(this.table, 0, L.horizon);
      if (L.wide) {
        const img = this.candle[(f + 2) % 6];
        this.drawGlow(this.candleGlow, candleX(L), candleY(L) - 5, f);
        g.drawImage(img, candleX(L) - (img.width >> 1), candleY(L) - img.height + 1);
      }

      const layers = Math.min(5, Math.ceil(this.deckCount / 11));
      g.fillStyle = 'rgba(12,5,10,.45)';
      g.fillRect(L.deckX + 2, L.deckY + 3, CARD_W + 1, CARD_H);
      for (let i = 0; i < layers; i++) g.drawImage(this.art.back, L.deckX, L.deckY - i);

      const held = [this.hand.card, this.rivalHand.card];
      for (const c of this.cards) if (!held.includes(c)) this.drawCard(c);

      for (const c of this.coins) g.drawImage(this.coin, Math.round(c.x), Math.round(c.y));

      const rh = this.rivalHand;
      if (rh.visible) {
        if (rh.card) this.drawCard(rh.card);
        const s = this.rivalHands[this.rivalId][rh.pose];
        g.save();
        g.beginPath();
        g.rect(-8, L.horizon + 1, L.W + 16, L.H);
        g.clip();
        g.drawImage(s.img, Math.round(rh.x) - s.ox, Math.round(rh.y) - s.oy);
        g.restore();
      }

      if (this.hand.card) this.drawCard(this.hand.card);
      const k = this.knight[this.hand.pose];
      const hx = Math.round(this.hand.x) - k.ox;
      const hy = Math.round(this.hand.y) - k.oy;
      g.drawImage(k.img, hx, hy);
    }

    drawGlow(img, x, y, f) {
      const g = this.ctx;
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = [0.8, 1, 0.9, 0.72, 0.95][f % 5];
      g.drawImage(img, x - (img.width >> 1), y - (img.height >> 1));
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }

    drawCard(c) {
      const g = this.ctx;
      const img = c.faceUp ? this.art.faces[c.key] : this.art.back;
      const w = Math.max(1, Math.round(CARD_W * c.flip));
      const x = Math.round(c.x + (CARD_W - w) / 2);
      const y = Math.round(c.y - (c.lift || 0));
      g.fillStyle = 'rgba(12,5,10,.4)';
      const drop = 2 + Math.round((c.lift || 0) / 2);
      g.fillRect(x + drop, y + drop + (c.lift || 0), w, CARD_H);
      g.drawImage(img, x, y, w, CARD_H);
      if (c.dim) {
        g.fillStyle = 'rgba(20,6,14,.5)';
        g.fillRect(x, y, w, CARD_H);
      }
    }
  }

  Object.assign(BJ, { Scene, slot, coinSpot, MAX_COINS });
}
