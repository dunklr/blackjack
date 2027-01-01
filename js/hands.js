// Hände als Gelenkmodell. Ursprung (0,0) ist der Griffpunkt zwischen Daumen und Zeigefinger,
// der Unterarm läuft nach unten (+y) aus dem Bild.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, raster, ell, cap, plate, blob, finger, textured, mail } = BJ;

  // Pro Pose: Zeige-, Mittel-, Ring- und kleiner Finger als [Länge, Winkel, Knick je Gelenk] in Grad,
  // Daumen als Gelenke von der Wurzel zur Spitze. open: weiter abgespreizt, für Hände aus Fleisch und Blut.
  const POSES = {
    rest: { f: [[24, -8, 7], [27, -2, 4], [25, 3, 1], [19, 10, -4]], t: [[-18, 53], [-25, 44], [-27, 33]], open: [[-19, 54], [-28, 45], [-32, 33.5]] },
    flat: { f: [[28, -5, 3], [31, -1, 1], [29, 3, -1], [22, 9, -5]], t: [[-18, 53], [-24, 43], [-25, 31]], open: [[-19, 54], [-28, 44], [-31, 32]] },
    drum: { f: [[18, -6, 9], [27, -2, 4], [25, 3, 1], [19, 10, -4]], t: [[-18, 53], [-25, 44], [-27, 33]], open: [[-19, 54], [-28, 45], [-32, 33.5]] },
    pinch: { f: [[27, -14, 6], [21, -7, 7], [17, 0, 4], [13, 8, 0]], t: [[-19, 52], [-28, 38], [-24, 19]] },
    fist: { f: [[8, -3, 0], [9, 0, 0], [8, 2, 0], [6, 5, 0]], t: [[-18, 53], [-23, 43], [-15, 33]] },
    // Zwei gespreizte Finger: das Zeichen fürs Teilen
    split: { f: [[28, -20, 3], [31, 6, -1], [9, 4, 0], [7, 7, 0]], t: [[-18, 53], [-22, 43], [-14, 34]] },
  };
  // Die Fingergelenke liegen auf einem Bogen, der kleine Finger sitzt am tiefsten.
  const BASE_X = [-14.6, -4.9, 4.9, 14];
  const BASE_Y = [35, 32, 33.6, 38.6];
  const SIZE = [1, 1.04, 1, 0.86];
  const BONES = [0.44, 0.31, 0.25]; // Anteile der drei Fingerglieder
  const THUMB_ROOT = [-9, 65];
  const WRIST = 76;

  const ANCHOR = ['......###......', '.....##.##.....', '.....##.##.....', '......###......', '...#########...', '...#########...', '......###......', '......###......', '.##...###...##.', '####..###..####', '.##...###...##.', '.###..###..###.', '..###########..', '....#######....', '......###......'];

  // Vogelfuß: drei Zehen und ein Daumenzeh mit Krallen. Sie folgen Zeige-, Mittel- und kleinem Finger der Haltung.
  function clawHand(st, pose, s) {
    const rings = (d) => ({ bias: Math.floor(d) % 5 === 0 ? -1.6 : 0.3 });
    const toe = (pts, r) => {
      const [a, b] = pts.slice(-2);
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      s.push(cap(b[0], b[1], b[0] + ((b[0] - a[0]) / l) * 8 - 1, b[1] + ((b[1] - a[1]) / l) * 8, 3.6, 0.8, 'black', { bias: 1 }));
      s.push(finger(pts, (t) => r * (1.4 - t * 0.35), st.main, { detail: rings }));
    };
    const root = [[-3, 64], [0, 64], [2, 64]];
    [0, 1, 3].forEach((i, k) => {
      const pts = curve(i, pose.f[i]);
      const [x, y] = pts[pts.length - 1];
      toe([root[k], [pts[1][0], pts[1][1] + 8], [x, y + 8]], st.r + 0.6);
    });
    const [x, y] = pose.t[2];
    toe([[-3, 66], [pose.t[0][0] - 3, pose.t[0][1]], [x - 2, y + 6]], st.r + 0.6);
    s.push(finger([[0, 100], [0, 80], [0, 62]], () => st.r + 3.4, st.main, { detail: rings }));
  }
  // Haken mit Messingfassung. Je Haltung kippt er um ein paar Grad oder zieht sich zurück: [Winkel, Weg nach unten]
  const HOOK = { rest: [8, 0], flat: [-7, 0], drum: [14, 0], pinch: [0, 0], fist: [4, 16], split: [-22, 0] };
  function hookHand(st, poseId, s) {
    const [deg, down] = HOOK[poseId];
    const a = (deg * Math.PI) / 180;
    const pts = [[0, 74], [0, 52], [7, 38], [9, 24], [1, 11], [-10, 9], [-19, 15], [-21, 25]]
      .map(([x, y]) => [x * Math.cos(a) - (y - 72) * Math.sin(a), 72 + down + x * Math.sin(a) + (y - 72) * Math.cos(a)]);
    s.push(finger(pts, (t) => 5.6 - t * 4.2, st.main, { detail: () => ({ bias: 0.5 }) }));
    s.push(plate(0, 66, 74, 17, 21, 'brass', { bow: 2, bias: 0.4 }), plate(0, 73, 90, 25, 29, 'leather', { bow: 2, bias: 0.3 }));
  }

  // Punkte eines Fingers: drei Glieder, an jedem Gelenk um bend Grad geknickt, die Knicke sind abgerundet.
  function curve(i, [len, deg, bend]) {
    let x = BASE_X[i];
    let y = BASE_Y[i];
    // Die Wurzel liegt im Handrücken, damit der Übergang weich wird.
    const pts = [[x * 0.95, y + 6], [x, y]];
    BONES.forEach((part, k) => {
      for (const h of [0.25, 0]) {
        const a = ((deg + bend * (k - h)) * Math.PI) / 180;
        x += (Math.sin(a) * len * part) / 2;
        y -= (Math.cos(a) * len * part) / 2;
        pts.push([x, y]);
      }
    });
    return pts;
  }

  // Handrücken mit Daumenballen und Handgelenk als eine weiche Form
  function back(st, pose, detail) {
    const limbs = BASE_X.map((x, i) => [x * 0.97, BASE_Y[i] + 6, x * 0.62, 66, 6 * SIZE[i], 7.5]);
    const [bx, by] = pose.t[0];
    limbs.push([0, 66, 0, st.armor ? 78 : 100, 13, 13], [-5, 67, bx + 2.5, by + 3, 9, 7.2]);
    limbs.push([0, 46, 0, 62, 12, 13]); // füllt die Mitte, damit der Rücken gewölbt und nicht gefurcht ist
    // Spannhaut zwischen Daumen und Zeigefinger
    const web = st.armor ? [2, 5, 4] : [1, 4, 4.5];
    limbs.push([-9, 58, (bx + BASE_X[0]) / 2 + web[0], (by + BASE_Y[0]) / 2 + web[1], 7, web[2]]);
    const bumps = BASE_X.map((x, i) => [x, BASE_Y[i] + 4, 4.6, st.armor ? 0.5 : 1.5]);
    return blob(limbs, bumps, st.main, { detail, bevel: 11 });
  }

  function skinHand(st, pose, s) {
    const nails = !st.glove;
    const palm = back(st, pose, (u, v) => {
      if (nails) {
        // Sehnen: zarte Streifen vom Handgelenk zu den Knöcheln
        if (st.tattoo) {
          const row = ANCHOR[Math.floor(v - 43)];
          if (row && row[Math.floor(u + 8)] === '#') return { ramp: 'tattoo', bias: 0.6 };
        }
        const t = (60 - v) / 17;
        if (t > 0 && t < 1) for (const x of BASE_X.slice(1)) if (Math.abs(u - x * (0.66 + t * 0.28) - 2.8) < 0.7) return { bias: -0.4 };
        return null;
      }
      // Handschuh: drei Ziernähte
      if (v > 44 && v < 60) for (const x of [-7, 1, 9]) if (Math.abs(u - x * (1 - (v - 44) * 0.02)) < 0.6) return { bias: -1.3 };
      return null;
    });
    s.push(palm);
    const digit = (pts, r, long, side = 0, merge = 0) => finger(pts, (t) => r * (1.04 - t * 0.17), st.main, {
      root: palm,
      merge,
      detail(d, q, total) {
        const t = d / total;
        const end = total - d;
        if (st.suit) {
          const tip = total > 17; // Zeigt der Finger nach vorn, sieht man die Gummikuppe
          if (end < 1.5 && tip) return { ramp: st.trim, bias: 0.4 };
          if (tip && end < 3) return { ramp: st.trim, bias: -1.2 };
          for (const at of [0.42, 0.7]) { const off = d - total * at + q * q * 1.6; if (Math.abs(off) < 0.6) return { bias: -1.8 }; if (off > 0 && off < 2) return { bias: 0.7 }; }
          return null;
        }
        if (!long) return { bias: t > 0.55 ? -0.6 : 0.2 };
        const w = q - side;
        if (nails && end < 4.6 && end > -r * 0.55 && Math.abs(w) < 0.56) {
          if (end > 3.6 || Math.abs(w) > 0.42) return { nx: 0, ny: 0, bias: -1.2 };
          return { nx: 0, ny: 0, bias: w < 0 ? 2 : 1 };
        }
        // Gelenkfalten
        for (const [at, wide] of [[0.5, 0.55], [0.77, 0.45]]) {
          const off = d - total * at + q * q * 1.6;
          if (Math.abs(off) < 0.6 && Math.abs(q) < wide) return { bias: -1.1 };
          if (Math.abs(off) < 2.4 && Math.abs(q) < wide) return { bias: 0.35 };
        }
        return null;
      },
    });
    s.push(digit([THUMB_ROOT, ...pose.t], st.r + 1.3, pose.t[2][1] < 34, -0.25, 6));
    for (let i = 3; i >= 0; i--) s.push(digit(curve(i, pose.f[i]), st.r * SIZE[i] + 0.7, pose.f[i][0] > 16));
  }

  function gauntlet(st, pose, s) {
    const { main, trim } = st;
    // Handrücken aus einer Platte, darunter zwei Schienen am Handgelenk
    const palm = back(st, pose, (u, v) => {
      for (const at of [60, 68]) {
        const low = v - at + u * u * 0.014;
        if (u > -15 && Math.abs(low) < 0.6) return { edge: true };
        if (u > -15 && low > 0 && low < 1.7) return { bias: 1.1 };
      }
      return null;
    });
    s.push(palm);
    // Finger aus Schienen, an den Gelenken überlappend
    const digit = (pts, r, cuts) => finger(pts, (t) => r * (1.06 - t * 0.2), main, {
      root: palm,
      blend: 5,
      detail(d, q, total) {
        for (const cut of cuts) {
          const off = d - total * cut + q * q * 1.7;
          if (Math.abs(off) < 0.55) return { edge: true };
          if (off > 0 && off < 1.8) return { bias: 1 };
        }
        return { bias: Math.abs(q + 0.15) < 0.2 ? 0.5 : 0 };
      },
    });
    const thumb = digit([THUMB_ROOT, ...pose.t], st.r + 1.6, [0.45, 0.72]);
    s.push(thumb);
    for (let i = 3; i >= 0; i--) s.push(digit(curve(i, pose.f[i]), st.r * SIZE[i] + 0.5, pose.f[i][0] > 16 ? [0.5, 0.76] : [0.7]));
    // Die Platte liegt über den Fingerwurzeln, lässt den Daumen frei und endet in vier Bögen mit Messingrand.
    s.push({
      ramp: main,
      at(u, v, px) {
        const i = BASE_X.reduce((best, x, k) => (Math.abs(u - x) < Math.abs(u - BASE_X[best]) ? k : best), 0);
        const deep = v - BASE_Y[i] - 0.5 - ((u - BASE_X[i]) / 5) ** 2 * 2;
        if (deep < 0 || (v > 46 && thumb.at(u, v, px))) return null;
        const hit = palm.at(u, v, px);
        if (!hit || hit.edge) return hit;
        if (deep < 1) return { nx: 0, ny: 0, edge: true };
        return deep < 3 ? { ...hit, ramp: trim, bias: 0.1 } : hit;
      },
    });
    // Ausgestellte Stulpe
    const flute = (u, v) => {
      const a = (u / (14 + (v - WRIST) * 0.36)) * 2;
      const f = a - Math.floor(a);
      return f < 0.09 ? -1.1 : f < 0.24 ? 0.8 : 0;
    };
    s.push(textured(plate(0, 76, 104, 28, 46, main, { bow: 4 }), flute));
    s.push(plate(0, 99, 105, 44, 47, trim, { bow: 4 }));
    s.push(plate(0, 74, 79, 29, 31, trim, { bow: 3 }));
  }

  function boneHand(st, pose, s) {
    const { main } = st;
    s.push(ell(0, 68, 10, 7, main));
    BASE_X.forEach((x, i) => s.push(cap(x * 0.45, 66, x * 0.9, BASE_Y[i], 2.4, 2.8, main)));
    s.push(cap(-3, 76, -3, 96, 2.6, 2.6, main), cap(4, 76, 4, 96, 2.6, 2.6, main));
    const chain = (pts, stops) => {
      for (let k = stops.length - 1; k > 0; k--) {
        s.push(cap(...pts[stops[k - 1]], ...pts[stops[k]], st.r + 0.2 - k * 0.2, st.r - k * 0.2, main));
      }
    };
    chain([[-6, 63], ...pose.t], [0, 1, 2, 3]);
    for (let i = 3; i >= 0; i--) chain(curve(i, pose.f[i]).slice(1), [0, 2, 4, 6]);
  }

  function handShapes(st, poseId, arm) {
    const { f, t, open = t } = POSES[poseId];
    const pose = { f, t: st.armor || st.bone ? t : open };
    const s = [];
    if (st.armor) {
      s.push(textured(plate(0, 106, 106 + arm, 30, 38, st.main, { open: true }), mail));
      s.push(plate(0, 100, 134, 29, 35, st.main, { bow: 5 }));
      s.push(plate(0, 129, 134, 35, 37, st.trim, { bow: 5 }));
      gauntlet(st, pose, s);
      return s;
    }
    if (st.claw) clawHand(st, pose, s);
    else if (st.hook) hookHand(st, poseId, s);
    else if (st.bone) boneHand(st, pose, s);
    else skinHand(st, pose, s);
    if (st.watch) {
      s.push(plate(0, WRIST, WRIST + 7, 27, 27, 'tux', { bias: 0.6, bow: 1 }));
      s.push(ell(0, WRIST + 3, 7.6, 7.2, 'silver', { bias: 0.4 }), ell(0, WRIST + 3, 5.4, 5, 'night'));
      s.push(cap(0, WRIST + 3, 0, WRIST - 0.4, 0.7, 0.6, 'shirt', { soft: true }), cap(0, WRIST + 3, 2.8, WRIST + 4, 0.7, 0.6, 'shirt', { soft: true }));
    }
    if (st.band) {
      s.push(plate(0, 74, 83, 28, 28, st.band, { bow: 1, bias: 0.4 }), cap(-13, 79, 13, 79, 0.6, 0.6, st.trim, { soft: true, bias: 0.4 }), ell(3, 79, 2.6, 2.6, st.trim, { bias: 1 }));
    }
    // Raumanzug: Anzeige auf dem Handrücken, Metallring, Wulstärmel
    if (st.suit) {
      const stripes = (u, v) => (v % 9 < 1 ? -1.5 : v % 9 < 2.6 ? 0.8 : 0);
      s.push(textured(plate(0, 100, 106 + arm, 40, 50, st.sleeve, { open: true, bow: 4 }), stripes));
      s.push(plate(0, 112, 119, 43, 44, st.trim, { bow: 4 }));
      s.push(plate(0, 84, 92, 36, 38, 'steel', { bow: 4 }), plate(0, 91, 98, 40, 41, st.trim, { bow: 4, bias: 0.2 }), plate(0, 97, 103, 38, 39, 'steel', { bow: 4 }));
      s.push(blob([[-6, 57, 6, 57, 7, 7]], [], 'hull', { bevel: 3, detail: (u, v) => (Math.abs(u) < 9 && Math.abs(v - 57) < 4 ? { ramp: 'neon', nx: 0, ny: 0, bias: Math.abs(v - 57 - Math.sin(u * 1.1) * 2) < 1 ? 2 : -2.2 } : null) }));
      return s;
    }
    // Der Ärmel liegt über dem Handgelenk
    const from = st.cuff ? 94 : 86;
    if (st.cuff) s.push(plate(0, 87, 101, 33, 36, st.cuff, { bow: 3, bias: 0.4 }), ell(11, 89, 2.1, 2.1, st.trim, { bias: 1 }));
    // Falten: dunkle Kerbe mit heller Kante darunter
    const fold = (u, v) => {
      for (const [x0, y0, x1, y1] of [[-17, 103, -3, 110], [20, 112, 5, 118], [-22, 124, -6, 128]]) {
        const t = (u - x0) / (x1 - x0);
        const off = v - y0 - (y1 - y0) * t;
        if (t > 0 && t < 1 && Math.abs(off) < 1 - t * 0.5) return -1;
        if (t > 0 && t < 0.8 && off > 0 && off < 2.4) return 0.7;
      }
      return 0;
    };
    const sleeve = textured(plate(0, from, 106 + arm, 38, 50, st.sleeve, { open: true, bow: 3 }), fold);
    s.push(!st.stripes ? sleeve : { ramp: st.sleeve, at(u, v, px) { const h = sleeve.at(u, v, px); if (h && Math.floor((v + 3 - (u / 19) ** 2 * 3) / 7) % 2 === 0) h.ramp = st.stripes; return h; } });
    if (st.watch) for (const v of [97, 103, 109]) s.push(ell(14, v, 1.7, 1.7, 'tux', { bias: 1.4 }));
    return s;
  }

  // st beschreibt die Hand (Farbreihen, Rüstung, Ärmel) und kommt aus dem Stil.
  // Liefert { img, ox, oy }; der Griffpunkt liegt im Bild bei (ox, oy).
  function makeHand(st, poseId, { angle, scale = 1, arm = 60 }) {
    const reach = (130 + arm) * scale;
    const pad = 46 * scale;
    // Bild so groß wählen, dass Arm und Finger in Drehrichtung hineinpassen.
    const ex = -Math.sin(angle) * reach;
    const ey = Math.cos(angle) * reach;
    const x0 = Math.min(0, ex) - pad;
    const x1 = Math.max(0, ex) + pad;
    const y0 = Math.min(0, ey) - pad;
    const y1 = Math.max(0, ey) + pad;
    const pix = new Pix(x1 - x0, y1 - y0);
    const ox = Math.round(-x0);
    const oy = Math.round(-y0);
    // Griffpunkt: Spitze von Daumen und Zeigefinger der Greifpose.
    const gx = -19;
    const gy = 10;
    const cos = Math.cos(angle) * scale;
    const sin = Math.sin(angle) * scale;
    raster(pix, handShapes(st, poseId, arm), {
      ox: ox - (gx * cos - gy * sin), oy: oy - (gx * sin + gy * cos), angle, scale, halfWidth: 40, grain: 0.12,
    });
    return { img: pix.canvas(), ox, oy };
  }

  Object.assign(BJ, { makeHand, HAND_POSES: Object.keys(POSES) });
}
