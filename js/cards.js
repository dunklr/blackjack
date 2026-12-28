// Karten mit altdeutschen Farben: Eichel, Laub, Herz, Schellen. B, D und K tragen kleine Figuren.
globalThis.BJ = globalThis.BJ || {};
{
  const { Pix } = BJ;
  const CW = 31;
  const CH = 43;
  const INK = '#2a1a22';
  const RED = '#a5242f';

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

  const SMALL = {
    herz: ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..'],
    laub: ['..g..', '.ggg.', 'ggggg', '.ggg.', '..g..'],
    eichel: ['.b.b.', 'bbbbb', '.yyy.', '.yyy.', '..y..'],
    schellen: ['..y..', '.yyy.', 'yyyyy', 'ybkby', '.yyy.'],
  };
  const LARGE = {
    herz: [
      '..kkk...kkk..', '.krrrk.krrrk.', 'krhrrrkrrrrrk', 'krhrrrrrrrrdk', 'krrrrrrrrrrdk', 'krrrrrrrrrrdk',
      '.krrrrrrrrdk.', '..krrrrrrdk..', '...krrrrdk...', '....krrdk....', '.....kdk.....', '......k......'],
    laub: [
      '......k......', '.....khk.....', '....khggk....', '...khggngk...', '..khgggngGk..', '.khggggngggGk',
      '.kgggggngggGk', '.kggnggngngGk', '..kggnnnnGGk.', '...kkggnGkk..', '.....kknk....', '.......kk....'],
    eichel: [
      '......kk.....', '......knk....', '...kkknkkk...', '..knbnbnbnk..', '.kbnbnbnbnbk.', '.knbnbnbnbnk.',
      '.kkkkkkkkkkk.', '..kyhyyyyYk..', '..kyhyyyyYk..', '...kyyyyYk...', '....kyyYk....', '.....kkk.....'],
    schellen: [
      '.....kkk.....', '.....kyk.....', '...kkyyykk...', '..kyhyyyyYk..', '.kyhyyyyyyYk.', '.krrrrrrrrrk.',
      '.krrrrrrrrrk.', '.kyyyykyyyYk.', '.kyyyykyyyYk.', '..kyykkkyYk..', '...kkyyYkk...', '.....kkk.....'],
  };
  const PAL = {
    k: INK, r: '#c23a3a', h: '#f7e0a0', d: '#84202c', g: '#4f8a3c', G: '#2f5e30', n: '#5c3a22', b: '#8a5a30',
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

  function blank() {
    const p = new Pix(CW, CH);
    p.rect(1, 0, CW - 2, CH, INK);
    p.rect(0, 1, CW, CH - 2, INK);
    return p;
  }

  function face({ rank, suit }) {
    const p = blank();
    p.rect(1, 1, CW - 2, CH - 2, '#f3e4bb');
    p.rect(1, 1, CW - 2, 1, '#fff8df');
    p.rect(1, 1, 1, CH - 2, '#fff8df');
    p.rect(1, CH - 2, CW - 2, 1, '#cfae7c');
    p.rect(CW - 2, 1, 1, CH - 2, '#cfae7c');
    // Stockflecken im Pergament
    for (const [x, y] of [[24, 5], [25, 6], [5, 36], [27, 33], [18, 39], [6, 24]]) p.set(x, y, '#e2cc98');
    const red = suit === 'herz' || suit === 'schellen';
    p.bitmap(3, 3, GLYPHS[rank], { '#': red ? RED : INK });
    p.bitmap(3, 12, SMALL[suit], { r: '#c23a3a', g: '#3d7434', b: '#6d4426', y: '#c9862c', k: INK });
    if (FIGURES[rank]) {
      p.bitmap(12, 21, FIGURES[rank], PAL);
      p.rect(1, CH - 4, CW - 2, 1, red ? RED : INK);
    } else p.bitmap(13, 20, LARGE[suit], PAL);
    return p.canvas();
  }

  function back() {
    const p = blank();
    p.rect(1, 1, CW - 2, CH - 2, '#d8a24a');
    p.rect(2, 2, CW - 4, CH - 4, '#4a1020');
    for (let y = 3; y < CH - 3; y++) {
      for (let x = 3; x < CW - 3; x++) {
        const a = (x + y) % 6;
        const b = (x - y + 60) % 6;
        p.set(x, y, a === 0 || b === 0 ? '#7d1c30' : a === 3 && b === 3 ? '#e0ae58' : '#5e1526');
      }
    }
    // Schild in der Mitte
    const shield = ['ooooooooooo', 'oyyyyoyyyyo', 'oyyyyoyyyyo', 'oyyyyoyyyyo', 'ooooooooooo', 'oyyyyoyyyyo', 'oyyyyoyyyyo', '.oyyyoyyyo.', '..oyyoyyo..', '...oyoyo...', '....ooo....'];
    p.bitmap(10, 16, shield, { o: '#2b0a14', y: '#e8bb5e' });
    return p.canvas();
  }

  function makeCards() {
    const faces = {};
    for (const suit of BJ.SUITS) for (const rank of BJ.RANKS) faces[suit + rank] = face({ suit, rank });
    return { faces, back: back() };
  }

  function makeCoin() {
    const p = new Pix(11, 7);
    p.bitmap(0, 0, ['...kkkkk...', '.kkhhhyykk.', 'khhyYYYyyyk', 'khyyyyyyyYk', 'kYkkyyyYkkk', 'kbYYkkkYYbk', '.kkbbbbbkk.'],
      { k: '#2b1410', h: '#fff0a8', y: '#e6b440', Y: '#a8692a', b: '#7a4620' });
    return p.canvas();
  }

  Object.assign(BJ, { makeCards, makeCoin, CARD_W: CW, CARD_H: CH });
}
