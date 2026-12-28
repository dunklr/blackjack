// Hände als Gelenkmodell. Ursprung (0,0) ist der Griffpunkt zwischen Daumen und Zeigefinger,
// der Unterarm läuft nach unten (+y) aus dem Bild.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, raster, ell, cap, plate, textured, mail } = BJ;

  // Pro Pose: [Zeigefinger, Mittelfinger, Ringfinger, kleiner Finger] als [Länge, Winkel in Grad], Daumen als Gelenke.
  const POSES = {
    rest: { f: [[33, -11], [37, -2], [34, 6], [27, 16]], t: [[-15, 48], [-25, 35], [-29, 22]] },
    flat: { f: [[34, -4], [38, 0], [35, 3], [28, 8]], t: [[-15, 48], [-24, 38], [-25, 26]] },
    drum: { f: [[27, -10], [37, -2], [34, 6], [27, 16]], t: [[-15, 48], [-25, 35], [-29, 22]] },
    pinch: { f: [[31, -13], [34, -8], [22, -2], [16, 6]], t: [[-14, 46], [-23, 31], [-17, 15]] },
    fist: { f: [[14, -3], [15, 0], [14, 2], [12, 6]], t: [[-15, 50], [-20, 38], [-8, 31]] },
    // Zwei gespreizte Finger: das Zeichen fürs Teilen
    split: { f: [[34, -19], [38, 9], [14, 4], [12, 8]], t: [[-15, 50], [-20, 38], [-8, 31]] },
  };
  const BASE_X = [-13, -4.4, 4.4, 12.4];
  const BASE_Y = [35, 32.5, 34, 38];

  function handShapes(st, poseId, arm) {
    const pose = POSES[poseId];
    const s = [];
    const { main, trim } = st;

    if (st.armor) {
      s.push(textured(plate(0, 100, 100 + arm, 34, 40, main, { open: true }), mail));
      s.push(plate(0, 92, 128, 30, 40, main, { bow: 5 }));
      s.push(plate(0, 122, 127, 39, 41, trim, { bow: 5 }));
    } else {
      s.push(textured(plate(0, 78, 100 + arm, 34, 62, st.sleeve, { open: true, bow: 3 }),
        (u, v) => Math.sin(u * 0.55 + v * 0.05) * 0.9));
      if (st.cuff) {
        // Hemdmanschette mit Knopf unter dem Ärmel
        s.push(plate(0, 88, 95, 39, 42, st.sleeve, { bow: 3, bias: 0.8 }));
        s.push(plate(0, 78, 88, 33, 36, st.cuff, { bow: 3, bias: 0.4 }), ell(12, 82, 2.4, 2.4, st.trim, { bias: 1 }));
      } else s.push(plate(0, 76, 82, 35, 37, st.sleeve, { bow: 3, bias: 0.8 }));
    }

    // Handrücken
    if (st.bone) {
      s.push(ell(0, 66, 10, 7, main));
      BASE_X.forEach((x, i) => s.push(cap(x * 0.45, 64, x * 0.9, BASE_Y[i] + 4, 2.4, 2.8, main)));
      s.push(cap(-3, 74, -3, 92, 2.6, 2.6, main), cap(4, 74, 4, 92, 2.6, 2.6, main));
    } else if (st.armor) {
      s.push(cap(-10, 48, 9, 50, 9, 9, main));
      s.push(plate(0, 62, 76, 36, 27, main, { bow: 3 }));
      s.push(plate(0, 53, 66, 38, 34, main, { bow: 3 }));
      s.push(plate(0, 42, 57, 37, 38, main, { bow: 3 }));
      // Stulpe
      s.push(plate(0, 72, 98, 27, 46, main, { bow: 4 }));
      s.push(plate(0, 92, 98, 44, 47, trim, { bow: 4 }));
      s.push(plate(0, 71, 75, 28, 29, trim, { bow: 4 }));
      for (const [x, y] of [[-15, 88], [-8, 91], [0, 92], [8, 91], [15, 88]]) s.push(ell(x, y - 1, 1.6, 1.6, trim, { soft: true, bias: 1 }));
    } else {
      s.push(plate(0, 62, 82, 30, 26, main, { lip: false, open: true }));
      s.push(ell(0, 52, 19, 17, main, { bias: 0.4 }));
      if (st.watch) {
        s.push(plate(0, 66, 73, 31, 30, 'tux', { bias: 0.6 }), ell(0, 70, 8, 7.4, 'silver', { bias: 0.4 }), ell(0, 70, 5.6, 5, 'night'));
        s.push(cap(0, 70, 0, 66.5, 0.7, 0.6, 'shirt', { soft: true }), cap(0, 70, 2.8, 71, 0.7, 0.6, 'shirt', { soft: true }));
      }
    }

    // Daumen
    const [t0, t1, t2] = pose.t;
    const tr = st.bone ? 2.8 : st.r + 0.6;
    if (!st.bone) s.push(cap(-8, 58, t0[0], t0[1], tr + 1.5, tr + 0.8, main, { soft: !st.armor }));
    s.push(cap(t0[0], t0[1], t1[0], t1[1], tr + (st.bone ? 0 : 0.6), tr, main, { soft: !st.armor && !st.bone }));
    s.push(cap(t1[0], t1[1], t2[0], t2[1], tr, tr - 0.8, main, { bias: 0.3 }));

    // Finger, vom kleinen zum Zeigefinger
    for (let i = 3; i >= 0; i--) {
      const [len, deg] = pose.f[i];
      const a = (deg * Math.PI) / 180;
      const x0 = BASE_X[i];
      const y0 = BASE_Y[i];
      const p = (d) => [x0 + Math.sin(a) * d, y0 - Math.cos(a) * d];
      const r = i === 3 ? st.r - 0.5 : st.r;
      const j1 = p(len * 0.42);
      const j2 = p(len * 0.72);
      const tip = p(len);
      if (st.armor || st.bone) {
        s.push(cap(...j2, ...tip, r - 0.3, r - 1.1, main));
        s.push(cap(...j1, ...j2, r, r - 0.2, main));
        s.push(cap(x0, y0, ...j1, r + 0.2, r, main));
        if (st.armor) s.push(ell(x0, y0 + 3, 4.7, 4.2, trim), ell(...j1, 3, 2, main, { bias: 1 }));
      } else {
        s.push(cap(x0, y0 + 4, ...tip, r + 0.3, r - 0.7, main));
        s.push(ell(tip[0], tip[1] - 0.5, r - 2.2, 2.4, main, { soft: true, bias: 1.4 }));
        s.push(ell(x0, y0 + 5, r - 0.6, 4, main, { soft: true, bias: 0.5 }));
      }
    }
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
      ox: ox - (gx * cos - gy * sin), oy: oy - (gx * sin + gy * cos), angle, scale, halfWidth: 40,
    });
    return { img: pix.canvas(), ox, oy };
  }

  Object.assign(BJ, { makeHand, HAND_POSES: Object.keys(POSES) });
}
