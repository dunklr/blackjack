// Die vier Gegner als Brustbilder. Ursprung unten in der Mitte (Tischkante), nach oben negativ.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix, raster, ell, cap, plate, poly, textured, mail } = BJ;
  const W = 96;
  const H = 98;
  const X = 48;

  const folds = (f, amp) => (u, v) => Math.sin(u * f + Math.sin(v * 0.12) * 1.5) * amp;

  function wirt() {
    const s = [
      textured(ell(0, 6, 44, 46, 'linen'), folds(0.45, 0.6)),
      cap(-37, -14, -41, 8, 10, 11, 'linen'), cap(37, -14, 41, 8, 10, 11, 'linen'),
      poly([[-20, -36], [-13, -36], [-10, -22], [10, -22], [13, -36], [20, -36], [27, 4], [-27, 4]], 'leather', { span: 34, bias: 0.3 }),
      plate(0, -44, -32, 24, 28, 'skin', { open: true, lip: false, bias: -0.8 }),
      ell(-20, -56, 4, 6, 'skin'), ell(20, -56, 4, 6, 'skin'),
      ell(0, -58, 20, 23, 'skin'),
      ell(-18, -61, 4.5, 8, 'hair', { clip: (u) => u < -15 }), ell(18, -61, 4.5, 8, 'hair', { clip: (u) => u > 15 }),
      ell(0, -41, 13, 7, 'skin', { bias: -0.2, soft: true }),
      ell(-10, -52, 5, 4, 'red', { soft: true, bias: 1.6 }), ell(11, -52, 5, 4, 'red', { soft: true, bias: 1.6 }),
      cap(-3, -47, -15, -43, 4.4, 2, 'hair', { bias: 0.4 }), cap(3, -47, 15, -43, 4.4, 2, 'hair', { bias: 0.4 }),
      cap(-15, -43, -18, -47, 2, 1.3, 'hair', { bias: 0.4 }), cap(15, -43, 18, -47, 2, 1.3, 'hair', { bias: 0.4 }),
      ell(0, -53, 5, 5, 'red', { bias: 1.7 }),
      cap(-12, -67, -5, -66, 1.8, 1.4, 'hair', { soft: true }), cap(5, -66, 12, -67, 1.4, 1.8, 'hair', { soft: true }),
    ];
    return { s, eyes: [[-9, -61], [7, -61]], eye: '#1a1016', lid: '#d98f67', mouth: [0, -40, 5, '#471520'] };
  }

  function moench() {
    const s = [
      textured(ell(0, 8, 42, 46, 'habit'), folds(0.35, 0.9)),
      textured(ell(0, -30, 29, 14, 'habit', { bias: 0.6 }), folds(0.5, 0.6)),
      ell(0, -36, 18, 8, 'habit', { bias: -2 }),
      plate(0, -46, -32, 17, 19, 'pale', { open: true, lip: false, bias: -0.9 }),
      ell(-16, -57, 3.4, 5, 'pale'), ell(16, -57, 3.4, 5, 'pale'),
      ell(0, -59, 16.5, 21, 'pale'),
      textured(ell(0, -65, 18.5, 13, 'hair', { clip: (u, v) => v < -61 + Math.abs(u) * 0.16 && !(v < -70 && Math.abs(u) < 13) && !(v > -68 + ((u * u) % 7) * 0.3 && Math.abs(u) < 13) }), (u) => Math.sin(u * 2.2) * 0.9),
      ell(0, -73, 12, 5.5, 'pale', { bias: 0.8, soft: true }),
      cap(0, -60, 0.5, -52, 1.8, 2.8, 'pale', { bias: 0.5 }),
      cap(-10, -64, -4, -65, 1.1, 1, 'hair', { soft: true }), cap(4, -65, 10, -64, 1, 1.1, 'hair', { soft: true }),
      cap(-12, -24, 0, -8, 1.2, 1.2, 'brass', { soft: true }), cap(12, -24, 0, -8, 1.2, 1.2, 'brass', { soft: true }),
      cap(0, -9, 0, 3, 1.9, 1.9, 'brass'), cap(-4, -5, 4, -5, 1.9, 1.9, 'brass'),
    ];
    return { s, eyes: [[-8, -60], [6, -60]], eye: '#2a1a24', lid: '#cf9d7e', mouth: [0, -47, 6, '#5e2a33'] };
  }

  function ritter() {
    const slit = (u, v) => Math.abs(v + 58) < 2 && Math.abs(u) < 14 && Math.abs(u) > 1.6;
    const helm = plate(0, -78, -36, 33, 37, 'black', { bow: 5, bias: 0.4 });
    const s = [
      // Helmbusch
      ...[0, 1, 2, 3, 4, 5].map((i) => cap(2 + i * 1.5, -80, 14 + i * 4, -90 + i * i * 1.4, 4, 5 - i * 0.3, 'red', { bias: 0.8 - i * 0.15 })),
      textured(ell(0, 10, 38, 48, 'black'), mail),
      ell(-32, -14, 15, 17, 'black', { bias: 0.4 }), ell(32, -14, 15, 17, 'black', { bias: 0.4 }),
      ell(-34, -8, 14, 12, 'black', { bias: 0.2 }), ell(34, -8, 14, 12, 'black', { bias: 0.2 }),
      poly([[-20, -30], [20, -30], [25, 6], [-25, 6]], 'red', { span: 36, bias: 0.2 }),
      // Wappen: schwarzer Turm
      poly([[-8, -21], [-4, -21], [-4, -18], [-2, -18], [-2, -21], [2, -21], [2, -18], [4, -18], [4, -21], [8, -21], [6, -14], [6, 2], [-6, 2], [-6, -14]], 'black', { bias: -0.5 }),
      textured(plate(0, -40, -28, 40, 48, 'black', { bow: 3 }), mail),
      {
        ramp: 'black',
        at(u, v, px) {
          const h = helm.at(u, v, px);
          if (!h) return null;
          if (slit(u, v)) return { ...h, edge: true };
          if (Math.abs(v + 58) < 4 && !h.edge) return { ...h, ramp: 'brass', edge: Math.abs(v + 58) > 3.2 };
          if (Math.abs(u) < 1.8 && v > -76 && !h.edge) return { ...h, ramp: 'brass', bias: 0.4 };
          if (v > -52 && v < -41 && Math.abs(u) > 4 && Math.abs(u) < 13 && Math.floor(u) % 3 === 0 && Math.floor(v) % 3 === 0) return { ...h, edge: true };
          return h;
        },
      },
    ];
    return { s, glow: [[-8, -59], [7, -59]], glowColors: ['#ff5a3c', '#ffd08a'] };
  }

  function tod() {
    const s = [
      textured(ell(0, 12, 44, 52, 'shroud'), folds(0.3, 1)),
      textured(ell(0, -30, 32, 18, 'shroud', { bias: 0.5 }), folds(0.4, 0.8)),
      textured(poly([[0, -97], [12, -91], [22, -76], [26, -54], [21, -34], [0, -26], [-21, -34], [-26, -54], [-22, -76], [-10, -92]], 'shroud', { span: 27, bias: 0.7 }), folds(0.28, 0.6)),
      ell(0, -57, 19, 25, 'shroud', { bias: -4 }),
      ell(0, -39, 9.5, 7.5, 'bone', { bias: -0.4 }),
      ell(0, -61, 16, 16, 'bone'),
      ell(-10, -52, 5, 4, 'bone', { soft: true, bias: 0.4 }), ell(10, -52, 5, 4, 'bone', { soft: true, bias: 0.1 }),
      plate(0, -52, -44, 17, 15, 'bone', { lip: false, open: true }),
      ell(-7, -59, 5, 5.3, 'shroud', { bias: -4 }), ell(7, -59, 5, 5.3, 'shroud', { bias: -4 }),
      poly([[0, -55], [2.8, -49], [-2.8, -49]], 'shroud', { bias: -4 }),
      { ramp: 'bone', at: (u, v) => (v > -47 && v < -40 && Math.abs(u) < 7.5 && (Math.floor(v) === -44 || ((Math.floor(u) % 3) + 3) % 3 === 0) ? { nx: 0, ny: 0, edge: true } : null) },
    ];
    return { s, glow: [[-8, -60], [6, -60]], glowColors: ['#4fb8a0', '#d4ffe6'] };
  }

  // Liefert Bilder für offen, geblinzelt und sprechend. (ox, oy) ist die Mitte der Tischkante.
  function makeRival(id) {
    const spec = { wirt, moench, ritter, tod }[id]();
    const make = (blink, talk) => {
      const pix = new Pix(W, H);
      raster(pix, spec.s, { ox: X, oy: H });
      for (const [ex, ey] of spec.eyes || []) {
        const x = X + ex;
        const y = H + ey;
        if (blink) { pix.rect(x - 1, y, 4, 2, spec.lid); pix.rect(x - 1, y + 1, 4, 1, spec.eye); }
        else {
          pix.rect(x - 1, y - 1, 4, 3, '#f6ecd6');
          pix.rect(x, y - 1, 2, 3, spec.eye);
          pix.rect(x - 1, y - 2, 4, 1, spec.eye);
          pix.set(x, y - 1, '#ffffff');
        }
      }
      for (const [ex, ey] of spec.glow || []) {
        if (blink) { pix.rect(X + ex, H + ey + 1, 2, 1, spec.glowColors[0]); continue; }
        pix.rect(X + ex - 1, H + ey, 4, 2, spec.glowColors[0]);
        pix.rect(X + ex, H + ey, 2, 2, spec.glowColors[1]);
      }
      if (spec.mouth) {
        const [mx, my, mw, col] = spec.mouth;
        pix.rect(X + mx - Math.floor(mw / 2), H + my, mw, talk ? 3 : 1, col);
      }
      return pix.canvas();
    };
    return { open: make(false, false), blink: make(true, false), talk: make(false, true), ox: X, oy: H };
  }

  BJ.makeRival = makeRival;
}
