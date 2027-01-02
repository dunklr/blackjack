# Siebzehn & Vier

Ein Blackjack-Duell in Pixelgrafik gegen vier Gegner, und zwar um Herzen und Spielgold. Echtes Geld kommt nirgends vor. Deine Hand zieht, legt und verteidigt die Karten.

Auf dem Startbild wählst du im Feld oben das Spiel aus und startest es mit **Spielen**. Das gewählte Spiel bleibt gemerkt.

Ein Tipp auf **Stil** öffnet auf dem Startbild und jederzeit im Spiel ein kleines Menü, in dem du den Stil auswählst. Die laufende Runde bleibt dabei erhalten.

- **Mittelalter:** Panzerhand, Burg und Schenke, altdeutsche Karten, Goldmünzen.
- **Agenten-Casino:** Smokinghand mit Armbanduhr, Filztisch, französische Karten, Chips. Alle Figuren sind frei erfunden.
- **Raumstation:** Hand im Raumanzug, die Bar „Zur letzten Boje“ mit Blick auf Planeten, Bordausweise als Karten, Credits. Auch hier ist alles frei erfunden.
- **Piratenschiff:** Tätowierte Hand, vier Räume unter Deck bei Laternenlicht, Karten mit Anker, Totenkopf, Herz und Dublone. Auch hier ist alles frei erfunden.

## Sprache

Unten links auf dem Startbild schaltet **Sprache** zwischen Deutsch und Englisch um. Die Wahl bleibt gespeichert, am gemeinsamen Tisch hat jedes Gerät seine eigene. Auf Englisch heißen Bube und Dame auf den Karten J und Q, und die Tasten sind H (Hit), S (Stand), D (Double) und P (Split).

Im Code stehen die deutschen Texte, in `T('…')` oder ``T`… ${wert}` ``. Die Übersetzung steht in `js/english.js`, mit `{0}`, `{1}` für die Werte. Feste Texte in `index.html` brauchen nur den Eintrag dort. `tests/sprache.test.js` meldet, was fehlt.

## Spielen

Repository herunterladen (**Code → Download ZIP**), entpacken und `index.html` doppelklicken. Es gibt nichts zu installieren und nichts zu bauen.

| Taste | Zug |
|---|---|
| K | Karte ziehen |
| H | Halten |
| D | Doppelschlag (in den anderen Stilen: Verdoppeln): genau eine Karte, die Hand zählt zwei Herzen |
| T | Teilen: aus zwei gleich hohen Karten werden zwei Hände |

Du hast fünf Herzen. Wer eine Runde verliert, verliert ein Herz, ein Blackjack von dir nimmt dem Gegner zwei. Der Gegner zieht bis 16 und steht ab 17. Besiegst du einen Gegner, nimmst du deine übrigen Herzen mit zum nächsten und bekommst ein goldenes dazu. Nach dem letzten Gegner gibt es keins mehr, die Partie ist dann gewonnen. Die goldenen gehen zuerst verloren. Ohne Herzen ist das Spiel vorbei, und du fängst beim ersten Gegner neu an. Der Fortschritt bleibt im Browser gespeichert. Vor jeder Runde kommen alle 52 Karten zurück und werden neu gemischt, eine unterbrochene Runde geht mit denselben Karten weiter. Ob Karten, Würfel und Kessel in allen Spielen gleichmäßig verteilt sind, prüft `tests/fair.test.js`.

### Gold

Du startest mit 100 Gold und setzt vor jeder Runde 10, 25, 50, 100 oder alles (Tasten 1 bis 5). Ein Sieg zahlt 1:1, ein Blackjack 3:2 (halbe Beträge zu deinen Gunsten aufgerundet, 25 Einsatz bringen 38 Gewinn), bei Gleichstand kommt der Einsatz zurück. Doppelschlag und Teilen kosten den Einsatz noch einmal. Besiegte Gegner lassen 50, 75, 100 und 150 Gold da. Ist der Beutel leer, ist das Spiel ebenfalls vorbei. Du beginnst dann wieder mit fünf Herzen und 100 Gold, nur der Rekord bleibt. Im Casino heißt das Gold Chips, auf der Raumstation Credits, gerechnet wird gleich. Der Stand nach dem Sieg über den letzten Gegner ist dein Ergebnis, das beste bleibt als Rekord stehen.

### Roulette

Der zweite Modus auf dem Startbild. Du spielst allein gegen die Kugel, mit eigener Kasse (Start 100) und eigenem Rekord. Der Rekord ist der höchste Stand, den du je erreicht hast. Ist die Kasse leer, beginnt eine neue Partie. Blackjack bleibt davon unberührt, und umgekehrt.

Der Kessel ist europäisch mit einer Null, alle 37 Zahlen sind gleich wahrscheinlich.

| Feld | Zahlt |
|---|---|
| Einzelne Zahl | 35:1 |
| Dutzend, Kolonne | 2:1 |
| Rot, Schwarz, Gerade, Ungerade, 1–18, 19–36 | 1:1 |

Bei der Null verlieren alle Felder außer der Null selbst. Der Vorteil der Bank beträgt auf jedem Feld 1/37, also 2,7 Prozent.

### Poker

Texas Hold'em ohne Limit gegen alle vier Gegner zugleich, wieder mit eigener Kasse und eigenem Rekord. Alle starten mit 100. Die Blinds beginnen bei 1/2 und steigen alle sechs Runden. Sind alle vier pleite, geht es mit deinem Gewinn am nächsten Tisch weiter, dort bringt jeder Gegner halb so viel mit wie du. Bist du pleite, beginnt eine neue Partie.

Bei ungleichen All-ins gibt es Haupttopf und Nebentöpfe, ungedeckter Einsatz kommt zurück. Marken am Platz zeigen Geber (D), Small Blind (SB) und Big Blind (BB). Zu zweit zahlt der Geber den Small Blind und handelt vor dem Flop zuerst, ab dem Flop beginnt der andere. Beim Wechsel ins Duell zahlt niemand zweimal hintereinander den Big Blind.

**Blätter** (am PC unten rechts, am Handy in der Leiste unten) zeigt alle Pokerblätter nach Stärke und hebt deins hervor.

Die Gegner entscheiden nur nach ihren eigenen und den offenen Karten. Mehr reicht ihnen `view()` in `js/poker.js` nicht heraus, ein Test prüft das. Sie schätzen ihre Gewinnchance durch Auslosen und spielen verschieden: Der erste geht gern mit, der zweite wartet auf gute Karten, der dritte greift an und blufft, der vierte rechnet.

### Schock

Das Würfelspiel aus der Kneipe gegen alle vier Gegner: drei Würfel, ein Becher, 13 Deckel, zwei Hälften und bei zwei verschiedenen Verlierern ein Finale. Sind das zwei Gegner, zählt die Partie sofort für dich, ohne dass das Finale ausgespielt wird. Gezählt wird statt Gold die Serie von Partien, die du nicht verlierst. Die längste ist der Rekord.

| Wurf | Deckel für den Schlechtesten |
|---|---|
| Schock aus (1-1-1) | alle 13, die Hälfte ist sofort verloren |
| Schock (1-1 und eine Zahl) | so viele wie die Zahl |
| General (drei Gleiche, aus einem Wurf) | 3 |
| Straße (aus einem Wurf) | 2 |
| Alles andere | 1 |

Der Erste gibt mit seinen Würfen vor, wie oft die anderen höchstens dürfen. Vor jedem weiteren Wurf wählt man frei, welche Würfel offen liegen bleiben und welche neu geworfen werden. Alle Würfe liegen offen, bei jedem Spieler, nur der letzte erlaubte nicht. Wer früher aufhört, zeigt also, was er hat. Der letzte erlaubte Wurf (der dritte, oder ein früherer, wenn der Erste weniger vorgibt) bleibt auch für den Werfer verdeckt, bis alle aufdecken. Was der Erste vor dem Stehenlassen gezeigt hat, bleibt offen. Stammen zwei Sechsen aus demselben Wurf, darf eine zur Eins gedreht werden, wenn man danach noch einmal würfelt. **Mit ist Shit:** Bei gleichem Wurf ist schlechter dran, wer später dran war. **Dunkel im Ersten** darf ansagen, wer beginnt: ein Wurf für jeden, niemand schaut nach, aufgedeckt wird nacheinander, und die Deckel zählen doppelt. Ist der Stapel leer, gibt der Beste seine Deckel an den Schlechtesten ab, und wer keine hat, ist raus. Die Gegner richten sich nach dem, was offen liegt, verdeckte Würfe kennen sie nicht. Auch das prüft ein Test. Manchmal verschätzen sie sich wie Menschen: Sie würfeln einen guten Wurf noch mal oder lassen einen schwachen liegen, je nach Gegner bei 1 bis 6 Prozent der Entscheidungen (`slip` in `js/schock.js`). Zwei Sechsen übersehen oder den falschen Würfel behalten passiert fast nie.

### Arschloch

Das Kartenspiel mit 32 Karten gegen alle vier Gegner, nach Hausregeln. Jeder bekommt sechs Karten, zwei bleiben übrig. Wer ausspielt, legt eine oder mehrere gleiche Karten, die anderen legen gleich viele höhere oder passen. Wer passt, darf wieder legen, sobald er dran ist. Der Stapel endet, wenn nach einem Zug alle anderen passen. Gezählt wird die Serie von Runden, in denen du mindestens Mittelmann wirst, die längste ist der Rekord.

- **Plätze:** König, Vizekönig, Mittelmann, Vize-Arschloch, Arschloch.
- **Beginn:** in der ersten Runde die Karo 7 (liegt sie bei den übrigen Karten, dann Herz, Pik, Kreuz), danach das Arschloch.
- **Tausch:** Das Arschloch gibt dem König seine zwei besten Karten, das Vize-Arschloch dem Vizekönig seine beste. Der König gibt dafür seine zwei schlechtesten zurück, der Vizekönig seine schlechteste. Der Mittelmann darf die zwei übrigen Karten aufnehmen und legt zwei beliebige ab.
- **Weniger als fünf** (nur mit Freunden): zu viert je acht Karten und kein Mittelmann, zu dritt je zehn mit König, Mittelmann und Arschloch, zu zweit je zehn mit König und Arschloch, zwölf Karten liegen verdeckt beiseite. Wechselt die Besetzung, beginnt es wieder ohne Tausch.
- **Ass:** Wer als letzte Karte ein Ass legt oder behält, ist automatisch Arschloch. Trifft es zwei, ist der Erste das Arschloch, der andere Vize-Arschloch.
- **Gegner:** Sie patzen selten wie Menschen: ein Paar zerreißen, eine hohe Karte zu früh legen, unnötig passen, sich am Ende mit dem Ass verzocken. Der Wirt bei rund 3 % seiner Züge, Mönch und Ritter bei gut 1 %, der Tod bei 0,5 %. Gilt auch für Computerplätze unter „Mit Freunden“.

Die Hausregeln stehen gesammelt in `ARSCH_RULES` in `js/arsch.js`. Die Gegner bekommen auch hier nur `view()`, ein Test prüft das.

### Mau Mau

Mit 52 Karten gegen alle vier Gegner, nach Hausregeln, jeder bekommt fünf. Es passt gleiche Farbe oder gleicher Wert, wer zuerst keine Karten mehr hat, gewinnt die Runde, die anderen spielen weiter, bis nur noch einer Karten hat. Wer nicht legen kann oder will, zieht eine Karte und darf danach noch legen, was passt. Der Zug endet immer erst mit **Weiter**, auch wenn nichts passt, damit niemand sieht, dass man nicht kann. Gezählt wird die Serie von Runden, die du nicht verlierst, die längste ist der Rekord.

- **7:** Der Nächste zieht zwei. Legt er eine 7 darauf, zieht der Übernächste vier und so weiter. Ein Bube geht auf eine offene 7 nicht.
- **8:** Der Nächste setzt aus.
- **Bube:** passt sonst immer, auch auf einen Buben. Man wünscht sich eine Farbe oder wechselt die Richtung, dann zählt die Farbe des Buben.
- **Mau:** Knopf **Mau!** vor der vorletzten Karte oder bis zu drei Sekunden danach. Wer es vergisst, zieht eine Karte. Auch die Gegner vergessen es, je nach Figur bei 3 bis 14 Prozent (`forget` in `js/maumau.js`).
- **Ende:** Wer als Letzter Karten hat, verliert die Runde und beginnt die nächste. Die letzte Karte wirkt auf den Nächsten, der noch mitspielt, auch ein Farbwunsch. Zu zweit ist man nach der eigenen 8 gleich wieder dran. Bist du fertig, spielen die Gegner den Rest schneller aus.

Die Hausregeln stehen gesammelt in `MAU_RULES` in `js/maumau.js`. Auch hier bekommen die Gegner nur `view()`.

### Lügen

Das klassische Bluffspiel mit allen 52 Karten gegen alle vier Gegner. Wer eröffnet, legt eine bis vier Karten verdeckt und sagt einen Wert an, egal, ob er stimmt. Der Nächste legt zum selben Wert dazu oder sagt „Lüge!“. Dann wird der letzte Zug aufgedeckt: War er gelogen, nimmt der Lügner den Stapel, sonst der Zweifler. Wer recht hatte, eröffnet neu. Wer zuerst keine Karten mehr hat, gewinnt, der Rekord zählt Siege in Folge.

- **Zweifeln** darf nur der Nächste. Nach der letzten Karte kann er nur noch glauben oder zweifeln.
- **Vier Gleiche** darf man offen ablegen, wenn man dran ist. Danach ist man weiter am Zug.
- **Vier Asse** auf der Hand verlieren sofort, die Runde ist vorbei, sonst gewinnt niemand. Liegen sie schon beim Austeilen auf einer Hand, wird neu gegeben (`fatal` in `LUEGEN_RULES`). Ansagen darf man Asse nicht, man wird sie nur durch Lügen los.
- **Gegner** bekommen nur `view()`: eigene Karten, Ansagen und Aufgedecktes. Sie rechnen aus, wie wahrscheinlich eine Ansage stimmt. Wie gern sie zweifeln und lügen, steht in `LUEGEN_TEMPERS` in `js/luegen.js`.
- **Mit Freunden** bekommen Gäste von verdeckten Karten nur die Anzahl geschickt, auch das prüft ein Test.

### Knack

Auch Schwimmen oder 31, mit 32 Karten gegen alle vier Gegner. Jeder hat drei Karten, drei liegen offen in der Mitte. Gezählt wird die beste Farbe (Ass 11, Bilder 10), drei Gleiche zählen 30,5. Gezählt wird die Serie von Runden ohne verlorenes Leben, die längste ist der Rekord.

- **Geber:** wechselt reihum, bekommt zwei Stapel, schaut einen an und behält ihn oder nimmt den anderen. Der übrige kommt in die Mitte.
- **Am Zug:** eine Karte oder alle drei tauschen, schieben oder zumachen. Schieben alle nacheinander, kommen drei neue Karten. Wer alle drei tauscht, macht damit zu, und seine Karten liegen offen. In seinem ersten Zug jeder Runde geht Zumachen nur, indem man alle drei tauscht. Nach dem Zumachen ist jeder andere noch einmal dran.
- **Leben:** drei, danach schwimmt man einmal. Der Schlechteste verliert eins, bei Gleichstand jeder der Schlechtesten. Knack (31) deckt sofort auf, Feuer (drei Asse) auch, und dort verlieren alle anderen. Gespielt wird, bis einer übrig ist. Mit Freunden darf jeder Mensch einmal pro Partie mit einem Leben wieder einsteigen.

Die Regeln stehen gesammelt in `KNACK_RULES` in `js/knack.js`. Die Gegner bekommen nur `view()`: eigene Karten, die Mitte und was andere offen genommen haben. Wann sie zumachen, schätzen sie mit Stichproben aus den unbekannten Karten.

### Mit Freunden

Alle Spiele gehen auch gemeinsam, jeder am eigenen Gerät: Einer öffnet unter **Mit Freunden** einen Tisch, die anderen treten mit dem fünfstelligen Code oder über den Einladungslink bei, auch mitten in der Runde. Wer den Tisch geöffnet hat, startet das Spiel und kann unter **Tisch** ein anderes Spiel auswählen und starten, ohne dass jemand neu beitreten muss. Das gewählte Spiel beginnt dann für alle von vorn. Die nächste Runde darf in jedem Spiel jeder starten, der Erste gilt für alle (`anyone` in `js/net.js`). Jeder Platz hat in jedem Stil seine feste Figur samt passender Hand: Wer den Tisch geöffnet hat, ist Ritter Falk, Agent Nachtigall, Astronaut Milo oder Freibeuter Jasper, die Gäste sind die vier Gegner. Ein neuer Tisch hat nur den Spielleiter. Auf freie Plätze setzt er unter **Tisch** mit „+ Computer“ einzeln Computer und nimmt sie mit dem Kreuz wieder weg, übrige Plätze bleiben leer. Gespielt wird zu zweit bis zu fünft, Blackjack und Roulette auch allein. Änderungen gelten ab der nächsten Runde (`seat` in `js/net.js`). Für alle, die länger als 15 Sekunden weg sind, spielt so lange der Computer, außer beim Roulette. Blackjack läuft gemeinsam nicht als Duell, sondern alle gegen die Bank, nach Kasinoregeln. Wer dabei pleite geht, entscheidet vor der nächsten Runde, ob er mit 100 wieder mitspielt oder zuschaut, bis ein anderes Spiel drankommt. Serien, Rekorde und die Spielstände von allein bleiben unberührt.

- **Spielleiter** ist, wer den Tisch geöffnet hat. Nur sein Gerät kennt alle Karten, prüft jeden Zug und schickt jedem Gast nur dessen eigene Sicht (`sightFor` in `js/arschtable.js`). Ist er weg, wartet das Spiel. Nach dem Neuladen geht es mit **Zurück an Tisch …** weiter, bis zu zwölf Stunden lang.
- **Verbindung** (`js/net.js`): MQTT über WebSocket, gleichzeitig über drei öffentliche Vermittler (`RELAYS`: test.mosquitto.org, broker.emqx.io, broker.hivemq.com). Kein Konto, keine Kosten, aber auch keine Zusage der Betreiber, dass sie laufen. Es genügt, wenn einer erreichbar ist. Es gibt keine direkte Verbindung zwischen den Geräten, deshalb klappt es auch im Mobilfunk.
- **Datenschutz:** Die Vermittler sehen IP-Adressen und Zeitpunkte, die Inhalte sind mit AES-GCM verschlüsselt. Zwischen Spielleiter und jedem Gast gilt ein eigener Schlüssel (ECDH). Eine Verbindung entsteht erst, wenn jemand einen Tisch öffnet oder beitritt.
- **Feste Tische:** Im Fenster stehen sechs Tische, die es immer gibt, mit Spiel und Zahl der Leute. Ein Tipp setzt dich dazu, ohne Code. Wer sich an einen leeren setzt, leitet ihn. Hier darf jeder mitspielen, der das Spiel hat. Namen sieht erst, wer sitzt.
- **Übergabe** (`js/handover.js`): Der Spielleiter legt den Stand verschlüsselt beim Server ab und meldet sich alle zehn Sekunden. Schweigt er 20 Sekunden oder steht er auf, holt sich ein anderer am Tisch den Stand und leitet weiter. Wer dran ist, entscheidet der Server. Für den alten spielt der Computer, kommt er wieder, ist er Gast auf seinem Platz. Ohne Server wartet der Tisch wie früher.
- Der Spielleiter rechnet immer auf Platz 0. Bei der Übergabe rücken deshalb alle Plätze im Spielstand weiter (`turnState`), die Figuren bleiben. Kommt in einem Spielstand ein Feld mit Plätzen dazu, gehört es dort hinein.
- Ändert sich das Format der Nachrichten, muss `VERSION` in `js/net.js` hoch.

### Menü und neue Partie

Mit **Menü** kommst du jederzeit zurück zum Startbild. Läuft gerade etwas, spult das Spiel bis zu deinem nächsten Zug oder zum Ende der Runde vor. Eine offene Runde wartet dort, bis du das Spiel wieder öffnest. Das gilt auch, wenn du die Seite ganz schließt: Jeder Zug wird sofort gespeichert, danach geht es mit denselben Karten, Würfeln und Einsätzen weiter. Kann der Browser nicht speichern, weist das Spiel einmal darauf hin und läuft im Arbeitsspeicher weiter.

Läuft im gewählten Spiel schon eine Partie, heißt der Knopf auf dem Startbild **Weiterspielen**, und daneben steht **Neu**. Dieser Knopf verwirft nur diese Partie und beginnt sofort eine neue. Die anderen Spiele und alle Rekorde bleiben. Bei Schock endet damit auch die laufende Serie.

### Ohne Internet

Wer das Spiel einmal mit Internet über die Webadresse geöffnet hat, kann es danach ohne spielen. Alle Spiele gehen allein, nur **Mit Freunden** braucht eine Verbindung. Auf dem iPhone hat das Symbol auf dem Homescreen einen eigenen Speicher und muss deshalb selbst einmal mit Internet geöffnet werden.

Dafür sorgt `offline.js` (Service Worker). Das Spiel startet immer vom Gerät und vergleicht danach im Hintergrund jede Datei mit dem Netz. Eine neue Fassung wird als Ganzes geladen und gilt **ab dem nächsten Start**. Es gibt weder Versionsnummer noch Dateiliste zu pflegen: Was in `index.html` als `<script>` oder `<link>` und in den Stylesheets als `url(…)` steht, kommt mit. Dateien, die erst ein Skript nachlädt, fehlen ohne Internet.

Beim Entwickeln über `npm start` gilt dasselbe: Änderungen sieht man erst beim zweiten Laden. Per Doppelklick auf `index.html` ist der Offline-Speicher aus.

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/engine.js` | Blackjack: Regeln, Herzen und Beute je Gegner, ohne Grafik |
| `js/roulette.js` | Roulette: Felder, Auszahlungen und Zufall, ohne Grafik |
| `js/wheel.js` | Roulettekessel mit Kugel |
| `js/table.js` | Roulette: Setzfeld, Wurf, Kasse und Rekord |
| `js/poker.js` | Poker: Blattwert, Setzrunden, Nebentöpfe und Gegner, ohne Grafik |
| `js/arsch.js` | Arschloch: Hausregeln, Tausch, Plätze und Gegner, ohne Grafik |
| `js/arschtable.js` | Arschloch: Ablauf, Bedienung, Serie und Rekord |
| `js/maumau.js` | Mau Mau: Hausregeln, Reihenfolge und Gegner, ohne Grafik |
| `js/maumautable.js` | Mau Mau: Ablauf, Bedienung, Serie und Rekord |
| `js/luegen.js` | Lügen: Regeln und Gegner, ohne Grafik |
| `js/luegentable.js` | Lügen: Ablauf, Bedienung, Serie und Rekord |
| `js/knack.js` | Knack: Regeln, Leben und Gegner, ohne Grafik |
| `js/knacktable.js` | Knack: Ablauf, Bedienung, Serie und Rekord |
| `js/pokertable.js` | Poker: Ablauf, Bedienung, Kasse und Rekord |
| `js/seats.js` | Namensschilder, Ansagen, Marken und Sprechblase der vier Gegner und deine Kartenreihe |
| `js/schock.js` | Schock: Wurfwerte, Deckel, Hälften und Gegner, ohne Grafik |
| `js/schocktable.js` | Schock: Ablauf, Bedienung, Serie und Rekord |
| `js/dice.js` | Zeichnet Würfel, Becher und Deckel |
| `js/shapes.js` | Pixel-Zeichner und Farbreihen |
| `js/hands.js` | Spieler- und Gegnerhände als Gelenkmodell |
| `js/rivals.js` | Flächenzeichner und Baukasten für die Brustbilder der Gegner |
| `js/figures/` | Gegner, Bank und Figur des Gastgebers je Stil, mit Blinzeln und Sprechen |
| `js/cards.js` | Kartenaufbau, Ziffern und Figuren |
| `js/scene.js` | Layout und Zeichenschleife |
| `js/music.js` | Hintergrundmusik je Stil: eigene Noten und Instrumente |
| `js/sound.js` | Klänge, im Browser erzeugt |
| `offline.js` | Service Worker: Spiel auf dem Gerät ablegen und aktualisieren |
| `js/main.js` | Ablauf, Animationen, Bedienung, Stilwechsel |
| `js/styles/` | Ein Paket je Stil: Hand, Namen und Sprüche der Gegner, Räume, Tisch, Karten, Münzen, Texte |

Alle Grafiken im Spiel entstehen im Code. Die einzige Bilddatei ist `icon.png`, das Symbol für den Homescreen, gerendert aus denselben Karten und derselben Hand.

### Neuer Stil

1. `js/styles/casino.js` kopieren, `id` und `label` ändern und unter der nächsten freien Nummer in `BJ.STYLES` eintragen.
2. Figuren in `js/figures/` anlegen (vier Gegner, `bank` und `host`, die Figur des Gastgebers, deren Hand die des Stils ist) und beide Dateien in `index.html` einbinden, die Figuren vor dem Stil. Der Eintrag im Stilmenü entsteht von selbst.
3. In `js/music.js` ein Stück unter derselben `id` eintragen.
4. Farben der Bedienung bei Bedarf in `css/style.css` unter `[data-style='…']` anpassen.

## Tests

Zum Spielen brauchst du davon nichts. Für die Tests muss Node 22 oder neuer installiert sein. Befehle im entpackten Ordner:

```
npm test
```

prüft die Regeln und Spielstände aller Spiele, ohne weitere Installation. Die Fälle aus dem Prüfbericht stehen in `tests/pruefbericht.test.js`.

```
npm install --no-save playwright
npx playwright install chromium
npm run test:browser
```

prüft die Bedienung in einem echten Chromium mit angehaltener Uhr und festem Zufall (`tests/browser/`), Dauer einige Minuten. Playwright ist nur für diese Tests da, das Spiel selbst hat keine Abhängigkeiten. Mit `SPIEL=/pfad/zum/ordner npm run test:browser` läuft dieselbe Prüfung gegen einen anderen Stand, etwa das alte Original.

## GitHub Pages

Das Spiel ist eine statische Seite und läuft dort ohne Umbau: **Settings → Pages → Deploy from a branch → main, / (root)**.

## Schriften

Jacquard 24, Jersey 10 und Jersey 25, alle unter der SIL Open Font License. Für die Überschriften sind in Jacquard 24 die Buchstaben B, D, G, N, P, R, S, T, V, e und h vereinfacht, damit man sie besser lesen kann (`fonts/siebzehn-fraktur.woff2`). Die Lizenztexte liegen in `fonts/`.

## Freunde und Einladungen

Wer zusammen am Tisch sitzt, kann sich unter **Tisch** gegenseitig als Freund hinzufügen. Danach genügt am nächsten Tisch **Einladen**, und der andere bekommt eine Push-Mitteilung, die ihn beim Antippen direkt an den Tisch bringt. Auf dem iPhone geht das nur, wenn das Spiel auf dem Homescreen liegt.

Weil Browser sich nicht gegenseitig Push-Nachrichten schicken dürfen, läuft dafür `server/worker.js` als Cloudflare Worker mit einer D1-Datenbank (Bindung `DB`). Tabellen und Schlüsselpaar legt er beim ersten Aufruf selbst an, es gibt keine Geheimnisse im Repository. Seine Adresse steht in `js/pals.js` unter `BJ.POST`, leer schaltet die Freundesliste ab. Jedes Gerät bekommt dort auch einen festen Freundescode aus fünf Ziffern, mit dem man eine Anfrage schickt, ohne zusammen am Tisch zu sitzen. Falsche Versuche bremst der Server. Gespeichert werden je Gerät eine Kennung, die Push-Adresse, die Sprache, die Kennungen der Freunde, kurz die letzte Einladung und wann das Spiel zuletzt offen war. Das Lämpchen neben einem Freund ist grün, solange dessen Spiel offen ist, und nur bei gegenseitiger Freundschaft zu sehen. Ändert sich `server/worker.js`, muss die neue Fassung eigens zu Cloudflare, ein Push auf `main` reicht dafür nicht. Einladen kann nur, wen der andere selbst als Freund eingetragen hat.
