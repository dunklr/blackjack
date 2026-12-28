# Siebzehn & Vier

Ein Blackjack-Duell in Pixelgrafik gegen vier Gegner, und zwar um Herzen und Spielgold. Echtes Geld kommt nirgends vor. Deine Hand zieht, legt und verteidigt die Karten.

Du wählst den Stil auf dem Startbild und wechselst ihn jederzeit im Spiel mit **Stil**. Die laufende Runde bleibt dabei erhalten.

- **Mittelalter:** Panzerhand, Burg und Schenke, altdeutsche Karten, Goldmünzen.
- **Agenten-Casino:** Smokinghand mit Armbanduhr, Filztisch, französische Karten, Chips. Alle Figuren sind frei erfunden.

## Spielen

Repository herunterladen (**Code → Download ZIP**), entpacken und `index.html` doppelklicken. Es gibt nichts zu installieren und nichts zu bauen.

| Taste | Zug |
|---|---|
| K | Karte ziehen |
| H | Halten |
| D | Doppelschlag (im Casino: Verdoppeln): genau eine Karte, die Hand zählt zwei Herzen |
| T | Teilen: aus zwei gleich hohen Karten werden zwei Hände |

Du hast fünf Herzen. Wer eine Runde verliert, verliert ein Herz, ein Blackjack von dir nimmt dem Gegner zwei. Der Gegner zieht bis 16 und steht ab 17. Besiegst du einen Gegner, nimmst du deine übrigen Herzen mit zum nächsten. Nach einer Niederlage gibt es eine Revanche gegen denselben Gegner, dann wieder mit vollen Herzen. Der Fortschritt bleibt im Browser gespeichert.

### Gold

Du startest mit 100 Gold und setzt vor jeder Runde 10, 25, 50, 100 oder alles (Tasten 1 bis 5). Ein Sieg zahlt 1:1, ein Blackjack 3:2, bei Gleichstand kommt der Einsatz zurück. Doppelschlag und Teilen kosten den Einsatz noch einmal. Besiegte Gegner lassen 50, 75, 100 und 150 Gold da. Ist der Beutel leer, ist das Spiel vorbei: Du fängst beim ersten Gegner mit 100 Gold neu an, nur der Rekord bleibt. Im Casino heißt das Gold Chips, gerechnet wird gleich. Der Stand nach dem Sieg über den letzten Gegner ist dein Ergebnis, das beste bleibt als Rekord stehen.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/engine.js` | Regeln, Herzen und Beute je Gegner, ohne Grafik |
| `js/pixel.js` | Pixel-Zeichner und Farbreihen |
| `js/hands.js` | Spieler- und Gegnerhände als Gelenkmodell |
| `js/rivals.js` | Setzt die Brustbilder der Gegner zusammen |
| `js/cards.js` | Kartenaufbau, Ziffern und Figuren |
| `js/scene.js` | Layout und Zeichenschleife |
| `js/sound.js` | Klänge, im Browser erzeugt |
| `js/main.js` | Ablauf, Animationen, Bedienung, Stilwechsel |
| `js/styles/` | Ein Paket je Stil: Hand, Gegner, Räume, Tisch, Karten, Münzen, Texte |

Alle Grafiken entstehen im Code, es gibt keine Bilddateien.

### Neuer Stil

1. `js/styles/casino.js` kopieren, `id` und `label` ändern und unter der nächsten freien Nummer in `BJ.STYLES` eintragen.
2. Die Datei in `index.html` nach den anderen Stilen einbinden. Der Knopf auf dem Startbild entsteht von selbst.
3. Farben der Bedienung bei Bedarf in `css/style.css` unter `[data-style='…']` anpassen.

Regeltests: `npm test` (Node 22 oder neuer, keine Abhängigkeiten).

## GitHub Pages

Das Spiel ist eine statische Seite und läuft dort ohne Umbau: **Settings → Pages → Deploy from a branch → main, / (root)**.

## Schriften

Jacquard 12, Jersey 10 und Jersey 25, alle unter der SIL Open Font License. Die Lizenztexte liegen in `fonts/`.
