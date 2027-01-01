// Die vier Gegner am Tisch, gemeinsam für Poker, Schocken, Arschloch und Mau Mau: Namensschild, Ansage, Marken und Sprechblase.
// Am gemeinsamen Tisch sitzen auf manchen Plätzen Mitspieler, game.who(platz) sagt, wer dort zu sehen ist.
// Regeln, Ablauf und Plätze der Karten oder Würfel bleiben bei den Tischen.
globalThis.BJ = globalThis.BJ || {};
{
  const { T } = BJ;
  const RIVALS = [1, 2, 3, 4]; // Platz 0 bist du
  const $ = (id) => document.getElementById(id);

  // spot: Plätze im Halbkreis (Mitte und Unterkante des Schilds), sonst sitzen alle nebeneinander hinter dem Tisch.
  // box: Element, in das die Schilder kommen. plateId und noteId: Anfang der ids, dahinter folgt der Platz.
  function rivalSeats(game, { box, plateId, noteId, spot }) {
    const { scene, place, say } = game;
    for (const seat of RIVALS) {
      const plate = Object.assign(document.createElement('div'), { className: 'seat', id: plateId + seat });
      plate.append(document.createElement('b'), document.createElement('span'));
      const note = Object.assign(document.createElement('div'), { className: 'note', id: noteId + seat });
      $(box).append(plate, note);
    }
    const here = () => RIVALS.filter((s) => !game.who(s).empty);
    // Sind nicht alle Plätze besetzt, rücken die anderen zur Mitte.
    function seatX(seat) {
      if (spot) return spot(seat).x;
      const list = here();
      const at = list.includes(seat) ? list.indexOf(seat) - (list.length - 1) / 2 : seat - 2.5;
      return Math.round(scene.L.cx + at * scene.L.seatStep);
    }
    // Im Halbkreis sitzen manche dicht am Rand: Breite Schilder rücken so weit herein, dass nichts abgeschnitten wird.
    function put(el, seat, y) {
      const { L } = scene;
      const half = spot && !el.hidden ? el.offsetWidth / 2 / L.u + 1 : 0;
      place(el, Math.max(half, Math.min(L.W - half, seatX(seat))), y);
    }
    return {
      seatX,
      here, // besetzte Plätze der laufenden Runde, ohne dich
      // Wer hinter dem Tisch sitzt
      guests: (list = here()) => list.map((s) => ({ seat: s, index: game.who(s).figure, x: seatX(s) })),
      // parts: was unter dem Namen steht
      showPlate(seat, { hidden, parts, active, folded }) {
        const plate = $(plateId + seat);
        const { name, figure, away, empty } = game.who(seat);
        plate.hidden = hidden || empty;
        plate.firstChild.textContent = name || T(BJ.figureOf(game.style(), figure).short);
        plate.classList.toggle('human', !!name);
        plate.lastChild.replaceChildren(...parts, ...(away ? [T(' · weg')] : []));
        plate.classList.toggle('active', active);
        plate.classList.toggle('folded', folded);
        put(plate, seat, spot ? spot(seat).y : scene.L.horizon);
      },
      // text: auf Deutsch, auch fertige Ansagen wie „Auf 20“. So stehen sie im Spielstand, übersetzt wird erst hier.
      showNote(seat, text, y, hidden = !text) {
        const note = $(noteId + seat);
        note.hidden = hidden || game.who(seat).empty;
        note.textContent = T(text || '');
        put(note, seat, y);
      },
      // Die Sprechblase hängt über dem, der redet.
      talk(seat, kind, lines) {
        const { L } = scene;
        const edge = L.wide ? 100 : 80;
        const { name, figure, empty } = game.who(seat);
        if (name || empty) return; // Mitspielern legen wir nichts in den Mund.
        scene.speaker = figure;
        $('speech').style.setProperty('--at', Math.max(edge, Math.min(L.W - edge, seatX(seat))));
        say(kind, lines);
      },
    };
  }

  // Deine Kartenreihe beim Arschloch und Mau Mau. Im Querformat stehen die Knöpfe rechts davon, siehe style.css.
  const { CARD_W, CARD_H } = BJ;
  // spare: so viel Breite bleibt im Querformat für Menü und Knöpfe frei.
  function cardRow(scene, spare = 100) {
    const { round, min, max, floor, ceil } = Math;
    const rowY = () => { const { L } = scene; return L.wide ? min(L.playerY, L.H - L.foot + 8) : L.playerY; };
    const stepOf = (n) => { const { L } = scene; return n > 1 ? min(CARD_W + 2, floor(((L.wide ? min(250, L.W - spare) : L.W - 10) - CARD_W) / (n - 1))) : 0; };
    const widthOf = (n) => stepOf(n) * (n - 1) + CARD_W;
    // Im Querformat liegt deine Hand zwischen Karten und Knöpfen. Ist es eng, rücken die Karten dafür nach links, aber nicht unter das Menü.
    const handLeft = () => { const { L } = scene; return min(L.cx + 128, L.W - 6 - max(57, ceil(99 / L.u)) - 52); };
    function rowX(n) {
      const { L } = scene;
      const mid = L.cx - widthOf(n) / 2;
      return round(L.wide ? max(40, min(mid, handLeft() - 3 - widthOf(n))) : mid);
    }
    return {
      rowY, stepOf,
      handSpot: (i, n) => ({ x: rowX(n) + i * stepOf(n), y: rowY() }),
      // Karte i von n eines Gegners, der bei x sitzt
      rivalSpot(x, i, n) {
        const { L } = scene;
        const step = n > 1 ? min(L.wide ? 6 : 4, floor((L.seatStep - 2 - CARD_W) / (n - 1) * 4) / 4) : 0;
        return { x: round(x - (step * (n - 1) + CARD_W) / 2 + i * step), y: L.dealerY };
      },
      // Wo deine Hand ruht, wenn n Karten daliegen
      park(n) {
        const { L } = scene;
        return L.wide ? { x: max(handLeft(), rowX(n) + widthOf(n) + 3), y: rowY() + 26 } : { x: L.cx + 62, y: rowY() + CARD_H + 10 };
      },
    };
  }

  // Kleine Marke am Platz, etwa D, SB, BB oder 1/2
  const seatMark = (kind, text, title) => Object.assign(document.createElement('i'), { className: `mark ${kind}`, textContent: text, title: T(title) });

  Object.assign(BJ, { RIVAL_SEATS: RIVALS, rivalSeats, cardRow, seatMark });
}
