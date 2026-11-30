# Echte Handschrift (Variation & Unruhe) – Bauplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jeder Buchstabe sieht bei jedem Vorkommen etwas anders aus, die Stärke ist über zwei deutlich wirkende Regler einstellbar, und beim Zeichnen gibt es keine Abpaus-Vorlage mehr.

**Architecture:** Eine neue, reine Funktion `deformGlyph` (in `js/variation.js`) verformt die Striche eines Buchstaben-Vorkommens. `layoutWord` in `js/layout.js` ruft sie auf und ergänzt langsame Drift (weiches Rauschen über die Zeichen-Nummer `idx`) für Höhe, Neigung und Größe. Alles bleibt Seed-gesteuert; gespeicherte Zeichnungen werden nie verändert.

**Tech Stack:** Reines JavaScript (ES-Module), Node-Testrunner (`npm test`), Playwright-Prüfskripte im Sitzungs-Ordner.

**Spec:** `docs/superpowers/specs/2026-11-30-echte-handschrift-design.md` (Startwerte: Abschnitt „Ergebnis des Vorab-Versuchs")

## Global Constraints

- Kein Framework, kein Build-Schritt, keine Abhängigkeiten.
- Neue Datei in `js/` → in `sw.js` (`FILES`) eintragen und `CACHE` erhöhen (`writegpt-v3` → `writegpt-v4`).
- Kommentare und UI-Texte auf Deutsch, einfach erklärt.
- Zufall nur über `hash`/`rng`/`rangeFn` aus `js/random.js`; gleiche Eingabe → gleiches Bild.
- `strokeRuns` (in `js/render.js`) wird nicht angefasst.
- Canvas-Größen in ganzen CSS-Pixeln.
- Keine „Tarn"-Funktionen (absichtliche Fehler, Durchstreichungen).
- Nach jeder Aufgabe: `npm test` grün, dann Commit.

## Review Focus

1. **Punkt-Striche und doppelte Punkte** (z. B. „.", i-Punkt als `[x, y, x, y]`): `deformGlyph` liefert nie `NaN`, gleiche Strichzahl. → Test in Aufgabe 1.
2. **Alte oder kaputte Einstellungen** (`pen.variation` fehlt, ist `NaN` oder Text): Layout läuft, alle Koordinaten sind endliche Zahlen. → Test in Aufgabe 2.
3. **Enger Zeilenabstand** (Kariert 16 pt = 5,64 mm bei Schriftgröße 4,5) mit Unruhe 100 %: Grundlinie weicht höchstens 0,2 × Zeilenabstand ab. → Test in Aufgabe 2.
4. **5 Varianten eingestellt, aber nur 3 gezeichnet:** Layout nutzt die vorhandenen, kein Fehler, kein „fehlt". → Test in Aufgabe 4.
5. **Radierer bei 100/100:** Ein wegradiertes Zeichen („Lücke") verschiebt kein anderes Zeichen. → Test in Aufgabe 2.

---

### Task 1: `js/variation.js` – Form verändern

**Files:**
- Create: `js/variation.js`
- Modify: `sw.js` (`FILES`, `CACHE`)
- Test: `tests/variation.test.js`

**Interfaces:**
- Produces: `smoothNoise(seed: number, t: number): number` (−1…1, weich, gleiche Eingabe → gleicher Wert)
- Produces: `deformGlyph(strokes: number[][], R: (min, max) => number, v: number): { strokes: number[][], map(strokeIndex, x, y): [number, number] }`
  - `v <= 0` (oder keine Zahl) → gibt **dasselbe** `strokes`-Objekt zurück, `map` = Identität.
  - `map` enthält Zerren + Verbiegen + Einzelteil-Versatz, **nicht** das Zittern; erster und letzter Punkt jedes Strichs sind exakt `map(si, …)` des Originals.

- [ ] **Step 1: Tests schreiben** (`tests/variation.test.js`, `R` jeweils `rangeFn(rng(seed))`)

```js
const LETTER = [[0.4, 0, 0.4, -1, 0.85, -1, 0.85, 0], [0.4, -0.5, 0.67, -0.5]]; // Hauptstrich + Querstrich
const DOT = [[0.5, -0.02, 0.5, -0.02]];
test('Variation 0 → exakt dieselben Striche', () => assert.equal(deformGlyph(LETTER, R(1), 0).strokes, LETTER));
test('gleicher Zufall → gleiches Ergebnis, anderer Zufall → andere Form', …); // deepEqual bzw. notDeepEqual
test('mehr Variation → größere Abweichung, aber begrenzt', …);
// mittlere Punkt-Abweichung der Strich-ENDEN zum Original: d(0.3) < d(1); größte Abweichung bei v=1 < 0.3 Einheiten
test('Strichzahl bleibt, Enden passen zu map()', …);            // out[si][0..1] === map(si, x0, y0), ebenso letzter Punkt (auch bei v=1 mit Zittern)
test('Punkt-Strich: keine NaN, gleiche Strichzahl', …);         // DOT bei v=1
test('smoothNoise: −1…1, Nachbarn ähnlich, wiederholbar', …);   // |n(t+0.01) − n(t)| < 0.1
```

- [ ] **Step 2:** `npm test` → neue Tests schlagen fehl (Modul fehlt).
- [ ] **Step 3: `js/variation.js` schreiben.** Vier Zutaten, alle × `v` (Werte aus der Spec):
  Scherung ±0,1, Breite ±10 %, Höhe ±8 %; Verbiegen = je Richtung zwei Sinus-Wellen (Wellenlänge 0,9–1,8, Ausschlag 0,045, in der Buchstaben-Mitte auf 0 gesetzt); Einzelteile: jeder Strich außer dem längsten ±0,04, winzige Striche (Länge < 0,12 oder Diagonale < 0,16) ±0,055; Zittern nur für `v > 0,5`: quer zur Richtung, Ausschlag `(v − 0,5) · 2 · 0,012`, an den Enden über 0,12 Einheiten auf 0 auslaufend.
  Gerade Stücke vorher in Teile ≤ 0,1 Einheiten teilen. Maße, Hauptstrich und geteilte Striche pro `strokes`-Objekt in einer `WeakMap` merken (Tempo). In der Schleife über die Punkte keine Arrays anlegen.
- [ ] **Step 4:** `sw.js`: `'./js/variation.js'` in `FILES`, `CACHE = 'writegpt-v4'`.
- [ ] **Step 5:** `npm test` grün → Commit „Variation: Buchstaben-Form pro Vorkommen verändern".

### Task 2: Layout – Variation anwenden, Unruhe mit Drift

**Files:**
- Modify: `js/layout.js` (`layoutDocument`: `layoutWord`, `commitLine`, Wort-Schleife), `js/glyphs.js` (`glyphMetrics`, `fixVariant`), `js/state.js` (`DEFAULT_PEN`)
- Test: `tests/layout.test.js`, `tests/helpers.js`

**Interfaces:**
- Consumes: `deformGlyph`, `smoothNoise` aus Aufgabe 1.
- Produces: `pen.variation` (0…1, Standard 0,5; fehlt/ungültig → 0,5), `pen.jitter` Standard 0,5.
- Produces: `glyphMetrics(v)` zusätzlich `entryStroke`, `exitStroke` (Strich-Nummern, −1 wenn keiner); `fixVariant(…)` zusätzlich `dy` (senkrechte Verschiebung, fehlt wenn 0).

- [ ] **Step 1: Tests schreiben** (in `tests/layout.test.js`; `tests/helpers.js`: `PEN` bekommt `variation: 0`, damit bestehende Tests die Form exakt prüfen können)

```js
test('Variation: gleicher Buchstabe, andere Form – und wiederholbar', …);
// Text "aaaa", jitter 0, variation 0.6: Strich-Formen (auf eigenen Kasten normiert) von Zeichen 0 und 2 unterscheiden sich; zweiter Lauf deepEqual
test('Variation 0 + Unruhe 0: Striche exakt wie gezeichnet', …);    // normierte Form === fakeGlyph
test('Unruhe 100 %: Grundlinie höchstens 0,2 × Zeilenabstand daneben', …);
// Text aus "x…", lineHeight 5.64, size 4.5, jitter 1, variation 0: für jedes Glyph |y1 − Grundlinie der Zeile| <= 0.2 * 5.64 + 0.01
test('Unruhe wirkt sichtbar: Streuung der Glyph-Unterkanten bei 100 % mindestens 4× so groß wie bei 10 %', …);
test('Rechte Kante hält bei 100/100', …);                           // alle Strich-x <= geo.width − margin.right
test('Neu würfeln ändert bei 100/100 nur dieses Wort', …);          // edits.reroll für ein idx: Glyph-Boxen der anderen Wörter deepEqual
test('Radierer (Lücke) verschiebt bei 100/100 kein anderes Zeichen', …);
test('Schreibschrift 100/100: Verbindungsstrich endet am Anfang des nächsten Buchstabens', …);
// fakeFont({ style: 'cursive' }): Endpunkt jedes Brücken-Strichs ≈ erster Punkt des folgenden Glyph-Strichs (Abstand < 0.02 mm)
test('Eigenheit: höher gezeichnete Variante sitzt bei Unruhe 100 % höher (max. 0,06), bei 0 % nicht', …);
test('Kaputte Einstellung (variation fehlt / NaN / Text): alle Koordinaten endlich', …);
```

- [ ] **Step 2:** `npm test` → neue Tests schlagen fehl.
- [ ] **Step 3: `js/glyphs.js`** – `entryStroke`/`exitStroke` in `glyphMetrics` ergänzen; `fixVariant` hängt `dy` an das Ergebnis.
- [ ] **Step 4: `js/layout.js`** nach Spec umbauen:
  - `vari = pen.variation` (Zahl 0…1, sonst 0,5); `B = 0.2 * lh`.
  - Pro Buchstabe eigener Zufall für die Form: `rangeFn(rng(hash(seed, c.idx, pi, reroll[c.idx] ?? 0, 0x5e)))` – die bestehende Reihenfolge der `R`-Aufrufe (Varianten-Wahl zuerst) bleibt.
  - Drift: `smoothNoise(hash(seed, 0xa1|0xa2|0xa3), c.idx / 14|22|18)` für Höhe, Neigung, Größe (Seeds einmal pro Layout berechnen).
  - Größe `1 + jit·(0,10·Drift + R(±0,05))`; Drehung `jit·R(±3°)`; Neigung als Scherung `x − lean·y` mit `lean = jit·0,11·Drift`.
  - Höhe: `clamp(jit·((0,13·Drift + R(±0,04))·sizeH + clamp(−fixed.dy, ±0,06)·sizeL), ±0,45·B)`.
  - `entry`/`exit` durch `def.map(g.entryStroke|exitStroke, …)` und dann `tf`.
  - Buchstaben-Abstand `jit·R(±0,05)`; Wort-Abstand `wordSpacing·(1 + jit·R(−0,1, 0,35))`; Wort-Versatz und Zeilen-Versatz je auf `±0,1·B` begrenzt; schiefe Zeile `jit·R(−1, 1)·0,35·B / (right − left)`.
- [ ] **Step 5: `js/state.js`** – `DEFAULT_PEN`: `variation: 0.5`, `jitter: 0.5` (mit Kommentar, was was steuert).
- [ ] **Step 6:** `npm test` grün (bestehende Tests, die feste Werte der alten Streuung prüfen, an die neuen Grenzen anpassen – nicht abschwächen) → Commit „Layout: Variation anwenden, Unruhe mit Drift".
- [ ] **Step 7: Vergleichsbild** (alt gegen neu bei 0/50/100) rendern, ansehen, dem Besitzer schicken. Werte nur ändern, wenn etwas unnatürlich aussieht; dann Spec-Abschnitt „Startwerte" nachziehen.

### Task 3: Zwei Regler in „Stift & Papier"

**Files:**
- Modify: `js/views/write.js` (Tab „Stift", Abschnitt „Größe & Abstände"), `js/ui.js` (`slider`), `css/style.css`

**Interfaces:**
- Produces: `slider({ …, hint?: string })` – optionale Erklär-Zeile unter dem Regler (`<p class="slider-hint">`).

- [ ] **Step 1:** `slider` um `hint` erweitern (ohne `hint` unverändert), CSS `.slider-hint` (klein, `var(--text-2)`).
- [ ] **Step 2:** Regler „Natürlichkeit" ersetzen durch einen eigenen Abschnitt **„Echtheit"** mit:
  - „Variation" → `pen.variation`, Hinweis „Wie stark sich gleiche Buchstaben unterscheiden"
  - „Unruhe" → `pen.jitter`, Hinweis „Wie unruhig die Schrift auf der Zeile sitzt"
  - Anzeige: `< 0.05` → „sauber", sonst Prozent.
- [ ] **Step 3:** Im Browser prüfen (1180×820, 820×1180, 390×844, Dark Mode): beide Regler ändern die Vorschau sichtbar; Screenshot ansehen. `npm test` grün → Commit „Regler Variation und Unruhe".

### Task 4: Zeichnen – Vorlage raus, bis 5 Varianten, „Weiter" zur nächsten offenen

**Files:**
- Modify: `js/views/font.js`, `js/editor.js`, `js/views/settings.js`, `js/state.js` (`ui.showTemplate` entfernen), `css/style.css` (`.variant-thumbs`)
- Test: `tests/features.test.js`

**Interfaces:**
- Produces (in `js/charsets.js`): `nextOpenStep(steps, isDone: (step) => boolean, from: number): number` – Index der nächsten offenen Zeichnung **hinter** `from`, sonst `from + 1`.

- [ ] **Step 1: Tests schreiben**

```js
test('nextOpenStep: springt zur nächsten offenen Zeichnung, sonst einen Schritt weiter', …);
// steps a0 a1 a2 b0 b1 b2, fertig: a0 a1 b0 → von 0 → 2; von 2 → 4; alles fertig: von 1 → 2
test('5 Varianten: Schritte = Zeichen × 5; nur 3 gezeichnet → Layout nutzt diese, nichts fehlt', …);
```

- [ ] **Step 2:** `npm test` → schlagen fehl.
- [ ] **Step 3:** `nextOpenStep` schreiben; `next()` in `font.js` nutzt es (`goTo`, am Ende weiter `renderDone()`).
- [ ] **Step 4:** Vorlage entfernen: Knopf `data-act="template"`, `paintTemplate`, Klick-Zweig, `GlyphEditor.template`/`setTemplate` samt Zeichnen der Vorlage, `ui.showTemplate`. Hinweis im Zeichenfeld für `variant > 0`: „Frisch schreiben – nicht nachmalen. Kleine Unterschiede sind gewollt."
- [ ] **Step 5:** Varianten-Auswahl `[1, 2, 3, 4, 5]` in `font.js` (Einrichtung) und `settings.js`; `.variant-thumbs` so, dass 5 Mini-Bilder in eine Reihe passen (gleich breite Spalten).
- [ ] **Step 6:** Im Browser prüfen: Zeichnen ohne Vorlage, 5 Mini-Bilder (iPad quer/hoch, Handy), von 3× auf 5× stellen → „Weiterzeichnen" landet bei a₄, „Weiter" bei a₅, dann b₄. Prüfskript `v12.cjs` an den Wegfall der Vorlage anpassen. `npm test` grün → Commit „Zeichnen: ohne Vorlage, bis 5 Varianten".

### Task 5: Abschluss

**Files:**
- Modify: `CLAUDE.md`, `js/views/settings.js` (`APP_VERSION = '1.4.0'`), `README.md` (falls dort „Natürlichkeit" oder „Vorlage" erwähnt wird)

- [ ] **Step 1:** Alle Prüfskripte laufen ohne Fehler (`suite.cjs`, `eraser.cjs`, `v12.cjs`, `chars.cjs`); Tempo messen (6000 Zeichen: Layout bei 50/50 höchstens etwa 2× so lang wie vorher).
- [ ] **Step 2:** `CLAUDE.md`: neue Datei in der Tabelle, Abschnitt „Natürlichkeit" durch „Variation & Unruhe" ersetzen, Vorlage streichen, Test-Anzahl, Version 1.4.0.
- [ ] **Step 3:** `npm test` grün → Commit, `git push -u origin claude/bold-faraday-15484t`.
