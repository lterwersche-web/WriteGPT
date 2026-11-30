# Echte Handschrift: Variation & Unruhe – Konzept

Stand: 30.11.2026 · betrifft Version 1.4.0

## Worum geht's und warum

Die erzeugte Schrift wirkt „generisch": Gleiche Buchstaben sehen gleich aus, alles sitzt zu ordentlich,
und krakelige Handschriften kommen zu sauber heraus. Der Besitzer möchte, dass die Schrift aussieht wie
wirklich von Hand geschrieben – jeder Buchstabe ein bisschen anders, Stärke einstellbar.

Ursachen im heutigen Code:

1. **Nur starre Formen.** `layoutWord` (in `js/layout.js`) wählt eine von höchstens 3 gezeichneten
   Varianten und dreht/verschiebt/skaliert sie nur als Ganzes (±2,5°, ±5 %, ±3,5 % Höhe). Die Form ändert sich nie.
2. **Zufall ohne Zusammenhang.** Jeder Buchstabe würfelt für sich. Echte Schrift driftet langsam.
3. **Regler „Natürlichkeit" wirkt kaum.** Die Werte sind so klein, dass 0 % und 100 % fast gleich aussehen
   (Rückmeldung des Besitzers: „komplett nutzlos").
4. **Auto-Fix räumt zu stark auf.** `fixVariant` setzt jeden Buchstaben exakt auf die Grundlinie.
5. **Vorlage beim Zeichnen.** Die blasse vorherige Variante verleitet zum Abpausen → Varianten fast gleich.

## Ziele

- Kein Buchstabe kommt im Text zweimal mit exakt derselben Form vor (wenn Variation > 0).
- Zwei Regler, deren Wirkung man **deutlich sieht**: 0 % = sauber, 100 % = klar unruhig/krakelig.
- Fertige Schriften werden ohne Neuzeichnen besser.
- Wer mehr Echtheit will, kann 4 oder 5 Varianten zeichnen.
- Krakelige Schriften bleiben krakelig.

## Nicht-Ziele

- Kein Überblenden zwischen Varianten, kein KI-Modell, keine neuen Abhängigkeiten.
- Keine Druck-/Strichdicken-Simulation (Fineliner bleibt gleich dick, Füller wie bisher).
- Keine absichtlichen Fehler, Durchstreichungen oder sonstige „Tarn"-Funktionen. Es geht nur um die
  Qualität der Handschrift-Darstellung.
- Gespeicherte Zeichnungen werden nie verändert (wie beim Auto-Fix: nur die Darstellung).

## Was auf keinen Fall passieren darf

- Text wird bei Standard-Einstellung schlechter lesbar.
- Schrift verlässt den eingestellten Bereich oder die rechte Kante der Seite.
- Die Vorschau „flackert": gleiche Eingabe muss weiter das gleiche Bild geben (Seed).
- „Neu würfeln" ändert mehr als das eine Wort.
- Schreibschrift-Verbindungen reißen ab (Verbindungsstrich trifft den Buchstaben nicht mehr).
- Die „weißen Punkte" kommen zurück (`strokeRuns` bleibt unverändert).

## Rahmen

- Reines JavaScript, kein Build, keine Abhängigkeiten. Neue Datei in `js/` → in `sw.js` eintragen, `CACHE` erhöhen.
- Kommentare und UI-Texte auf Deutsch, einfach erklärt.
- Zufall nur über `hash`/`rng` aus `js/random.js`.
- `idx` (feste Nummer pro Zeichen) bleibt die Grundlage für Zufall, Radierer und Neu-Würfeln.

## Wege, die zur Wahl standen

| Weg | Idee | Bewertung |
|---|---|---|
| **A – Rechnen + Drift** (gewählt) | Jede gezeichnete Form wird pro Vorkommen leicht verformt; Neigung/Größe/Höhe driften langsam | Wirkt sofort für alle Schriften, per Regler steuerbar. Muss nach Augenmaß eingestellt werden. |
| B – Varianten überblenden | Mischform aus Variante 1 und 2 rechnen | Klappt nur bei gleicher Strichzahl und -richtung, erzeugt nur Zwischenformen. Viel Aufwand, wenig Spielraum. |
| C – Nur mehr zeichnen | 5–10 Varianten oder ganze Wörter | Am echtesten, aber viel Arbeit, kein Regler, alte Schriften bleiben generisch. |

Gewählt: **A**, dazu aus C freiwillig **bis zu 5 Varianten**. Der Besitzer hat die Wahl des Wegs ausdrücklich
mir überlassen („denk dir was aus") und „Rechnen + bis 5 Varianten" sowie „zwei Regler" bestätigt.

## Das Konzept

### 1. Zwei Regler (Stift & Papier → Tab „Stift")

| Regler | Speicher | Steuert | Standard |
|---|---|---|---|
| **Variation** (neu) | `pen.variation` 0…1 | die **Form** jedes Buchstabens: von „leicht anders" bis „krakelig" | 0,5 |
| **Unruhe** (bisher „Natürlichkeit") | `pen.jitter` 0…1 (Schlüssel bleibt) | den **Sitz**: Höhe auf der Zeile, Neigung, Größe, Abstände | 0,5 |

- Anzeige beider Regler: unter 5 % „sauber", sonst Prozent.
- Unter jedem Regler eine Zeile Erklärung (Variation: „Wie stark sich gleiche Buchstaben unterscheiden",
  Unruhe: „Wie unruhig die Schrift auf der Zeile sitzt").
- Gespeicherte Einstellungen ohne `pen.variation` bekommen den Standard 0,5. Das Schriftbild bestehender Texte
  ändert sich dadurch einmalig – das ist gewollt.
- Der alte Standard `jitter: 0.6` wird 0,5; gespeicherte Werte bleiben.

### 2. Variation = Form (neue Datei `js/variation.js`)

Eine reine Funktion verformt die Striche **eines** Buchstaben-Vorkommens. Eingabe: Striche (Einheiten),
Zufallsfunktion `R` (aus `hash(seed, idx, …)`), Stärke `v` (0…1). Ausgabe: neue Striche gleicher Anzahl.
Bei `v = 0` kommt exakt die Eingabe zurück.

Vier Zutaten, alle mit `v` skaliert (Richtwerte bei `v = 1`, Feinabstimmung nach Augenmaß):

1. **Zerren:** eigene Neigung (Scherung bis ±6°) und Breite/Höhe getrennt (±10 %).
2. **Weiches Verbiegen:** ein sanftes Wellenfeld (2 Sinus-Wellen je Richtung, Wellenlänge etwa eine
   Buchstabengröße, Ausschlag bis 0,07 Einheiten) verschiebt Teile des Buchstabens unterschiedlich →
   Bögen werden mal weiter, mal enger, Stämme mal schiefer.
3. **Striche einzeln:** jeder Strich bekommt eine eigene kleine Verschiebung (bis 0,05 Einheiten);
   winzige Striche (i-Punkt, ä-Pünktchen, t-Querstrich) bis zum Doppelten.
4. **Zittern (ab `v > 0,5`):** kleines Wackeln quer zur Strichrichtung entlang des Strichs
   (Ausschlag bis 0,02 Einheiten, an beiden Strich-Enden auf 0 auslaufend). Dafür werden lange gerade
   Stücke vorher in kürzere geteilt.

Wichtig für Schreibschrift: Die Verformung (Zutaten 1–3) ist eine Funktion „Punkt rein → Punkt raus" pro
Strich. Ein- und Ausgangspunkt (`entry`/`exit` aus `glyphMetrics`) werden durch dieselbe Funktion geschickt,
damit der Verbindungsstrich weiter exakt am Buchstaben ansetzt. `entryOk`/`exitOk` kommen weiter vom
**unverformten** Buchstaben (sonst würde die Verbindung von Wort zu Wort umspringen).

### 3. Unruhe = Sitz (in `js/layout.js`)

Statt nur „jeder Buchstabe würfelt für sich" gibt es zusätzlich **langsame Drift**: ein weiches Rauschen
über die Zeichen-Nummer `idx` (Wellenlänge etwa 10–25 Zeichen, eigener Seed je Größe). So hängen Nachbar-
Buchstaben zusammen, und „Neu würfeln" eines Wortes ändert die Drift nicht.

Richtwerte bei Unruhe 100 % (heute in Klammern):

| Was | Drift (langsam) | pro Buchstabe | heute |
|---|---|---|---|
| Höhe auf der Zeile | ±0,10 × Schriftgröße | ±0,04 | ±0,035 |
| Neigung | ±5° | ±3° | ±2,5° (nur Drehung) |
| Größe | ±8 % | ±5 % | ±5 % |
| Buchstaben-Abstand | – | ±0,05 × Größe | ±0,03 |
| Wort-Abstand | – | ±30 % | ±11 % |
| Zeile schief | ±0,7° je Zeile | – | ±0,26° |

Die Regel „Zeilenanfang wackelt und wandert" bleibt wie sie ist. Die rechte Kante bleibt sicher, weil die
Wortbreite weiter aus den fertig verformten Strichen gemessen wird.

**Grenze nach oben/unten** *(meine Entscheidung nach der Gegenprüfung)*: Alle Höhen-Verschiebungen der
Grundlinie zusammen (Drift + schiefe Zeile + Zeilen-Versatz + Wort-Versatz) dürfen höchstens
**±0,2 × Zeilenabstand** ergeben; was darüber läge, wird gekappt. So bleibt jede Zeile sichtbar auf ihrer
Linie, stößt nicht an die Nachbarzeile und kann unten nicht aus der Seite laufen. Die „schiefe Zeile" wird
deshalb über die Zeilenlänge begrenzt, nicht als fester Winkel.

### 4. Eigenheiten der Zeichnung bleiben – gesteuert über „Unruhe"

`fixVariant` rückt einen Buchstaben heute immer exakt auf die Grundlinie. Das bleibt so (Verhalten und
Cache unverändert), aber `fixVariant` **merkt sich, wie weit es verschoben hat**. Das Layout gibt davon
einen Teil zurück: höchstens **0,06 Einheiten × Unruhe**. So gilt:

- Unruhe 0 % → exakt die heutige, saubere Ausrichtung („0 % = sauber" stimmt wörtlich).
- Unruhe 100 % → ein Buchstabe, der beim Zeichnen immer etwas höher/tiefer saß, tut das auch im Text
  (persönliche Eigenheit), grobe Ausreißer bleiben trotzdem begrenzt.

Die Größen-Regel (±12 %) und das Entfernen verirrter Mini-Striche bleiben unverändert.
Der Schalter „Automatisch ausrichten" bleibt. *(Meine Entscheidung nach der Gegenprüfung.)*

### 5. Zeichnen: Vorlage raus, bis zu 5 Varianten

- Der Knopf „Vorlage" und die blasse Vorlage im Zeichenfeld werden entfernt (samt `ui.showTemplate`
  und `GlyphEditor.setTemplate`).
- Neuer Hinweis beim Zeichnen: „Schreib jede Variante frisch – nicht nachmalen. Kleine Unterschiede sind gewollt."
- Varianten-Auswahl in Einrichtung und Einstellungen: 1× bis 5×. Standard für neue Schriften bleibt 3×.
- Wer von 3× auf 5× stellt, zeichnet nur die fehlenden Varianten nach. Dafür ändert sich „Weiter":
  Gibt es **hinter** dem aktuellen Schritt noch offene Zeichnungen, springt „Weiter" zur nächsten offenen
  (statt stur einen Schritt weiter). Sind keine mehr offen, geht es wie bisher Schritt für Schritt.
  „Zurück", „Überspringen" und „Von vorne" bleiben unverändert. Bei der ersten Einrichtung ist das
  dasselbe wie heute, weil dort ohnehin alles Folgende offen ist. *(Meine Entscheidung nach der Gegenprüfung.)*
- Die Mini-Bilder der Varianten links im Zeichen-Bereich müssen auch mit 5 Stück gut aussehen
  (iPad quer/hoch, Handy).

### 6. Reihenfolge beim Bauen

Zuerst `variation.js` + neue Drift, dann ein **Vergleichsbild** (alt gegen neu bei Variation/Unruhe
0 %, 50 %, 100 %) als Bilddatei für den Besitzer. Es wird **nicht** auf seine Antwort gewartet
(er hat gesagt: „erst mal baue selbst"); danach folgen Feinabstimmung, Regler und der Zeichnen-Teil.

Abgestimmt wird an drei Test-Schriften, die außerhalb des Repos liegen (Sitzungs-Ordner „scratchpad"):
`font-EMSReadability.json` (Druckschrift), `font-HersheyScript1.json` (Schreibschrift) und
`font-messy.json` (krakelig). Die echte Schrift des Besitzers liegt nur auf seinem iPad; er prüft nach dem
Hochladen dort und meldet, was noch nicht passt. Ein Schrift-Backup von ihm wäre hilfreich, ist aber keine
Voraussetzung.

## Ergebnis des Vorab-Versuchs (30.11.2026)

Vor dem Einbau wurde der Kern (Variation + Drift) als Wegwerf-Versuch außerhalb des Repos gebaut und mit vier
Test-Schriften gerendert: Druckschrift, Schreibschrift, und eine **künstlich krakelige** Schrift (saubere
Schrift, jede Variante kräftig zufällig verzogen – ein Ersatz, keine echte Handschrift).
Der Besitzer hat danach freigegeben: „Wenn du dich selbst gegengeprüft hast und alles gut ist, dann bau das so ein."

| Prüfpunkt | Ergebnis |
|---|---|
| Wirkung | Beide Regler unterscheiden sich klar: Variation ändert die Formen, Unruhe den Sitz. 0 % gegen 100 % ist deutlich sichtbar. |
| Natürlichkeit | 50/50 wirkt ruhig-natürlich. 100/100 ist unruhig, bleibt aber lesbar und sieht nach Hand aus (kein gleichmäßiges „Wellen-Muster"). |
| Krakelige Schrift | Bleibt bei 0/0 und 50/50 krakelig wie gezeichnet; 100/100 ist wild, aber nicht künstlich. |
| Schreibschrift | Verbindungen halten bei allen Stufen. |
| Tempo | Text mit 6000 Zeichen / 7 Seiten: Layout 24 ms (heute) → 48 ms bei 50/50, 74 ms bei 100/100. PDF 8–12 % größer. Nötig dafür: Maße und fein geteilte Striche pro Form nur einmal berechnen (Cache). |

Daraus geänderte Startwerte (ersetzen die Richtwerte oben):

- Variation: Verbiegen 0,045 Einheiten (statt 0,07), Einzelteile 0,04, winzige Teile 0,055 (statt „doppelt" –
  sonst wandern ä-Pünktchen zu weit), Zittern 0,012.
- Unruhe: Höhen-Drift 0,13 × Größe, Größen-Drift 10 %, Neigungs-Drift ±6° (0,11), Drehung pro Buchstabe ±3°.
- Wort-Abstand: −10 % bis +35 % (nicht ±30 %: zu enge Lücken lesen sich wie ein Wort).
- Anteile an der Höhen-Grenze B = 0,2 × Zeilenabstand: Buchstabe 0,45 B, Wort 0,1 B, Zeilen-Versatz 0,1 B,
  schiefe Zeile 0,35 B am Zeilenende.

## Nachtrag aus dem Bau (30.11.2026)

- Das weiche Rauschen brauchte einen zusätzlichen Bit-Mischer: Die vorhandene `hash`-Funktion zählt bei
  aufeinanderfolgenden Stellen fast gleichmäßig hoch, die Drift war im Vorab-Versuch dadurch fast wirkungslos.
  Mit der Korrektur wirkt die Unruhe so stark wie geplant; die Vergleichsbilder wurden danach neu geprüft.
- Tempo nach dem Bau (6000 Zeichen / 7 Seiten): 22 ms (alt) → 39 ms bei 50/50, 66 ms bei 100/100;
  ohne Variation sogar etwas schneller als vorher (18 ms).
- Die Regler stehen als Abschnitt „Echtheit" direkt unter „Tinte".
- Hinweis im Zeichenfeld: „Frisch schreiben – nicht nachmalen" (der längere Satz passt auf dem Handy nicht).
- Mini-Bilder bei 5 Varianten: iPad zweizeilig (3 + 2), Handy einzeilig.

## Dem Erbauer überlassen

- Genaue Zahlen (alle „Richtwerte" oben) nach Augenmaß am Vergleichsbild.
- Art des weichen Rauschens (z. B. Wert-Rauschen mit weicher Überblendung) und Wellenlängen.
- Ob Richtungen (`entryDir`/`exitDir`) nur gedreht oder aus den verformten Strichen neu bestimmt werden.
- Darstellung der 5 Mini-Bilder (kleiner, zweizeilig o. ä.).

## Prüfen

Automatische Tests (Node, `tests/`):

- Gleiche Eingabe → identisches Ergebnis; Variation 0 und Unruhe 0 → Striche exakt wie die Zeichnung
  (nur verschoben/skaliert).
- Derselbe Buchstabe an zwei Stellen hat bei Variation > 0 eine **andere Form** (nicht nur verschoben/gedreht).
- Mehr Regler → messbar mehr Abweichung (0 < 30 % < 100 %); Verformung bleibt unter einer festen Grenze.
- Schreibschrift: Verbindungsstrich endet weiterhin am Anfangspunkt des nächsten Buchstabens.
- „Neu würfeln" eines Wortes lässt alle anderen Wörter unverändert.
- Text bleibt innerhalb der rechten Kante bei Unruhe und Variation 100 %; die Grundlinie weicht nie mehr
  als 0,2 × Zeilenabstand ab.
- Unruhe 0 % → Ausrichtung exakt wie heute; Unruhe 100 % → eine höher gezeichnete Variante sitzt höher,
  aber höchstens 0,06 Einheiten.
- 5 Varianten: Schritte und Fortschritt stimmen; „Weiter" springt zur nächsten offenen Zeichnung.

Im Browser (iPad quer/hoch, Handy, Dark Mode): Regler-Wirkung sichtbar, Zeichnen ohne Vorlage,
5 Mini-Bilder. Die Prüfskripte dafür liegen nicht im Repo, sondern im Sitzungs-Ordner
(`scratchpad/tools/suite.cjs`, `eraser.cjs`, `v12.cjs`, `chars.cjs`; Playwright ist in der Umgebung
vorinstalliert) und müssen ohne Fehler durchlaufen. `v12.cjs` prüft den Vorlage-Knopf und wird an
dessen Wegfall angepasst.
