// Bühne: rechnet das Layout in "Kunstpixeln", baut Hintergrund und Tisch und zeichnet jedes Bild.
globalThis.BJ = globalThis.BJ || {};
{
  const { CARD_W, CARD_H } = BJ;

  const BANK = 4; // Figur der Bank, nach den vier Gegnern
  const { HOST } = BJ; // Figur des Gastgebers am gemeinsamen Tisch, ihre Hand ist die des Stils
  const phase = (index) => (typeof index === 'string' ? Number(index.slice(-1)) : index);
  // index: Nummer im Stil oder als Text der Charakter eines Mitspielers
  const figureOf = (style, index) => (typeof index === 'string' ? BJ.ownFigure(index) : index === BANK ? style.bank : index === HOST ? style.host : style.rivals[index]);
  const BEAT = 110; // ms je Bild von Flammen, Mündern und Zittern

  // clear: Streifen am oberen Rand in CSS-Pixeln, der frei bleiben muss (Statusleiste, siehe --clear-top)
  // shape: '' für Duell und Roulette, 'rows' für drei Reihen Karten wie beim Poker, 'dice' für Schocken, 'arc' für den Halbkreis beim Blackjack mit Freunden
  function layout(vw, vh, dpr, clear, shape) {
    const dw = vw * dpr;
    const dh = vh * dpr;
    const scale = Math.max(1, Math.floor(dw >= dh ? Math.min(dw / 280, dh / 216) : Math.min(dw / 180, dh / 300)));
    const W = Math.ceil(dw / scale);
    const H = Math.ceil(dh / scale);
    const cx = Math.floor(W / 2);
    const wide = W >= 280;
    let horizon = Math.max(84, Math.min(170, Math.round(H * 0.39)));
    // Hochformat: Zwischen Herzleiste und Gegner muss die Sprechblase passen, der Tisch behält mindestens 185.
    if (!wide) horizon = Math.max(horizon, Math.min(Math.max(5, Math.ceil((clear * dpr) / scale)) + 149, H - 185));
    const u = scale / dpr;
    if (shape) return (shape === 'arc' ? arcLayout : pokerLayout)({ W, H, cx, wide, u, horizon, head: Math.max(5, Math.ceil(clear / u)), cards: shape === 'rows' });
    const slack = Math.max(0, H - horizon - 132);
    const dealerY = horizon + 5 + Math.min(14, Math.round(slack * 0.12));
    const playerY = dealerY + CARD_H + 5 + Math.min(46, Math.round(slack * 0.3));
    const handX = wide ? cx : cx - 20;
    return {
      W, H, cx, wide, horizon, dealerY, playerY, handX, u,
      deckX: Math.min(W - CARD_W - 6, cx + (wide ? 108 : 58)),
      deckY: wide ? dealerY + 2 : dealerY + 10,
      runner: wide ? 100 : 92,
    };
  }

  // Poker braucht drei Reihen Karten: Gegner (dealerY), Tischmitte (boardY) und deine.
  // Wird es eng, schieben sich die unteren Reihen über die oberen. Zahl und Farbe stehen oben und bleiben lesbar.
  function pokerLayout({ W, H, cx, wide, u, horizon: usual, head, cards }) {
    const foot = Math.ceil((wide ? 62 : 146) / u);
    const rows = 4 + CARD_H * 3 + (wide ? 12 : 24);
    const low = Math.min(head + 106, H - 175);
    const horizon = wide ? usual : low + Math.max(0, Math.min(12, Math.floor((H - foot - low - rows) / 4)));
    const spare = H - foot - horizon - rows;
    const gap = Math.max(0, Math.min(14, Math.floor(spare / 3)));
    const seen = Math.max(27, Math.min(CARD_H, CARD_H + spare));
    let dealerY = horizon + 4;
    let boardY = dealerY + seen + 6 + gap;
    let playerY = Math.min(boardY + CARD_H + (wide ? 6 : 18) + gap, H - foot - 18);
    const lampY = boardY + 32;
    let infoY = boardY + 12; // Hinweis rechts neben der Tischmitte im Querformat
    // Im Querformat stehen die Knöpfe rechts, deine Karten dürfen also bis an den unteren Rand. So liegt die Mitte frei.
    // Reicht es trotzdem nicht, ragen deine Karten unten etwas hinaus, und die Mitte liegt auf dem unteren Rand der Gegnerkarten.
    if (wide && cards && spare < 0) {
      const room = H - horizon - CARD_H * 3 - 9; // 4 oben, 1 zwischen den Reihen, 3 unten
      const less = Math.max(0, -room);
      const up = Math.min(4, less);
      const out = Math.min(7, less - up) + Math.max(0, Math.ceil((less - up - 7) / 2));
      const air = Math.min(6, Math.max(0, room >> 1));
      dealerY = horizon + 4 - up;
      playerY = H - CARD_H - 3 + out - Math.max(0, room - air * 2);
      boardY = playerY - CARD_H - 1 - air;
      infoY = Math.max(dealerY + CARD_H + 2, boardY + 4);
    }
    return {
      W, H, cx, wide, horizon, dealerY, boardY, playerY, handX: wide ? cx : cx - 12, u,
      seatStep: wide ? 78 : Math.min(52, Math.floor((W - 44) / 3)),
      foot, infoY, lampY, propX: 205, deckX: cx, deckY: boardY,
      runner: wide ? 146 : 92, // breit genug für die Karten der äußeren Gegner
    };
  }

  // Blackjack mit Freunden: Die Bank sitzt oben in der Mitte, ihr im Halbkreis darum, du unten in der Mitte.
  // seats: je Platz die Mitte x, die Unterkante des Namensschilds y und die Karten. Reihum im Uhrzeigersinn, 1 sitzt links neben dir.
  const HEAD = 26; // so hoch schaut ein Mitspieler über sein Namensschild
  function arcLayout({ W, H, cx, wide, u, horizon: usual, head }) {
    const foot = Math.ceil((wide ? 62 : 146) / u);
    const end = H - foot;
    const plate = Math.ceil((Math.max(16, 8 * u) * 1.9 + 5) / u);
    const block = HEAD + plate + CARD_H + 1;
    const horizon = wide ? usual : Math.max(84, Math.min(head + 90 + Math.max(0, Math.min(24, end - head - 290)), end - 158));
    const out = wide ? Math.min(150, cx - 24) : cx - 25;
    const low = wide ? Math.min(80, Math.round(out * 0.6)) : out;
    const side = wide && cx >= 176 ? cx - low - 27 : 0; // Platz für die Knöpfe rechts unten, 0: Sie stehen unter deinen Karten
    const upY = horizon + (wide ? 11 : 16);
    const lowY = Math.max(upY + 30, Math.min(end - CARD_H + 2, upY + (wide ? 56 : block + 14)));
    const at = (x, y) => ({ x: cx + x, y });
    const dealerY = horizon + 5;
    const playerY = side ? Math.min(lowY + 20, H - CARD_H - 5) : wide ? Math.max(dealerY + CARD_H + 4, Math.min(lowY + 14, end - 26)) : Math.min(end - CARD_H + 2, lowY + 30);
    const rx = wide ? out + 40 : cx + 12;
    const ry = (wide ? H - 8 : end + 14) - horizon;
    return {
      W, H, cx, wide, horizon, dealerY, boardY: dealerY, playerY, handX: cx, u, foot, side,
      seats: [null, at(-low, lowY), at(-out, upY), at(out, upY), at(low, lowY)],
      half: low - 24, // so weit dürfen deine Karten zur Seite reichen
      deckX: cx + 38, deckY: dealerY + 2, lampX: cx - 58, lampY: dealerY + 32, lights: wide ? 96 : 54, propX: W / 2 > out + 46 ? out + 46 : 0,
      runner: rx, rim: (x, y) => rx * ((Math.abs(x) / rx) ** 2.5 + (y / ry) ** 2.5) ** 0.4, // wie weit außen ein Punkt liegt, ab runner beginnt das Holz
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

  // Münzen auf dem Tisch: bis zu vier Stapel mit je sechs, ab (x, y).
  const MAX_COINS = 24;
  function stackSpot(x, y, i) {
    const [dx, dy] = [[0, 0], [11, 1], [5, 5], [16, 6]][Math.floor(i / 6) % 4];
    return { x: x + dx, y: y + dy - (i % 6) * 2 };
  }
  // Dein Einsatz beim Blackjack
  function coinSpot(L, i) {
    const x = L.wide ? L.cx - 126 : 8;
    const y = L.wide ? L.playerY + 14 : L.playerY - 14;
    return stackSpot(x, y, i);
  }

  function dithered(ramp, value, x, y) {
    const t = value + (((x & 1) ^ (y & 1)) ? 0.22 : -0.22);
    return ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(t)))];
  }

  // Plätze der Wandlichter und des Tischlichts
  // Mit vier Gegnern am Tisch rücken die Wandlichter im Querformat nach außen, sonst hängen sie hinter den Köpfen.
  const wallXs = (L) => (L.lights ? [L.cx - L.lights, L.cx + L.lights] : L.wide && L.seatStep ? [L.cx - Math.min(172, L.cx - 11), L.cx + Math.min(172, L.W - L.cx - 11)]
    : L.wide ? [L.cx - Math.min(150, L.cx - 24), L.cx + Math.min(150, L.W - L.cx - 24)] : [L.cx - 70, L.cx + 70]);
  const wallY = (L) => (L.wide ? L.horizon - (L.seatStep ? 34 : 40) : L.horizon - (L.lights ? 40 : 78));
  // Krug, Glas oder Flasche links auf dem Tisch. Am runden Tisch nur, wenn neben den Spielern Platz ist.
  const propX = (L) => (L.rim && !L.propX ? -99 : L.cx - Math.min(L.propX || 172, L.cx - 26));
  const lampX = (L) => L.lampX || L.cx - 118;
  const lampY = (L) => L.lampY || L.dealerY + 10;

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
    constructor(canvas, style) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.style = style;
      this.kits = {}; // fertige Bilder je Stil
      this.rival = 0;
      this.showRival = true;
      this.coins = [];
      this.cards = [];
      this.cups = []; // Schocken: Becher, Würfel und Bierdeckel
      this.dice = [];
      this.lids = [];
      this.deckCount = 52;
      this.hand = { x: 0, y: 0, pose: 'rest', card: null };
      this.figure = -1; // Wessen Hand du hast: -1 die des Stils, sonst die dieser Figur (am gemeinsamen Tisch)
      this.rivalHand = { x: 0, y: 0, visible: false };
      this.wheel = null; // Roulette: { rot, ball, win }, ersetzt Stapel und Karten
      this.covered = false; // das Setzfeld verdeckt den Tisch
      this.shape = ''; // Aufteilung des Tisches, siehe layout
      this.guests = null; // alle Gegner hinter dem Tisch, je { index, x }; BANK ist die Bank, HOST der Gastgeber
      this.heads = []; // kleine Köpfe am Tischrand, je { index, x, y }
      this.speaker = 0; // Wer von ihnen gerade spricht
      this.drawn = null; // wofür Hintergrund und Tisch zuletzt gezeichnet wurden, siehe setRival
      this.shake = 0;
      this.rivalHit = 0;
      this.talkUntil = 0;
    }

    resize(vw, vh, dpr, clear = 0) {
      const L = layout(vw, vh, dpr, clear, this.shape);
      // Am Kartentisch ist der Arm länger. Gleich so lang zeichnen, sonst hakt es beim ersten Öffnen.
      this.reach = Math.max(...[L, layout(vw, vh, dpr, clear, 'rows'), layout(vw, vh, dpr, clear, 'arc')].map((l) => l.H + 40 - l.dealerY));
      this.L = L;
      this.canvas.width = L.W;
      this.canvas.height = L.H;
      this.canvas.style.width = `${L.W * L.u}px`;
      this.canvas.style.height = `${L.H * L.u}px`;
      this.setStyle(this.style);
    }

    setStyle(style) {
      this.style = style;
      const kit = this.kits[style.id] = this.kits[style.id] || { art: null, coins: style.coins(), wheel: BJ.makeWheel(style.roulette.wheel), dice: BJ.makeDice(style.dice), rivals: [], hands: {}, arm: 0 };
      kit.art ||= style.cards();
      if (kit.arm < this.reach) {
        kit.arm = this.reach;
        kit.hands = {};
      }
      this.kit = kit;
      this.setFigure(this.figure);
      this.setRival(this.rival);
    }

    // Karten neu zeichnen: Ihre Buchstaben hängen an der Sprache.
    reprint() { for (const id in this.kits) this.kits[id].art = null; }

    // Deine Hand, je Figur beim ersten Mal gezeichnet
    setFigure(figure) {
      const { style, kit } = this;
      this.figure = figure;
      const st = figure === -1 ? style.hand : figureOf(style, figure).hand;
      kit.hand = kit.hands[figure] ||= Object.fromEntries(BJ.HAND_POSES.map((pose) => [pose, BJ.makeHand(st, pose, { angle: -0.3, arm: kit.arm })]));
    }

    setRival(index) {
      const { style, L } = this;
      this.rival = index;
      // Hintergrund und Tisch hängen nur an Stil, Layout und Gegner. Steht alles schon da, bleibt es stehen.
      const { drawn } = this;
      if (drawn && drawn.style === style && drawn.L === L && drawn.index === index) return;
      this.backdrop = style.backdrop(L, index);
      this.windows = style.windows ? style.windows(L, index) : []; // bewegte Aussicht, liegt auf dem Hintergrund
      this.table = style.table(L, index);
      this.rivalArt(index);
      const lights = style.lights(index);
      this.lights = { ...lights, wallGlow: buildGlow(lights.wallGlow, 58), tableGlow: buildGlow(lights.tableGlow, 44) };
      this.drawn = { style, L, index };
    }

    // Bilder eines Gegners, beim ersten Mal gezeichnet
    rivalArt(index) {
      const { style, kit } = this;
      if (!kit.rivals[index]) {
        const { draw, hand } = figureOf(style, index);
        kit.rivals[index] = { bust: BJ.makeRival(draw), hand: hand && BJ.makeHand(hand, 'pinch', { angle: Math.PI + 0.12, scale: 0.8, arm: 40 }) };
      }
      return kit.rivals[index];
    }

    headArt(index) {
      const art = this.rivalArt(index);
      return art.small ||= Object.fromEntries(['open', 'blink', 'talk'].map((k) => [k, BJ.halve(art.bust[k])]));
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
      const f = Math.floor(now / BEAT);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.imageSmoothingEnabled = false;
      if (this.shake > 0) g.translate(f & 1 ? this.shake : -this.shake, (f >> 1) & 1 ? this.shake : 0);
      g.drawImage(this.backdrop, 0, 0);
      for (const { x, y, frames } of this.windows) g.drawImage(frames[f % frames.length], x, y);

      wallXs(L).forEach((x, i) => {
        const img = this.lights.wall[(f + i * 3) % this.lights.wall.length];
        this.drawGlow(this.lights.wallGlow, x, wallY(L) - 8, f + i * 2);
        if (L.wide || L.lights || !this.guests) g.drawImage(img, x - (img.width >> 1), wallY(L) - img.height + 1); // im Hochformat brennt es sonst hinter den Köpfen
      });

      for (const { index, x } of this.guests || []) {
        const { bust } = this.rivalArt(index);
        const at = now + phase(index) * 1370; // damit nicht alle im Gleichtakt atmen und blinzeln
        const breath = Math.round(Math.sin(at / 900) * 0.5 + 0.5);
        const img = index === this.speaker && now < this.talkUntil && f & 1 ? bust.talk : at % 4300 < 130 ? bust.blink : bust.open;
        g.drawImage(img, x - bust.ox, L.horizon - bust.oy + breath + 1);
      }
      if (this.showRival && !this.guests) {
        const r = this.kit.rivals[this.rival].bust;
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
        const img = this.lights.table[(f + 2) % this.lights.table.length];
        this.drawGlow(this.lights.tableGlow, lampX(L), lampY(L) - 5, f);
        g.drawImage(img, lampX(L) - (img.width >> 1), lampY(L) - img.height + 1);
      }

      for (const { index, x, y } of this.heads) {
        const art = this.headArt(index);
        const at = now + phase(index) * 1370;
        const img = index === this.speaker && now < this.talkUntil && f & 1 ? art.talk : at % 4300 < 130 ? art.blink : art.open;
        g.drawImage(img, x - (img.width >> 1), y - img.height + 1);
      }

      if (this.covered) return;
      if (this.wheel) this.kit.wheel(g, L.cx, L.horizon + BJ.WHEEL_R + 6, this.wheel);
      else if (this.deckCount) {
        const layers = Math.min(5, Math.ceil(this.deckCount / 11));
        g.fillStyle = 'rgba(12,5,10,.45)';
        g.fillRect(L.deckX + 2, L.deckY + 3, CARD_W + 1, CARD_H);
        for (let i = 0; i < layers; i++) g.drawImage(this.kit.art.back, L.deckX, L.deckY - i);
      }

      for (const c of this.cards) if (c !== this.hand.card) this.drawCard(c);

      const { coins } = this.kit;
      this.coins.forEach((c, i) => g.drawImage(coins[Math.floor(i / 6) % coins.length], Math.round(c.x), Math.round(c.y)));

      this.drawDice();

      const rh = this.rivalHand;
      if (rh.visible) {
        const s = this.kit.rivals[this.rival].hand;
        g.save();
        g.beginPath();
        g.rect(-8, L.horizon + 1, L.W + 16, L.H);
        g.clip();
        g.drawImage(s.img, Math.round(rh.x) - s.ox, Math.round(rh.y) - s.oy);
        g.restore();
      }

      if (this.hand.card) this.drawCard(this.hand.card);
      const k = this.kit.hand[this.hand.pose];
      const hx = Math.round(this.hand.x) - k.ox;
      const hy = Math.round(this.hand.y) - k.oy;
      g.drawImage(k.img, hx, hy);
    }

    drawGlow(img, x, y, f) {
      const g = this.ctx;
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = this.lights.steady ? 0.85 : [0.8, 1, 0.9, 0.72, 0.95][f % 5];
      g.drawImage(img, x - (img.width >> 1), y - (img.height >> 1));
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }

    drawDice() {
      const { ctx: g, kit: { dice: art } } = this;
      const shade = (x, y, w, h) => { g.fillStyle = 'rgba(12,5,10,.4)'; g.fillRect(x, y, w, h); };
      for (const l of this.lids) g.drawImage(art.lid, Math.round(l.x), Math.round(l.y));
      const drawDie = (d) => {
        const img = art[d.big ? 'big' : 'small'][d.v];
        const x = Math.round(d.x);
        const y = Math.round(d.y);
        shade(x + 2, y + 2, img.width, img.height);
        g.drawImage(img, x, y);
        if (d.dim) { g.fillStyle = 'rgba(12,5,10,.45)'; g.fillRect(x, y, img.width, img.height); }
      };
      for (const d of this.dice) if (d.show) drawDie(d);
      for (const c of this.cups) {
        if (!c.show) continue;
        const { img, ox, h } = art[c.big ? 'bigCup' : 'cup'];
        const x = Math.round(c.x) - ox;
        const y = Math.round(c.y);
        shade(x + 5, y + h - 5, img.width - 2, 5);
        g.drawImage(img, x, y);
      }
    }

    drawCard(c) {
      const g = this.ctx;
      const img = c.faceUp ? this.kit.art.faces[c.key] : this.kit.art.back;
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

  Object.assign(BJ, { BEAT, BANK, figureOf, Scene, slot, stackSpot, coinSpot, MAX_COINS, dithered, wallXs, wallY, lampX, lampY, propX });
}
