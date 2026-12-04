# ✍️ WriteGPT

**Schreib jeden Text in deiner eigenen Handschrift – perfekt für Goodnotes.**

Du zeichnest einmal deine Buchstaben mit dem Apple Pencil. Danach kannst du jeden Text
(z.B. eine Antwort von ChatGPT) einfügen und bekommst ihn in deiner Handschrift zurück:
als echte Tinte für Goodnotes (dort radierbar) – oder als Bild, PNG oder PDF.

---

## So benutzt du die App

| Schritt | Bereich | Was passiert |
|---|---|---|
| 1 | **Meine Schrift** | Drei Fragen beantworten: Schreibstil, wie oft du jedes Zeichen zeichnest (1–3×), welche Zeichen du brauchst. |
| 2 | **Meine Schrift** | Schritt für Schritt zeichnen: a → a → a → b → … Alles wird automatisch gespeichert. |
| 3 | **Schreiben** | Text links einfügen → rechts erscheint die Live-Vorschau in deiner Handschrift. |
| 4 | **Schreiben** | **In Goodnotes öffnen** (blauer Knopf): Die Seite kommt als echte Tinte nach Goodnotes – dort radierbar. Unter **Mehr** gibt es weiter Kopieren, PNG und PDF. |

**Gut zu wissen**

- ChatGPT-Formatierung wird automatisch umgewandelt: `**fett**` → dicker geschrieben,
  `# Überschrift` → größer + unterstrichen, `- Liste` → saubere Aufzählungspunkte,
  Mathe-Formeln wie `\frac{a}{b}` oder `x^2` → `a/b` und hochgestellte 2.
- Fehlt dir ein Zeichen, zeigt die Vorschau ein rotes Kästchen und einen Button „Jetzt zeichnen“.
- **Radierer** (unten in der Leiste): Mit dem Stift über Buchstaben wischen → sie verschwinden.
  Wählbar: *Lücke lassen* oder *Zusammenrücken*. Mit „Rückgängig“ und „Alles zurück“.
- **Wort antippen** → *Neu würfeln* (andere Varianten), *Wegradieren*, *Wiederherstellen*
  oder *„x“ neu zeichnen* (springt direkt zur Zeichnung, die komisch aussieht).
- **Automatisch ausrichten** (Einstellungen, standardmäßig an): rückt Buchstaben auf die
  Grundlinie, gleicht zu große/kleine Buchstaben an und entfernt verirrte Mini-Striche.
- **Bis zu 5 Varianten pro Zeichen** – jede frisch geschrieben (bewusst ohne Vorlage zum Abpausen).
- **Buchstaben-Paare:** Häufige Paare wie „ch“, „sch“ oder „en“ einmal verbunden zeichnen – die App setzt sie im
  Text automatisch ein (Set „Buchstaben-Paare“, eigene Paare über „Eigene Zeichen & Paare“).
- **Schriftprobe:** Ein paar Sätze frei schreiben – die App misst Neigung, Unruhe und Abstände und schlägt die
  passenden Regler-Werte vor (Einstellungen → Schriftprobe).

### Lernzettel & Karteikarten (Stift & Papier → Tabs „Seite“ und „Lernzettel“)

| Was | So geht's |
|---|---|
| Textmarker | `==Text==` im Text – oder **fett** automatisch als Textmarker |
| Fett als … | Dicker · Textmarker · Unterstrichen |
| Überschriften | eigene Farbe, optional zentriert |
| Merkkasten | `> Merke: …` → handgezeichneter Kasten |
| Kopfzeile | Thema links, Datum rechts – auf jeder Seite |
| Seitenzahlen | unten rechts, in deiner Handschrift |
| Karteikarten | Format „Karte“ (A6 quer) + „--- startet neue Seite“ |
| Heft-Look | rote Randlinie, liniert/kariert/gepunktet |
| Füller | Stiftart „Füller“: Strich wird je nach Richtung dick oder dünn |

### Organisation

- **Meine Texte:** beliebig viele Texte speichern und wechseln (inkl. Radierungen).
- **Meine Schriften:** mehrere Handschriften (z.B. Druck- & Schreibschrift, Geschwister).
- **Beispiel ausprobieren:** ein Klick zeigt alle Lernzettel-Funktionen.
- **Tastenkürzel:** ⌘⇧C kopieren · ⌘⇧S in Goodnotes öffnen · ⌘E Radierer · ⌘Z rückgängig · Esc schließen.
- Unter **Stift & Papier** stellst du Tintenfarbe, Stiftdicke, Größe, Abstände, **Variation**
  (wie stark sich gleiche Buchstaben unterscheiden), **Unruhe** (wie unruhig die Schrift auf der Zeile sitzt),
  **Neigung** (Schräglage), den Stift (Fineliner, Kuli, Bleistift, Füller)
  und das Papier (blanko, liniert, kariert, gepunktet; A4/A5/Letter) ein.
- **Neu mischen** würfelt die Zufalls-Schwankungen neu.
- Alles bleibt **auf deinem Gerät**. Mach in den Einstellungen ab und zu ein **Backup**.

> **In Goodnotes radieren:** Der blaue Knopf **„In Goodnotes öffnen“** speichert die Seite als
> Goodnotes-Datei mit echter Tinte. In Goodnotes geöffnet lässt sich die Schrift radieren und mit dem
> Lasso verschieben. Eingefügte Bilder und PDFs (Menü „Mehr“) kann der Goodnotes-Radierer dagegen
> nicht radieren – das liegt an Goodnotes.
>
> Grenzen: eine Datei pro Seite, Papier „liniert breit“, nur Seitengröße „Goodnotes“, noch ohne
> Textmarker und Füller-Verlauf. Das Dateiformat ist nicht offiziell (abgelesen aus Goodnotes 7.1.40) –
> ein Goodnotes-Update kann es ändern.

---

## Feedback

Nutzer können direkt in der App Rückmeldung geben (Problem, Idee oder Lob) – anonym: Gesendet werden nur der
Feedback-Text, der Bereich der App, die App-Version und die Geräte-Art. Die Rückmeldungen landen in einem
privaten GitHub-Projekt. Dazwischen sitzt ein kleiner Dienst (`feedback-worker/worker.js`), der als einziger
den Schlüssel dafür kennt.

Die Feedback-Knöpfe erscheinen erst, wenn das eingerichtet ist: [docs/feedback-einrichten.md](docs/feedback-einrichten.md).

## Die App online stellen (GitHub Pages, kostenlos)

1. Auf GitHub ins Repository → **Settings** → **Pages**
2. Bei **Source**: „Deploy from a branch“ wählen
3. Branch auswählen (z.B. `main`) und Ordner **`/ (root)`** → **Save**
4. Nach ca. 1 Minute läuft die App unter `https://<dein-name>.github.io/WriteGPT/`
5. Auf dem iPad in **Safari** öffnen → Teilen-Symbol → **„Zum Home-Bildschirm“**

> Hinweis: GitHub Pages ist für **öffentliche** Repositories kostenlos. Für private Repos
> braucht man GitHub Pro.

---

## Am Computer testen

```bash
npm start   # startet einen Mini-Server → http://localhost:8080
npm test    # führt die automatischen Tests aus
```

Man braucht nur [Node.js](https://nodejs.org) – keine weiteren Pakete.
(Einfach `index.html` doppelklicken geht nicht: JavaScript-Module brauchen einen Server.)

---

## Wie ist das Projekt aufgebaut?

```
WriteGPT/
├── index.html            Grundgerüst der Seite
├── css/style.css         Das komplette Design (Farben ganz oben als Variablen)
├── js/
│   ├── main.js           Startpunkt: Navigation + die drei Bereiche
│   ├── state.js          Speicher: Schriften, Texte, Einstellungen (localStorage) + Backup
│   ├── charsets.js       Welche Zeichen es gibt + Ersatzzeichen
│   ├── glyphs.js         Infos über gezeichnete Buchstaben (Breite, Anfang, Ende)
│   ├── editor.js         Das Zeichenfeld für Apple Pencil / Finger
│   ├── markdown.js       ChatGPT-Text → saubere Blöcke (Überschrift, Liste, ==Marker==, …)
│   ├── edits.js          Radierungen & „Neu würfeln“ dem richtigen Zeichen zuordnen
│   ├── layout.js         Herzstück: Wo landet welcher Buchstabe auf der Seite?
│   ├── render.js         Malt Striche & Papier auf ein <canvas>
│   ├── pdf.js            Baut ein PDF selbst – ohne fremde Bibliothek
│   ├── export.js         PNG, Zwischenablage, Teilen, Herunterladen
│   ├── goodnotes.js      Goodnotes-Datei mit echter Tinte (+ goodnotes-template.js: Vorlage)
│   ├── feedback.js       Feedback senden + Feedback-Fenster
│   ├── random.js         Wiederholbarer Zufall (für natürliche Schwankungen)
│   ├── ui.js             Bausteine: Toast, Dialog, Schalter, Schieberegler
│   ├── icons.js          Symbole als SVG
│   └── views/            Die drei Bereiche: write.js, font.js, settings.js
├── sw.js                 Service Worker → App funktioniert offline
├── manifest.webmanifest  Infos für „Zum Home-Bildschirm“ (Name, Icon, Farben)
├── icons/                App-Icons
├── feedback-worker/      Zwischendienst fürs Feedback (läuft bei Cloudflare, nicht in der App)
├── tests/                Automatische Tests (node --test)
└── tools/                Mini-Server + Icon-Generator
```

---

## Wie funktioniert das eigentlich? (Kurz erklärt)

1. **Zeichnen:** Das Zeichenfeld hört auf „Pointer Events“ – ein Event-System für Stift,
   Finger und Maus. Jeder Strich wird als Liste von Punkten gespeichert. Sobald du den
   Apple Pencil benutzt, werden Finger ignoriert (Handballen-Erkennung).
2. **Einheiten statt Pixel:** Punkte werden relativ zu den Hilfslinien gespeichert
   (Grundlinie = 0, Oberlinie = −1). So kann man die Schrift später beliebig groß machen.
3. **Vereinfachen:** Der *Ramer-Douglas-Peucker-Algorithmus* wirft Punkte raus, die fast auf
   einer geraden Linie liegen → weniger Speicher, gleiche Form.
4. **Layout:** Für jeden Buchstaben wird eine Variante zufällig gewählt, minimal gedreht,
   skaliert und verschoben. Wörter, die nicht mehr in die Zeile passen, rutschen in die nächste.
   Bei Schreibschrift wird das Ende eines Buchstabens mit dem Anfang des nächsten verbunden
   (Bézier-Kurve).
5. **Zufall mit Seed:** Derselbe Startwert erzeugt immer dieselben „Zufallszahlen“ → die
   Vorschau wackelt beim Tippen nicht ständig hin und her.
6. **Export:** PNG = Canvas als Bild. PDF = Vektor-Zeichenbefehle → gestochen scharf in Goodnotes.
7. **Saubere Striche:** Jeder Strich wird in „harmlose“ Stücke zerlegt (zu dichte Punkte raus,
   an Ecken trennen, weiche Kurve durch die Punkte, sehr enge Kurven trennen). Sonst entstehen in
   Apples Grafik-Engine (Goodnotes, Safari) kleine Löcher – die „weißen Punkte“.
8. **Auto-Fix:** Die App berechnet aus allen deinen Buchstaben den typischen Wert (Median) für
   Größe und Grundlinie und rückt Ausreißer zurecht – deine Zeichnungen selbst bleiben unverändert.
9. **Füller:** Jedes Strich-Stück bekommt je nach Richtung (Winkel zur schrägen Feder) eine von
   6 Dicken. Gleiche Dicken werden gemeinsam gezeichnet.
10. **Textmarker im PDF:** Ein PDF-„Grafik-Zustand“ (ExtGState) mit 50 % Deckkraft macht den
    Marker durchscheinend – genau wie ein echter Textmarker.
