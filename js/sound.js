// Alle Klänge entstehen im Browser, es gibt keine Audiodateien.
globalThis.BJ = globalThis.BJ || {};
{
  if (BJ.sound) BJ.sound.close(); // Das Skript läuft ein zweites Mal, siehe restart in main.js
  let ac = null;
  let out = null; // alles läuft hier durch, damit der Ton-Knopf ohne Knacks aus- und einblendet
  let effects = null; // Geräusche, getrennt von der Musik
  let resting = 0;
  let on = true; // der Ton-Knopf. muted schaltet nur die Geräusche stumm, etwa beim Vorspulen ins Menü.
  const life = new AbortController();
  const sound = { muted: false, tunes: {} }; // tunes: eigene Melodien des Stils

  // „playback“: Auf dem iPhone spielt der Ton auch bei stummgeschaltetem Handy, hält dafür Musik aus anderen Apps an.
  // Deshalb nur, solange der Ton im Spiel an ist.
  function session() {
    try { if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto'; } catch { /* älteres Gerät */ }
  }
  // Was noch nachklingt, soll nach dem Einschalten nicht weitertönen.
  function freshEffects() {
    if (effects) effects.disconnect();
    effects = ac.createGain();
    effects.connect(out);
  }
  function glide(to, seconds) {
    const t = ac.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(out.gain.value, t);
    out.gain.linearRampToValueAtTime(to, t + seconds);
  }
  const create = () => { session(); return new (window.AudioContext || window.webkitAudioContext)(); };
  function adopt(context) {
    ac = context;
    out = ac.createGain();
    out.connect(ac.destination);
    freshEffects();
    // Was vor der Freigabe oder über eine Pause hinweg läuft, bleibt auf dem iPhone stumm.
    // Deshalb beginnt die Musik erst, wenn der Ton wirklich läuft, und nach jeder Pause neu an derselben Stelle.
    context.onstatechange = () => {
      if (context !== ac) return;
      if (context.state === 'running') music(); else cut();
    };
  }
  function wake() {
    if (!on || document.hidden) return null;
    try {
      if (!ac) adopt(create());
      if (ac.state !== 'running') { cut(); ac.resume().then(music).catch(() => {}); } // auch „interrupted“ nach einem Anruf
      music();
      return ac;
    } catch { return null; }
  }
  // Jeder Tipp weckt den Ton. Steht die Uhr seit dem letzten Tipp still, hängt er, und nur ein neuer hilft.
  let seen = null;
  function tapped() {
    const now = performance.now();
    if (ac && seen && seen.ac === ac && on && now - seen.at > 600 && ac.currentTime === seen.clock) {
      cut();
      ac.close().catch(() => {});
      ac = null;
    }
    if (wake() && !(seen && seen.ac === ac && seen.clock === ac.currentTime)) seen = { ac, at: now, clock: ac.currentTime };
  }
  // --- Hintergrundmusik, siehe music.js ---
  const LEVEL = 0.26;
  const reels = {}; // fertig gerechnete Stücke je Stil
  const reel = (name) => (reels[name] = reels[name] || compose(name));
  const spots = {}; // wo das Stück zuletzt war
  let theme = '';
  let playing = null; // { name, source, gain, from, length }
  function compose(name) {
    const local = () => new Promise((done) => setTimeout(() => done(BJ.studio()[name]()), 50));
    return new Promise((done, fail) => {
      const url = URL.createObjectURL(new Blob([`const s = (${BJ.studio})(); onmessage = (e) => { const { l, r } = s[e.data](); postMessage({ l, r }, [l.buffer, r.buffer]); };`], { type: 'text/javascript' }));
      const worker = new Worker(url);
      const end = () => { worker.terminate(); URL.revokeObjectURL(url); };
      worker.onmessage = (e) => { end(); done(e.data); };
      worker.onerror = (e) => { e.preventDefault(); end(); fail(e); };
      worker.postMessage(name);
    }).catch(local);
  }
  function tape({ l, r }) {
    const buffer = ac.createBuffer(2, l.length, BJ.studio().RATE);
    buffer.getChannelData(0).set(l);
    buffer.getChannelData(1).set(r);
    return buffer;
  }
  function letGo() {
    const { name, from, length } = playing;
    spots[name] = (ac.currentTime - from) % length;
    const old = playing;
    playing = null;
    return old;
  }
  function cut() {
    if (!playing) return;
    const { source, gain } = letGo();
    source.stop();
    gain.disconnect();
  }
  function fadeOut() {
    if (!playing) return;
    const { source, gain } = letGo();
    const t = ac.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + 0.7);
    source.stop(t + 0.75);
  }
  async function music() {
    if (!ac || !on || (playing && playing.name === theme)) return;
    const name = theme;
    fadeOut();
    if (!BJ.studio || !name) return;
    const samples = await reel(name);
    if (!ac || !on || ac.state !== 'running' || theme !== name || playing) return; // inzwischen umgeschaltet oder noch nicht frei
    const source = ac.createBufferSource();
    const gain = ac.createGain();
    source.buffer = tape(samples);
    source.loop = true;
    source.connect(gain).connect(out);
    gain.gain.setValueAtTime(0, ac.currentTime);
    gain.gain.linearRampToValueAtTime(LEVEL, ac.currentTime + 1);
    const spot = spots[name] || 0;
    source.start(0, spot);
    playing = { name, source, gain, from: ac.currentTime - spot, length: source.buffer.duration };
  }
  // Das Stück entsteht schon beim Laden, damit es beim ersten Tipp bereitliegt.
  sound.theme = (name) => { theme = name; if (on && BJ.studio) reel(name); music(); };

  const rest = () => { if (ac && ac.state === 'running') ac.suspend().catch(() => {}); };
  const start = () => (sound.muted ? null : wake());
  // Der Ton-Knopf. Erst ausblenden, dann anhalten: Hält man mitten im Klang an, piepst es.
  sound.power = (value) => {
    on = value;
    clearTimeout(resting);
    if (!ac) { session(); return; }
    if (on) {
      session();
      wake();
      glide(1, 0.4);
      return;
    }
    glide(0, 0.04);
    resting = setTimeout(async () => {
      freshEffects();
      await ac.suspend().catch(() => {});
      if (!on) session();
    }, 160);
  };
  sound.close = () => { life.abort(); if (ac) ac.close().catch(() => {}); ac = null; };
  // Der Browser gibt den Ton erst nach einem Tipp frei. Im Hintergrund ist Ruhe.
  for (const type of ['touchend', 'click', 'keydown']) document.addEventListener(type, tapped, { capture: true, passive: true, signal: life.signal });
  // Manche Browser erlauben Ton schon beim Öffnen, etwa am PC nach häufigem Spielen. Das iPhone nicht.
  sound.greet = () => {
    if (!on || ac || document.hidden) return;
    let probe;
    try { probe = create(); } catch { return; }
    setTimeout(() => {
      if (!ac && on && !life.signal.aborted && !document.hidden && probe.state === 'running') { adopt(probe); music(); } else probe.close().catch(() => {});
    }, 300);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); else if (ac) wake(); }, { signal: life.signal });

  function tone(freq, at, len, type = 'square', vol = 0.05, to = freq) {
    if (!start()) return;
    const t = ac.currentTime + at;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(effects);
    o.start(t);
    o.stop(t + len);
  }
  function noise(at, len, freq, vol) {
    if (!start()) return;
    const n = Math.floor(ac.sampleRate * len);
    const buf = ac.createBuffer(1, n, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = ac.createBufferSource();
    const f = ac.createBiquadFilter();
    const g = ac.createGain();
    s.buffer = buf;
    f.type = 'bandpass';
    f.frequency.value = freq;
    g.gain.value = vol;
    s.connect(f).connect(g).connect(effects);
    s.start(ac.currentTime + at);
  }
  const tune = (notes, type, vol) => notes.forEach(([f, at, len]) => tone(f, at, len, type, vol));

  const song = (name, ...notes) => () => tune(...(sound.tunes[name] || notes));

  Object.assign(sound, {
    card: () => noise(0, 0.07, 2600, 0.35),
    flip: () => noise(0, 0.05, 4200, 0.3),
    tap: () => { noise(0, 0.05, 700, 0.5); tone(1900, 0, 0.05, 'triangle', 0.03); },
    slam: () => { noise(0, 0.22, 160, 1.4); tone(110, 0, 0.25, 'triangle', 0.25, 45); tone(1400, 0, 0.12, 'square', 0.015); },
    click: () => noise(0, 0.03, 3200, 0.4),
    roll: (len) => noise(0, len, 1300, 0.12),
    shake: () => { for (let i = 0; i < 7; i++) noise(i * 0.048, 0.04, 1500 + (i % 3) * 500, 0.35); },
    cup: () => { noise(0, 0.08, 380, 0.8); tone(170, 0, 0.09, 'triangle', 0.1, 90); },
    coin: () => { tone(1568, 0, 0.05, 'square', 0.022); tone(2093, 0.04, 0.12, 'square', 0.022); },
    thumb: () => { tone(784, 0, 0.07, 'triangle', 0.07); tone(1175, 0.08, 0.14, 'triangle', 0.07); },
    laugh: () => { for (let i = 0; i < 4; i++) tone(880 - i * 50, i * 0.09, 0.06, 'triangle', 0.07, 700 - i * 50); },
    finger: () => { tone(150, 0, 0.16, 'sawtooth', 0.04, 110); tone(140, 0.18, 0.2, 'sawtooth', 0.04, 80); },
    cry: () => { tone(700, 0, 0.22, 'triangle', 0.07, 480); tone(560, 0.26, 0.3, 'triangle', 0.07, 330); },
    win: song('win', [[392, 0, 0.14], [523, 0.12, 0.14], [659, 0.24, 0.3]], 'square', 0.045),
    blackjack: song('blackjack', [[392, 0, 0.12], [523, 0.1, 0.12], [659, 0.2, 0.12], [784, 0.3, 0.12], [1047, 0.4, 0.4]], 'square', 0.045),
    lose: song('lose', [[311, 0, 0.18], [277, 0.16, 0.18], [208, 0.32, 0.4]], 'sawtooth', 0.035),
    push: () => tune([[330, 0, 0.12], [330, 0.16, 0.2]], 'triangle', 0.08),
    victory: song('victory', [[392, 0, 0.16], [392, 0.18, 0.08], [392, 0.27, 0.08], [523, 0.36, 0.3], [659, 0.68, 0.16], [784, 0.86, 0.6]], 'square', 0.05),
  });
  BJ.sound = sound;
}
