# Siebzehn & Vier

Ein Blackjack-Duell in Pixelgrafik. Du spielst als Ritter gegen vier Gegner, und zwar um Herzen und Spielgold. Echtes Geld kommt nirgends vor. Deine Panzerhand zieht, legt und verteidigt die Karten.

## Spielen

Repository herunterladen (**Code → Download ZIP**), entpacken und `index.html` doppelklicken. Es gibt nichts zu installieren und nichts zu bauen.

| Taste | Zug |
|---|---|
| K | Karte ziehen |
| H | Halten |
| D | Doppelschlag: genau eine Karte, die Hand zählt zwei Herzen |
| T | Teilen: aus zwei gleich hohen Karten werden zwei Hände |

Du hast fünf Herzen. Wer eine Runde verliert, verliert ein Herz, ein Blackjack von dir nimmt dem Gegner zwei. Der Gegner zieht bis 16 und steht ab 17. Nach einer Niederlage gibt es eine Revanche gegen denselben Gegner. Der Fortschritt bleibt im Browser gespeichert.

### Gold

Du startest mit 100 Gold und setzt vor jeder Runde 10, 25, 50, 100 oder alles (Tasten 1 bis 5). Ein Sieg zahlt 1:1, ein Blackjack 3:2, bei Gleichstand kommt der Einsatz zurück. Doppelschlag und Teilen kosten den Einsatz noch einmal. Besiegte Gegner lassen 50, 75, 100 und 150 Gold da. Ist der Beutel leer, spielst du um die Ehre, und jeder Sieg bringt 10 Gold. Das Gold nach dem Sieg über den Tod ist dein Ergebnis, das beste bleibt als Rekord stehen.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/engine.js` | Regeln, Herzen, Gegnerliste, ohne Grafik |
| `js/pixel.js` | Pixel-Zeichner und Farbreihen |
| `js/hands.js` | Ritterhand und Gegnerhände als Gelenkmodell |
| `js/rivals.js` | Brustbilder der vier Gegner |
| `js/cards.js` | Karten mit Eichel, Laub, Herz und Schellen |
| `js/scene.js` | Layout, Hintergründe, Tisch, Zeichenschleife |
| `js/sound.js` | Klänge, im Browser erzeugt |
| `js/main.js` | Ablauf, Animationen, Bedienung, Sprüche |

Alle Grafiken entstehen im Code, es gibt keine Bilddateien.

Regeltests: `npm test` (Node 22 oder neuer, keine Abhängigkeiten).

## GitHub Pages

Das Spiel ist eine statische Seite und läuft dort ohne Umbau: **Settings → Pages → Deploy from a branch → main, / (root)**.

## Schriften

Jacquard 12 und Jersey 10, beide unter der SIL Open Font License. Die Lizenztexte liegen in `fonts/`.
