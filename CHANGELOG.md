# Changelog

Alle nennenswerten Änderungen. Neueste oben.

Die Versionsnummer steht im Modul (`get <viz> config` bzw. der Kopf von
`98_FHEMVIZ.pm`) und wird von der Oberfläche gegengeprüft — weichen beide ab,
meldet die Statuszeile einen Versionskonflikt (siehe README).

Zeitraum vor dem 1. August 2026: Aufbau der SPA (Web Components ohne Build),
Grundwidgets, Skins, TV-Modus. Ab hier ist es einzeln festgehalten.

---

## v0.41.2 — 25.12.2026

**Wetterfrosch: doppelt so groß, Zunge statt Löcher**

Auf dem Wandtablet war der Frosch zu klein, und das Fressen „sah komisch aus“:
ein dunkles Loch auf einer dunklen Kachel ist kaum zu sehen, und das Maul saß
nie dort, wo das Loch entstand.

- **Doppelt so groß:** 24 % der Schirmhöhe (128–300 px) statt 12 %.
- **Zunge statt Löcher:** er stellt sich unter die Kachel, reißt das Maul auf
  und schnappt sich bis zu vier der größten Zeichen – jedes fliegt an der
  Zunge ins Maul, dann kaut er. Danach springt er auf die Kachel, sie kippt,
  und der Rest der Schrift purzelt wie bisher.
- Sprechblase am Ende: „Quak! Lecker Zahlen.“
- **Behoben: auf skalierten Seiten lag alles daneben.** Mit `attr zoom` bzw.
  `?width=` (Wandtablet: „Breite 1000“) wird die Seite skaliert, die
  Frosch-Ebene mit – die Positionen kamen aber in Schirm-Pixeln. Löcher und
  Abdeckungen landeten um den Faktor versetzt und vergrößert (im TV-Profil
  1,28). Jetzt wird alles ins Maß der Ebene umgerechnet; der Test prüft, dass
  kein Abdeckfleck zum Balken wird.
- Weiterhin wird keine Kachel innen angefasst (Abdeckflecken und Kopien der
  Zeichen liegen in der eigenen Ebene). Vorschau vorab vom Nutzer freigegeben.

---

## v0.41.1 — 25.12.2026

**Behoben: `vizHero full` auf dem Handy – die Zeichnung verschwand**

Auf dem Handy stand in der Bewässerungs-Kachel statt des Anlagenschemas nur
noch ein Fleck von 20 px. Das Vollbild-Band war auf „ein Schirm minus Kopf“
gedeckelt; mit Statusleiste und Hinweisen im Kopf bleiben davon 320–400 px,
und Warnzeile, Zahlen und vier Knöpfe brauchen schon rund 370. Die Zeichnung
ist das einzige Element, das nachgeben darf – gemessen 412×640: 36 px hoch,
412×560: 0 px und 44 px Überlauf der Karte.

- Schmaler als 600 px wächst das Band jetzt mit seinem Inhalt (dort wird
  ohnehin gescrollt); die Zeichnung bekommt ihre Höhe wieder aus der Breite
  (330×162 px auf 412 px Breite, unabhängig von der Schirmhöhe).
- Tablet, Browser und TV unverändert: der Deckel „ein Schirm“ gilt weiter.
- Test `t/seite/cases/hero-handy.js`.

---

## v0.41.0 — 25.12.2026

**Der Wetterfrosch: `set <viz> frosch`**

Ein Spaß auf Befehl. Ein kleiner Frosch mit gelbem Regenhut hüpft über bis zu
drei sichtbare Kacheln, beißt ein Loch hinein, lässt die größten Zeichen
herunterpurzeln und schubst die Kachel schief. Nach etwa 25 Sekunden winkt er
(„Quak! Lecker.“), hüpft hinaus, und kurz darauf ist alles wieder heil.

- **Auslösen:** `set <viz> frosch` – wirkt in jedem offenen Browser (Zähler-
  Reading `frosch`, wie bei `reload`). Läuft er schon, passiert nichts.
- **Fasst keine Kachel innen an.** Löcher, Abdeckungen, fallende Zeichen und
  der Frosch liegen in einer eigenen Ebene über der Seite; an der Kachel
  ändert sich nur `transform`, und das wird zurückgesetzt. Live-Events laufen
  darunter normal weiter.
- Funktioniert auf Kachel-Seiten und auf der Lage-Seite (Meldungsblock, Liste,
  Uhr). Bei „Bewegung reduzieren“ am Gerät bleibt er weg.
- Neues Modul `js/frosch.js`, Bilder in `img/frosch/` (sechs Posen, 330×270,
  freigestellt; Vorlage vom Nutzer, Vorschau vorab freigegeben).
- Test `t/seite/cases/frosch.js`: Ebene und Bilder da, Kacheln kippen, danach
  ist alles restlos weg; zweiter Start während des Laufs wird abgelehnt.

## v0.40.5 — 03.12.2026

**Solvis-Kachel: aufgeräumte Handy-Ansicht, Feineinstellung der Heizkurve**

Auf dem Handy stand die Kachel als lange Liste da: nachts vier Solar-Nullen,
zwei Zeilen mit Strich (Zirkulation und Heizkreis 2 haben keinen Fühler) und
die Speicherschichten ohne Namen.

- **Handy-Ansicht** (schmaler als 520 px): Brenner und Außentemperatur als
  Plaketten im Kopf; der Speicher über die volle Breite mit benannten
  Schichten (Warmwasser-Puffer, Heizung oben/unten, Speicher unten), der
  Farbverlauf aus den echten Temperaturen bleibt; Wärme-Werte als Kacheln zu
  zweit; Zeilen ohne Fühler fallen weg; steht die Solarpumpe, schrumpft der
  Solarblock auf eine Zeile („Solar ruht · Kollektor … · heute … kWh“).
- **Feineinstellung der Heizkurve** als Zeile „Kurve HK1/HK2“ bei der Wärme
  (`C09`/`C15`), in beiden Ansichten; ein Heizkreis im Standby (`C06`/`C12`)
  bekommt keine Zeile.
- Die breite Ansicht (Tablet/TV) bleibt sonst unverändert.
- Test: `t/widget/probe.html` bekam den Meta-Viewport. Ohne ihn rechnete der
  mobile Chromium mit 980 px Seitenbreite, `@media`-Regeln der Kacheln griffen
  im Test nie – die bisherige Handy-Regel der Solvis-Kachel war damit
  ungeprüft. Drei neue Fälle, `run.js` meldet jetzt, welche Zeilen sichtbar
  sind.

## v0.40.4 — 14.11.2026

**Lage-Liste: rechte Spalte breiter und größer**

Am 10-Zoll-Küchentablet waren Uhr, Termine und Aufgaben zu klein.

- Skin `signal`, Lage-Liste: rechte Spalte 430 → 500 breit, Uhr 108 → 128,
  Datum 31 → 35, Überschriften 27 → 30, Termine/Aufgaben 30 → 34, Zeit der
  Termine 24 → 27 (bezogen auf 1280 × 800). Die linke Liste wird entsprechend
  schmaler.
- Größer ging nicht: bei 37 brechen typische Aufgaben („Trockner ausräumen
  (seit gestern)“) um. Bei vier Terminen passt darunter jetzt sicher eine
  Aufgabe, weitere werden unten abgeschnitten.

## v0.40.3 — 13.11.2026

**Uhr-Seite passt mit Hinweis-Leiste auf den Schirm; Lage-Liste größer**

Beides am 10-Zoll-Küchentablet aufgefallen.

- Uhr-Seite: Die Größen hängen an `vh`, also an der Fensterhöhe. Mit aktivem
  `vizAlert` („Yuka: offline“) ist die Kopfleiste zweizeilig, der Seite fehlen
  rund 50 px, und die letzte Statuszeile lag unter der Bildschirmkante. Die
  Seite wird jetzt nach dem Zeichnen vermessen und bei Bedarf als Ganzes
  verkleinert (`zoom`), sobald wieder Platz ist, wieder vergrößert.
- Skin `signal`, Uhr-Seite: Beschriftungen in normaler Schreibung statt
  gesperrter Versalien, Ziffern kräftiger – wie auf der Lage-Liste.
- Skin `signal`, Lage-Liste: alles rund 20 % größer (Zeilen 31 → 39, Block 68 →
  80, Uhr 92 → 108, Termine/Aufgaben 25 → 30, bezogen auf 1280 × 800). Es passen
  dadurch weniger Zeilen; was fehlt, nennt wie bisher die letzte Zeile.
- Lage-Liste: Wird eine Zeile eng, kürzt jetzt zuerst die Unterzeile rechts,
  nicht der Satz („Der Tesla kommt in 12 Minu…“).
- Tests: zwei Fälle zur Uhr-Seite (mit/ohne Hinweis-Leiste).

---

## v0.40.2 — 12.11.2026

**Skin `signal`: Nachrichten (`set <viz> msg …`) gingen auf der Lage-Liste unter**

Anlass: „Holz nachlegen" stand als dunkler Kasten mit schmalem Farbstreifen
mitten auf einer Seite aus dunklem Grund und großen Farbflächen – der Nutzer
hat sie übersehen.

- Unter `skin signal` ist die Nachricht jetzt selbst eine Farbfläche im Stil
  des Blocks der Lage-Liste: gelb (normal), rot (wichtig), blau (leise), große
  Schrift, linksbündig. Die Seite dahinter wird abgedunkelt.
- Der Puls der roten Stufe entfällt in diesem Skin (er animierte den Schatten
  und nähme die Abdunklung weg) – die rote Fläche fällt auch so auf.
- Andere Skins unverändert. Test: ein Fall in `t/seite/cases/lage-liste.js`.

---

## v0.40.1 — 11.11.2026

**Lage-Liste: falsches „seit“ und zu große Textkachel in der Seitenspalte**

Beides am ersten Tag auf dem Küchentablet aufgefallen.

- „Wechselrichter läuft im Wintermodus – seit 11:56 Uhr": der Modus gilt seit
  Oktober, das Gerät (ein readingsProxy) meldet seinen Zustand aber alle paar
  Minuten neu. Trifft eine Bedingung beim Laden schon zu, gilt der Zeitstempel
  des Readings jetzt nur noch als Beginn, wenn er mindestens eine Stunde alt
  ist; sonst steht nichts da. Wechsel, die die Seite selbst sieht, sind davon
  nicht betroffen.
- Eine Text-Kachel als fester Eintrag (Anlass: „Aufgaben" aus der Familien-App)
  stand in der Seitenspalte in TV-Größe: größer als die Termine darüber und
  unten abgeschnitten. Sie hat dort jetzt die Schriftgröße der Termine.
- Tests: zwei Fälle dazu in `t/seite/cases/lage-liste.js`.

---

## v0.40.0 — 11.11.2026

**Skin `signal`: die Lage-Seite als Meldungsliste**

Anlass: die Lage-Seite war ein Kachelraster wie jede andere Seite — aus der
Ferne sah „Tor offen" genauso aus wie „Wintermodus aktiv". Der Nutzer hat aus
fünf Entwürfen und vier Varianten die Richtung „Signalblock" gewählt.

- Neuer Skin `signal` (`attr <viz> skin signal`). Baut auf `bento` auf: Raster,
  Raum-Schiene und Glas-Kacheln bleiben, dazu eigene Palette und die Schrift
  Barlow Semi Condensed (OFL, als data:-Adresse in der CSS-Datei, damit sie
  nicht an der Endungstabelle von FHEMWEB hängt).
- Unter diesem Skin zeigt `#lage` **Sätze statt Kacheln**: die wichtigste
  Meldung als großer Block in Rot, Gelb oder Blau, alle weiteren als Zeilen
  darunter. Rechts Uhr, Datum und der feste Teil aus `showIf` (z. B. der
  Kalender), unten leise die Werte aus `headerInfo`. Trifft nichts zu: ein
  ruhiger Block „Alles in Ordnung".
- `showIf` bekommt dafür einen **Meldungsteil** hinter `=>`:
  `gerät:bedingung => [stufe[:symbol] |] Satz [| Unterzeile]`, mit Platzhaltern
  (`[reading]`, `[reading:0]`, `[gerät/reading]`, `[alias]`, `[heute]`,
  `[morgen]`, `[seit]`). Ohne Meldungsteil entsteht der Satz aus Alias und
  Zustand — ein `showIf` von vorher funktioniert unverändert, auch in den
  anderen Skins (dort wird der Meldungsteil ignoriert).
- Das Symbol einer Meldung kommt vom `vizIcon` des Geräts oder aus dem Eintrag
  selbst (`blau:alarm`) — nötig für Schalter, deren Kachel `vizIcon` sonst
  überall zur Symbol-Kachel machen würde.
- Rot schlägt Gelb schlägt Blau; innerhalb einer Stufe gilt die Reihenfolge
  aus `showIf`.
- Hat das Gerät ein Fahrzeugbild (`vizCar image=`), zeigt der Block es.
- „seit 18:12 Uhr": die Seite merkt sich selbst, wann eine Bedingung erstmals
  zutraf. Der Zeitstempel eines Readings taugt dafür nicht — er ist die letzte
  Meldung, nicht der letzte Wechsel. Bei einem Zahlenvergleich, der beim Laden
  schon zutrifft, steht darum nichts da statt etwas Falschem.
- Passt die Liste nicht auf den Schirm, fällt von unten weg, was am wenigsten
  wichtig ist; die letzte Zeile nennt den Rest. `maxTiles` deckelt weiterhin.
- Neues Symbol `auto` für `vizIcon`.
- Skins können auf einem anderen aufbauen (`SKIN_BASIS` in `app.js`).
- Tests: `t/seite/cases/lage-liste.js` (zehn Fälle); `fall.url` darf die
  Profil-Adresse jetzt ersetzen, wenn sie mit `?` beginnt.

---

## v0.39.1 — 10.11.2026

- `vizIcon` auch bei **Befehls-Kacheln** (`actions`, Knöpfe aus `webCmd`):
  Symbol in der Zustandszeile, gleiche Farbe, es schaltet nichts. Anlass: das
  Garagentor auf der Lage-Seite („Segmenttor: offen") hatte kein Symbol.
- Neues Symbol `tor` (Garage mit Lamellen, vom Nutzer aus zwei Entwürfen gewählt).

---

## v0.39.0 — 10.11.2026

**Symbole auch auf Sensor- und Text-Kacheln (`vizIcon`)**

- `vizIcon` wirkt jetzt auch bei **Sensor-** und **Text-Kacheln**: das
  Symbol steht links neben dem Hauptwert (bzw. dem Text), skaliert mit dessen
  Schriftgröße und trägt dessen Farbe — mit `vizStates` also ok/warn/bad.
  Anlass: auf der Lage-Seite standen „Wintermodus aktiv" oder „Reserve
  gesperrt" als reiner Text; aus der Ferne erkennt man ein Symbol schneller.
- Neue Symbole: `frost`, `batterie`, `tonne`, `waesche`, `roboter`,
  `maeher`, `fenster`, `tuer`, `alarm`, `wasser`, `gast` (vorher nur
  lampe|steckdose|lautsprecher|luefter|pumpe|tv|heizung|power für Schalter).
- Die Symbole liegen jetzt gemeinsam in `widgets/icons.js`; die
  Schalter-Kachel nutzt dieselbe Tabelle (Verhalten unverändert).

---

## v0.38.0 — 30.10.2026

**Lage-Seite `#lage`: eine Seite, die sich nach dem Zustand richtet**

- Neues Sonderziel `#lage` in `tvScenes` (wie `#uhr`). Inhalt über das neue
  Sicht-Attribut `showIf`: je Zeile `gerät[=größe[/widget]][:bedingung]`.
  Ohne Bedingung steht die Kachel immer da („Überblick"), mit Bedingung nur,
  wenn sie zutrifft („Jetzt wichtig", oben). Reihenfolge = Priorität,
  `maxTiles` deckelt die bedingten Kacheln. Trifft nichts zu: „Alles in Ordnung".
- Größe/Widget gelten nur auf dieser Seite (Attribut-Kopie) — die Geräte und
  alle anderen Seiten bleiben unverändert. Anlass: auf der Wandtablet-Seite
  „Jetzt" hätte ein kleinerer Tesla auch die Solar-Seite verkleinert.
- Bedingungen wie `vizAlert`, dazu `&` (UND), `@hour`/`@wday` und
  `{heute}`/`{morgen}` im Vergleichswert (Müll morgen:
  `STATE~{morgen}&@hour>=14`). Auswahl wird alle 5 s geprüft.
- Auf der Lage-Seite entfallen die Status-Chips (sie wiederholten, was die
  Seite selbst zeigt); die Hinweis-Leiste (`vizAlert`) bleibt.
- `agenda`: neue Option `vizAgenda max=<n>`. Auf der Lage-Seite Default 4
  (fester Teil) bzw. 1 (bedingte Kachel: nur der Termin, um den es geht).
- Test: `t/seite/cases/lage.js` (Auswahl, Prio/maxTiles, „Alles in Ordnung",
  Nachzeichnen bei Zustandswechsel).

---

## v0.37.27 — 23.09.2026

**Solvis: „Ertrag" zeigt den Tagesertrag statt des Gesamtzählers**

- Die Zeile „Ertrag" der `solvis`-Kachel las `SE.Solarertrag_kWh` — das ist
  der Zähler der Anlage seit Inbetriebnahme (beim Nutzer 48947 kWh) und sagt
  auf einer Kachel nichts. Sie heißt jetzt **„Ertrag heute"** und nimmt den
  Tageswert: zuerst ein Reading `statSE.…Today` (userReading), sonst den
  `Day:`-Teil aus `statSE.Solarertrag_kWh`, den ein `statistics`-Gerät mit
  `deltaReadings SE.Solarertrag_kWh` ablegt. Ohne beides bleibt der
  Gesamtzähler stehen, dann ehrlich als „Ertrag gesamt" beschriftet.
- `vizReadings` wirkt auf dieses Widget nicht — es zeichnet seine Zeilen
  selbst. Deshalb kam ein dort eingetragenes „Ertrag heute" nie an.
- Neu: `t/widget/cases/solvis.js` mit Fixture aus dem echten `mySolvis`;
  der Runner liefert dafür zusätzlich `r.reihen` (Beschriftung/Wert je Zeile).

---

## Ohne Versionssprung — 20.09.2026

**Neues Bild für „lädt": leuchtendes Kabel und Ladeport, ohne feste Zahl**

- `tesla-laedt.png` ersetzt durch ein Rendering mit grün leuchtendem Kabel
  und Ring am Ladeport (Vorlage vom Nutzer, Grünscreen). Der Wagen ist dabei
  aus einem etwas anderen Winkel gerendert als `tesla-frei`/`tesla-steckt`;
  beim Wechsel in den Zustand „lädt" springt die Ansicht also. Bewusst in Kauf
  genommen, Variante A mit ganzem Kabel gewählt.
- **Die „85 %" aus der Vorlage sind herausgerechnet.** Die Zahl war ins
  Heckleuchten-Band gemalt und hätte neben dem echten Ladestand im Balken
  darunter gestanden. Der rote Balken ist an der Stelle zeilenweise zwischen
  linkem und rechtem Nachbarpixel interpoliert.
- Maße: 831 × 586, Auto 806 × 388, **Autohöhe 66 % der Bildhöhe** (vorher
  95 %). Weil die Kachel das Bild auf 164 px Höhe einpasst, ist der Wagen im
  Ladezustand jetzt kleiner dargestellt (Tablet 109 statt 156 px). Das ist der
  Preis für das ganze Kabel — der gekürzte Zuschnitt (93 %) lag als Variante
  vor und wurde nicht gewählt.
- Freistellen (`docs/img/car/freistellen-gruen.py`): relative Grünstichigkeit
  `(g − max(r,b)) / g` statt absolut, sonst bleibt der Bodenschatten als grüner
  Fleck stehen; Hintergrund nur, was mit dem Bildrand zusammenhängt, damit der
  grüne Ring im Wagen bleibt; Entmischen der Randpixel statt bloßem Maskieren.
  Auf hellem und dunklem Grund gegengeprüft, Kachel im Seitentest-Rahmen
  (Tablet und TV) aufgenommen.

## v0.37.26 — 13.09.2026

**Seitentest im Repo (`t/seite`) — und ein Fund beim ersten Lauf**

- Die FHEMWEB-Attrappe, mit der die letzten Runden gemessen wurden (Kopfhöhe,
  Snap, Auto-Paging, Event-Rahmen, Hero-Deckel, Titel-Link), liegt jetzt im
  Repo statt im Sitzungs-Scratchpad: `node t/seite/run.js`. Sie fährt die
  **ganze** SPA gegen einen kleinen Node-Server mit den drei Endpunkten, die
  die Oberfläche braucht, mit den echten Sicht-Attributen von `myViz` und
  einem bereinigten Auszug der Solar-Geräte (`t/seite/fixtures/`,
  `extrakt.py` baut ihn neu). Drei Profile: Tablet, Handy (isMobile), TV.
- **Snap auf dem Handy: die Hero-Kacheln rasteten nicht.** Die Regel
  `scroll-snap-align: start` galt nur für `.viz-grid > *`; die drei Kacheln
  des Hero-Bands (Auto, Solvis, Energiefluss, je ~430 px) hatten keinen
  Rastpunkt, ein Wisch über das Band endete mitten in einer Kachel. Erst der
  Seitentest hat es gezeigt — das Messrezept von v0.37.20 war in einem Raum
  ohne Band angewendet worden. Jetzt rasten auch die Band-Kacheln, und die
  erste bekommt wie im Raster einen `scroll-margin-top` in Höhe des h2, damit
  die Raumüberschrift nicht unter der Kopfzeile landet.

## v0.37.25 — 13.09.2026

**watertank: „zuletzt gegossen" beantwortet jetzt die Frage, die draufsteht**

- Die Kachel zeigte am 13.09. gleichzeitig **„397 l heute gegossen"** und
  **„zuletzt gegossen vor 40 Std."** Beide Zahlen waren richtig — sie
  beantworten nur verschiedene Fragen. `lastWatering` und
  `lastCircuitWatering` entstehen im Modul **nur beim regulären Abschluss**
  eines Laufs; an dem Tag brach jeder der fünf Teilläufe am leeren Fass ab, und
  keiner von beiden wurde gesetzt. Die Menge dagegen wird bei jedem
  Ventilschluss gebucht.
- Neue Rolle **`lastFlow`** (Default `lastWaterFlow`, Modul
  Gartenbewaesserung ab v1.0.93): der Zeitpunkt, zu dem zuletzt wirklich
  Wasser floss. „zuletzt gegossen" nimmt jetzt den spätesten der **drei**
  Zeitpunkte. Fehlt das Reading — älteres Modul —, bleibt es bei den beiden
  alten, die Kachel verhält sich unverändert.
- Hinkt der letzte **Abschluss** dem letzten Fluss um mehr als sechs Stunden
  hinterher, kommt eine zweite Zahl dazu: **„zuletzt fertig"** in Warnfarbe.
  Das ist die eigentliche Störung — seit Stunden kommt kein Gießprogramm mehr
  durch — und sie steht in keinem Alarm-Reading, weil das Modul den Zyklus für
  laufend hält. Im Normalbetrieb erscheint die Zahl nicht.
- Steht der Zeitpunkt in der Zukunft (Uhr des Tablets gegen die des Servers),
  liefert die Altersrechnung nichts und die erste Zahl fällt aus. Dann bleibt
  auch die zweite weg: „39 Std. zuletzt fertig" allein liest sich wie die
  Antwort auf die Frage, die gerade nicht beantwortet wird. Beim Messen
  aufgefallen, nicht beim Lesen.
- Gemessen mit der FHEMWEB-Attrappe und Playwright, Gerätedaten aus
  `FHEM-Instanz`, vier Fälle bei 320/400/420 px: sechs bzw. sieben Zahlen,
  zwei Zeilen, kein Überlauf quer (`scrollWidth - clientWidth` = 0), Kachel
  306–355 px hoch.

## v0.37.24 — 07.09.2026

**Kopfzeile: der Titel „FHEMVIZ ↗" führt zurück nach FHEMWEB**

- Bisher gab es aus dem Dashboard keinen Weg zur normalen FHEM-Oberfläche.
  Jetzt ist der Titel links in der Kopfzeile ein Link auf die FHEMWEB-Basis,
  aus der die Seite geladen wurde (`…/fhem/fhemviz/index.html` → `…/fhem`);
  der Pfeil in Akzentfarbe markiert ihn. Zurück geht es über den Menüeintrag
  „FHEMVIZ", den das Modul in FHEMWEB einträgt.
- Kostet keinen Pixel Kopfhöhe. Drei Stellen waren durchgespielt: eine eigene
  Pille in der Kopfzeile hätte auf Tablet und Handy eine Zeile gekostet
  (91 → 129 bzw. 142 → 180 px), ein Eintrag am Ende der Raumleiste liegt auf
  dem Handy außerhalb des Sichtbereichs.
- Im TV-Modus ist der Link aus (`pointer-events: none`, kein Pfeil): der erste
  Tipp gehört dort `tvTouch` und wechselt in die Tablet-Ansicht, die den Link
  dann zeigt.

## v0.37.23 — 04.09.2026

**`watertank`: beim Pumpen mit offenem Hahn schiebt die Leitung nach**

- Die Live-Rechnung während einer Befüllung Fass → IBC zog dem Fass die volle
  Pumpenrate ab und schrieb dieselbe Menge dem IBC gut. Mit offenem Hahn stimmt
  nur das Zweite: unter der Schwimmerhöhe öffnet das Schwimmerventil und
  liefert nach, das Fass sinkt nur um Pumpe minus Zulauf (37 − 22,5 = 15 l/min).
  Am 04.09. war das Fass in der Kachel nach 2,3 Minuten leer gezeichnet,
  während die Pumpe noch vier Minuten lief (87 l Fass + 142 l Zulauf in 6,3 min).
  Der Nutzer: „an den Zahlen habe ich nicht gesehen, dass Stadtwasser dazu
  fließt". Jetzt: Fass sinkt netto, IBC bekommt brutto, die Leitungs-Zuleitung
  leuchtet mit, und die Kopfzeile sagt `Fass → IBC · 37,4 l/min · Hahn +22,5`.
- Dieselbe Rechnung wie bei den Gießkreisen seit v0.37.22 und wie
  `RecordIbcFillRun` im Modul (v1.0.88).

## v0.37.22 — 03.09.2026

**`watertank`: der vierte Weg – von der Pumpe in den Garten**

- **Gartenabgang gezeichnet.** Die Tauchpumpe hatte im Schema nur einen
  Ausgang (zum IBC). Jetzt geht von ihr eine zweite Leitung nach unten rechts
  aus dem Bild, mit Regner-Fächer und Beschriftung „Garten". Läuft ein Kreis
  (`currentValve` gesetzt), leuchtet sie und das Pumpenrad ist an; die übrigen
  Rohre bleiben dunkel. Anlass: „zeigt das Bewässern eigentlich nichts an?" –
  bis dahin stand nur „Gießt · Pool" in der Kopfzeile, das Fass rührte sich
  nicht.
- **Das Fass sinkt während des Kreises.** Das Modul bucht die Entnahme erst
  beim Schließen des Ventils; die Kachel rechnet ab dem Zeitstempel von
  `currentValve` mit `valve<N>Flow_lpm` mit – wie bisher schon bei Pumpe und
  Schwerkraft. Mit offenem Hahn dieselbe Rechnung wie `MainsDuringDraw` im
  Modul (v1.0.88): bis zur Schwimmerhöhe leert der Kreis allein, darunter
  liefert der Hahn nach – zieht der Kreis weniger als der Hahn liefert, bleibt
  das Fass auf der gestrichelten Linie stehen.
- **Farbe sagt, was im Garten landet.** Cyan, solange Regenwasser fließt;
  sobald der Hahn den Kreis trägt, werden Gartenleitung und Fächer graublau,
  und die Leitungs-Zuleitung links leuchtet mit (vorher galt sie bei Fass auf
  Höhe als „zu").
- **Kopfzeile:** `Gießt · Pool · 8,2 l/min · noch 6 min · 1/3` aus
  `remainingTime` und `cycleProgress`; bei Pause steht „Pause".
- **Zahlenzeile:** „heute gegossen" aus `watered_today_l` (Modul
  Gartenbewaesserung ab v1.0.89). Fehlt das Reading, fehlt die Zahl.
- Neue Rollen in `vizTank`: `valveNum`, `remaining`, `progress`,
  `wateredToday`.

Nichts am bestehenden Bild verändert – Dach, Regen, Fass, IBC und beide
Transportwege sind, wie sie waren.

## Ohne Versionssprung — 29.08.2026

**Geändert**

- **Alle drei Fahrzeugbilder ersetzt** (`tesla-frei`, `tesla-steckt`,
  `tesla-laedt`). Sie stammen jetzt aus **einer** Grünscreen-Vorlage, sind also
  in Beleuchtung und Maßstab identisch; „steckt" und „lädt" zeigen dieselbe
  Ansicht und unterscheiden sich nur durch das leuchtende Kabel — der Wagen
  springt zwischen diesen beiden Zuständen also nicht mehr.

  | | Bild | Auto | Autohöhe / Bildhöhe |
  |---|---|---|---|
  | `tesla-frei` | 900 × 511 | 847 × 498 | 0,97 |
  | `tesla-steckt` | 900 × 540 | 847 × 513 | 0,95 |
  | `tesla-laedt` | 900 × 568 | 846 × 540 | 0,95 |

  Das letzte Verhältnis ist die Zahl, die zählt: die Kachel passt das Bild per
  `object-fit: contain` auf 164 px Höhe ein, also bestimmt es die dargestellte
  Autogröße.

  Drei Dinge waren beim Freistellen zu lösen, alle drei erst durch Nachmessen
  aufgefallen:

  - **Grünstichigkeit relativ zur Helligkeit** messen, nicht absolut. Der
    Bodenschatten hat dieselbe Farbe wie der Hintergrund, nur dunkler — absolut
    gemessen bleibt er als freischwebender Fleck stehen. Auf dem dunklen
    Kachelgrund unsichtbar, auf hellem sofort zu sehen.
  - **Das türkise Ladekabel schützen** (`b > 0,40·g`): das relative Maß allein
    fraß ein Fünftel davon (1060 → 846 Pixel).
  - **Nach Zusammenhangskomponenten trennen**, nicht mit einem waagerechten
    Schnitt. Das Kabel des mittleren Wagens läuft schräg nach unten links bis
    y 904, also mitten in das untere Bild; ein gerader Schnitt ließ dort einen
    Kabelstummel stehen.

  Unten sind die Bilder mit **−30°** beschnitten: die Kante fällt nach links ab
  und läuft damit unter dem Wagen durch (0 Pixel vom Wagen entfernt). In der
  Gegenrichtung läge sie am linken Rand 327 px höher und kappte das Vorderrad.

  Am `vizCar`-Attribut ist nichts zu ändern, die Dateinamen bleiben. Die
  Zwischendatei `tesla-laedt-heck.png` ist damit hinfällig und wieder entfernt.

---

## v0.37.15 — 28.08.2026

**Geändert**

- **Rasterschritt von 26 auf 52 px.** Auf Wunsch — die Zwischenstufe aus dem
  Variantenvergleich. Gegenüber 26 px:

  | | 26 px | 52 px |
  |---|---|---|
  | kleine Schalter-Kachel | 98 px (9–26 leer) | 114 px (25–42 leer) |
  | Sileno | 242 (11 leer) | 238 (7 leer) |
  | Lüfter Schlafzimmer | 242 (2 leer) | 300 (44 leer), wieder große Typografie |
  | Garagentor | 134 (26 leer) | 114 (6 leer) |
  | Höhe des Raums | 943 px | 993 px |

  Drei abgeleitete Zahlen mussten mitwandern, sonst bricht das Raster:
  die `vizSize`-Zeilenspannweite (sechs → **vier** Schritte, `registry.js`),
  die Schwelle für die größere Typografie automatisch gewachsener Kacheln
  (acht → **fünf**, damit sie bei denselben ~250 px Inhalt greift) und die
  Obergrenze der Spannweite (19 → 11). Alle drei stehen mit ihrer Rechnung
  im Kommentar; die CSS-Variable weist jetzt darauf hin.
  TV-Rasterschritt entsprechend 35 → 70 px.

  Bearbeiten-Modus, Hero-Band, `watertank`-SVG, `mealplan` und die TV-Szenen
  messen unverändert — der Bearbeiten-Modus, weil er an
  `--viz-tile-unit` hängt und nicht am Rasterschritt.

---

## v0.37.14 — 28.08.2026

**Geändert**

- **Der „Anker" des bento-Skins ist weg.** Eine CSS-Regel machte die **erste**
  Kachel jeder Gruppe ohne eigenes `vizSize` doppelt breit — „damit bekommt
  jeder Abschnitt einen Anker". Die Regel hängt aber an der **Position**, und
  die trägt keine Bedeutung: welche Kachel breit wird, entscheidet die
  alphabetische Reihenfolge bzw. `sortby`. In der Praxis traf es damit
  einfache Schalter („3D Drucker", „Heute heizen"), während die inhaltsreiche
  Kachel daneben schmal blieb.

  Teurer als nur schief: in einer Gruppe mit zwei Kacheln schiebt die breite
  erste die zweite in die nächste Zeile, und daneben bleibt eine Spalte leer.
  Gemessen an einem echten Raum mit 18 Kacheln in acht Gruppen:

  | | mit Anker | ohne |
  |---|---|---|
  | Höhe des Raums | 1303 px | **943 px** |
  | doppelt breite Kacheln | 7 von 18 | **1** (die mit gesetztem `vizSize 2x1`) |
  | im Bearbeiten-Modus | 1800 px | 1226 px |

  Wer eine Kachel hervorheben will, sagt es weiterhin ausdrücklich:
  `vizSize 2x1` für breiter, `vizHero` für das Band ganz oben.

  Nebenbei verschwindet damit eine schiefe Spalte: eine Gruppe mit **einer**
  Kachel bekam durch den Anker ein Raster aus `260px 17px`.

  Hero-Band, `watertank`-SVG, `mealplan` und die TV-Szenen messen unverändert.

---

## v0.37.13 — 28.08.2026

**Geändert**

- **Kacheln sind nicht mehr deutlich höher als ihr Inhalt.** Die Zeilen-
  spannweite wird aufgerundet, und die Rasterzeile war mit **104 px** so grob,
  dass in der Kachel bis zu **101 px** leer blieben (gemessen an der
  Sileno-Kachel: 231 px Inhalt in einer 332 px hohen Kachel; Lüfter 76 px leer,
  Waschmaschine 55 px). Der Rasterschritt ist jetzt **26 px** (TV: 35 statt
  140) — dieselbe Anordnung, nur feiner gerastert:

  | | vorher | nachher |
  |---|---|---|
  | Sileno | 332 px (101 leer) | 242 px (11 leer) |
  | Lüfter Schlafzimmer | 332 px (76 leer) | 242 px (2 leer) |
  | Waschmaschine | 218 px (55 leer) | 170 px (23 leer) |
  | kleine Schalter-Kachel | 104 px | 98 px |
  | TV, Leerraum je Kachel | 190–408 px | 108–204 px |

  Was „eine Kachel" bedeutet, hängt jetzt an der neuen Variable
  `--viz-tile-unit` (104 px, TV 140) statt am Rasterschritt. Daran hängen
  `vizSize` (`1x2`/`2x2` = sechs Rasterschritte ≈ zwei Einheiten) und der
  Bearbeiten-Modus, in dem eine Rasterzeile weiterhin eine ganze Kachel ist —
  dort wird die Zeilenhöhe wie bisher um die Werkzeugleiste angehoben.
  Gegengeprüft: Bearbeiten-Modus misst Pixel für Pixel wie vorher, Hero-Band,
  `watertank`-SVG, `mealplan` und die TV-Szenen ebenfalls; eine Kachel mit
  gesetztem `vizSize` ist 206 statt 218 px hoch.

- Die größere Typografie **automatisch** gewachsener Kacheln beginnt später
  (acht Rasterschritte statt „mehr als eine Zeile", also rund 250 px Inhalt
  statt 114). Kacheln, die nur knapp über eine Zeile hinauslaufen, springen
  damit nicht mehr in Großschrift. Ein am Gerät gesetztes `vizSize` bringt
  seine Typografie unverändert selbst mit.

**Korrektur**

- **`vizHero full` war im Editiermodus nicht erreichbar** — schlimmer noch: der
  Knopf prüfte nur `1|true|yes|on`, eine Kachel mit `full` sah dort also
  **aus** aus, und ein Klick hat das `full` stillschweigend auf `1`
  heruntergesetzt. Der Knopf schaltet jetzt durch alle drei Zustände
  (aus → Band → volle Fläche) und zeigt den aktuellen an; geprüft wird mit
  denselben Funktionen wie im Layout, die auch die Altschreibweisen `2` und
  `voll` kennen.
- **Die Werteliste der `viz*`-Attribute veraltete in der Attributauswahl.**
  `addToDevAttrList` vergleicht ganze Zeichenketten: ändert sich die Werteliste
  eines Attributs, bleibt die alte Fassung daneben stehen — und FHEMWEB nimmt
  für das Dropdown den **ersten** Treffer, also die älteste. In einer
  gewachsenen Installation standen dort 21 Fassungen von `vizWidget` (eine je
  Version, die ein Widget hinzugefügt hat) und zwei von `vizHero`; angeboten
  wurde `vizHero:1,0` — ohne `full`. Beim Laden des Moduls wird eine vorhandene
  Fassung jetzt zuerst entfernt (`delFromAttrList` trifft über den Namen) und
  dann die aktuelle eingetragen; nach `reload 98_FHEMVIZ` + `save` ist die
  Liste sauber.
  Neuer Test `t/userattr.pl` — läuft ohne FHEM-Installation, ruft
  `FHEMVIZ_Initialize` gegen eine Attrappe der beiden fhem.pl-Funktionen auf.
  Gegengeprüft, dass er ohne die Reparatur rot wird (4 Fehler).

---

## v0.37.12 — 28.08.2026

**Neu**

- **`watertank` zeigt Bodenfeuchte und wann zuletzt gegossen wurde.** Die Kachel
  stellte bisher nur den Vorrat dar — was damit passiert ist, war ihr nicht zu
  entnehmen. Ob überhaupt gegossen wurde, musste man im Log nachsehen; in der
  Nacht zum 28.08. lief der Zyklus vollständig durch und der Eindruck war
  trotzdem, es sei nichts passiert.

  Zwei Zahlen kommen dazu: `soilMoisture` als Prozentwert und das Alter der
  letzten Bewässerung. Dafür gilt der **spätere** von `lastWatering`
  (Nachtzyklus) und `lastCircuitWatering` (einzeln gestarteter Kreis) — wer auf
  die Kachel schaut, will wissen, wann zuletzt Wasser lief, nicht über welchen
  der beiden Wege.

  Die Zahlenzeile ist dafür nicht mehr fest dreispaltig, sondern packt nach
  Platz (`auto-fill`): auf der 2x2-Kachel in eine Zeile, auf schmalen Sichten in
  zwei. Fehlende Readings werden wie bisher weggelassen, nicht geraten; alle
  drei sind über `attr <gerät> vizTank` umhängbar
  (`moisture=`, `lastWatering=`, `lastCircuit=`).

- **Langsamer Neuzeichen-Takt im Leerlauf.** „Zuletzt gegossen" läuft mit der
  Uhr, nicht mit den Ereignissen. Bisher zeichnete die Kachel nur während eines
  Transports nach (alle 5 s) — die Altersangabe wäre stehengeblieben, bis das
  Gerät zufällig etwas meldet. Ausgerechnet nachts, wenn die Frage aufkommt, ist
  es dort still. Jetzt: 5 s während eines Laufs, sonst 60 s.

---

## v0.37.11 — 27.08.2026

**Korrektur**

- **Dunkler Schirm mit rotem Rahmen, bis jemand die Seite neu lädt.** Der rote
  Rahmen ist die Event-Übernahme (`set <viz> scene`, CSS `body.viz-alert`).
  `forceScene()` hat den Rahmen gesetzt, dann gezeichnet und **erst danach**
  den Timer scharf gemacht, der ihn wieder abnimmt. Wirft eine der
  Zeichenroutinen dazwischen — ein Widget, das über ein fehlendes Reading
  stolpert, reicht — dann bleibt der Rahmen für immer stehen **und** die
  Rotation steht still: ihr Timer war eine Zeile vorher gelöscht worden.
  Jetzt wird die Freigabe zuerst scharf gemacht und danach gezeichnet; das
  Zeichnen selbst liegt in einem `try`. Dieselbe Reihenfolge in `_show()`,
  wo die Rotation an genau derselben Stelle sterben konnte.
  Nachgestellt mit einem Widget, das beim Zeichnen wirft: vorher blieb der
  Rahmen über den ganzen Messzeitraum stehen und die Szene wechselte nie,
  nachher ist er nach Ablauf der Szenenzeit weg und die Rotation läuft weiter.
- **Zeichenfehler sind jetzt sichtbar.** Sie stehen in der Statuszeile (mit
  Angabe, welche Szene) und bleiben dort, bis die Seite neu geladen wird — auf
  dem Wandtablet gibt es keine Browser-Konsole, in der man sonst nachsehen
  könnte.

---

## v0.37.10 — 24.08.2026

**Korrektur**

- **Im TV-Modus war nach `set <viz> reload` der Zoom weg.** Der TV-Pfad
  rechnet seinen Skalierungsfaktor aus `window.innerWidth` — und die hängt am
  Meta-Viewport. Der kann aus einem *früheren* Seitenzustand stammen: die
  Tablet-Ansicht von `tvTouch` setzt `width=<Layoutbreite>`, und ein WebView
  (Fully) nimmt das über ein Neuladen mit. Steht dort zufällig dieselbe Zahl
  wie in `?width=` (beim Wandtablet 1000), ergibt sich Faktor 1 und es wird
  **gar nicht** skaliert.
  Der TV-Pfad setzt den Meta-Viewport jetzt erst zurück und misst dann; nach
  dem nächsten Layout und bei jeder Größenänderung wird nachgemessen (mit
  Moduswächter, damit ein `tvTouch`-Wechsel nicht doch noch ein `transform`
  am body bekommt).
  Nachgestellt mit Tablet-Emulation und vorbelegtem `meta viewport
  width=1000`: vorher `innerWidth=1000` und **kein** Transform, jetzt
  `innerWidth=1280` und `scale(1.28)` — gleich dem sauberen Start.
- **`set <viz> reload` navigiert statt neu zu laden** (`location.replace`
  statt `location.reload`). Ein Neuladen stellt den vorherigen Seitenzustand
  wieder her — Scrollstand und auf Mobilgeräten auch die Skalierung; nach
  einem Versionswechsel ist ein sauberer Start das Gewollte.
- `clearScale()` hat beim Zurücksetzen `viewport-fit=cover` verschluckt, die
  Seite verlor also nach einem `tvTouch`-Wechsel die Notch-Freigabe.

---

## v0.37.9 — 24.08.2026

**Neu**

- **`set <viz> reload`** — lädt alle offenen Browser neu. Nach einem
  `update` + `reload 98_FHEMVIZ` laufen Wandtablet, Handy und jeder offene
  Browser weiter mit den **alten** JS-/CSS-Dateien; die Statuszeile meldet
  einen Versionskonflikt, und man muss an jedem Gerät von Hand nachladen.
  Der Befehl geht über den vorhandenen Longpoll an jeden Client — kein
  Umweg über Fully oder eine URL-Umschaltung, und er erreicht auch die
  Browser, an die man sonst nicht denkt.
  Die Clients laden **gestaffelt** (0,2–2,7 s zufällig), damit nicht alle
  gleichzeitig am selben FHEMWEB anklopfen. Als Zähler statt Zeitstempel
  umgesetzt, sonst ändert sich das Reading bei zwei Aufrufen in derselben
  Sekunde nicht und der zweite bliebe wirkungslos.
  Gegengeprüft mit einer FHEMWEB-Attrappe, die die Zeile
  `["myViz-reload","1",""]` in den offenen Longpoll schiebt: 1 → 2
  Ladevorgänge, `index.html` zweimal geholt.

## v0.37.8 — 24.08.2026

**Neu**

- **Mehrere Kalender in einer `agenda`-Kachel**: `attr <dev> vizAgenda
  src=<gerät>[:<farbe>],…` legt die Termine der genannten Geräte zusammen und
  sortiert sie **nach Datum**. Beschriftung je Zeile ist der `alias` des
  Quellgeräts, die Herkunft steht als farbige Kante links und als Kürzel
  rechts. Farbnamen wie bei `vizReadings` (`ok|warn|bad|accent|blau`) oder eine
  CSS-Farbe — fünf Namen reichen für beliebig viele Kalender nicht, und drei
  davon sind belegt (rot = Alarm, bernstein = heute).
  Die Herkunft färbt bewusst **nur die Kante**: die Fläche gehört weiter
  „heute/morgen". Ein erster Versuch mit `accent` für einen Kalender war genau
  daran unbrauchbar — die bernsteinfarbene Kante saß unsichtbar in einem
  bernsteinfarbenen „Heute"-Rahmen.
  Auf einer schmalen Kachel entfällt das Kürzel (Container-Query auf die
  **Kachel**breite, nicht die des Fensters) — sonst blieb vom Termin nur
  „6h Clau…" übrig. Zeilen ohne lesbares Datum stehen hinten statt zu
  verschwinden; das ist meist eine Meldung des Kalenders.

## v0.37.7 — 23.08.2026

**Neu**

- **`attr <viz> snap kachel|gruppe|off`** — rastendes Scrollen auf
  Tablet/Handy. Ohne das endete ein Wisch irgendwo, und oben steckte eine
  halbe Kachel unter der klebenden Kopfzeile. Gemessen in einem langen Raum,
  vier Wische, angeschnittene Kacheln an der **Oberkante**:

  | Fenster | `off` | `kachel` |
  |---|---|---|
  | 1280×800 | 6 (96 px) | **0** |
  | 800×1280 | 16 (1264 px) | **4** (236 px) |
  | 420×900 mit `zoom 0.9` | 6 (488 px) | 8, aber nur **160 px** (Schlieren) |

  `kachel` ist Default und rastet auf Kachelzeilen, `gruppe` auf
  Gruppenüberschriften (ruhiger, wirkt aber nur an Gruppenanfängen — in einer
  Gruppe, die höher als der Schirm ist, gibt es keinen Rastpunkt), `off` ist
  das alte Verhalten. Per URL übersteuerbar: `?snap=gruppe`.
  Gerastet wird weich (`proximity`): ein langer Wisch bleibt lang, es rastet
  nur beim Ausrollen ein. Im **TV-Modus wirkungslos** — der scrollt nicht, er
  blättert.
  Zwei Fallen: ohne `scroll-padding-top` in Kopfzeilenhöhe rastet es sauber,
  die Kachel steht aber *unter* der Kopfzeile; und unter `?zoom=` ist nicht
  `html` der Scroller, sondern `body` — ohne die zweite Regel rastete genau
  das Handy nie.
  Die **Unterkante** wird davon nicht besser: sitzt oben eine Kante, guckt
  unten der Rest einer Reihe herein. Dafür müsste die Kachelzeilenhöhe je
  Schirm nachgerechnet werden.

## v0.37.6 — 22.08.2026

**Behoben**

- **`watertank`: die Füllstände standen still, obwohl das Rohr leuchtete.**
  Nicht das Widget, sondern eine fehlende Zahl — `ibcToBarrelFlow_lpm` gab es
  als Reading nicht mehr (das Modul lernt die Rate nur aus vollständigen
  Läufen, ein Statefile-Rückfall hatte sie gekostet). Die Kachel nimmt jetzt
  Reading zuerst, dann das gleichnamige **Attribut** — dieselbe Reihenfolge
  wie das Modul. Dabei aufgefallen: die Kopfzeile zeigte die Rate nur für
  Fass → IBC, jetzt für beide Richtungen.

## v0.37.5 — 22.08.2026

**Behoben**

- **Der Wunschlimit-Balken der `car`-Kachel rechnete mit zwei Skalen.** Die
  Farbflächen (Ladestand, blasse Strecke bis zum Limit) lagen auf 0–100, der
  **Griff** dagegen auf der Spanne aus dem `setList`. Bei
  `wish_charge_limit:slider,20,5,100` saß ein Limit von 25 % deshalb bei
  (25−20)/(100−20) = **6 %** der Schiene, während die Farbfläche daneben bei
  25 % endete — der Griff stand mitten in der Ladestands-Füllung.
  Gemessen: Griff 6,3 % gegen Farbfläche 25,1 %, danach 25,0 gegen 25,1 %.
  Der Regler läuft jetzt über 0–100; Anfang und Schrittweite aus dem `setList`
  begrenzen weiterhin, wie weit sich der Griff ziehen lässt und welcher Wert
  gesendet wird — der Griff rastet auf erlaubte Werte und bleibt oberhalb des
  Anfangs stehen.

## v0.37.4 — 22.08.2026

**Behoben**

- **`watertank`: das Leitungsrohr floss weiter, obwohl der Schwimmer zu war.**
  Animiert wurde, solange `mainsSupply` auf `on` stand — der Hahn ist dann
  offen, aber ab `barrelFloatLevel` macht das Schwimmerventil dicht. Jetzt
  fließt das Rohr nur unterhalb der Schwimmerhöhe und ist sonst abgeblendet
  sichtbar (die Zufuhr *ist* offen, sie fördert nur nicht). Dazu rechnet der
  Leitungswasser-Anteil im Fass gegen den gezeichneten Stand statt gegen den
  gebuchten.

## v0.37.3 — 21.08.2026

**Geändert**

- **Die Batterie der `flow`-Kachel setzt sich vom Hintergrund ab.** Rahmen und
  Pol-Kappe hatten `--viz-border` — im dunklen Theme `#262c35` auf der Karte
  `#151920`, also kaum sichtbar. Die Form entstand praktisch nur durch die
  Füllung; bei niedrigem Ladestand war fast nichts zu sehen, und auf dem
  Wandtablet aus einigen Metern verschwand das Symbol.
  Jetzt tragen Rahmen und Kappe die **Ladefarbe** (wie Füllung und Zahl),
  gemischt mit der Rahmenfarbe, der Körper ist auf `--viz-raised` aufgehellt
  und ein dunkler Innenschatten trennt beides. Füllung von 26 auf 34 %.
  Ein neutraler grauer Rahmen war ebenfalls gebaut und verworfen: auf dem
  Wandtablet immer noch zu leise.

## v0.37.2 — 21.08.2026

**Behoben**

- **`vizHero full` wurde im Browser zu groß.** Bisher bestimmte allein die
  **Breite**, wie hoch die Vollbild-Kachel wird. Widgets mit festem
  Seitenverhältnis — `watertank` leitet die Höhe seiner Zeichnung aus der
  Breite ab (viewBox 220:108) — wuchsen in einem breiten Browserfenster über
  den Schirm hinaus: gemessen bei 1850×820 eine Kachel von **926 px in 780 px**
  sichtbarer Fläche, die Seite scrollte 424 px. Jetzt zählt das Kleinere von
  Breite und Höhe, die Zeichnung wird verkleinert und mittig gestellt
  (Kachel 690, Zeichnung 577).
  Eine Obergrenze allein genügte nicht: die Grid-Zeile richtet sich nach dem
  Inhalt, die Grenze schnitt die Zeichnung nur ab (Kachel 690, Zeichnung
  weiter 813). Erst `grid-template-rows: minmax(0, 1fr)` erlaubt der Zeile,
  unter die Inhaltshöhe zu gehen.
  Der **TV-Modus bleibt unberührt** — dort ist die Höhe bewusst genau ein
  Schirm minus Rahmenabstand, damit das Auto-Paging sauber blättert; die
  Browser-Grenze hätte die Kachel dort um 43 px gekürzt (im Test 660 → 617).

## v0.37.1 — 21.08.2026

**Neu**

- **`home=` in `vizCar` nimmt mehrere Schreibweisen**, mit `|` getrennt:
  `home=Im Nott|Zuhause|Home`. Nötig, weil das Auto je nach Eingabe etwas
  anderes meldet — die **Adresse** („Im Nott 35, 48301 Nottuln"), einen
  **POI-Namen** („Moubis Dülmen") oder den **Namen eines gespeicherten Ortes**
  („Zuhause"). Mit einer einzigen Zeichenkette trifft man nicht alle drei.

**Geändert**

- **Die drei Beispiel-Fahrzeugbilder sind freigestellt** (PNG mit Alpha statt
  JPG). Vorher war der dunkle Studio-Hintergrund des Renderings als Rechteck
  auf der Kachel zu sehen; mit Hintergrundbild oder hellem Skin wäre er
  unbrauchbar gewesen.

## v0.37.0 — 21.08.2026

**Behoben**

- **`set <viz> show` zeigte beim zweiten Alarm das erste Bild.** Ein
  Kamerabild liegt unter einer festen Adresse (`.../pic.jpg`) — der Inhalt
  wechselt, die Adresse nicht. Der Browser lieferte deshalb sein
  zwischengespeichertes Bild: gemessen führten drei Ereignisse zu **einem**
  einzigen Abruf am Server. Bildadressen bekommen jetzt einen wechselnden
  Parameter, damit jeder Alarm den aktuellen Schnappschuss holt (drei
  Ereignisse → drei Abrufe). Webseiten im iframe bleiben unangetastet, dort
  könnte ein zusätzlicher Parameter einen Token stören.
- Steht schon ein Bild-Overlay, wird nur die Quelle getauscht statt alles neu
  aufzubauen — beim mehrfachen Klingeln blitzte es sonst kurz leer auf.

**Neu**

- **Die `car`-Kachel zeigt die laufende Fahrt.** Liefert das Fahrzeug Ziel und
  Restzeit (`active_route_destination`, `active_route_minutes_to_arrival`),
  steht in der Kachel Ziel, **Ankunftszeit** und Restminuten. Mit
  `home=<text>` in `vizCar` heißt die Zeile „🏠 Zuhause" und wird farbig
  hervorgehoben, sobald das Ziel diesen Text enthält.
- Die Zeile erscheint **nur bei frischen Werten** (Default 15 Minuten,
  `routeAge=` ändert das) und nur, solange ein Ziel gesetzt ist. Beim
  Fahrtende räumt der Adapter das Ziel weg, und die Restzeit bleibt sonst
  stehen — im Bestand lagen „7 Minuten" zwei Tage lang im Gerät. Eine
  Ankunftszeit daraus wäre frei erfunden gewesen.
- **Ladestand wie in der Tesla-App:** ein Balken, die Füllung ist der
  Ladestand, der **Griff darauf ist das Wunschlimit** und wird direkt gezogen.
  Damit sitzt die Bedienung dort, wo der Wert steht, und die eigene
  Reglerzeile darunter entfällt — eine Zeile weniger auf einer engen Kachel.
  Darüber die Zeile „Ladelimit: X % · lädt 7,6 kW".
- **Fahrzeugbild** über `attr <dev> vizCar image=<url>`, auf Wunsch **je
  Ladezustand ein eigenes**: `image=laedt:<url>|steckt:<url>|frei:<url>`. Den
  Zustand ermittelt die Kachel aus der Leistung (Fahrzeug oder Wallbox), dem
  Zustandstext der Wallbox und `charge_port_door_open`; ein eigenes Reading
  geht per `plug=`. Drei zugeschnittene und **freigestellte** Beispielbilder
  liegen unter `www/fhemviz/img/car/` und kommen mit dem `update` mit — ohne
  Hintergrund steht das Fahrzeug direkt auf der Kachel, unabhängig von Skin
  und Hintergrundbild.

## v0.36.0 — 21.08.2026

**Geändert**

- **`vizHero full` lässt die anderen Kacheln stehen.** Bisher blendete der
  TV-Modus die übrigen Kacheln des Raums aus — die Vollbild-Kachel war die
  ganze Seite. Jetzt belegt sie die **erste Seite** der Szene, und das
  vorhandene Auto-Paging blättert danach zu den übrigen weiter; die Kopfzeile
  zählt mit (`Draußen · 1/2`). Möglich, weil die Kachel eine feste Höhe von
  genau einem Schirm hat statt sich den Platz per Flexbox zu nehmen.

**Neu**

- **`attr <viz> tvHeroSec <Sekunden>`** — eigene Standzeit für die
  Vollbild-Kachel. Was von der Szenenzeit übrig bleibt, teilen sich die
  Kachelseiten danach. Ohne das Attribut bleibt es bei der Gleichverteilung.

## v0.35.6 — 20.08.2026

**Behoben**

- `mealplan` zeigte im TV-Modus Bedien-Knöpfe. Im TV-Modus ist die ganze Sicht
  readonly; alle anderen Widgets prüfen das, dieses eine nicht. Die Knöpfe
  standen also auf dem Wandtablet und taten nichts — `sendCommand()` prallt an
  derselben Prüfung ohnehin ab. Nebeneffekt: sie nahmen der Vollbild-Kachel die
  Höhe weg, die den Wochentagen fehlte.

## v0.35.5 — 20.08.2026

**Behoben**

- `vizHero full` ragte über den Schirm: die Höhenkette war bei `.viz-room`
  unterbrochen, ein `height: 100%` am Hero-Band griff damit ins Leere. Gemessen
  waren es 692 px Kachel in 494 px Fläche — das Auto-Paging blätterte
  mitten durch die Zeichnung („1/2" bei einer einzigen Kachel).
- `mealplan` lief in der Vollbild-Kachel unten aus der Karte. Widgets erkennen
  den Fall jetzt am Attribut `data-hero="full"` und dürfen darauf reagieren:
  Kopf gedeckelt, Tagesliste teilt sich die Resthöhe.

## v0.35.4 — 20.08.2026

**Behoben**

- `mealplan`: das Vorschaubild verdeckte den Anfang des Gerichts. Die
  Bildspalte stand fest auf 40 px, im TV-Modus ist das Bild 54 px breit.
- `vizHero full` überschrieb ein am Gerät gesetztes `vizSize` mit `2x2`.

## v0.35.3 — 20.08.2026

**Neu**

- **`vizHero full`** — der Blickfang nimmt die ganze sichtbare Fläche ein statt
  nur eine Zeile. Auf dem Fernseher ist die Kachel damit die Seite, auf
  Tablet/Handy füllt sie den ersten Schirm. Gedacht für einen eigenen Raum mit
  genau einem Gerät, der als TV-Szene rotiert.

## v0.35.2 — 19.08.2026

**Behoben**

- TV-Modus: der Sekundentakt der Uhr-Seite (`#uhr`) lief beim Wechsel auf eine
  Szene weiter und übermalte sie nach einer Sekunde wieder. Der rote
  Ereignisrahmen blieb dabei stehen — sichtbar als „Szene erscheint kurz, dann
  ist die Uhr wieder da". Dieselbe Ursache traf `set <viz> page` und die
  Touch-Übernahme (dort blieb die Kopfleiste ausgeblendet).

## 18./19.08.2026

**Neu**

- **Widget `watertank`** — Regenwasseranlage als lebendiges Anlagenschema:
  Füllhöhen in Litern, gestrichelte Linie für die Schwimmerhöhe, Rohre leuchten
  nur bei echtem Transport. Behälterzahl aus `ibcUsableVolume`.
- `watertank` rechnet die Füllstände während eines Laufs mit und zeichnet alle
  5 s neu — das Modul bucht erst am Ende. Nebeneffekt als Selbstkontrolle:
  läuft der Behälter auf 0 und die Pumpe weiter, ist die gelernte Rate zu hoch.

**Behoben**

- `watertank`: Kontrast im Dark-Theme.

## v0.34.52 — 16.08.2026

**Behoben**

- **csrfToken nach einem FHEM-Neustart.** FHEMWEB würfelt bei jedem Start einen
  neuen Token; ein offener Tab kannte nur den alten. Der Longpoll braucht keinen
  Token und lief weiter, die Kopfzeile meldete also „live" — jeder `?cmd=`-Aufruf
  wurde dagegen mit `400` abgewiesen. Resync, Diagramme und **alle
  Schaltbefehle** liefen stumm ins Leere. Der Client holt den Token jetzt aus dem
  Header `X-FHEM-csrfToken` jeder Antwort nach, auch aus der Fehlerantwort.
- `command()` gab eine Fehlerantwort als normalen Text zurück — ein abgewiesener
  Schaltbefehl sah damit aus wie Erfolg.
- Schlägt der Resync zweimal hintereinander fehl, steht in der Kopfzeile
  „Daten veraltet" statt „live".
- Aufwachen des Tablets (`visibilitychange`/`online`) erneuert Longpoll und
  Daten sofort, statt bis zu 2,5 Minuten auf den Watchdog zu warten.
- `mealplan`: die Kachel beginnt bei heute (rollendes Fenster), nicht starr bei
  Montag.

## 14./15.08.2026

**Neu**

- **Auf/Stop/Zu** für die einzelne Rollladen-Kachel. Endlagen über `pct 0/100`,
  weil `up`/`down` bei CUL_HM **relativ** sind (ein Schritt, Standard 10 %).
  Der Stop-Knopf erscheint nur, wenn das Gerät `stop` kennt.

**Behoben**

- Installierte Verknüpfung behält die URL-Parameter (iOS): ein relatives
  `start_url` im Manifest lässt sich von einer `data:`-URI aus nicht auflösen —
  ohne Angabe gilt die Dokument-Adresse, und die trägt die Parameter.
- `SPA_VERSION` wird mit der Modul-Version nachgezogen. Eine vergessene der
  vier Stellen meldet sonst bei *jedem* Laden einen Versionskonflikt.

## 11.08.2026

**Neu**

- **Manifest zur Laufzeit**, Symbole als `data:`-URI eingebettet
  (`attr <viz> pwa 0` schaltet ab). Damit erscheint das App-Symbol auf Android
  auch, wenn FHEM hinter `basicAuth` steht: Android lädt das Symbol über einen
  Google-Dienst nach, also ohne Sitzung — vorher blieb es leer.
- App-Symbol ist das Kachel-Raster statt der Sonne.
- Die Farbschwelle in `vizReadings` darf ein **anderes** Reading auswerten.

## 08.08.2026

**Neu**

- **Widget `mealplan`** — Wochenplan aus dem BRING-Interface: heute groß mit
  Foto, die übrigen Tage als Streifen, würfeln/bewerten/Einkauf direkt aus der
  Kachel. Knöpfe erscheinen nur für set-Befehle, die in `PossibleSets` stehen.

## 06.08.2026

**Neu**

- **Hinweis-Leiste für Störungen** — sammelt alle `vizAlert`-Attribute der
  geladenen Geräte unter der Kopfzeile; ohne Störung ist sie unsichtbar.
- `attr <viz> sound` — Ton beim Einblenden von Bild oder Nachricht.

**Behoben**

- Auswahlzeile mit Label: Dropdown klappt nach rechts statt in die Mitte.

## 04./05.08.2026

**Neu**

- `attr <viz> roomPrefix` — eigene Raumnamen für eine zweite Sicht; das Präfix
  wird in Tabs und Überschriften abgeschnitten.
- Agenda färbt „Morgen" ein und blendet abgelaufene Termine aus.
- Schiebeschalter auch in den `vizIcon`-Zeilen.

**Behoben**

- Ein Antippen der Reglerschiene schaltet nicht mehr (nur Ziehen zählt) —
  vorher war ein Griff ans rechte Ende volle Lautstärke.
- Der gemerkte Tab liegt je Sicht in `localStorage`; vorher haben sich zwei
  Sichten die Raumwahl gegenseitig überschrieben.

## 03.08.2026

**Neu**

- **Editiermodus `?edit=1`** — Reihenfolge, Größe, Hero und Ausblenden direkt
  in der Oberfläche; später auch das Verschieben in andere Räume und
  Abschnitte. Absichtlich kein Attribut am Gerät: so ist er nur für den einen
  Browser an, der ihn aufruft, und das Wandtablet bleibt unberührt.
- **Widget `cameragroup`** — Kameras als `structure`-Kachel.

## 01./02.08.2026

**Neu**

- **Widget `car`** mit Wunschlimit und Wallbox (`attr <dev> vizCar`). Die
  Regler-Spannen kommen aus den `PossibleSets` der Geräte.
- Lüften-Palette nach dem `devStateIcon`, alle sieben Stufen unterscheidbar.

**Behoben**

- Uhr-Seite zeigte alles doppelt; jetzt ohne Kopfleiste statt ohne Inhalt.
- Mehrere Skin-`zeilen`-Fehler: Prognose-Balken fehlten, Kacheln fluchteten
  nicht, die Fenster-/Tür-Gruppe war viel zu hoch.
- Langes Dropdown klappte beim Scrollen zu.
