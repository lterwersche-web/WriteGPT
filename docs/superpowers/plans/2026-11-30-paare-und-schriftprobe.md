# Schriftprobe & Buchstaben-Paare – Bauplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die App misst aus einer frei geschriebenen Schriftprobe Neigung, Unruhe und Abstände aus, und häufige Buchstaben-Paare lassen sich als verbundene Form zeichnen und werden im Text automatisch eingesetzt.

**Architecture:** Die Messung ist eine neue Datei mit reinen Funktionen (`js/sample.js`), geprüft gegen Schrift, die die App selbst mit bekannten Werten erzeugt. Paare sind normale Einträge in `font.glyphs` mit einem Schlüssel aus mehreren Buchstaben; `layoutWord` fasst passende Zeichen vorher zu einer Einheit zusammen, jedes Zeichen behält aber seine Nummer und seinen Kasten.

**Tech Stack:** Reines JavaScript (ES-Module), Node-Testrunner, Playwright-Prüfskripte im Sitzungs-Ordner.

**Spec:** `docs/superpowers/specs/2026-11-30-paare-und-schriftprobe-design.md`

## Global Constraints

- Kein Framework, kein Build-Schritt, keine Abhängigkeiten.
- Neue Datei in `js/` → in `sw.js` (`FILES`) eintragen und `CACHE` erhöhen (`writegpt-v4` → `writegpt-v5`).
- Kommentare und UI-Texte auf Deutsch, einfach erklärt. Canvas-Größen in ganzen CSS-Pixeln.
- Gleiche Eingabe → gleiches Bild; `idx` pro Zeichen bleibt unverändert; gespeicherte Zeichnungen werden nie verändert.
- Nach jeder Aufgabe: `npm test` grün, dann Commit.

## Review Focus

1. **Zu wenig oder gar nichts geschrieben** (leere Probe, ein Wort, nur Punkte): `measureSample` gibt `null` zurück, das Fenster sagt „Bitte etwas mehr schreiben" statt Unsinn einzustellen. → Test in Aufgabe 1.
2. **Verbunden geschriebene Probe** (jedes Wort ein Strich): keine Buchstaben-Lücken messbar → `letterSpacing` bleibt unverändert, Hinweis „verbunden". → Test in Aufgabe 1.
3. **Paar am Wortanfang/-ende, doppelt hintereinander („schsch"), und „sch" gegen „ch":** längstes Paar gewinnt, jedes Zeichen hat genau einen Kasten. → Test in Aufgabe 4.
4. **Ein Buchstabe eines Paars wegradiert oder nur einer fett:** an dieser Stelle Einzelbuchstaben, Nummern unverändert. → Test in Aufgabe 4.
5. **Alte Schriften ohne `sets.pairs`/`customPairs`:** Layout und Schritte wie bisher, keine Fehler. → Test in Aufgabe 3.

---

### Task 1: `js/sample.js` – Schriftprobe ausmessen

**Files:** Create `js/sample.js`, `tests/sample.test.js` · Modify `sw.js`

**Interfaces (Produces):**
- `dominantSlant(strokes: number[][]): number | null` – Hauptneigung in Grad (rechts = positiv) aus allen steilen Strich-Stücken; `null` ohne steile Stücke.
- `measureSample(lines: number[][][], { fontSlant = 0, spacing = 0.14 } = {}): null | { slant, jitter, wordSpacing, letterSpacing, joined, letters, words }`
  - `lines` = pro Schreibzeile die Striche in Einheiten, Grundlinie bei y = 0.
  - `slant` ganze Grad, −20…30, schon abzüglich `fontSlant`. `jitter` 0…1. `wordSpacing` 0,25…1,2. `letterSpacing` −0,15…0,4 oder `null` (verbunden). `joined` true/false.
  - `null`, wenn weniger als 8 Buchstaben-Gruppen oder weniger als 2 Wortlücken gefunden wurden.

- [ ] **Step 1: Tests** – Probe wird mit `layoutDocument` erzeugt (`fakeFont`, eine Zeile Text, Striche zurück in Einheiten gerechnet):
  - Neigung 12° / −8° / 0° wird auf ±3° wiedergefunden (Variation 0,5, Unruhe 0,3).
  - `fontSlant` wird abgezogen.
  - Wortabstand 0,4 / 0,8 wird auf ±20 % wiedergefunden; Buchstabenabstand 0 / 0,2 auf ±0,06.
  - Unruhe: gemessen(0) < 0,15; gemessen(1) > 0,6; gemessen(0,5) liegt dazwischen.
  - Verbundene Probe (jedes Wort ein einziger Strich): `joined === true`, `letterSpacing === null`.
  - Leere Probe, ein Wort, nur Punkte → `null`.
- [ ] **Step 2:** rot ansehen. **Step 3:** `js/sample.js` schreiben (Neigung: gewichteter Mittelwert von tan(Winkel) über steile Stücke, 3 Durchläufe mit Entzerren; Gruppen: Striche entzerren, nach x überlappend zusammenfassen; Lücken in zwei Haufen teilen (größte Trennung), bei nur einem Haufen entscheidet die Größe; Unruhe: Streuung der Unterkanten um den Zeilen-Median, Unterlängen ausgenommen, geteilt durch eine Konstante, die an erzeugter Schrift mit Unruhe 100 % bestimmt wird). **Step 4:** `sw.js`. **Step 5:** grün → Commit.

### Task 2: Fenster „Schriftprobe"

**Files:** Create `js/views/sample.js` · Modify `js/editor.js` (`box`-Option), `js/views/settings.js` (Zeile + Knopf), `css/style.css`, `sw.js`

**Interfaces:**
- Consumes: `measureSample`, `dominantSlant`.
- Produces: `new GlyphEditor(host, { onChange, box })` – `box = { width, top, bottom }` in Einheiten, Standard `BOX`; `openSampleDialog(): void` (liest/schreibt über `getState`/`update`).

- [ ] **Step 1:** `GlyphEditor`: alle `BOX`-Stellen der Klasse auf `this.box` umstellen (Standard = `BOX`, Verhalten unverändert).
- [ ] **Step 2:** `openSampleDialog`: `<dialog>` mit kurzer Anleitung, drei Schreibzeilen (Breite in Einheiten = Feldbreite ÷ 56 px, mindestens 6), Knöpfe „Abbrechen", „Leeren", „Auswerten". Ergebnis-Ansicht: je Wert „vorher → gemessen", Hinweis bei verbundener Schrift, „Zurück" und „Übernehmen" (setzt `pen.slant`, `pen.jitter`, `pen.wordSpacing`, ggf. `pen.letterSpacing`). Bei `null`: Meldung „Bitte etwas mehr schreiben – mindestens zwei, drei Wörter pro Zeile."
- [ ] **Step 3:** Einstellungen: Zeile „Schriftprobe – Regler automatisch einstellen" mit Knopf „Ausmessen" (in der Karte der aktiven Schrift).
- [ ] **Step 4:** Im Browser prüfen (1180×820, 820×1180, 390×844, Dark Mode): schreiben (per Maus simuliert), auswerten, übernehmen → Regler-Werte geändert; leere Probe → Meldung. `npm test` grün → Commit.

### Task 3: Paare als Zeichen (Sets, Schritte, eigene Paare)

**Files:** Modify `js/charsets.js`, `js/state.js`, `js/views/settings.js`, `js/views/font.js`, `js/views/write.js` · Test `tests/features.test.js`

**Interfaces (Produces):**
- `CHAR_SETS` enthält `{ id: 'pairs', name: 'Buchstaben-Paare', required: false, chars: ['ch', 'sch', 'ck', 'st', 'ei', 'ie', 'en', 'er'] }` (Liste statt Text).
- `setForChar(ch)` vergleicht ganze Einträge. `enabledChars(font)` hängt `font.customPairs` an.
- `addCustomPairs(font, text): string[]` – nimmt Wörter aus 2–3 Buchstaben, die noch kein Paar sind.
- `activePairs(font): string[]` – nutzbare Paare (Set an → Liste; plus eigene), längste zuerst.
- `describeChar('ch')` → Titel „Buchstaben-Paar", Hinweis „Schreib die Buchstaben in einem Zug – so, wie du sie verbindest."
- `DEFAULT_FONT.sets.pairs = false`, `DEFAULT_FONT.customPairs = []`.

- [ ] **Step 1: Tests** – Schritte enthalten Paare nur bei eingeschaltetem Set; `setForChar('st')` ist das Paar-Set, nicht „Buchstaben"; `addCustomPairs` („tz ng ∑ a sch" → `['tz', 'ng']`); `activePairs` sortiert längste zuerst; alte Schrift ohne die Felder → Schritte wie bisher.
- [ ] **Step 2:** rot. **Step 3:** umsetzen; Einstellungen: Eingabe-Text „Zeichen oder Paare", Chips für eigene Paare (Antippen entfernt). `write.js`: „neu zeichnen" auch für Paare. **Step 4:** grün → Commit.

### Task 4: Paare im Layout

**Files:** Modify `js/layout.js` (`layoutWord`), `js/glyphs.js` (`fixVariant`) · Test `tests/natural.test.js`

**Interfaces:** Consumes `activePairs(font)`, `hasGlyph`.

- [ ] **Step 1: Tests**
  - „machen" mit gezeichnetem „ch": weniger Striche als ohne Paar-Set, `gch === 'ch'` bei „c" und „h", beide Kästen nebeneinander und zusammen so breit wie das Paar; Nummern 0…5 unverändert.
  - „sch" gewinnt gegen „ch"; „schsch" → zwei Einheiten; Paar am Wortanfang und -ende.
  - „h" wegradiert (Lücke) → `gch` von „c" ist „c", Geist für „h" vorhanden.
  - Nur „c" fett → kein Paar.
  - Set aus oder Paar nicht gezeichnet → Einzelbuchstaben.
  - Schreibschrift 100/100: Verbindungsstrich trifft auch ein Paar.
  - Auto-Fix: zu hoch gezeichnetes Paar landet auf der Grundlinie.
- [ ] **Step 2:** rot. **Step 3:** `layoutWord`: Zeichen zu Einheiten gruppieren (längstes Paar zuerst; alle Zeichen sichtbar und gleich in fett/hoch/tief), Paar als ein Glyph legen, Kasten gleichmäßig auf die Zeichen verteilen. `fixVariant`: Paare ohne Unterlängen-Buchstaben nur auf die Grundlinie rücken. **Step 4:** grün → Commit.

### Task 5: Abschluss

- [ ] Browser: Paar-Set einschalten, „ch" zeichnen, Text mit „ch" → Paar sichtbar; eigenes Paar hinzufügen/entfernen; alle Prüfskripte ohne Fehler.
- [ ] `CLAUDE.md`, `README.md`, Version 1.5.0 (`APP_VERSION`, `package.json`); `npm test` grün → Commit, Push.
