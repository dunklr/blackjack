// Ablauf: verbindet Regeln, Bühne, Klang und Bedienung.
{
  const { Duel, RIVALS, STYLES, PLAYER_HEARTS, START_GOLD, handValue, Scene, slot, coinSpot, MAX_COINS, Pix, sound, upper, called, whole, CARD_W, CARD_H, T, LANGUAGES, setLanguage, english } = BJ;
  // Läuft das Skript ein zweites Mal, beendet es zuerst seinen Vorgänger.
  if (BJ.stop) BJ.stop();
  const life = new AbortController();
  BJ.stop = () => life.abort();
  const listen = (type, fn) => addEventListener(type, fn, { signal: life.signal });

  // Manche Vorschauen tauschen bei einem Update den Seiteninhalt aus, ohne die Skripte neu zu starten.
  // Dann hängt das laufende Spiel an einer Bühne, die niemand mehr sieht: alle Skripte frisch laden.
  const swappedOut = () => !scene.canvas.isConnected || !document.documentElement.style.getPropertyValue('--u');
  function restart() {
    BJ.stop();
    for (const old of document.querySelectorAll('script[src*="js/"]')) {
      const script = document.createElement('script');
      script.src = old.getAttribute('src');
      script.async = false; // Reihenfolge einhalten
      old.replaceWith(script);
    }
  }

  const $ = (id) => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // --- Speichern, für alle Spiele ---
  // Klappt das nicht, läuft das Spiel im Arbeitsspeicher weiter, und ein Hinweis erscheint einmal.
  const unread = new Set(); // Was sich nicht lesen ließ, wird auch nicht überschrieben.
  let warned = false;
  function warn() {
    if (!warned) $('unsaved').showModal();
    warned = true;
  }
  // Gibt null zurück, wenn der Spielstand kein lesbarer Text ist.
  function load(key) {
    let text;
    try { text = localStorage.getItem(key); } catch { unread.add(key); warn(); return {}; }
    try { return JSON.parse(text || '{}'); } catch { return null; }
  }
  function keep(key, data) {
    if (unread.has(key)) return;
    try { localStorage.setItem(key, JSON.stringify(data)); } catch { warn(); return; }
    if (!unread.size && $('unsaved').open) $('unsaved').close();
  }

  // Spielstand
  const KEY = 'siebzehn-und-vier';
  // hearts nimmst du von Gegner zu Gegner mit. rivalHearts 0 heißt: Der Gegner beginnt mit vollen Herzen.
  const fresh = () => ({ rival: 0, rounds: 0, gold: START_GOLD, hearts: PLAYER_HEARTS, golden: 0, rivalHearts: 0, lastBet: 10, best: 0, round: null, muted: false, style: STYLES[0].id, lang: 'de' });
  const newRun = () => ({ ...fresh(), muted: save.muted, best: save.best, style: save.style, lang: save.lang, pick: save.pick });
  let save = fresh();
  save = { ...save, ...load(KEY) };
  if (!RIVALS[save.rival]) save.rival = 0;
  let open = save.round ? Duel.revive(save.rival, save.round) : null; // beim Schließen offene Runde
  if (!open) save.round = null;
  if (!open && (save.gold === 0 || save.hearts === 0)) save = newRun(); // Das Spiel war schon vorbei
  if (!whole(save.golden, 1, save.rival)) save.golden = 0; // höchstens eins je besiegtem Gegner
  if (!whole(save.hearts - save.golden, 1, PLAYER_HEARTS)) Object.assign(save, { hearts: PLAYER_HEARTS, golden: 0 });
  if (!whole(save.rivalHearts, 1, RIVALS[save.rival].hearts)) save.rivalHearts = 0;
  if (!whole(save.gold)) save.gold = START_GOLD;
  const store = () => keep(KEY, save);
  sound.muted = save.muted;
  sound.power(!save.muted);

  // Der Stil liefert Bilder, Namen und Texte, die Regeln bleiben gleich.
  let style = STYLES.find((s) => s.id === save.style) || STYLES[0];
  // Texte mit Namen oder Währung kommen als Funktion, damit ein Stilwechsel sie neu schreibt.
  const texts = {};
  const live = (id, text) => {
    texts[id] = text;
    $(id).textContent = typeof text === 'function' ? text() : T(text);
  };
  // Während eines Duells zählt der Gegner am Tisch: save.rival springt beim Sieg schon weiter.
  const foe = () => style.rivals[scene.rival];

  const scene = new Scene($('stage'), style);
  let duel = null;
  let busy = false;
  let leaving = false; // Menü gedrückt: Was noch läuft, wird im Zeitraffer zu Ende gebracht
  // Karten auf dem Tisch; player hat eine Liste je Hand
  let sprites = { player: [[]], dealer: [] };

  // --- Bewegung ---
  const tweens = new Set();
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  // still: Es vergeht nur Zeit, zu sehen ist nichts. Dann braucht es auch keine Bilder.
  function tween(obj, to, ms, still = false) {
    wake();
    return new Promise((done) => {
      const from = Object.fromEntries(Object.keys(to).map((k) => [k, obj[k]]));
      tweens.add({ obj, from, to, t0: performance.now(), ms: calm ? 1 : ms, done, still });
    });
  }
  const wait = (ms) => tween({ x: 0 }, { x: 1 }, ms, true);
  // Meldet, ob dabei etwas zu Ende ging: Dann geht der Ablauf weiter und ändert vielleicht das Bild.
  function step(now) {
    const before = tweens.size;
    for (const tw of tweens) {
      const t = leaving ? 1 : Math.max(0, Math.min(1, (now - tw.t0) / tw.ms));
      for (const k in tw.to) tw.obj[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * ease(t);
      if (t === 1) { tweens.delete(tw); tw.done(); }
    }
    // Eine gehaltene Karte folgt der Hand
    const { hand } = scene;
    if (hand.card) { hand.card.x = hand.x - CARD_W + 6; hand.card.y = hand.y - CARD_H + 16; }
    return tweens.size < before;
  }
  // Größe geändert, während sich etwas bewegte: Diese Bewegungen enden noch an den alten Plätzen.
  // Danach und noch einmal am Ende des Zuges rückt arrange alles zurecht.
  let moved = null; // die alten Bewegungen
  let lastDraw = 0;
  let drumAt = 6000;
  // --- Bilder nur, wenn sich etwas ändert: Das schont den Akku ---
  // Flammen, Atmen und Trommeln wechseln im Takt BEAT. Dazwischen schläft das Spiel, bis sich etwas bewegt.
  const { BEAT } = BJ;
  const FRAME = 17; // so viel früher aufwachen, damit das Bild rechtzeitig kommt
  // Am Handy höchstens 30 Bilder in der Sekunde, also jedes zweite. Ein krummer Wert wie 35 würde ruckeln.
  // Bewegungen dauern trotzdem gleich lang, sie richten sich nach der Uhr.
  const SHORTEST = matchMedia('(pointer: coarse)').matches ? 29 : 15;
  let queued = false;
  let sleeping = 0;
  let dirty = true; // Die Bühne kann sich geändert haben.
  let drawnBeat = -1;
  function queue() {
    if (queued) return;
    queued = true;
    clearTimeout(sleeping);
    requestAnimationFrame(frame);
  }
  function wake() { dirty = true; queue(); }
  // pause: So lange genügt dem Kessel das letzte Bild.
  function plan(now, pause) {
    const moving = pause === 0 || [...tweens].some((tw) => !tw.still);
    if (moving || dirty || leaving || (moved && (moved.length || !busy))) { queue(); return; }
    const next = Math.min((Math.floor(now / BEAT) + 1) * BEAT + FRAME, lastDraw + pause, ...[...tweens].map((tw) => tw.t0 + tw.ms));
    if (next - now <= FRAME) queue();
    else if (!queued) { clearTimeout(sleeping); sleeping = setTimeout(queue, next - now - FRAME); }
  }
  function frame(now) {
    queued = false;
    if (life.signal.aborted) return;
    if (swappedOut()) { restart(); return; }
    if (now - lastDraw < SHORTEST && !leaving) { queue(); return; }
    if (moved && (moved.length || !busy) && !moved.some((tw) => tweens.has(tw))) { moved = busy ? [] : null; arrange(); }
    const moving = [...tweens].some((tw) => !tw.still);
    const ended = step(now);
    const pause = roulette.tick(now);
    if (leaving && !busy) leave();
    const beat = Math.floor(now / BEAT);
    if (moving || dirty || beat !== drawnBeat || now - lastDraw > pause - 4) {
      // Beim Warten trommelt die Ritterhand gelegentlich mit dem Zeigefinger.
      const { hand } = scene;
      if (!busy && !calm && (hand.pose === 'rest' || hand.pose === 'drum')) {
        if (now > drumAt + 900) { drumAt = Math.ceil((now + 4000 + Math.random() * 5000) / BEAT) * BEAT; hand.pose = 'rest'; }
        else hand.pose = now > drumAt && Math.floor((now - drumAt) / BEAT) % 2 === 0 ? 'drum' : 'rest';
      }
      scene.render(now);
      lastDraw = now;
      drawnBeat = beat;
      dirty = false;
    }
    if (ended) dirty = true;
    plan(now, pause);
  }

  const grip = (s) => ({ x: s.x + CARD_W - 6, y: s.y + CARD_H - 16 });
  const handHome = (ms = 260) => { scene.hand.pose = 'rest'; return tween(scene.hand, rest(), ms); };
  const isSplit = () => sprites.player.length > 1;
  const rest = () => scene.restSpot(sprites.player.at(-1).length || 2, isSplit());
  const spot = (who, index, count, h) => slot(scene.L, who, index, count, who === 'player' && isSplit() ? h : null);
  const listOf = (who, h) => (who === 'player' ? sprites.player[h] : sprites.dealer);

  async function flip(card) {
    await tween(card, { flip: 0.05 }, 80);
    card.faceUp = !card.faceUp;
    sound.flip();
    await tween(card, { flip: 1 }, 80);
  }

  function spawn(who, data, h = 0) {
    const L = scene.L;
    const c = { key: data.suit + data.rank, x: L.deckX, y: L.deckY - 3, faceUp: false, flip: 1 };
    scene.cards.push(c);
    listOf(who, h).push(c);
    scene.deckCount = Math.max(1, scene.deckCount - 1);
    return c;
  }
  function regroup(who, count, h = 0) {
    return Promise.all(listOf(who, h).slice(0, count - 1).map((c, i) => tween(c, spot(who, i, count, h), 180)));
  }

  // Die Ritterhand holt eine Karte vom Stapel, legt sie ab und deckt sie auf.
  async function knightDraws(data, h = 0) {
    const { hand, L } = scene;
    const count = sprites.player[h].length + 1;
    hand.pose = 'flat';
    await tween(hand, grip({ x: L.deckX, y: L.deckY - 3 }), 210);
    hand.pose = 'pinch';
    const c = spawn('player', data, h);
    hand.card = c;
    sound.card();
    regroup('player', count, h);
    const target = spot('player', count - 1, count, h);
    await tween(hand, grip(target), 260);
    hand.card = null;
    Object.assign(c, target);
    sound.tap();
    hand.pose = 'flat';
    tween(hand, { x: hand.x + 12, y: hand.y + 5 }, 120);
    await flip(c);
    showTotals();
  }

  // Der Gegner zieht: Karte gleitet vom Stapel, seine Hand legt sie hin.
  async function rivalDraws(data, faceUp) {
    const { rivalHand: rh, L } = scene;
    const count = sprites.dealer.length + 1;
    const c = spawn('dealer', data);
    sound.card();
    regroup('dealer', count);
    const t = slot(L, 'dealer', count - 1, count);
    Object.assign(rh, { x: t.x + CARD_W / 2 + 8, y: L.horizon - 34, visible: true });
    await Promise.all([tween(c, t, 230), tween(rh, { x: t.x + CARD_W / 2, y: t.y + 12 }, 230)]);
    sound.tap();
    if (faceUp) await flip(c);
    await tween(rh, { y: L.horizon - 34 }, 130);
    rh.visible = false;
    showTotals();
  }

  async function sweep() {
    if (!scene.cards.length) return;
    const { hand, L } = scene;
    hand.pose = 'flat';
    sound.card();
    await Promise.all([
      ...scene.cards.map((c) => tween(c, { x: -60, y: c.y + 6 }, 300)),
      tween(hand, { x: L.cx - 40 }, 300),
    ]);
    scene.cards = [];
    sprites = { player: [[]], dealer: [] };
  }

  // --- Gold: Münzen wandern zwischen Beutel (oben links), Tisch und Gegner ---
  const coinsFor = (gold) => (gold > 0 ? Math.min(MAX_COINS, Math.max(2, Math.ceil(gold / 5))) : 0);
  // Der Beutel ist das Münzsymbol oben links. Seine Höhe hängt vom Gerät ab.
  const purse = () => {
    const box = document.querySelector(`[data-page='${document.body.dataset.view}'] .coin`).getBoundingClientRect();
    return { x: Math.round(box.left / scene.L.u), y: Math.round(box.top / scene.L.u) };
  };
  const rivalChest = () => ({ x: scene.L.cx - 5, y: scene.L.horizon - 14 });
  async function slide(coin, to, delay) {
    await wait(delay);
    await tween(coin, to, 300);
  }
  async function addCoins(count, from) {
    const start = scene.coins.length;
    const fresh = Array.from({ length: Math.max(0, count - start) }, () => ({ ...from }));
    if (!fresh.length) return;
    scene.coins.push(...fresh);
    sound.coin();
    await Promise.all(fresh.map((c, i) => slide(c, coinSpot(scene.L, start + i), i * 18)));
  }
  async function removeCoins(keep, to) {
    const gone = scene.coins.slice(keep).reverse();
    if (!gone.length) return;
    sound.coin();
    await Promise.all(gone.map((c, i) => slide(c, to, i * 18)));
    scene.coins.length = keep;
  }
  // Die laufende Runde steht nach jedem Zug im Spielstand, noch bevor sich etwas bewegt.
  // So geht sie weiter, auch wenn jemand das Spiel ganz schließt.
  function keepRound() {
    save.round = duel.pack();
    keepGold();
  }
  function showGold() {
    keepGold();
    drawGold();
  }
  function keepGold() {
    // Ein offener Einsatz zählt noch als deiner, falls sich die gespeicherte Runde nicht lesen lässt.
    save.gold = duel.gold + (duel.playing ? duel.staked : 0);
    if (duel.rivalHearts) Object.assign(save, { hearts: duel.playerHearts, golden: duel.goldenHearts, rivalHearts: duel.rivalHearts });
    store();
  }
  function drawGold() {
    $('gold').textContent = duel.gold;
    const open = duel.playing || scene.coins.length > 0;
    $('bet').hidden = !(open && duel.staked);
    $('bet').textContent = T`Einsatz ${duel.staked}`;
    const s = coinSpot(scene.L, 0);
    if (scene.L.wide) place($('bet'), Math.max(6, s.x - 8), s.y + 17);
    else $('bet').removeAttribute('style');
  }
  // Einsatz (auch der zusätzliche beim Doppelschlag oder Teilen) kommt auf den Tisch.
  async function stake() {
    const coins = addCoins(coinsFor(duel.staked), purse());
    showGold();
    await coins;
  }
  async function settleGold() {
    const { back } = duel.payout;
    const target = coinsFor(back);
    if (target < scene.coins.length) await removeCoins(target, rivalChest());
    else await addCoins(target, rivalChest());
    await removeCoins(0, purse());
    if (!duel.over) save.round = null; // sonst erst mit dem neuen Stand in endDuel
    showGold();
  }

  // --- Anzeige ---
  function iconUrl(rows, pal) {
    const p = new Pix(rows[0].length, rows.length);
    p.bitmap(0, 0, rows, pal);
    return `url(${p.canvas().toDataURL()})`;
  }
  const HEART = ['..kk...kk..', '.khhk.krrk.', 'khrrrkrrrrk', 'khrrrrrrrdk', 'krrrrrrrrdk', '.krrrrrrdk.', '..krrrrdk..', '...krrdk...', '....kdk....', '.....k.....'];
  const root = document.documentElement.style;
  root.setProperty('--heart', iconUrl(HEART, { k: '#1a0a12', r: '#d8403c', h: '#ffc9a8', d: '#8a1c2c' }));
  root.setProperty('--heart-golden', iconUrl(HEART, { k: '#1a0a12', r: '#f0b429', h: '#fff6c8', d: '#a8641a' }));
  root.setProperty('--heart-empty', iconUrl(HEART, { k: '#1a0a12', r: '#3b2a35', h: '#4c3844', d: '#2c1e28' }));


  // golden: zusätzliche Herzen. Sie stehen hinter den roten und verschwinden, wenn sie verloren sind.
  function hearts(el, have, max, label, golden = 0) {
    const [redBefore, goldBefore] = (el.dataset.have ?? `${have} ${golden}`).split(' ').map(Number);
    el.dataset.have = `${have} ${golden}`;
    el.setAttribute('aria-label', T`${label}: ${have} von ${max} Herzen` + (golden === 1 ? T(', dazu 1 goldenes') : golden ? T`, dazu ${golden} goldene` : ''));
    const heart = (name) => Object.assign(document.createElement('i'), { className: name });
    el.replaceChildren(
      ...Array.from({ length: max }, (_, i) => heart(i < have ? 'heart' : i < redBefore ? 'heart empty lost' : 'heart empty')),
      ...Array.from({ length: Math.max(golden, goldBefore) }, (_, i) => heart(i >= golden ? 'heart golden gone' : i >= goldBefore ? 'heart golden won' : 'heart golden')),
    );
  }
  function showHearts() {
    hearts($('playerHearts'), duel.playerHearts - duel.goldenHearts, PLAYER_HEARTS, T('Du'), duel.goldenHearts);
    hearts($('rivalHearts'), duel.rivalHearts, duel.rival.hearts, T(foe().name));
    $('rivalName').textContent = T(foe().name);
  }

  function place(el, x, y) { el.style.left = `${x * scene.L.u}px`; el.style.top = `${y * scene.L.u}px`; }
  function showTotals() {
    const playing = duel && duel.phase === 'player';
    const rows = [['player', 'playerTotal', 0], ['player', 'splitTotal', 1], ['dealer', 'rivalTotal', 0]];
    for (const [who, id, h] of rows) {
      const list = listOf(who, h) || [];
      const cards = !duel ? [] : who === 'dealer' ? duel.dealer : duel.hands[h] ? duel.hands[h].cards : [];
      const open = cards.filter((_, i) => list[i] && list[i].faceUp);
      const el = $(id);
      el.hidden = !open.length;
      if (!open.length) continue;
      const v = handValue(open);
      const hidden = open.length < list.length;
      el.textContent = hidden ? `${v.total}+?` : v.soft && v.total < 21 && who === 'player' && playing ? `${v.total - 10}/${v.total}` : v.total;
      el.classList.toggle('bust', v.total > 21);
      const s = spot(who, 0, list.length, h);
      const pair = who === 'player' && isSplit();
      // Ist links kein Platz (zwei Hände oder viele Karten), liegt der Wert unten auf den Karten.
      const onCard = pair || s.x < 32;
      el.classList.toggle('on-card', onCard);
      el.classList.toggle('active', pair && playing && duel.active === h);
      if (onCard) place(el, s.x - 2, s.y + CARD_H - 5);
      else place(el, s.x - 4, s.y + CARD_H / 2);
    }
  }

  let sayTimer = 0;
  function say(kind, lines = foe().lines) {
    const text = T(pick(lines[kind]));
    const el = $('speech');
    el.textContent = text;
    el.hidden = false;
    scene.talkUntil = performance.now() + Math.min(1800, text.length * 45);
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { el.hidden = true; }, 3600);
  }
  function hush() { clearTimeout(sayTimer); $('speech').hidden = true; }

  function controls(mode, message = '') {
    $('moves').hidden = mode !== 'player';
    $('bets').hidden = mode !== 'bet';
    $('double').disabled = !(duel && duel.canDouble);
    $('split').hidden = !(duel && duel.canSplit);
    live('message', message);
    $('message').hidden = !message;
    if (mode === 'bet') showBets();
  }

  // Ein Tipp auf den Einsatz startet die Runde.
  function showBets() {
    const { gold } = duel;
    let focus = null;
    for (const b of document.querySelectorAll('#bets [data-bet]')) {
      const amount = b.dataset.bet === 'all' ? gold : Number(b.dataset.bet);
      b.disabled = amount > gold;
      if (!b.disabled && (amount <= save.lastBet || !focus)) focus = b;
    }
    focus.focus({ preventScroll: true });
  }
  function goldText({ net }) {
    if (net) return ` ${net > 0 ? '+' : '−'}${Math.abs(net)} ${style.text.money}.`;
    return T(' Dein Einsatz kommt zurück.');
  }

  function splitText(r, name, h) {
    const word = (e) => (e.winner === 'player' ? 'gewonnen' : e.winner === 'rival' ? 'verloren' : 'Gleichstand');
    const [a, b] = r.hands.map(word);
    const what = a !== b ? T`Links ${T(a)}, rechts ${T(b)}.` : a === 'Gleichstand' ? T('Zweimal Gleichstand.') : T`Beide Hände ${T(a)}.`;
    if (r.winner) return `${what} ${r.winner === 'player' ? T`${name} verliert ${h}.` : T`Du verlierst ${h}.`}`;
    return `${what} ${a === b ? T('Niemand verliert ein Herz.') : T('Das gleicht sich aus.')}`;
  }

  function resultText(r, name) {
    const p = handValue(duel.player).total;
    const d = handValue(duel.dealer).total;
    const h = r.damage === 1 ? T('1 Herz') : T`${r.damage} Herzen`;
    if (r.reason === 'split') return splitText(r, name, h);
    if (r.reason === 'both-blackjack') return T('Beide Blackjack. Niemand verliert ein Herz.');
    if (r.reason === 'push') return T`Gleichstand, ${p} zu ${d}. Niemand verliert ein Herz.`;
    if (r.winner === 'player') {
      const why = r.reason === 'blackjack' ? T('Blackjack!') : r.reason === 'bust' ? T`${name} hat sich mit ${d} überkauft.` : T`${p} schlägt ${d}.`;
      return `${why} ${T`${name} verliert ${h}.`}`;
    }
    const why = r.reason === 'blackjack' ? T`${name} hat Blackjack.` : r.reason === 'bust' ? T`Mit ${p} überkauft.` : T`${d} schlägt ${p}.`;
    return `${why} ${T`Du verlierst ${h}.`}`;
  }

  function sheet({ title, text, primary, onPrimary, secondary, onSecondary }) {
    live('sheetTitle', title);
    live('sheetText', text);
    live('sheetPrimary', primary);
    $('sheetSecondary').hidden = !secondary;
    live('sheetSecondary', secondary || '');
    $('sheetPrimary').onclick = () => { $('sheet').hidden = true; onPrimary(); };
    $('sheetSecondary').onclick = () => { $('sheet').hidden = true; onSecondary && onSecondary(); };
    $('sheet').hidden = false;
    $('sheetPrimary').focus({ preventScroll: true });
  }

  // --- Spielablauf ---
  let paused = null; // offene Runde, während du im Menü bist
  // Baut die Runde wieder auf, die beim Schließen des Spiels offen war.
  function reviveDuel() {
    const old = open;
    open = null;
    if (!old) return;
    const card = (faceUp) => (c) => ({ key: c.suit + c.rank, x: 0, y: 0, faceUp, flip: 1 });
    const player = old.hands.map((h) => h.cards.map(card(true)));
    const dealer = old.dealer.map((c, i) => card(i === 0 || old.dealer.length > 2)(c)); // Hat er schon gezogen, liegt alles offen.
    paused = {
      duel: old, sprites: { player, dealer }, cards: [...player.flat(), ...dealer], deckCount: Math.max(1, old.deck.length),
      coins: Array.from({ length: coinsFor(old.staked) }, () => ({ x: 0, y: 0 })),
    };
  }
  function resumeDuel() {
    ({ duel, sprites } = paused);
    document.body.dataset.view = 'game';
    Object.assign(scene, { cards: paused.cards, coins: paused.coins, deckCount: paused.deckCount, showRival: true });
    scene.setRival(save.rival);
    paused = null;
    showHearts();
    controls('player');
    resize();
    markActive();
    // Beim Schließen war dein Zug schon gemacht: Der Gegner ist dran, oder die Runde ist entschieden.
    if (duel.phase !== 'player') { busy = true; proceed(); }
  }

  async function startDuel() {
    if (paused) { resumeDuel(); return; }
    busy = true;
    document.body.dataset.view = 'game';
    duel = new Duel(save.rival, Math.random, save.gold, { player: save.hearts, golden: save.golden, rival: save.rivalHearts });
    scene.showRival = true;
    scene.setRival(save.rival);
    scene.deckCount = 52;
    delete $('playerHearts').dataset.have;
    delete $('rivalHearts').dataset.have;
    showHearts();
    showGold();
    controls('none');
    showTotals();
    await sweep();
    showTotals();
    await handHome();
    say('start');
    controls('bet', 'Wie viel setzt du?');
    busy = false;
  }

  async function playRound(bet) {
    if (busy || !duel || duel.over) return;
    busy = true;
    controls('none');
    hush();
    $('playerTotal').hidden = $('splitTotal').hidden = $('rivalTotal').hidden = true;
    await sweep();
    duel.deal(bet); // mischt vorher alle 52 Karten
    scene.deckCount = 52;
    save.rounds++;
    save.lastBet = bet;
    keepRound();
    await stake();
    await knightDraws(duel.player[0]);
    await rivalDraws(duel.dealer[0], true);
    await knightDraws(duel.player[1]);
    await rivalDraws(duel.dealer[1], false);
    await handHome();
    await proceed();
  }

  // Nach dem Teilen ist nur die Hand hell, die gerade gespielt wird.
  function markActive() {
    sprites.player.forEach((list, h) => list.forEach((c) => { c.dim = isSplit() && duel.phase === 'player' && duel.active !== h; }));
    showTotals();
  }

  // Zwei gespreizte Finger, dann schiebt die Hand die zweite Karte nach rechts und zieht für beide nach.
  async function splitMove() {
    const { hand, L } = scene;
    const [a, b] = sprites.player[0];
    hand.pose = 'split';
    await tween(hand, { x: L.handX + 20, y: L.playerY + CARD_H - 6 }, 200);
    sound.tap();
    await wait(260);
    hand.pose = 'pinch';
    await tween(hand, grip(b), 140);
    const drawn = duel.splitPair();
    keepRound();
    stake();
    sprites.player = [[a], [b]];
    for (const id of ['playerTotal', 'splitTotal']) $(id).hidden = true;
    hand.card = b;
    sound.card();
    const target = spot('player', 0, 1, 1);
    await Promise.all([tween(a, spot('player', 0, 1, 0), 240), tween(hand, grip(target), 240)]);
    hand.card = null;
    Object.assign(b, target);
    showTotals();
    await knightDraws(drawn[0], 0);
    await knightDraws(drawn[1], 1);
  }

  async function proceed() {
    markActive();
    if (duel.phase === 'player') {
      controls('player');
      busy = false;
      return;
    }
    controls('none');
    const hole = sprites.dealer[1];
    if (!hole.faceUp) { await wait(250); await flip(hole); showTotals(); await wait(300); }
    while (duel.phase === 'dealer') {
      const card = duel.dealerStep();
      if (card) { await rivalDraws(card, true); await wait(250); }
    }
    await finishRound();
  }

  async function finishRound() {
    const r = duel.result;
    const { hand } = scene;
    const { payout } = duel;
    const rival = scene.rival;
    const text = () => resultText(r, called(style.rivals[rival], true)) + goldText(payout);
    controls('none', text);
    showHearts();
    if (r.winner === 'player') {
      sound[r.reason === 'blackjack' ? 'blackjack' : 'win']();
      say('lose');
      scene.rivalHit = performance.now() + (calm ? 0 : 520);
      hand.pose = 'fist';
      for (let i = 0; i < 2; i++) { await tween(hand, { y: hand.y - 10 }, 110); await tween(hand, { y: hand.y + 10 }, 110); }
      await wait(250);
    } else if (r.winner === 'rival') {
      sound.lose();
      say('win');
      await quake(2, 260);
      hand.pose = 'flat';
      await tween(hand, { y: hand.y + 14 }, 260);
    } else {
      sound.push();
      say('push');
    }
    await Promise.all([handHome(), settleGold()]);
    if (!duel.over) {
      controls('bet', text);
      busy = false;
      return;
    }
    await wait(1300);
    hush();
    endDuel();
    busy = false;
  }

  function endDuel() {
    controls('none');
    // Werte festhalten: Der Text kann nach einem Stilwechsel noch einmal gebaut werden.
    const { gold, payout: { prize } } = duel;
    const beaten = scene.rival;
    const named = (i) => T(style.rivals[i].name);
    if (duel.rivalHearts > 0) {
      const { broke } = duel;
      const { rounds, best } = save;
      save = newRun();
      store();
      sheet({
        title: () => (broke ? style.text.broke : T('Geschlagen!')),
        text: () => T`${named(beaten)} hat ${broke ? style.text.last : T('dir das letzte Herz genommen')}. Damit ist das Spiel nach ${rounds === 1 ? T('einer Runde') : T`${rounds} Runden`} vorbei.` + (best ? T` Dein Rekord bleibt bei ${best}.` : '') + T` Neues Spiel, neue Herzen und ${START_GOLD} ${style.text.money}.`,
        primary: 'Neues Spiel', onPrimary: startDuel, secondary: 'Hauptmenü', onSecondary: showTitle,
      });
      return;
    }
    sound.victory();
    if (save.rival < RIVALS.length - 1) {
      save.rival++;
      const left = duel.playerHearts;
      Object.assign(save, { hearts: left, golden: duel.goldenHearts, rivalHearts: 0, round: null });
      store();
      sheet({
        title: 'Sieg!',
        text: () => T`${named(beaten)} ${style.text.loot(prize)}. Du hast jetzt ${gold} ${style.text.money}. Für den Sieg gibt es ein goldenes Herz dazu, damit gehst du mit ${left} Herzen weiter. Als Nächstes kommt ${named(beaten + 1).replace(/^(Der|The) /, (w) => w.toLowerCase())}.`,
        primary: 'Weiterspielen', onPrimary: startDuel, secondary: 'Hauptmenü', onSecondary: showTitle,
      });
      return;
    }
    const { rounds, best } = save;
    save.best = Math.max(best, gold);
    save = newRun();
    store();
    sheet({
      title: () => style.text.victory,
      text: () => `${style.text.home(gold)} ${gold > best ? T('Das ist dein neuer Rekord!') : T`Dein Rekord bleibt bei ${best}.`} ${T`Gebraucht hast du ${rounds} Runden.`}`,
      primary: 'Neues Spiel', onPrimary: startDuel, secondary: 'Hauptmenü', onSecondary: showTitle,
    });
  }

  async function quake(strength, ms) {
    if (calm) return;
    scene.shake = strength;
    await wait(ms);
    scene.shake = 0;
  }

  async function act(move) {
    if (busy || !duel || duel.phase !== 'player') return;
    if (move === 'double' && !duel.canDouble) return;
    if (move === 'split' && !duel.canSplit) return;
    busy = true;
    controls('none');
    hush();
    const { hand, L } = scene;
    const h = duel.active;
    if (move === 'split') {
      await splitMove();
    } else if (move === 'hit') {
      const card = duel.hit();
      keepRound();
      await knightDraws(card, h);
    } else if (move === 'stand') {
      duel.stand();
      keepRound();
      // Flache Hand über die Karten: "Ich halte."
      hand.pose = 'flat';
      const mid = isSplit() ? spot('player', 0, 1, h).x + CARD_W / 2 : L.handX;
      await tween(hand, { x: mid + 24, y: L.playerY + 16 }, 170);
      await tween(hand, { x: mid - 22 }, 150);
      await tween(hand, { x: mid + 30 }, 170);
    } else {
      const card = duel.double();
      keepRound();
      stake();
      hand.pose = 'fist';
      await tween(hand, { y: hand.y - 26 }, 200);
      await tween(hand, { y: hand.y + 34 }, 70);
      sound.slam();
      await quake(3, 280);
      await knightDraws(card, h);
    }
    await handHome();
    await proceed();
  }

  function titleCards() {
    sprites = { player: [[]], dealer: [] };
    scene.coins = [];
    // Die Karten rutschen unter die Knöpfe. Ist dort kein Platz, bleiben sie weg.
    const { L } = scene;
    const under = Math.ceil($('modes').getBoundingClientRect().bottom / L.u) + 6;
    const y = Math.max(L.playerY, under);
    scene.cards = y > L.playerY && y + CARD_H > L.H - (L.wide ? 8 : 60) ? [] : ['herzA', 'schellenK'].map((key, i) => ({ key, ...slot(L, 'player', i, 2), y, faceUp: true, flip: 1 }));
  }
  function applyStyle(next) {
    style = next;
    save.style = style.id;
    store();
    sound.tunes = style.tunes || {};
    sound.theme(style.id);
    scene.setStyle(style);
    document.body.dataset.style = style.id;
    root.setProperty('--coin', `url(${scene.kit.coins[0].toDataURL()})`);
    root.setProperty('--lid', `url(${scene.kit.dice.lid.toDataURL()})`);
    $('double').textContent = style.text.double;
    for (const el of document.querySelectorAll('[data-text]')) el.textContent = upper(style.text[el.dataset.text]);
    $('styleName').textContent = T(style.label);
    for (const b of $('styles').children) b.setAttribute('aria-pressed', b.dataset.id === style.id);
    for (const id in texts) live(id, texts[id]);
    showTitleTexts();
    if (duel) showHearts();
    if (!$('speech').hidden) hush();
    roulette.refresh();
    poker.refresh();
    schock.refresh();
    arsch.refresh();
    mau.refresh();
    jack.refresh();
    luegen.refresh();
    knack.refresh();
  }
  function applyLanguage(id) {
    save.lang = setLanguage(id);
    for (const b of $('langs').children) b.setAttribute('aria-pressed', b.dataset.id === save.lang);
    $('langName').textContent = LANGUAGES.find((l) => l.id === save.lang).label;
    scene.reprint(); // Bube und Dame heißen auf englischen Karten J und Q
    applyStyle(style); // schreibt alle wechselnden Texte neu
  }
  // Die Spiele im Auswahlmenü des Startbilds. save.pick merkt sich das gewählte.
  const MODES = [
    { id: 'blackjack', label: 'Blackjack', best: () => save.best, running: () => save.rival > 0 || save.rounds > 0, start: () => startDuel(), reset: () => { paused = null; save = newRun(); store(); } },
    { id: 'roulette', label: 'Roulette', best: () => roulette.best, running: () => roulette.running, start: () => startRoulette(), reset: () => roulette.reset() },
    { id: 'poker', label: 'Poker', best: () => poker.best, running: () => poker.running, start: () => startPoker(), reset: () => poker.reset() },
    { id: 'schock', label: 'Schock', best: () => schock.best, running: () => schock.running, start: () => startSchock(), reset: () => schock.reset() },
    { id: 'arsch', label: 'Arschloch', best: () => arsch.best, running: () => arsch.running, start: () => startArsch(), reset: () => arsch.reset() },
    { id: 'mau', label: 'Mau Mau', best: () => mau.best, running: () => mau.running, start: () => startMau(), reset: () => mau.reset() },
    { id: 'luegen', label: 'Lügen', best: () => luegen.best, running: () => luegen.running, start: () => startLuegen(), reset: () => luegen.reset() },
    { id: 'knack', label: 'Knack', best: () => knack.best, running: () => knack.running, start: () => startKnack(), reset: () => knack.reset() },
  ];
  const menus = []; // alle Untermenüs, damit sie nach dem Drehen wieder am Knopf sitzen
  const picked = () => MODES.find((m) => m.id === save.pick) || MODES[0];
  function showTitleTexts() {
    const mode = picked();
    const on = mode.running();
    $('best').hidden = !MODES.some((m) => m.best()); // sonst immer da, damit beim Auswählen nichts springt
    $('best').textContent = mode.best() ? T`Rekord: ${mode.best()}` : T('Noch kein Rekord');
    $('gameName').textContent = T(mode.label);
    $('pickGame').setAttribute('aria-label', T`Spiel: ${T(mode.label)}`);
    $('play').textContent = on ? T('Weiterspielen') : T('Spielen');
    $('restart').hidden = !on;
    for (const b of $('games').children) {
      b.setAttribute('aria-pressed', b.dataset.id === mode.id);
      b.classList.toggle('running', MODES.find((m) => m.id === b.dataset.id).running());
    }
  }

  // Am gemeinsamen Tisch sitzen Mitspieler, sonst nur die Gegner aus dem Stil.
  const who = (seat) => (together.room ? together.room.who(seat) : { figure: seat - 1, name: '', away: false, empty: false });

  // Was die anderen Spiele von hier brauchen
  const kit = {
    scene, tween, wait, say, hush, live, sheet, calm, purse, place, choice, quake, load, keep, chest: rivalChest,
    style: () => style,
    setBusy: (on) => { busy = on; },
    leave: showTitle, who,
    called: (seat) => who(seat).name || called(BJ.figureOf(style, who(seat).figure)),
  };
  const roulette = BJ.rouletteTable(kit);
  const poker = BJ.pokerTable(kit);
  const schock = BJ.schockTable(kit);
  const arsch = BJ.arschTable(kit);
  const mau = BJ.mauTable(kit);
  const jack = BJ.jackTable(kit); // Blackjack mit Freunden, allein spielst du das Duell
  const luegen = BJ.luegenTable(kit);
  const knack = BJ.knackTable(kit);
  // Gemeinsamer Tisch per Raumcode. games: was dort gespielt werden kann.
  const together = BJ.together({
    load, keep, signal: life.signal, choice, sheet, language: () => save.lang,
    figureName: (seat) => T(style.rivals[seat ? seat - 1 : 0].short),
    games: {
      jack: { label: 'Blackjack', alone: true, open: (link) => startJack(link) },
      roulette: { label: 'Roulette', alone: true, open: (link) => startRoulette(link) },
      poker: { label: 'Poker', open: (link) => startPoker(link) },
      schock: { label: 'Schock', open: (link) => startSchock(link) },
      arsch: { label: 'Arschloch', open: (link) => startArsch(link) },
      mau: { label: 'Mau Mau', open: (link) => startMau(link) },
      luegen: { label: 'Lügen', open: (link) => startLuegen(link) },
      knack: { label: 'Knack', open: (link) => startKnack(link) },
    },
    changed: () => { for (const t of [arsch, mau, schock, poker, jack, roulette, luegen, knack]) t.refresh(); wake(); },
    // Der Spielleiter wechselt das Spiel: erst zurück ins Menü, von dort gleich weiter.
    swap(open) {
      $('sheet').hidden = true;
      after = open;
      quit();
    },
    // Der Tisch ist zu, nicht weil du gegangen bist.
    closed(text) {
      const tell = () => sheet({ title: 'Tisch geschlossen', text, primary: 'Hauptmenü', onPrimary: () => { if (document.body.dataset.view !== 'title') showTitle(); } });
      $('sheet').hidden = true;
      after = tell;
      quit();
    },
  });
  let after = null; // Tafel, sobald das Hauptmenü da ist
  // Spult vor bis zum nächsten Halt und geht dann ins Hauptmenü.
  function quit() {
    if (document.body.dataset.view === 'title') { leave(); return; }
    leaving = true;
    wake();
    sound.muted = true;
    roulette.hurry();
    mau.hurry();
    if (!busy) leave();
  }
  function clearTable(view) {
    document.body.dataset.view = view;
    scene.setFigure(who(0).figure); // Als Gast hast du die Hand der Figur, als die dich die anderen sehen.
    duel = null;
    sprites = { player: [[]], dealer: [] };
    scene.cards = [];
    scene.showRival = true;
    scene.setRival(0);
    controls('none');
  }
  function startRoulette(link = null) {
    clearTable('roulette');
    roulette.open(link);
  }
  function startPoker(link = null) {
    clearTable('poker');
    scene.shape = 'rows';
    resize();
    poker.open(link);
  }

  function startSchock(link = null) {
    clearTable('schock');
    scene.shape = 'dice';
    resize();
    schock.open(link);
  }

  function startJack(link) {
    clearTable('jack');
    scene.shape = 'arc';
    resize();
    jack.open(link);
  }

  function startArsch(link = null) {
    clearTable('arsch');
    scene.shape = 'rows';
    resize();
    arsch.open(link);
  }

  function startMau(link = null) {
    clearTable('mau');
    scene.shape = 'rows';
    resize();
    mau.open(link);
  }

  function startKnack(link = null) {
    clearTable('knack');
    scene.shape = 'rows';
    resize();
    knack.open(link);
  }

  function startLuegen(link = null) {
    clearTable('luegen');
    scene.shape = 'rows';
    resize();
    luegen.open(link);
  }

  function leave() {
    leaving = false;
    sound.muted = save.muted;
    if ($('sheet').hidden) showTitle(); // Eine Tafel wie „Pleite!“ sollst du noch sehen
    const then = after;
    after = null;
    if (then) then();
  }

  function showTitle() {
    if (duel && duel.phase === 'player') paused = { duel, sprites, cards: scene.cards, coins: scene.coins, deckCount: scene.deckCount };
    roulette.close();
    duel = null;
    busy = false;
    document.body.dataset.view = 'title';
    scene.setFigure(-1);
    if (poker.close() || schock.close() || arsch.close() || mau.close() || jack.close() || luegen.close() || knack.close()) { scene.shape = ''; resize(); }
    scene.showRival = false;
    scene.deckCount = 0; // der Stapel läge unter den Knöpfen
    scene.setRival(0);
    hush();
    controls('none');
    showTotals();
    showTitleTexts();
    titleCards();
    Object.assign(scene.hand, scene.restSpot(2), { pose: 'rest', card: null });
    $('play').focus({ preventScroll: true });
    searchFresh();
  }

  // --- Neue Fassung ---
  // offline.js sucht beim Start, beim Zurückkehren ins Spiel und im Hauptmenü, höchstens einmal pro Minute. Nie mitten in einer Partie.
  let searched = -Infinity;
  function searchFresh() {
    const keeper = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (!keeper || document.hidden || document.body.dataset.view !== 'title' || Date.now() - searched < 60000) return;
    searched = Date.now();
    const line = new MessageChannel();
    line.port1.onmessage = ({ data }) => { if (data === 'neu') for (const box of document.querySelectorAll('.fresh')) box.hidden = false; };
    keeper.postMessage('suchen', [line.port2]);
  }
  document.addEventListener('visibilitychange', searchFresh, { signal: life.signal });
  for (const b of document.querySelectorAll('.fresh button')) {
    b.onclick = () => {
      b.disabled = true;
      const code = $('friends').open && $('fCode').value.trim();
      if (code) history.replaceState(null, '', `#tisch=${encodeURIComponent(code)}`); // steht nach dem Neustart wieder da
      location.reload();
    };
  }

  // --- Bedienung ---
  $('play').onclick = () => picked().start();
  $('restart').onclick = () => { picked().reset(); picked().start(); };
  // Das Menü geht immer. Mitten in einer Bewegung spult das Spiel bis zu deinem nächsten Zug oder zum Ende der Runde vor.
  $('menu').onclick = () => {
    if (!$('sheet').hidden) { $('sheetSecondary').click(); return; }
    if (together.room) {
      const { isHost } = together.room;
      sheet({
        title: isHost ? 'Tisch schließen?' : 'Aufstehen?',
        text: isHost ? 'Damit endet das Spiel für alle am Tisch.' : 'Die Runde spielt der Computer für dich zu Ende. Mit dem Code kannst du wiederkommen.',
        primary: 'Weiterspielen', onPrimary: () => {}, secondary: isHost ? 'Schließen' : 'Aufstehen', onSecondary: () => { together.leave(); quit(); },
      });
      return;
    }
    quit();
  };
  $('hit').onclick = () => act('hit');
  $('stand').onclick = () => act('stand');
  $('split').onclick = () => act('split');
  $('double').onclick = () => act('double');
  for (const b of document.querySelectorAll('#bets button')) {
    b.onclick = () => { if (!busy && duel) playRound(b.dataset.bet === 'all' ? duel.gold : Number(b.dataset.bet)); };
  }
  // Kleine Untermenüs am Knopf: der Stil (im Hauptmenü und am Tisch) und das Spiel. Jeder Eintrag bekommt eine Zeile.
  // below: klappt unter dem Knopf auf, mittig und mindestens so breit wie er, sonst darüber.
  function choice(box, items, choose, below = false) {
    let at = null; // der Knopf, an dem das Untermenü hängt
    box.replaceChildren(...items.map((item) => {
      const b = document.createElement('button');
      b.className = 'btn';
      b.dataset.id = item.id;
      b.textContent = item.label;
      b.onclick = () => { box.close(); choose(item); };
      return b;
    }));
    box.onclick = (e) => { if (e.target === box) box.close(); }; // Tipp daneben
    // In der Knopfspalte im Querformat rechts neben dem Knopf, immer ganz im Bild.
    function place() {
      if (!box.open) return;
      const r = at.getBoundingClientRect();
      const gap = 4 * scene.L.u;
      const beside = scene.L.wide && at.id === 'showStyles';
      box.style.minWidth = below ? `${r.width}px` : '';
      box.classList.remove('two');
      if (below && scene.L.wide && r.bottom + 2 * gap + box.offsetHeight > innerHeight) box.classList.add('two');
      if (box.scrollWidth > box.clientWidth) box.classList.remove('two'); // zu schmal für zwei Spalten
      const x = beside ? at.parentElement.getBoundingClientRect().right + 2 * gap : below ? r.left + (r.width - box.offsetWidth) / 2 : r.left;
      const y = beside ? r.bottom - box.offsetHeight : below ? Math.min(r.bottom + gap, innerHeight - box.offsetHeight - gap) : r.top - gap - box.offsetHeight;
      box.style.left = `${Math.max(gap, Math.min(x, innerWidth - box.offsetWidth - gap))}px`;
      box.style.top = `${Math.max($('clearTop').offsetHeight + gap, y)}px`;
    }
    function show(button) {
      if (box.open) return;
      at = button;
      box.showModal();
      place();
      box.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    }
    const menu = { place, show };
    menus.push(menu);
    return menu;
  }
  const styles = $('styles');
  const styleMenu = choice(styles, STYLES, (s) => {
    if (s === style) return;
    applyStyle(s);
    if (duel && !$('bets').hidden) showBets(); // Fokus zurück, damit Enter die Runde startet
  });
  for (const id of ['titleStyle', 'showStyles']) $(id).onclick = () => styleMenu.show($(id));
  const games = $('games');
  const gameMenu = choice(games, MODES, (mode) => {
    save.pick = mode.id;
    store();
    showTitleTexts();
    titleCards();
    $('play').focus({ preventScroll: true });
  }, true);
  $('pickGame').onclick = () => gameMenu.show($('pickGame'));
  const langs = $('langs');
  const langMenu = choice(langs, LANGUAGES, (l) => applyLanguage(l.id));
  $('titleLang').onclick = () => langMenu.show($('titleLang'));
  // Regeln: je Abschnitt in index.html ein Reiter, vorgewählt ist das Spiel, um das es gerade geht.
  const rules = $('rules');
  const chapters = [...rules.querySelectorAll('[data-for]')];
  const tabs = chapters.map((part) => {
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = part.querySelector('h3').textContent;
    b.onclick = () => openChapter(part);
    return b;
  });
  $('rulesTabs').replaceChildren(...tabs);
  function openChapter(part) {
    chapters.forEach((c, i) => { c.hidden = c !== part; tabs[i].setAttribute('aria-pressed', c === part); });
    $('rulesText').scrollTop = 0;
  }
  openChapter(chapters[0]);
  for (const b of document.querySelectorAll('[data-rules]')) b.onclick = () => {
    const { view } = document.body.dataset;
    const now = view === 'title' ? picked().id : view;
    arsch.showSuits();
    rules.showModal();
    openChapter(chapters.find((c) => c.dataset.for.split(' ').includes(now)) || chapters[0]);
    tabs.find((t) => t.getAttribute('aria-pressed') === 'true').focus({ preventScroll: true });
  };
  const mutes = document.querySelectorAll('.mute'); // im Hauptmenü und am Tisch
  function showMute() {
    for (const b of mutes) b.setAttribute('aria-pressed', !save.muted); // Lautsprecher, bei aus durchgestrichen
  }
  for (const b of mutes) b.onclick = () => { save.muted = !save.muted; sound.muted = save.muted; sound.power(!save.muted); store(); showMute(); };
  showMute();
  // Fokusrahmen nur zeigen, wenn jemand mit der Tastatur spielt.
  listen('pointerdown', () => document.body.classList.remove('keys'));
  listen('click', wake); // Fast jeder Tipp ändert die Bühne.
  listen('keydown', (e) => {
    document.body.classList.add('keys');
    if (rules.open || $('friends').open || $('ranks').open || $('unsaved').open || styles.open || games.open || langs.open || $('lRanks').open || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const move = (english() ? { h: 'hit', s: 'stand', d: 'double', p: 'split' } : { k: 'hit', h: 'stand', d: 'double', t: 'split' })[e.key.toLowerCase()];
    if (move) act(move);
    const chip = $('bets').hidden ? null : document.querySelectorAll('#bets [data-bet]')[Number(e.key) - 1];
    if (chip && !chip.hidden) chip.click();
  });

  function resize() {
    const old = scene.L;
    // In einem noch verdeckten Fenster ist die Größe anfangs 0, die echte kommt mit resize nach.
    scene.resize(Math.max(innerWidth, 240), Math.max(innerHeight, 240), devicePixelRatio || 1, $('clearTop').offsetHeight);
    root.setProperty('--u', `${scene.L.u}px`);
    const L = scene.L;
    root.setProperty('--horizon', L.horizon);
    document.body.classList.toggle('narrow', !L.wide);
    document.body.classList.toggle('low', L.wide ? L.horizon < 130 : L.horizon - 97 < $('clearTop').offsetHeight / L.u + 46); // zu wenig Platz über dem Kopf
    if (old && document.body.dataset.view === 'title') titleCards();
    arrange();
    for (const m of menus) m.place();
    moved = [...tweens];
    wake();
  }
  // Legt alles an die Plätze des jetzigen Layouts.
  function arrange() {
    const { L } = scene;
    sprites.player.forEach((list, h) => list.forEach((c, i) => Object.assign(c, spot('player', i, list.length, h))));
    sprites.dealer.forEach((c, i) => Object.assign(c, spot('dealer', i, sprites.dealer.length)));
    if (!busy && !roulette.active && !poker.active && !schock.active && !arsch.active && !mau.active && !jack.active && !luegen.active && !knack.active) Object.assign(scene.hand, rest());
    scene.coins.forEach((c, i) => Object.assign(c, coinSpot(L, i)));
    if (duel) { showTotals(); drawGold(); } // nur zeigen: Nach dem Ende steht im Spielstand schon das neue Spiel
    roulette.refresh(true);
    poker.refresh(true);
    schock.refresh(true);
    arsch.refresh(true);
    mau.refresh(true);
    jack.refresh(true);
    luegen.refresh(true);
    knack.refresh(true);
  }
  // Nach dem Drehen lässt das iPhone die Seite manchmal um die Statusleiste verschoben stehen. Man sieht es nicht,
  // aber Tipps treffen dann den Knopf daneben. Deshalb zurück an den Anfang.
  function unshift() {
    const view = window.visualViewport;
    if (document.activeElement?.tagName === 'INPUT') return; // Die Tastatur verschiebt die Seite mit Absicht.
    if (scrollX || scrollY || (view && (view.offsetTop || view.offsetLeft) && view.scale <= 1.01)) window.scrollTo(0, 0);
  }
  // Direkt nach dem Drehen nennt das iPhone noch alte Maße, die richtigen kommen bis zu einer Sekunde später.
  let measured = '';
  const measure = () => [innerWidth, innerHeight, devicePixelRatio, $('clearTop').offsetHeight].join();
  function settle() {
    unshift();
    if (measured === measure()) return;
    measured = measure();
    resize();
  }
  let settling = [];
  const resizeSoon = () => { settling.forEach(clearTimeout); settling = [120, 350, 700, 1200].map((ms) => setTimeout(settle, ms)); };
  listen('resize', resizeSoon);
  listen('orientationchange', resizeSoon);
  listen('scroll', unshift);
  listen('pageshow', resizeSoon);
  document.addEventListener('touchstart', unshift, { capture: true, passive: true, signal: life.signal });
  if (window.visualViewport) for (const type of ['resize', 'scroll']) visualViewport.addEventListener(type, resizeSoon, { signal: life.signal });
  // Safari auf dem iPhone übergeht das Zoomverbot der Seite, deshalb hier noch einmal.
  const block = (e) => { if (e.cancelable && (!e.touches || e.touches.length > 1)) e.preventDefault(); };
  for (const type of ['gesturestart', 'gesturechange', 'touchstart', 'touchmove']) document.addEventListener(type, block, { passive: false, signal: life.signal });
  // Der Abstand zur Statusleiste kann erst nach dem Laden feststehen.
  let clearTop = $('clearTop').offsetHeight;
  const clearWatch = new ResizeObserver(() => {
    if ($('clearTop').offsetHeight === clearTop) return;
    clearTop = $('clearTop').offsetHeight;
    resizeSoon();
  });
  clearWatch.observe($('clearTop'));
  life.signal.addEventListener('abort', () => clearWatch.disconnect());

  measured = measure();
  resize();
  reviveDuel();
  applyLanguage(save.lang);
  showTitle();
  together.invited();
  wake();
  sound.greet();
  BJ.started = true; // Ab hier meldet index.html keine Startfehler mehr
}
