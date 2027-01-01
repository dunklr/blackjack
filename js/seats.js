// Die vier Gegner am Tisch, gemeinsam für Poker, Schocken und Arschloch: Namensschild, Ansage, Marken und Sprechblase.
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
    const seatX = (seat) => (spot ? spot(seat).x : Math.round(scene.L.cx + (seat - 2.5) * scene.L.seatStep));
    // Im Halbkreis sitzen manche dicht am Rand: Breite Schilder rücken so weit herein, dass nichts abgeschnitten wird.
    function put(el, seat, y) {
      const { L } = scene;
      const half = spot && !el.hidden ? el.offsetWidth / 2 / L.u + 1 : 0;
      place(el, Math.max(half, Math.min(L.W - half, seatX(seat))), y);
    }
    return {
      seatX,
      // parts: was unter dem Namen steht
      showPlate(seat, { hidden, parts, active, folded }) {
        const plate = $(plateId + seat);
        plate.hidden = hidden;
        const { name, figure, away } = game.who(seat);
        plate.firstChild.textContent = name || T(game.style().rivals[figure].short);
        plate.classList.toggle('human', !!name);
        plate.lastChild.replaceChildren(...parts, ...(away ? [T(' · weg')] : []));
        plate.classList.toggle('active', active);
        plate.classList.toggle('folded', folded);
        put(plate, seat, spot ? spot(seat).y : scene.L.horizon);
      },
      // text: auf Deutsch, auch fertige Ansagen wie „Auf 20“. So stehen sie im Spielstand, übersetzt wird erst hier.
      showNote(seat, text, y, hidden = !text) {
        const note = $(noteId + seat);
        note.hidden = hidden;
        note.textContent = T(text || '');
        put(note, seat, y);
      },
      // Die Sprechblase hängt über dem, der redet.
      talk(seat, kind, lines) {
        const { L } = scene;
        const edge = L.wide ? 100 : 80;
        const { name, figure } = game.who(seat);
        if (name) return; // Mitspielern legen wir nichts in den Mund.
        scene.speaker = figure;
        $('speech').style.setProperty('--at', Math.max(edge, Math.min(L.W - edge, seatX(seat))));
        say(kind, lines);
      },
    };
  }

  // Kleine Marke am Platz, etwa D, SB, BB oder 1/2
  const seatMark = (kind, text, title) => Object.assign(document.createElement('i'), { className: `mark ${kind}`, textContent: text, title: T(title) });

  Object.assign(BJ, { RIVAL_SEATS: RIVALS, rivalSeats, seatMark });
}
