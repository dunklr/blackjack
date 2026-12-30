# Bereinigung des Quellcodes

Stand 30.12.2026. Ausgangspunkt ist `blackjack-spiel-korrigiert.zip` (SHA-256 beginnt mit c2dfa7757e9f), sie blieb unverändert. Spielregeln, Texte, Bedienung, Klang, Aussehen und Spielstände sind gleich geblieben. `PROTOKOLL.md` beschreibt weiter die Korrekturen aus Schritt 1.

**Diese Fassung enthält zusätzlich den Blackjack-Stapel, der den Gang ins Menü übersteht (T2).** Das kam nach der Bereinigung dazu und steht im Nachtrag von `PROTOKOLL.md`. Alles hier Folgende beschreibt den Stand davor.

## 1. Entfernt

| Datei | Was | Warum das gefahrlos geht |
|---|---|---|
| js/main.js | Funktion `rivalNow()` | Kein Aufruf. Die Funktion steht in einem Block und ist von außen, auch über `BJ`, nicht erreichbar. |
| js/main.js | Variable `L` in `showTotals()` | Wurde gesetzt und nie gelesen. |
| js/main.js, js/scene.js | Karte in der Gegnerhand (`rivalHand.card`) samt drei Abfragen, dazu `rivalHand.pose` | Die Karte war immer `null`, niemand setzte sie. Die Haltung war immer `pinch`. |
| js/scene.js | Zweites Bild der Gegnerhand (`flat`) | Wurde für jeden Gegner gezeichnet und nie angezeigt. |
| js/scene.js | Lokale Bindung `kit` in `setRival()` | Nie gelesen. `this.kit` ist unberührt. |
| js/main.js | CSS-Variable `--player-y` | Wurde gesetzt, aber weder CSS noch JavaScript lesen sie. |
| js/poker.js | Getter `alive` | Weder Blindlogik noch Tische noch Tests rufen ihn auf. |
| js/schock.js | Parameter `max` in `run()` | Nie gelesen. Beide Aufrufe sind angepasst: `run()` und `run(solver(...))`. Alle Gegnerzüge im Vergleich sind gleich. |
| js/schocktable.js | `L` und die Prüfung `&& L` in `shake()` | Das Layout steht an dieser Stelle immer, die Prüfung war immer wahr. |
| js/styles/casino.js | Lokale Referenz `textured`, letzter Parameter `v` bei Kralls Schulterstück | Nie gelesen. Die gemeinsame Funktion `textured` bleibt, Hände und Mittelalter brauchen sie. |

In js/styles/mittelalter.js heißen drei ungenutzte Positionsparameter jetzt `_u` und `_v`. Die Reihenfolge ist gleich.

## 2. Zusammengeführt

| Neu | Ersetzt | Bemerkung |
|---|---|---|
| js/seats.js | Aufbau der Namensschilder, Ansagen, Marken, Platzberechnung und Sprechblase, je einmal in js/pokertable.js und js/schocktable.js | Eingebunden vor den beiden Tischen, läuft per Doppelklick. Ablauf und Regeln bleiben getrennt. |
| `stackSpot()` in js/scene.js | Dieselbe Rechnung für Münzstapel in js/scene.js und js/pokertable.js | |
| `whole()` aus js/engine.js | Drei eigene Fassungen in js/main.js, js/pokertable.js, js/schocktable.js und Einzelprüfungen in js/table.js | Grenzen je Spiel unverändert. |
| css/style.css | Je zwei Regeln für `.narrow #ranks` und die Casino-Überschrift | Berechnetes Aussehen gleich. |

**Laden und Speichern:** Lesen, Schreiben und Fehlerhinweis stehen schon seit Schritt 1 nur einmal in js/main.js (`load`, `keep`), alle Spiele nutzen sie. Was je Spiel noch da ist, sind eigene Standardwerte, Prüfungen und Rücksetzregeln. Die habe ich bewusst nicht zusammengelegt. Das Ein- und Ausblenden der Statusmeldungen ist je eine Zeile, ein Helfer hätte nichts vereinfacht.

## 3. Vorher und nachher

| | vorher | nachher |
|---|---|---|
| Statische Warnungen (ESLint 9) | 9 | 0 |
| JavaScript-Dateien | 19 | 20 |
| Zeilen JavaScript, CSS und HTML | 6.956 | 6.958 |
| Größe dieser Dateien | 343.720 Byte | 343.468 Byte |
| js/pokertable.js | 562 Zeilen | 534 Zeilen |
| js/schocktable.js | 639 Zeilen | 620 Zeilen |
| Regeltests | 96 von 96 | 96 von 96 |
| Browsertests | 29 von 29, siehe unten | 29 von 29 |

Der Code ist also nicht kürzer geworden. Die Doppelungen sind weg, dafür kamen die gemeinsame Datei und ihre Erklärungen dazu.

### Vergleich beider Versionen

- **Regeln:** 141.463 Zwischenstände mit gleicher Zufallsfolge, alle gleich. Blackjack 53.896, Roulette 19.540, Poker 45.796, Schocken 22.231. Verglichen wurden Karten, Würfel, Guthaben, Herzen, Chips, Plätze, Nebentöpfe, Deckel, Gewinner, Gegnerzüge, gespeicherte Runden und die Zahl der Zufallsaufrufe.
- **Browser:** 43 Abläufe mit 2.140 Zuständen, alle gleich: Text und Aufbau der Oberfläche, Lage und Aussehen der Elemente, jeder Bildpunkt der Spielfläche, Spielstände (mit Serie und Rekord) und Zufallsaufrufe. Alle vier Spiele in beiden Designs, Querformat, Hochformat und Handy quer, jeweils mit Stilwechsel, Menü, Neuladen und Drehen. Dazu 19 alte, beschädigte und unlesbare Spielstände.
- **Gegenprobe:** Ein absichtlich verschobener Münzstapel und ein leicht veränderter Pokergegner fielen im Vergleich auf.

### Leistung

Median in Chromium auf dem Testrechner. Auf einem Handy dauert alles länger, die Werte dort sind nicht gemessen.

| Vorgang | 1920 x 1080 | 390 x 844 (Handygröße) |
|---|---|---|
| Laden der Seite | 804 → 627 ms | 718 → 674 ms |
| Blackjack öffnen | 77 → 1 ms | 15 → 2 ms |
| Poker öffnen, erstes Mal | 516 → 448 ms | 536 → 539 ms |
| Poker, erstes Bild mit allen Gegnern | 208 → 157 ms | 214 → 162 ms |
| Schocken öffnen | 159 → 91 ms | 25 → 18 ms |
| Stil wechseln, erstes Mal | 417 → 408 ms | 394 → 384 ms |
| Stil zurückwechseln, erstes Mal | 77 → 77 ms | 8 → 18 ms |

**Geändert:** Hintergrund und Tisch wurden beim Öffnen und Verlassen der Spiele doppelt gezeichnet. `setRival()` überspringt das jetzt, wenn Stil, Layout und Gegner gleich sind. Dazu entfällt das nie gezeigte Handbild.

**Langsamer geworden:** Der allererste Rückwechsel des Stils in Handygröße braucht 5 bis 10 ms mehr. Ab dem zweiten Mal ist kein klarer Unterschied messbar.

**Nicht geändert, weil kein Engpass messbar war:** ein Gegnerzug beim Schocken braucht 1,5 ms (der allererste rund 85 ms), eine Hälfte ohne dich 40 ms, eine Pokerschätzung 1,3 ms. Die Gegner warten absichtlich deutlich länger. `solver()`, `spreadOf()`, `choices()`, `decideSchock()`, `playOut()` und `equity()` rechnen unverändert.

### Schwankende Browsertests

Die **Ausgangsversion** lief dreimal vollständig durch: einmal mit 28, einmal mit 27 und einmal mit 29 von 29 bestandenen Tests. Beim Lauf mit 27 waren es zwei Tests rund ums Neuladen, beim Lauf mit 28 habe ich den Namen des Tests nicht festgehalten. Ursache ist die Testhilfe `tests/browser/hilfe.js`: Sie greift auf den Browserspeicher zu, bevor die Seite steht, und dann verliert Chromium manchmal Daten. Das passiert auch auf einer leeren Seite ohne das Spiel (73 von 246 Versuchen), ohne diesen frühen Zugriff nie (0 von 376). Die Tests selbst sind in dieser ZIP unverändert, wie verlangt.

## 4. Bewusst behalten

- **`isBlackjack` und `equity` in `BJ`:** Nur die Tests lesen sie von außen, im Spiel werden sie intern gebraucht.
- **`worth` und `field` im Rundenergebnis beim Schocken, `worth` im Gegnerzug:** Das Spiel liest sie nicht, `worth` im Ergebnis braucht ein Test. `field` ist ein unsicherer Kandidat, er gehört zum öffentlichen Ergebnis.
- **CSS-Klassen `.sb` und `.bb`:** Kein Texttreffer im Code, sie entstehen aus den Marken SB und BB.
- **`id="pokerPage"` und `id="schockPage"`:** Nirgends benutzt, aber sie benennen die Seiten wie bei den anderen Spielen.
- **Alle sechs Handhaltungen werden beim ersten Öffnen von Poker neu gezeichnet.** Das ist der größte Teil der halben Sekunde. Aufteilen ginge, verlegt das Ruckeln aber mitten in die Bewegung.
- **Ähnliche, aber nicht gleiche Abläufe** wie Karten umdrehen bei Blackjack und Poker.

## 5. Offene Risiken und nicht Geprüftes

- Nicht getestet: echtes iPhone oder Android, Safari, Firefox.
- Klang und Musik sind nicht verglichen, `js/sound.js` und `js/music.js` sind aber unverändert.
- Der Bildvergleich lief ohne CSS-Animationen (aufleuchtende Herzen), deren Regeln sind unverändert.
- js/seats.js ist eine neue Datei. Wer das Spiel von Hand hochlädt, muss sie mitnehmen.
- Neue fachliche Fehler im Spiel habe ich nicht gefunden.
