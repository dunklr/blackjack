// Karten: Ziffern, Figuren und Aufbau sind gemeinsam, Farben und Papier kommen aus dem Stil.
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
  };

  const PAL = {
    k: '#2a1a22', r: '#c23a3a', h: '#f7e0a0', d: '#84202c', g: '#4f8a3c', G: '#2f5e30', n: '#5c3a22', b: '#8a5a30',
    y: '#d99a34', Y: '#a4652a', w: '#fff6dc', s: '#f0b88a', S: '#c98560', m: '#8f9cb5', M: '#d5deE4'.toLowerCase(), u: '#35558c',
  };
  const FIGURES = {
    B: [
      '......rr........', '.....rrrr.......', '...kkkkkkk......', '..kMMmmmmmk.....', '.kMMmmmmmmmk....', '.kMmmmmmmmmk....',
      '.kkkkkkkkkkk....', '.kskkssskksk....', '.kssssssssSk....', '..ksssSssSk.....', '..kssdddsSk.....', '...kssssSk......',
      '..kkkSSSkkk.....', '.kuukkkkkuuk....', 'kuuuuyyyuuuuk...', 'kuuuuyhyuuuuk...', 'kuukuyyyukuuk...', 'kuukuuuuukuuk...'],
    D: [
      '...y..y..y......', '...yy.y.yy......', '...yyyryyy......', '..kyyyyyyyk.....', '.kwwkkkkkwwk....', '.kwksssssskwk...',
      'kwkskksskkskwk..', 'kwksskssksskwk..', 'kwkssssSssskwk..', 'kwkssssSsSskwk..', 'kwwkssrrsSkwwk..', 'kwwwkssSSkwwwk..',
      '.kwwwkkkkwwwk...', '..kwdrhhrdwk....', '.krrddhhddrrk...', 'krrrdrhhrdrrrk..', 'krrkdrrrrdkrrk..', 'krrkrrrrrrkrrk..'],
    K: [
      '..y...y...y.....', '..yy.yyy.yy.....', '..yyyyryyyy.....', '..kyyyyyyyk.....', '..kkkkkkkkk.....', '.kssssssssSk....',
      '.kskkssskkSk....', '.ksskssskSSk....', '.kssssSsssSk....', '.kwwwwSwwwwk....', '.kwwwdddwwwk....', '..kwwwwwwwk.....',
      '.kkwwwwwwwkk....', 'krrkwwwwwkrrk...', 'krrrkwwwkrrrk...', 'krrrhkwkhrrrk...', 'krrkrhkhrkrrk...', 'krrkrrhrrkrrk...'],
  };

  function blankCard(ink) {
    const p = new Pix(CW, CH);
    p.rect(1, 0, CW - 2, CH, ink);
    p.rect(0, 1, CW, CH - 2, ink);
    return p;
  }

  function face({ rank, suit }, look) {
    const p = blankCard(look.ink);
    look.paper(p);
    const color = suit === 'herz' || suit === 'schellen' ? look.red : look.ink;
    p.bitmap(3, 3, GLYPHS[rank], { '#': color });
    p.bitmap(3, 12, look.small[suit], look.smallPal);
    if (FIGURES[rank]) {
      p.bitmap(12, 21, FIGURES[rank], PAL);
      p.rect(1, CH - 4, CW - 2, 1, color);
    } else p.bitmap(13, 20, look.large[suit], look.largePal || PAL);
    return p.canvas();
  }

  function makeCards(look) {
    const faces = {};
    for (const suit of BJ.SUITS) for (const rank of BJ.RANKS) faces[suit + rank] = face({ suit, rank }, look);
    return { faces, back: look.back() };
  }

  // Münze oder Jeton, der Stil gibt die Farben dazu
  const COIN = ['...kkkkk...', '.kkhhhyykk.', 'khhyYYYyyyk', 'khyyyyyyyYk', 'kYkkyyyYkkk', 'kbYYkkkYYbk', '.kkbbbbbkk.'];

  Object.assign(BJ, { blankCard, makeCards, COIN, CARD_W: CW, CARD_H: CH });
}
