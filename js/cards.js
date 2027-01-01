// Karten: Ziffern, Figuren und große Symbole sind gemeinsam, den Aufbau der Karte macht jeder Stil selbst.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix } = BJ;
  const CW = 31;
  const CH = 43;

  const GLYPHS = {
    A: ['.###.', '##.##', '##.##', '#####', '##.##', '##.##', '##.##'],
    2: ['####.', '...##', '...##', '.###.', '##...', '##...', '#####'],
    3: ['####.', '...##', '...##', '.###.', '...##', '...##', '####.'],
    4: ['##.##', '##.##', '##.##', '#####', '...##', '...##', '...##'],
    5: ['#####', '##...', '##...', '####.', '...##', '...##', '####.'],
    6: ['.###.', '##...', '##...', '####.', '##.##', '##.##', '.###.'],
    7: ['#####', '...##', '...##', '..##.', '..##.', '.##..', '.##..'],
    8: ['.###.', '##.##', '##.##', '.###.', '##.##', '##.##', '.###.'],
    9: ['.###.', '##.##', '##.##', '.####', '...##', '...##', '.###.'],
    10: ['##..###.', '##.##.##', '##.##.##', '##.##.##', '##.##.##', '##.##.##', '##..###.'],
    B: ['####.', '##.##', '##.##', '####.', '##.##', '##.##', '####.'],
    D: ['####.', '##.##', '##.##', '##.##', '##.##', '##.##', '####.'],
    K: ['##.##', '##.##', '####.', '###..', '####.', '##.##', '##.##'],
    J: ['..###', '...##', '...##', '...##', '...##', '##.##', '.###.'],
    Q: ['.###.', '##.##', '##.##', '##.##', '##.##', '.###.', '...##'],
  };

  const glyph = (rank) => GLYPHS[(BJ.english() && { B: 'J', D: 'Q' }[rank]) || rank];

  // Figuren von vorn: Hier steht die linke Hälfte mit der Mittelspalte, die rechte wird gespiegelt.
  const mirror = (rows) => rows.map((row) => row + [...row.slice(0, -1)].reverse().join(''));
  const FIGURES = {
    B: mirror([
      '...........', '......kkkkk', '.....kRRRRR', '....kRRRhRR', '....kRRRRRR', '....kyyyyyy', '....kkkkkkk',
      '....kHHHsss', '....kHHssss', '....kHskkss', '....kHsskss', '....kHssssS', '....kHsssSS', '.....kssSrr',
      '.....kkssss', '......kkSSS', '....kkwwkSS', '..kkRRkwwwk', '.kRRRRRkkwk', 'kRRRRRRyykk', 'kRRyRRRRRyy',
      'kRRRyRRRRRy', 'kRRRRyRRRRh', 'kRRRRRyRRRy', 'kRRRRRRyRRh', 'kRRRRRRRyRy',
    ]),
    D: mirror([
      '..........k', '.......k.ky', '......kykyh', '......kyyyr', '......kyyyy', '.....kkkkkk', '....kHHHHHH',
      '...kHHHssss', '...kHHsssss', '...kHHskkss', '...kHHsskss', '...kHHssssS', '...kHHpsssS', '...kHHssSrr',
      '...kHHksssS', '..kHHHkksss', '..kHHkkkSSS', '..kHHkyykSS', '.kHHkRRyyyS', '.kHkRRRRRyh', 'kHHkRRRRRRy',
      'kHkRRRhRRRy', 'kkRRRhhRRRh', 'kRRRRRhRRRy', 'kRRRRRRRRRh', 'kRRRRRRRRRy',
    ]),
    K: mirror([
      '......k...k', '.....kyk.ky', '.....kyykyh', '.....kyyyyr', '.....kyryyh', '.....kyyyyy', '.....kkkkkk',
      '....kwsssss', '....kwskkss', '....kwsskss', '....kwssssS', '....kwwsssS', '....kwwwwww', '....kwwwwdd',
      '.....kwwwww', '...kkkwwWww', '..keeekwwWw', '.keeekekwww', 'kRReeeeekww', 'kRRRkeeeekw', 'kRRRRkeeeky',
      'kRRRRRkekyh', 'kRRhRRRkkry', 'kRhRRRRRkyh', 'kRRRRRRRkRy', 'kRRRRRRRkRR',
    ]),
  };
  const FEATHER = ['...www', '..wwW.', '.wwW..', '.wW...', 'wW....', 'k.....'];
  // R ist das Gewand, den Rest kann der Stil übernehmen
  const PEOPLE = {
    k: '#2a1a22', y: '#e0a63a', h: '#fff0b0', r: '#c8323a', s: '#f3c39a', S: '#cf8d68', p: '#e88f7a', w: '#fbf3df', W: '#cbbda6',
    d: '#8a2430', e: '#fff8e6', H: '#8a4b26',
  };
  function figure(p, rank, x, y, pal, rows = 26) {
    const colors = { ...PEOPLE, ...pal };
    p.bitmap(x, y, FIGURES[rank].slice(0, rows), colors);
    if (rank === 'B') p.bitmap(x + 14, y - 1, FEATHER, colors);
  }

  // Große Symbole als Formeln im Feld von -1 bis 1
  const circle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) <= r;
  const heart = (x, y) => circle(x, y, -0.48, -0.38, 0.54) || circle(x, y, 0.48, -0.38, 0.54) || (y > -0.38 && Math.abs(x) <= (1 - y) * 0.74);
  const foot = (x, y) => y > 0.2 && Math.abs(x) <= (y > 0.8 ? 0.42 : 0.1);
  const SHAPES = {
    herz: heart,
    karo: (x, y) => Math.abs(x) / 0.82 + Math.abs(y) <= 1.03,
    pik: (x, y) => heart(x, -y * 1.12 - 0.12) || foot(x, y),
    kreuz: (x, y) => circle(x, y, 0, -0.52, 0.46) || circle(x, y, -0.54, 0.16, 0.46) || circle(x, y, 0.54, 0.16, 0.46) || (Math.abs(x) < 0.3 && Math.abs(y) < 0.35) || foot(x, y),
    laub: (x, y) => heart(x * 1.02, -y * 1.2 - 0.2) || (y > 0.4 && Math.abs(x - (y - 0.4) * 0.3) <= 0.09),
    eichel: (x, y) => (y < -0.02 && y > -0.72 && Math.hypot(x / 0.92, (y + 0.02) / 0.7) <= 1) || (y >= -0.02 && Math.hypot(x / 0.7, y) <= 1) || (y <= -0.6 && Math.abs(x - 0.1) <= 0.12),
    schellen: (x, y) => Math.hypot(x, (y - 0.06) / 0.96) <= 1.02 || (y < -0.8 && Math.abs(x) <= 0.18),
  };
  // ramp: Kontur, Schatten, Fläche, Licht. detail(i, j, tone) darf einzelne Pixel umfärben.
  function symbol(p, shape, x, y, w, h, ramp, detail) {
    const inside = (i, j) => i >= 0 && j >= 0 && i < w && j < h && SHAPES[shape]((i * 2) / (w - 1) - 1, (j * 2) / (h - 1) - 1);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        if (!inside(i, j)) continue;
        let tone = 2;
        if (!inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1)) tone = 0;
        else if (!inside(i - 2, j) || !inside(i, j - 2) || !inside(i - 1, j - 1)) tone = 3;
        else if (!inside(i + 2, j) || !inside(i, j + 2) || !inside(i + 1, j + 1) || !inside(i + 2, j + 1)) tone = 1;
        p.set(x + i, y + j, (detail && detail(i, j, tone)) || ramp[tone]);
      }
    }
  }

  // Leere Karte mit Rand, oben und links heller, unten und rechts dunkler
  function blankCard(ink, paper, light, shade) {
    const p = new Pix(CW, CH);
    p.rect(1, 0, CW - 2, CH, ink);
    p.rect(0, 1, CW, CH - 2, ink);
    p.rect(1, 1, CW - 2, CH - 2, paper);
    p.rect(1, 1, CW - 2, 1, light);
    p.rect(1, 1, 1, CH - 2, light);
    p.rect(1, CH - 2, CW - 2, 1, shade);
    p.rect(CW - 2, 1, 1, CH - 2, shade);
    return p;
  }

  function makeCards(face, back) {
    const faces = {};
    for (const suit of BJ.SUITS) for (const rank of BJ.RANKS) faces[suit + rank] = face(suit, String(rank)).canvas();
    return { faces, back: back().canvas() };
  }

  // Münze oder Jeton, der Stil gibt die Farben dazu
  const COIN = ['...kkkkk...', '.kkhhhyykk.', 'khhyYYYyyyk', 'khyyyyyyyYk', 'kYkkyyyYkkk', 'kbYYkkkYYbk', '.kkbbbbbkk.'];

  Object.assign(BJ, { blankCard, makeCards, symbol, figure, isFigure: (rank) => rank in FIGURES, glyph, COIN, CARD_W: CW, CARD_H: CH });
}
