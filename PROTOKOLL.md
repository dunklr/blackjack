# Protokoll zum Prüfbericht

Geprüft und korrigiert am 30.12.2026. Ausgangsstand ist `blackjack-spiel.zip` mit der Prüfsumme 5a180c722d56, also genau der Stand aus dem Bericht.

**Status:** *reproduziert* heißt, ein Test zeigte den Fehler am alten Stand und besteht jetzt.

## Befunde

| ID | Status | Ursache | Lösung | Dateien |
|---|---|---|---|---|
| 01 | reproduziert | Die Knöpfe waren schon während der Auszahlung frei. Danach wurde das inzwischen veränderte Guthaben auf 0 geprüft. Mit 450 auf der 1 blieben 100 Gold und eine falsche Pleite. | Eigene Phase „Auszahlung“: Knöpfe und Handler sind gesperrt, bis die letzte Münze liegt. Über die Pleite entscheidet nur der festgehaltene Endstand des Wurfs, auch nach dem Laden. Bei Pleite bleiben die Knöpfe auch nach Stilwechsel oder Drehen weg. | js/table.js |
| 02 | reproduziert | „Nochmal so“ startete neue Würfe, während der alte noch auszahlte. Im Test kam sofort ein zweiter Wurf dazu. | Gleiche Sperre. Jeder Ablauf prüft, ob sein Wurf noch der aktuelle ist, sonst endet er ohne Wirkung. | js/table.js |
| 03 | reproduziert | Der Geber rückte immer einen Platz weiter, der vorige Big Blind spielte keine Rolle. Das traf auch den Sprung von vier oder fünf Spielern auf zwei. | Im Duell geht der Big Blind an den Nächsten nach dem vorigen, der andere gibt und zahlt den Small Blind. Der vorige Big Blind wird mitgespeichert. Alte Spielstände ohne dieses Feld bleiben lesbar. | js/poker.js, js/pokertable.js |
| 04 | bestätigt (Text) | Die Hilfe kannte nur drei und mehr Spieler. | Regel für zwei Spieler ergänzt. | index.html, README.md |
| 05 | reproduziert | Der Hinweis hing an aufgedeckten Karten. | Er erscheint bei jeder Rückgabe an dich. Gebucht wird wie vorher genau einmal: Topf 5, Rückgabe 98, Endstand 103. | js/pokertable.js |
| 06 | Regelentscheidung | 38 Gewinn bei 25 Einsatz ist gewollte Aufrundung. | Rechnung unverändert, Aufrundung steht in den Regeln. | index.html, README.md |
| 07 | im Kern reproduziert, im Spiel nicht aufgetreten | Das Spiel speichert den Zug des Gegners nur, solange er zwei Karten hat. Ab der dritten Karte lieferte `pack()` einen Stand, den `revive()` ablehnte. | Drei und mehr Gegnerkarten werden angenommen, wenn sie eindeutig sind und er vor der letzten Karte unter 17 lag. Beim Laden liegen sie offen. | js/engine.js, js/main.js |
| 08 | bestätigt (Text) | Der Text versprach ein Herz für jeden Sieg. | „Nach jedem besiegten Gegner außer dem letzten“. | index.html, README.md |
| 09 | reproduziert | Die Ladeprüfung sah nur auf die Summe von 13. Bei 0-0-6-7-0 suchte `start()` endlos, der Browser hing. | Im Finale dürfen nur die Finalisten Deckel haben, bei leerem Stapel beide. `start()` verlangt zwei aktive Plätze und sucht begrenzt. Passt der Stand nicht, erscheint eine Tafel und es geht neu los. Serie und Rekord bleiben unverändert. | js/schock.js, js/schocktable.js |
| 10 | reproduziert | Die Anzeige bewertete die gedrehte Sechs sofort als Schock 6. | Bis zum nächsten Wurf steht dort „6 wird zur 1 erst mit dem nächsten Wurf“. Bei „Stehen lassen“ zählt weiter 6-6-1. | js/schocktable.js, css/style.css |
| 11 | reproduziert | Die neue Marke 1/2 erschien, während noch Becher standen. | Sie erscheint erst nach dem letzten Becher. | js/schocktable.js |
| 12 | Regelentscheidung | Bewusste Abkürzung. | Verhalten unverändert, in der Hilfe erklärt. | index.html, README.md |
| T1 | reproduziert | Fehler beim Speichern wurden still verschluckt. | Ein Hinweis pro Sitzung, das Spiel läuft im Arbeitsspeicher weiter. Der Hinweis verschwindet, sobald Speichern klappt. Ein nicht lesbarer Stand wird nicht überschrieben. | js/main.js, die drei Tischdateien, index.html |
| T2 | reproduziert, von Max entschieden | Zurück aus dem Menü wurde zwischen zwei Runden neu gemischt. | Der Reststapel steht jetzt im Spielstand und übersteht Menü und Neuladen. Unter 20 Karten und bei einem neuen Gegner wird wie bisher gemischt. Alte Spielstände bleiben lesbar. | js/engine.js, js/main.js, README.md |
| T3 | bestätigt für die ZIP | In der ZIP fehlten Tests, im Projekt gab es 74. | Alle Tests liegen jetzt bei, dazu 22 neue Regeltests und 29 Browsertests. | tests/, package.json |

Zusätzlich gefunden und behoben: Wer beim Roulette kurz vor Ende des Münzflugs ins Menü ging, löste einen Skriptfehler aus (gleiche Ursache wie 02). In der README stand noch, eine Pokerrunde werde beim Neuladen gestrichen; das stimmte nicht mehr.

## Nachtrag: Stapel (T2) und Testhilfe

- **T2** kam nach der Bereinigung als eigener Schritt dazu, siehe Zeile T2. Tests: `tests/stapel.test.js` und `tests/browser/stapel.test.js`. Am Stand davor scheitern die Browsertests zu Menü und Neuladen, jetzt bestehen sie.
- **Testhilfe** (`tests/browser/hilfe.js`): Spielstände werden jetzt gesetzt, bevor das Spiel lädt. Vorher verlor Chromium beim Neuladen manchmal Daten, und einzelne Tests scheiterten zufällig. Am Spiel lag das nicht.
- **Ergebnis:** 99 von 99 Regeltests und 34 von 34 Browsertests.

## Testergebnis (Schritt 1)

- Syntax aller 19 Skripte: fehlerfrei.
- `npm test`: 96 von 96 bestanden. Enthalten sind 1.813 Roulettefälle (49 Felder mal 37 Zahlen), 4.000 Pokerrunden mit All-ins gegen eine unabhängige Topfrechnung, Splits und Verdoppeln, 1.000 Schocken-Partien mit 13 Deckeln, Gleichstände, Dunkel, Finale sowie gespeicherte gegen ununterbrochene Partien.
- `npm run test:browser`: 29 von 29 bestanden, in Chromium, geöffnet als Datei wie beim Doppelklick, ohne Netzzugriff. Enthalten sind schnelle Mehrfachklicks, Menü, Neuladen, Drehen mitten im Spiel, beide Stile, Querformat, Hochformat und Handy quer.
- Beide Läufe wurden in der entpackten ZIP ausgeführt.

## Nicht getestet

- Echtes iPhone oder Android-Gerät, Safari und Firefox. Handyformate liefen nur als Fenstergröße in Chromium.
- Klang und Musik.
- Echter voller Speicher und echter privater Modus, beides wurde nachgestellt.

## Entscheidungen

1. **T2, Kartenstapel beim Blackjack:** entschieden, der Stapel bleibt. Eingebaut nach der Bereinigung. Überholt am 01.01.2027: Max möchte, dass vor jeder Runde der ganze Stapel neu gemischt wird.
2. **12, Gegnerfinale:** entschieden, die Abkürzung bleibt.
3. **Hausregeln A bis F** (drei Sechsen, Restdeckel, zusammengesetzte 666, Würfel aufnehmen, Rang vor Deckelwert, 4-2-1 und 2-2-1): nicht angefasst.

## Verbleibende Risiken

- Ein Poker-Spielstand von vorher, der genau zwischen dem Ausscheiden des Gebers und der nächsten Runde liegt, kennt den vorigen Big Blind nicht. Dort gilt einmalig noch die alte Folge.
- Ist der Schocken-Spielstand gar kein lesbarer Text mehr, sind auch Serie und Rekord darin verloren.
- „Neu setzen“ ist nach einem Gewinn erst nach dem Münzflug frei, das dauert bis zu gut einer Sekunde.
