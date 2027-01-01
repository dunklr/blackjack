// Hintergrundmusik: vier eigene Stücke, als Noten notiert und im Browser zu einer Schleife ausgerechnet.
globalThis.BJ = globalThis.BJ || {};
// Alles steckt in einer Funktion, damit sound.js sie als Text in einen Worker geben kann. Das Spiel ruckelt dann nicht.
BJ.studio = function studio() {
  const RATE = 22050;
  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const { sin, cos, exp, PI, min, max, floor, round } = Math;

  // „Eb5“ → Frequenz
  function pitch(name) {
    const [, n, sign, octave] = /^([A-G])([b#]?)(\d)$/.exec(name);
    return 440 * 2 ** ((STEP[n] + (sign === 'b' ? -1 : sign === '#' ? 1 : 0) + (Number(octave) - 4) * 12 - 9) / 12);
  }
  // „D5:2 r:1“ → [{ f, at, len }], gerechnet in Achteln
  function melody(text) {
    let at = 0;
    const out = [];
    for (const word of text.replaceAll('|', ' ').split(/\s+/).filter(Boolean)) {
      const [name, len] = word.split(':');
      if (name !== 'r') out.push({ f: pitch(name), at, len: Number(len) });
      at += Number(len);
    }
    return { notes: out, length: at };
  }

  // Fester Zufall, damit das Stück auf jedem Gerät gleich klingt
  function dice(seed) {
    let a = seed;
    return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; };
  }

  // Leinwand für Klang: Was über das Ende hinausklingt, landet am Anfang. So hört man die Naht nicht.
  class Tape {
    constructor(seconds) {
      this.n = round(seconds * RATE);
      this.l = new Float32Array(this.n);
      this.r = new Float32Array(this.n);
    }
    // wave liefert die Probe zur Zeit i. pan: -1 links bis 1 rechts
    add(at, seconds, vol, pan, wave) {
      const from = round(at * RATE);
      const count = floor(seconds * RATE);
      const left = vol * cos((pan + 1) * PI / 4);
      const right = vol * sin((pan + 1) * PI / 4);
      const fade = min(count, 400); // weiches Ende
      for (let i = 0; i < count; i++) {
        const v = wave(i) * min(1, (count - i) / fade);
        const k = (from + i + this.n) % this.n;
        this.l[k] += v * left;
        this.r[k] += v * right;
      }
    }
    // Kleiner Raum: ein paar gedämpfte Rückwürfe, über Kreuz und verschieden spät
    room(amount, taps) {
      const dry = [this.l.slice(), this.r.slice()];
      [this.r, this.l].forEach((side, k) => {
        for (const [t, g] of taps) {
          const d = round((t + k * 0.0071) * RATE);
          let low = 0;
          for (let i = 0; i < this.n; i++) {
            low += (dry[k][(i - d + this.n) % this.n] - low) * 0.35;
            side[i] += low * g * amount;
          }
        }
      });
    }
    // Auf feste Lautstärke bringen, Spitzen weich begrenzen
    finish(loud) {
      let sum = 0;
      for (let i = 0; i < this.n; i++) sum += this.l[i] ** 2 + this.r[i] ** 2;
      const gain = loud / Math.sqrt(sum / this.n / 2);
      for (const side of [this.l, this.r]) for (let i = 0; i < this.n; i++) side[i] = Math.tanh(side[i] * gain);
      return this;
    }
  }

  // --- Instrumente ---
  // Gezupfte Saite (Karplus-Strong). bright 0..1, hold: wie lange sie klingt
  function pluck(tape, rnd, f, at, seconds, vol, pan, bright = 0.5, hold = 0.996) {
    const size = RATE / f - 0.5; // der Tiefpass verzögert um eine halbe Probe
    const whole = floor(size);
    const part = size - whole;
    const line = new Float32Array(whole + 1);
    let low = 0;
    for (let i = 0; i <= whole; i++) { low += (rnd() * 2 - 1 - low) * (0.25 + bright * 0.6); line[i] = low; }
    // Anschlag nicht in der Mitte der Saite
    const bridge = max(1, floor(whole * 0.18));
    const string = line.map((v, i) => v - line[(i + bridge) % (whole + 1)] * 0.7);
    let k = 0;
    let last = 0;
    tape.add(at, seconds, vol, pan, () => {
      const a = string[k];
      const b = string[(k + 1) % (whole + 1)];
      const out = a * part + b * (1 - part);
      const next = (out + last) * 0.5 * hold;
      last = out;
      string[k] = next;
      k = (k + 1) % (whole + 1);
      return out;
    });
  }
  // Blockflöte: fast reiner Ton, etwas Luft, Vibrato setzt spät ein
  function flute(tape, rnd, f, at, seconds, vol, pan) {
    let phase = 0;
    let air = 0;
    const len = seconds + 0.08;
    tape.add(at, len, vol, pan, (i) => {
      const t = i / RATE;
      const vib = 1 + 0.005 * sin(2 * PI * 5.1 * t) * min(1, max(0, t - 0.25) * 4);
      phase += 2 * PI * f * vib / RATE;
      air += (rnd() * 2 - 1 - air) * 0.3;
      const env = min(1, t / 0.045) * min(1, max(0, len - t) / 0.09);
      return (sin(phase) + 0.16 * sin(2 * phase) + 0.07 * sin(3 * phase) + air * 0.05) * env;
    });
  }
  // Rhodes-artiges E-Piano: ein Glöckchen moduliert den Grundton
  function rhodes(tape, f, at, seconds, vol, pan) {
    const w = 2 * PI * f / RATE;
    const len = seconds + 0.25;
    tape.add(at, len, vol, pan, (i) => {
      const t = i / RATE;
      const env = min(1, t / 0.008) * exp(-t * 1.5) * min(1, max(0, len - t) / 0.25);
      return sin(w * i + sin(w * i) * 0.9 * exp(-t * 3) + sin(w * 7 * i) * 0.12 * exp(-t * 14)) * env * (1 + 0.12 * sin(2 * PI * 4.2 * t));
    });
  }
  // Vibraphon mit drehenden Klappen
  function vibes(tape, f, at, seconds, vol, pan) {
    const w = 2 * PI * f / RATE;
    const len = seconds + 0.9;
    tape.add(at, len, vol, pan, (i) => {
      const t = i / RATE;
      const env = min(1, t / 0.004) * exp(-t * 1.9) * min(1, max(0, len - t) / 0.4);
      return (sin(w * i) + 0.22 * sin(w * 3.99 * i) * exp(-t * 6) + 0.08 * sin(w * 9.9 * i) * exp(-t * 22)) * env * (1 + 0.28 * sin(2 * PI * 5.2 * t));
    });
  }
  // Kontrabass: runde Saite mit ein wenig Holz. Obertöne tragen ihn auch auf kleinen Lautsprechern.
  function bass(tape, f, at, seconds, vol) {
    const w = 2 * PI * f / RATE;
    const len = seconds + 0.06;
    tape.add(at, len, vol, 0, (i) => {
      const t = i / RATE;
      const env = min(1, t / 0.006) * exp(-t * 2.4) * min(1, max(0, len - t) / 0.06);
      return (sin(w * i) + 0.55 * sin(2 * w * i) * exp(-t * 3) + 0.3 * sin(3 * w * i) * exp(-t * 6) + 0.12 * sin(5 * w * i) * exp(-t * 14)) * env;
    });
  }
  // Trommelfell: Ton, der absackt, plus Anschlag
  function drum(tape, rnd, at, vol, f, pan = 0) {
    let phase = 0;
    let low = 0;
    tape.add(at, 0.32, vol, pan, (i) => {
      const t = i / RATE;
      phase += 2 * PI * f * (1 + 0.7 * exp(-t * 32)) / RATE;
      low += (rnd() * 2 - 1 - low) * 0.25;
      return sin(phase) * exp(-t * 13) + low * 0.8 * exp(-t * 60);
    });
  }
  // Besen, Schellen, Knistern: gefiltertes Rauschen
  function hiss(tape, rnd, at, seconds, vol, pan, swell = 0) {
    let low = 0;
    let old = 0;
    tape.add(at, seconds, vol, pan, (i) => {
      const t = i / RATE;
      const white = rnd() * 2 - 1;
      low += (white - low) * 0.55;
      const high = low - old;
      old = low;
      return high * (swell ? min(1, t / swell) : 1) * exp(-max(0, t - swell) * 5 / seconds);
    });
  }

  // --- Taverne: gemütlicher Tanz im 6/8, d-dorisch. Laute, Flöte, Bass, Rahmentrommel, Kaminfeuer ---
  function tavern() {
    const rnd = dice(11);
    const E = 0.232; // ein Achtel
    const A = 'D5:2 E5:1 F5:2 E5:1 | E5:2 D5:1 C5:3 | D5:1 E5:1 F5:1 A5:2 G5:1 | E5:3 A4:3 | F5:2 G5:1 A5:2 F5:1 | G5:2 E5:1 C5:2 E5:1 | F5:1 E5:1 D5:1 E5:1 C5:1 A4:1';
    const B = 'B5:2 A5:1 G5:2 B5:1 | A5:3 F5:2 D5:1 | E5:1 F5:1 G5:1 C6:2 B5:1 | A5:4 r:2 | B5:1 A5:1 G5:1 D5:2 G5:1 | A5:2 G5:1 F5:2 C5:1 | E5:1 F5:1 E5:1 C5:2 B4:1';
    const C = 'A4:6 | F4:3 A4:3 | G4:6 | E4:3 G4:3 | A4:3 C5:3 | B4:3 D5:3 | C5:3 B4:3 | A4:4 C5:2';
    const first = `${A} | D5:4 r:2`;
    const again = `${A} | D5:3 A5:3`;
    const parts = [first, again, `${B} | D5:4 r:2`, `${B} | D5:3 r:3`, C, first];
    const chordsA = ['D', 'C', 'D', 'A', 'F', 'C', 'A', 'D'];
    const chordsB = ['G', 'D', 'C', 'A', 'G', 'F', 'A', 'D'];
    const chordsC = ['D', 'D', 'C', 'C', 'F', 'G', 'A', 'A'];
    const plan = [chordsA, chordsA, chordsB, chordsB, chordsC, chordsA];
    // Bass, dann Zerlegung von unten nach oben
    const CHORD = {
      D: ['D3', 'A3', 'D4', 'F4'], C: ['C3', 'G3', 'C4', 'E4'], A: ['A2', 'A3', 'C4', 'E4'],
      F: ['F2', 'A3', 'C4', 'F4'], G: ['G2', 'G3', 'B3', 'D4'],
    };
    const bar = 6 * E;
    const tape = new Tape(parts.length * 8 * bar);
    parts.forEach((text, p) => {
      const at = p * 8 * bar;
      const quiet = p === 4;
      const lead = melody(text);
      for (const n of lead.notes) {
        const t = at + n.at * E + rnd() * 0.012;
        const accent = n.at % 3 === 0 ? 1 : 0.82;
        const long = max(0.5, n.len * E + 0.45);
        if (p !== 1 && p !== 3) pluck(tape, rnd, n.f, t, long, 0.62 * accent, -0.25, 0.6, 0.997);
        // Doppelsaitiger Chor wie bei einer Laute
        if (!quiet) pluck(tape, rnd, n.f / 2, t + 0.008, long, 0.26 * accent, -0.35, 0.4, 0.996);
        if (p === 1 || p === 3 || quiet) flute(tape, rnd, n.f * (quiet ? 2 : 1), t, n.len * E * 0.94, quiet ? 0.055 : 0.13 * accent, 0.3);
      }
      plan[p].forEach((name, b) => {
        const t = at + b * bar;
        const [low, ...rest] = CHORD[name].map(pitch);
        pluck(tape, rnd, low, t, 1.3, 0.75, 0, 0.25, 0.997);
        if (!quiet) pluck(tape, rnd, low * 1.5, t + 3 * E, 0.7, 0.42, 0, 0.2, 0.995);
        const order = quiet ? [0, 1, 2, 1, 2, 1] : [null, 0, 1, null, 2, 1];
        order.forEach((k, i) => { if (k !== null) pluck(tape, rnd, rest[k], t + i * E + rnd() * 0.01, 0.9, (quiet ? 0.34 : 0.27) * (0.9 + rnd() * 0.2), 0.35, 0.45, 0.995); });
        if (!quiet) {
          drum(tape, rnd, t, 0.32, 82);
          drum(tape, rnd, t + 3 * E, 0.17, 104);
          if (p > 0) { hiss(tape, rnd, t + 2 * E, 0.07, 0.10, 0.5); hiss(tape, rnd, t + 5 * E, 0.09, 0.15, 0.5); }
        } else drum(tape, rnd, t, 0.13, 78);
      });
    });
    // Das Feuer knackt vor sich hin
    for (let t = 0; t < tape.n / RATE; t += 0.12 + rnd() * 0.9) hiss(tape, rnd, t, 0.008 + rnd() * 0.02, 0.10 + rnd() ** 3 * 0.35, rnd() * 1.6 - 0.8);
    tape.room(0.5, [[0.019, 0.4], [0.031, 0.34], [0.047, 0.28], [0.071, 0.2], [0.103, 0.13]]);
    return tape.finish(0.1);
  }

  // --- Casino: Bossa nova zu später Stunde, Es-Dur und c-Moll. Vibraphon, E-Piano, Kontrabass, Besen ---
  function lounge() {
    const rnd = dice(7);
    const E = 60 / 116 / 2;
    const A = 'C5:3 Eb5:1 G5:4 | F5:3 D5:1 C5:4 | Bb4:2 D5:2 F5:3 Eb5:1 | G5:3 Eb5:3 r:2 | Ab4:1 C5:1 Eb5:2 G5:3 F5:1 | F5:2 D5:1 B4:1 Ab4:4 | G4:2 C5:2 Eb5:1 D5:3';
    const B = 'Eb5:3 G5:1 Bb5:4 | Ab5:2 F5:2 Eb5:1 B4:3 | D5:2 F5:2 Bb5:3 G5:1 | E5:3 Db5:1 Bb4:4 | C5:1 Eb5:1 Ab5:2 G5:3 Eb5:1 | D5:3 C5:1 D5:4 | F5:2 D5:2 C5:2 Ab4:2 | B4:2 D5:2 F5:4';
    const parts = [`${A} | r:4 G5:1 F5:1 Eb5:1 C5:1`, `${A} | C5:5 r:3`, B, `${A} | C5:5 r:3`];
    // Grundton, Quinte, dann die Töne der rechten Hand
    const CHORD = {
      Fm9: 'F2 C3 Eb4 G4 Ab4 C5', Bb13: 'Bb2 F2 D4 G4 Ab4 C5', Eb9: 'Eb2 Bb2 D4 F4 G4 Bb4', Cm9: 'C3 G2 Eb4 G4 Bb4 D5', G7: 'G2 D3 F4 Ab4 B4 D5', Cm6: 'C3 G2 Eb4 G4 A4 D5',
      Ab9: 'Ab2 Eb3 C4 Eb4 G4 Bb4', Db9: 'Db3 Ab2 F4 Ab4 B4 Eb5', Gm7: 'G2 D3 F4 Bb4 D5', C7: 'C3 G2 E4 Bb4 Db5', Dm7: 'D3 Ab2 F4 Ab4 C5',
    };
    const chordsA = ['Fm9', 'Bb13', 'Eb9', 'Cm9', 'Fm9', 'G7', 'Cm9', 'Cm6'];
    const plan = [chordsA, chordsA, ['Ab9', 'Db9', 'Gm7', 'C7', 'Fm9', 'Bb13', 'Dm7', 'G7'], chordsA];
    const bar = 8 * E;
    const tape = new Tape(parts.length * 8 * bar);
    parts.forEach((text, p) => {
      const at = p * 8 * bar;
      for (const n of melody(text).notes) {
        // Ein Hauch zu spät, wie es sich um diese Uhrzeit gehört
        vibes(tape, n.f, at + n.at * E + 0.012 + rnd() * 0.012, n.len * E, 0.27 * (n.len > 1 ? 1 : 0.8), 0.25);
      }
      plan[p].forEach((name, b) => {
        const t = at + b * bar;
        const [root, fifth, ...hand] = CHORD[name].split(' ').map(pitch);
        bass(tape, root, t, 3 * E, 0.42);
        bass(tape, root, t + 3 * E, E, 0.22);
        bass(tape, fifth, t + 4 * E, 3 * E, 0.38);
        bass(tape, fifth, t + 7 * E, E, 0.2);
        // Bossa-Griffe, jeder zweite Takt anders
        for (const [k, len] of b % 2 ? [[1, 2], [4, 1.5], [6, 2]] : [[0, 2], [3, 1.5], [6, 2]]) {
          hand.forEach((f, i) => rhodes(tape, f, t + k * E + i * 0.006, len * E, 0.075, -0.3 + i * 0.08));
        }
        for (let i = 0; i < 8; i++) hiss(tape, rnd, t + i * E, 0.06, (i % 2 ? 0.2 : 0.12) * (0.85 + rnd() * 0.3), 0.4);
        // Besen auf der Trommel, leiser Rand im Clave-Muster
        for (const k of [2, 6]) hiss(tape, rnd, t + k * E - 0.03, 0.2, 0.2, -0.2, 0.05);
        for (const k of b % 2 ? [2, 4] : [0, 3, 6]) drum(tape, rnd, t + k * E, 0.045, 640, -0.4);
      });
    });
    tape.room(0.45, [[0.023, 0.36], [0.037, 0.32], [0.059, 0.26], [0.089, 0.2], [0.131, 0.14], [0.173, 0.09]]);
    return tape.finish(0.1);
  }

  // --- Instrumente der Raumstation ---
  // Weiche Fläche: zwei leicht verstimmte Töne je Seite, langsam ein- und ausgeblendet
  function pad(tape, f, at, seconds, vol) {
    const len = seconds + 1.2;
    for (const [pan, tune] of [[-0.8, 0.9972], [0.8, 1.0031]]) {
      const w = 2 * PI * f * tune / RATE;
      tape.add(at, len, vol, pan, (i) => {
        const t = i / RATE;
        const env = min(1, t / 0.9) * min(1, max(0, len - t) / 1.2);
        const open = 0.45 + 0.25 * sin(2 * PI * 0.13 * (at + t)); // der Klang öffnet und schließt sich
        return (sin(w * i) + open * sin(2 * w * i) + open * open * 0.6 * sin(3 * w * i)) * env;
      });
    }
  }
  // Glasiger Rechnerton mit Echo, das von Seite zu Seite springt
  function blip(tape, f, at, seconds, vol, pan, echo) {
    const w = 2 * PI * f / RATE;
    for (let k = 0; k < 4; k++) {
      tape.add(at + k * echo, seconds + 0.2, vol * 0.45 ** k, k % 2 ? -pan : pan, (i) => {
        const t = i / RATE;
        return sin(w * i + 1.4 * exp(-t * 9) * sin(2 * w * i)) * min(1, t / 0.004) * exp(-t * 6);
      });
    }
  }
  // Gleitende Leitstimme, erinnert an singendes Glas
  function glass(tape, from, f, at, seconds, vol) {
    let phase = 0;
    const len = seconds + 0.25;
    tape.add(at, len, vol, 0.15, (i) => {
      const t = i / RATE;
      const slide = f * (from / f) ** exp(-t * 22);
      phase += 2 * PI * slide * (1 + 0.006 * sin(2 * PI * 4.7 * t) * min(1, t * 2)) / RATE;
      return (sin(phase) + 0.12 * sin(2 * phase)) * min(1, t / 0.05) * min(1, max(0, len - t) / 0.25);
    });
  }

  // --- Raumstation: ruhig schwebend in fis-Moll. Flächen, Rechnertöne mit Echo, gleitende Stimme, tiefer Puls ---
  function orbit() {
    const rnd = dice(23);
    const E = 60 / 88 / 2;
    const A = 'C#5:5 E5:3 | F#5:3 E5:1 B4:4 | A4:2 B4:2 C#5:4 | G#4:6 r:2 | F#4:2 A4:2 E5:4 | D#5:3 C#5:1 B4:4 | A4:3 G#4:3 B4:2';
    const B = 'A5:4 G#5:2 E5:2 | F#5:6 r:2 | E5:2 F#5:1 E5:1 C#5:4 | D5:3 B4:3 r:2 | A5:3 B5:1 G#5:4 | F#5:2 E5:2 C#5:4 | B4:3 D5:3 C#5:2 | E#5:6 r:2'.replace('E#5', 'F5');
    const parts = [null, `${A} | F#4:6 r:2`, B, `${A} | F#4:6 r:2`];
    // Bass, dann die Fläche
    const CHORD = {
      'F#m': 'F#2 A3 C#4 E4 G#4', D: 'D2 A3 C#4 F#4', A: 'A2 G#3 C#4 E4', E: 'E2 G#3 B3 F#4',
      B: 'B2 A3 D#4 F#4', Bm: 'B2 A3 D4 F#4', 'C#': 'C#2 G#3 B3 F4',
    };
    const chordsA = ['F#m', 'E', 'D', 'E', 'F#m', 'B', 'D', 'F#m'];
    const plan = [chordsA, chordsA, ['D', 'D', 'A', 'Bm', 'D', 'A', 'Bm', 'C#'], chordsA];
    const bar = 8 * E;
    const tape = new Tape(parts.length * 8 * bar);
    parts.forEach((text, p) => {
      const at = p * 8 * bar;
      let before = 0;
      for (const n of text ? melody(text).notes : []) {
        glass(tape, before || n.f, n.f, at + n.at * E, n.len * E * 0.95, 0.12);
        before = n.f;
      }
      plan[p].forEach((name, b) => {
        const t = at + b * bar;
        const [root, ...tones] = CHORD[name].split(' ').map(pitch);
        tones.forEach((f) => pad(tape, f, t, bar, 0.045));
        for (const [k, len, vol] of [[0, 3, 0.3], [3, 2, 0.17], [6, 2, 0.21]]) bass(tape, root, t + k * E, len * E, vol);
        // Rechnertöne steigen und fallen, in jedem Takt etwas anders
        [0, 1, 2, 3, 2, 1].forEach((k, i) => {
          if (rnd() < 0.2) return;
          blip(tape, tones[k % tones.length] * 2, t + [0, 1, 2.5, 4, 5, 6.5][i] * E, 0.35, 0.075, i % 2 ? 0.6 : -0.5, 1.5 * E);
        });
        if (p) {
          drum(tape, rnd, t, 0.2, 58);
          drum(tape, rnd, t + 5 * E, 0.1, 58);
          for (const k of [2, 6]) hiss(tape, rnd, t + k * E, 0.12, 0.1, 0.3, 0.02);
        }
      });
    });
    tape.room(0.7, [[0.041, 0.36], [0.067, 0.33], [0.103, 0.29], [0.157, 0.24], [0.229, 0.19], [0.313, 0.14]]);
    return tape.finish(0.1);
  }

  // Ziehharmonika: zwei leicht verstimmte Zungen, der Balg drückt und lässt nach
  function squeeze(tape, f, at, seconds, vol, pan) {
    const len = seconds + 0.05;
    const reeds = [0.9975, 1.0035].map((k) => 2 * PI * f * k / RATE);
    tape.add(at, len, vol, pan, (i) => {
      const t = i / RATE;
      const env = min(1, t / 0.035) * min(1, max(0, len - t) / 0.06) * (0.82 + 0.18 * sin(PI * min(1, t / len)));
      let v = 0;
      for (const w of reeds) v += sin(w * i) + 0.5 * sin(2 * w * i) + 0.36 * sin(3 * w * i) + 0.16 * sin(4 * w * i) + 0.1 * sin(5 * w * i);
      return v * 0.5 * env;
    });
  }
  // Geige: obertonreich, der Bogen setzt weich an, Vibrato kommt spät
  function fiddle(tape, rnd, f, at, seconds, vol, pan) {
    const len = seconds + 0.06;
    let phase = 0;
    let bow = 0;
    tape.add(at, len, vol, pan, (i) => {
      const t = i / RATE;
      phase += 2 * PI * f * (1 + 0.006 * sin(2 * PI * 5.6 * t) * min(1, max(0, t - 0.18) * 5)) / RATE;
      bow += (rnd() * 2 - 1 - bow) * 0.4;
      const env = min(1, t / 0.06) * min(1, max(0, len - t) / 0.08);
      return (sin(phase) + 0.62 * sin(2 * phase) + 0.42 * sin(3 * phase) + 0.2 * sin(4 * phase) + 0.16 * sin(5 * phase) + bow * 0.06) * env;
    });
  }
  // Holz ächzt: kurze Rucke, die erst schneller und dann langsamer werden
  function creak(tape, rnd, at, seconds, vol, pan) {
    let phase = 0;
    let ring = 0;
    let speed = 0;
    const tune = 0.075 + rnd() * 0.05;
    tape.add(at, seconds, vol, pan, (i) => {
      const t = i / RATE / seconds;
      phase += (26 + 46 * sin(PI * t)) / RATE;
      let push = 0;
      if (phase >= 1) { phase -= 1; push = 0.7 + rnd() * 0.6; }
      speed += push * 0.2 - ring * tune * tune - speed * 0.02;
      ring += speed;
      return ring * sin(PI * t);
    });
  }

  // --- Piratenschiff: Seemannslied im Viervierteltakt, e-Moll und G-Dur. Ziehharmonika, Geige, Bass, Stampfen, Wellen ---
  function shanty() {
    const rnd = dice(23);
    const E = 0.252;
    const A = 'E4:2 G4:1 A4:1 B4:3 A4:1 | A4:1 G4:1 F#4:2 D4:4 | E4:2 G4:1 A4:1 B4:2 E5:2 | D5:1 B4:1 A4:2 B4:4 | C5:3 B4:1 A4:2 G4:2 | B4:2 D5:2 B4:1 A4:1 G4:2 | F#4:2 A4:2 G4:1 F#4:1 D4:2 | E4:6 r:2';
    const B = 'D5:3 D5:1 E5:2 D5:2 | B4:1 A4:1 F#4:2 A4:4 | C5:2 E5:2 D5:1 C5:1 G4:2 | B4:3 A4:1 G4:4 | E5:3 D5:1 B4:2 G4:2 | A4:1 B4:1 C5:2 E5:4 | D5:2 C5:1 A4:1 F#4:2 A4:2 | E4:6 r:2';
    const C = 'B4:8 | A4:4 F#4:4 | G4:8 | E4:4 D4:4 | E4:4 G4:4 | A4:4 C5:4 | B4:6 A4:2 | B4:6 r:2';
    const parts = [A, B, C, A, B];
    const chordsA = ['Em', 'D', 'Em', 'Bm', 'C', 'G', 'D', 'Em'];
    const chordsB = ['G', 'D', 'C', 'G', 'Em', 'C', 'D', 'Em'];
    const chordsC = ['Em', 'D', 'C', 'G', 'C', 'Am', 'D', 'Bm'];
    const plan = [chordsA, chordsB, chordsC, chordsA, chordsB];
    // Grundton, Quinte, dann der Griff
    const CHORD = {
      Em: 'E2 B2 E3 G3 B3', D: 'D3 A2 F#3 A3 D4', Bm: 'B2 F#2 D3 F#3 B3', C: 'C3 G2 E3 G3 C4', G: 'G2 D3 D3 G3 B3', Am: 'A2 E3 E3 A3 C4',
    };
    const bar = 8 * E;
    const tape = new Tape(parts.length * 8 * bar);
    parts.forEach((text, p) => {
      const at = p * 8 * bar;
      const quiet = p === 2;
      for (const n of melody(text).notes) {
        // Achtel leicht schaukelnd: die zweite kommt etwas später
        const t = at + (n.at + (n.at % 2 ? 0.16 : 0)) * E + rnd() * 0.012;
        const len = n.len * E * 0.9;
        const accent = n.at % 4 === 0 ? 1 : 0.84;
        if (!quiet) squeeze(tape, n.f, t, len, 0.17 * accent, -0.25);
        if (quiet || p > 2) fiddle(tape, rnd, n.f * (quiet ? 1 : 2), t + 0.01, len, (quiet ? 0.13 : 0.05) * accent, 0.35);
      }
      plan[p].forEach((name, b) => {
        const t = at + b * bar;
        const [root, fifth, ...hand] = CHORD[name].split(' ').map(pitch);
        bass(tape, root, t, 3 * E, 0.42);
        bass(tape, fifth, t + 4 * E, 3 * E, 0.36);
        if (quiet) { for (const f of hand) squeeze(tape, f, t, 7.6 * E, 0.035, -0.3); return; }
        for (const k of [2, 6]) for (const f of hand) squeeze(tape, f, t + k * E, E * 0.7, 0.05, -0.35);
        // Stiefel auf Planken, dazu Hände
        drum(tape, rnd, t, 0.34, 66, -0.1);
        drum(tape, rnd, t + 4 * E, 0.26, 66, 0.1);
        if (p !== 0) for (const k of [2, 6]) hiss(tape, rnd, t + k * E, 0.09, 0.26, 0.3);
      });
    });
    const total = tape.n / RATE;
    // Wellen rollen an der Bordwand entlang, das Schiff ächzt
    const waves = round(total / 7.5);
    for (let k = 0; k < waves; k++) {
      let low = 0;
      const len = 7;
      tape.add((k * total) / waves, len, 0.5, k % 2 ? 0.6 : -0.6, (i) => { low += (rnd() * 2 - 1 - low) * 0.05; return low * sin((PI * i) / (len * RATE)) ** 2; });
    }
    for (let t = 3; t < total - 2; t += 6 + rnd() * 7) creak(tape, rnd, t, 0.7 + rnd() * 0.6, 0.012, rnd() * 1.6 - 0.8);
    tape.room(0.4, [[0.017, 0.4], [0.029, 0.33], [0.043, 0.26], [0.067, 0.18]]);
    return tape.finish(0.1);
  }

  return { RATE, mittelalter: tavern, casino: lounge, raumstation: orbit, piraten: shanty };
};
