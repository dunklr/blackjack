// Hände als Gelenkmodell. Ursprung (0,0) ist der Griffpunkt zwischen Daumen und Zeigefinger,
// der Unterarm läuft nach unten (+y) aus dem Bild.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, raster, ell, cap, plate, blob, finger, textured, mail } = BJ;

  // Pro Pose: Zeige-, Mittel-, Ring- und kleiner Finger als [Länge, Winkel, Biegung zur Spitze] in Grad,
  // Daumen als Gelenke von der Wurzel zur Spitze.
  const POSES = {
    rest: { f: [[31, -15, 13], [35, -5, 6], [32, 5, -4], [25, 17, -13]], t: [[-15, 51], [-24, 40], [-27, 25]] },
    flat: { f: [[33, -7, 8], [36, -1, 2], [33, 4, -3], [26, 10, -9]], t: [[-15, 51], [-22, 40], [-22, 26]] },
    drum: { f: [[25, -13, 15], [34, -5, 6], [32, 5, -4], [25, 17, -13]], t: [[-15, 51], [-24, 40], [-27, 25]] },
    pinch: { f: [[32, -17, 11], [27, -11, 13], [21, -2, 6], [16, 7, 0]], t: [[-16, 51], [-28, 38], [-24, 18]] },
    fist: { f: [[13, -4, 2], [14, 0, 0], [13, 3, 0], [11, 8, 0]], t: [[-14, 52], [-20, 42], [-9, 33]] },
    // Zwei gespreizte Finger: das Zeichen fürs Teilen
    split: { f: [[33, -22, 6], [36, 8, -3], [14, 5, 0], [11, 9, 0]], t: [[-14, 52], [-20, 42], [-8, 34]] },
  };
  const BASE_X = [-13, -4.4, 4.4, 12.4];
  const BASE_Y = [39, 36.5, 38, 42];
  const SIZE = [1, 1.03, 0.99, 0.87];
  const WRIST = 72;

  // Punkte eines Fingers, der sich gleichmäßig von a um bend Grad weiterdreht.
  function curve(i, [len, deg, bend]) {
    let x = BASE_X[i];
    let y = BASE_Y[i];
    // Die Wurzel liegt etwas im Handrücken, damit der Übergang weich wird.
    const pts = [[x * 0.95, y + 5], [x, y]];
    for (let k = 0; k < 6; k++) {
      const a = ((deg + (bend * k) / 5) * Math.PI) / 180;
      x += (Math.sin(a) * len) / 6;
      y -= (Math.cos(a) * len) / 6;
      pts.push([x, y]);
    }
    return pts;
  }

  // Handrücken mit Daumenballen und Handgelenk als eine weiche Form
  function back(st, detail) {
    const limbs = BASE_X.map((x, i) => [x * 0.98, BASE_Y[i] + 6, x * 0.55, 66, 5.6 * SIZE[i], 7]);
    limbs.push([0, 66, 0, st.armor ? 74 : 96, 11.5, 12.5], [-5, 64, -14, 52, 8, 6]);
    const bumps = BASE_X.map((x, i) => [x, BASE_Y[i] + 3, 4.6, 1.8]);
    return blob(limbs, bumps, st.main, { detail });
  }

  function skinHand(st, pose, s) {
    const nails = !st.glove;
    const palm = back(st, (u, v) => {
      if (nails) {
        // Sehnen: zarte Streifen vom Handgelenk zu den Knöcheln
        const t = (62 - v) / 16;
        if (t > 0 && t < 1) for (const x of BASE_X.slice(0, 3)) if (Math.abs(u - x * (0.62 + t * 0.3) - 2.6) < 0.7) return { bias: -0.45 };
        return null;
      }
      // Handschuh: drei Ziernähte
      if (v > 47 && v < 60) for (const x of [-6, 1, 8]) if (Math.abs(u - x * (1 - (v - 47) * 0.02)) < 0.6) return { bias: -1.3 };
      return null;
    });
    s.push(palm);
    const digit = (pts, r, long, side = 0) => finger(pts, (t) => r * (1.03 - t * 0.2 + (t > 0.36 && t < 0.52 ? 0.03 : 0)), st.main, {
      root: palm,
      detail(d, q, total) {
        const t = d / total;
        const end = total - d;
        if (!long) return { bias: t > 0.55 ? -0.6 : 0.2 };
        const w = q - side;
        if (nails && end < 4.6 && end > -r * 0.55 && Math.abs(w) < 0.56) {
          if (end > 3.6 || Math.abs(w) > 0.42) return { nx: 0, ny: 0, bias: -1.2 };
          return { nx: 0, ny: 0, bias: w < 0 ? 2 : 1 };
        }
        // Gelenkfalten
        for (const [at, wide] of [[0.44, 0.55], [0.72, 0.45]]) {
          const off = d - total * at + q * q * 1.6;
          if (Math.abs(off) < 0.6 && Math.abs(q) < wide) return { bias: -1.1 };
          if (Math.abs(off) < 2.4 && Math.abs(q) < wide) return { bias: 0.35 };
        }
        return null;
      },
    });
    s.push(digit([[-8, 60], ...pose.t], st.r + 1, pose.t[2][1] < 30, -0.25));
    for (let i = 3; i >= 0; i--) s.push(digit(curve(i, pose.f[i]), st.r * SIZE[i] + 0.2, pose.f[i][0] > 18));
  }

  function gauntlet(st, pose, s) {
    const { main, trim } = st;
    // Geriffelter Handrücken aus einem Stück, die Grate laufen zu den Knöcheln.
    const palm = back(st, (u, v) => {
      const low = v - 61 + u * u * 0.012;
      if (Math.abs(low) < 0.6) return { edge: true };
      if (low > 0 && low < 1.6) return { bias: 1.2 };
      const t = Math.max(0, Math.min(1, (66 - v) / 22));
      for (let i = 0; i < 3; i++) {
        const x = (BASE_X[i] + BASE_X[i + 1]) / 2;
        const off = u - x * (0.5 + t * 0.5);
        if (v < 60 && Math.abs(off) < 0.6) return { bias: -1.3 };
        if (v < 60 && off > 0 && off < 1.7) return { bias: 0.9 };
      }
      return null;
    });
    s.push(palm);
    // Finger aus überlappenden Schienen
    const digit = (pts, r, lame) => finger(pts, (t) => r * (1.05 - t * 0.24), main, {
      root: palm,
      blend: 4,
      detail(d, q, total) {
        const n = Math.max(2, Math.round(total / lame));
        const at = ((d + q * q * 1.5) / total) * n;
        const f = (at - Math.floor(at)) * (total / n);
        const last = at >= n - 1;
        if (!last && f > total / n - 1.05 && d > 2) return { edge: true };
        if (f < 1.3 && d > 2) return { bias: 0.9 };
        return { bias: Math.abs(q) < 0.22 ? 0.5 : 0 };
      },
    });
    s.push(digit([[-8, 60], ...pose.t], st.r + 1.1, 7.5));
    for (let i = 3; i >= 0; i--) s.push(digit(curve(i, pose.f[i]), st.r * SIZE[i] + 0.1, 6.4));
    // Knöchelkappen mit Messingrand
    BASE_X.forEach((x, i) => s.push(ell(x, BASE_Y[i] + 2, 4.4, 4.2, trim), ell(x, BASE_Y[i] + 1.4, 3, 2.9, main, { soft: true, bias: 0.7 })));
    // Ausgestellte Stulpe
    const flute = (u, v) => {
      const a = (u / (13 + (v - WRIST) * 0.42)) * 3;
      const f = a - Math.floor(a);
      return f < 0.12 ? -1.2 : f < 0.3 ? 0.8 : 0;
    };
    s.push(textured(plate(0, 71, 101, 25, 48, main, { bow: 4 }), flute));
    s.push(plate(0, 96, 102, 45, 49, trim, { bow: 4 }));
    s.push(plate(0, 69, 74, 26, 28, trim, { bow: 3 }));
  }

  function boneHand(st, pose, s) {
    const { main } = st;
    s.push(ell(0, 66, 10, 7, main));
    BASE_X.forEach((x, i) => s.push(cap(x * 0.45, 64, x * 0.9, BASE_Y[i], 2.4, 2.8, main)));
    s.push(cap(-3, 74, -3, 92, 2.6, 2.6, main), cap(4, 74, 4, 92, 2.6, 2.6, main));
    const chain = (pts, stops) => {
      for (let k = stops.length - 1; k > 0; k--) {
        s.push(cap(...pts[stops[k - 1]], ...pts[stops[k]], st.r + 0.2 - k * 0.2, st.r - k * 0.2, main));
      }
    };
    chain([[-6, 60], ...pose.t], [0, 1, 2, 3]);
    for (let i = 3; i >= 0; i--) chain(curve(i, pose.f[i]).slice(1), [0, 3, 5, 6]);
  }

  function handShapes(st, poseId, arm) {
    const pose = POSES[poseId];
    const s = [];
    if (st.armor) {
      s.push(textured(plate(0, 104, 104 + arm, 34, 42, st.main, { open: true }), mail));
      s.push(plate(0, 96, 132, 31, 40, st.main, { bow: 5 }));
      s.push(plate(0, 127, 132, 40, 42, st.trim, { bow: 5 }));
      gauntlet(st, pose, s);
      return s;
    }
    if (st.bone) boneHand(st, pose, s);
    else skinHand(st, pose, s);
    if (st.watch) {
      s.push(plate(0, WRIST, WRIST + 7, 25.5, 26, 'tux', { bias: 0.6, bow: 1 }));
      s.push(ell(0, WRIST + 3, 7.6, 7.2, 'silver', { bias: 0.4 }), ell(0, WRIST + 3, 5.4, 5, 'night'));
      s.push(cap(0, WRIST + 3, 0, WRIST - 0.4, 0.7, 0.6, 'shirt', { soft: true }), cap(0, WRIST + 3, 2.8, WRIST + 4, 0.7, 0.6, 'shirt', { soft: true }));
    }
    // Der Ärmel liegt über dem Handgelenk
    const from = st.cuff ? 90 : 80;
    if (st.cuff) s.push(plate(0, 83, 97, 33, 36, st.cuff, { bow: 3, bias: 0.4 }), ell(11, 85, 2.1, 2.1, st.trim, { bias: 1 }));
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
    s.push(textured(plate(0, from, 104 + arm, 39, 54, st.sleeve, { open: true, bow: 3 }), fold));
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
