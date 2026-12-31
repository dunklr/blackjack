// Roulettekessel von oben, Pixel für Pixel aus Winkel und Abstand berechnet.
globalThis.BJ = globalThis.BJ || {};
{
  const { RAMPS, WHEEL, colorOf } = BJ;
  const R = 76;
  const SLOT = (Math.PI * 2) / 37;
  const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
  const RINGS = { bowl: 0.85, track: 0.81, numbers: 0.61, pockets: 0.47 };
  const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

  // Ist an dieser Stelle des Fachs eine Ziffer? x quer, y von außen nach innen.
  function digitAt(n, x, y) {
    const text = String(n);
    const row = Math.floor(y);
    const col = Math.floor(x + (text.length * 4 - 1) / 2);
    if (row < 0 || row > 4 || col < 0 || col % 4 === 3) return false;
    const d = text[Math.floor(col / 4)];
    return d !== undefined && DIGITS[d][row * 3 + (col % 4)] === '1';
  }

  // look: { wood: Farbreihe, red, black, green: je [hell, dunkel], ink }
  function makeWheel(look) {
    const size = R * 2 + 1;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    const img = g.createImageData(size, size);
    const wood = RAMPS[look.wood].map(hex);
    const brass = RAMPS.brass.map(hex);
    const tones = Object.fromEntries(['red', 'black', 'green'].map((k) => [k, look[k].map(hex)]));
    const ink = hex(look.ink);
    const cells = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - R;
        const dy = y - R;
        const r = Math.hypot(dx, dy) / R;
        if (r > 1) continue;
        const lit = (-dx * 0.65 - dy * 0.75) / (R * r || 1); // Licht von links oben
        cells.push({ i: (y * size + x) * 4, r, a: Math.atan2(dy, dx), lit, odd: (x ^ y) & 1 });
      }
    }
    const pick = (ramp, v) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(v)))];

    function color({ r, a, lit, odd }, rot, win) {
      const grain = odd * 0.3;
      if (r > 0.985) return wood[0];
      if (r > 0.955) return pick(brass, 2.6 + lit * 1.6 + grain);
      if (r > RINGS.bowl) return pick(wood, 2.6 + lit * 1.3 + grain);
      if (r > RINGS.track) return pick(brass, 2.2 - lit * 1.6 + grain);
      let turn = (a - rot) / (Math.PI * 2);
      turn -= Math.floor(turn);
      const at = turn * 37;
      const index = Math.floor(at) % 37;
      const x = (at - Math.floor(at) - 0.5) * SLOT;
      const n = WHEEL[index];
      if (r > RINGS.pockets) {
        if (Math.abs(x) * r * R > (SLOT * r * R) / 2 - 0.55) return pick(brass, 3 + lit);
        const [light, dark] = tones[colorOf(n)];
        if (r > RINGS.numbers) {
          const glow = win === index;
          if (digitAt(n, x * 0.71 * R, (RINGS.track - 0.055 - r) * R)) return glow ? hex('#2a1206') : ink;
          return glow ? hex('#ffe58a') : light;
        }
        return r > RINGS.numbers - 0.02 ? brass[1] : dark;
      }
      if (r > RINGS.pockets - 0.03) return pick(brass, 2.8 + lit * 1.5 + grain);
      // Kegel mit vier Messingarmen
      const arm = Math.abs(Math.sin((a - rot) * 2)) * r * R;
      if (r < 0.1) return pick(brass, 3.6 + lit * 1.4);
      if (arm < 3 && r < 0.34) return pick(brass, 3.2 + lit * 1.2);
      if (r > 0.31 && r < 0.34) return pick(brass, 2.2 + lit);
      return pick(wood, 2.9 + lit * 1.5 * (r < 0.34 ? 1 : 0.6) + grain);
    }

    let shown = ''; // Der Kessel wird nur neu gerechnet, wenn er sich gedreht hat.
    // ball: null oder { a: Winkel, r: Abstand 0 bis 1 }, win: Nummer des leuchtenden Fachs
    return function draw(target, cx, cy, { rot, ball, win }) {
      if (shown !== `${rot} ${win}`) {
        shown = `${rot} ${win}`;
        for (const c of cells) {
          const [cr, cg, cb] = color(c, rot, win);
          img.data[c.i] = cr; img.data[c.i + 1] = cg; img.data[c.i + 2] = cb; img.data[c.i + 3] = 255;
        }
        g.putImageData(img, 0, 0);
      }
      target.fillStyle = 'rgba(8,4,10,.45)';
      target.beginPath();
      target.arc(cx + 3, cy + 5, R, 0, Math.PI * 2);
      target.fill();
      target.drawImage(canvas, cx - R, cy - R);
      if (!ball) return;
      const bx = Math.round(cx + Math.cos(ball.a) * ball.r * R) - 2;
      const by = Math.round(cy + Math.sin(ball.a) * ball.r * R) - 2;
      target.fillStyle = 'rgba(8,4,10,.6)';
      target.fillRect(bx + 1, by + 2, 5, 4);
      target.fillStyle = '#c9c4c0';
      target.fillRect(bx, by + 1, 5, 3);
      target.fillRect(bx + 1, by, 3, 5);
      target.fillStyle = '#ffffff';
      target.fillRect(bx + 1, by + 1, 2, 2);
    };
  }

  // Winkel der Fachmitte, gemessen ab der Drehung des Kessels
  const slotAngle = (n) => (WHEEL.indexOf(n) + 0.5) * SLOT;

  Object.assign(BJ, { makeWheel, slotAngle, WHEEL_R: R });
}
