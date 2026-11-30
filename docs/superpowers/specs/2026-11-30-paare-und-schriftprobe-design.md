# Buchstaben-Paare & Schriftprobe – Konzept (kurz)

Stand: 30.11.2026 · Auslöser: Nutzer-Feedback (Punkte 2 und 3), vom Besitzer ausgewählt.

## Warum

Zwei Dinge unterscheiden echte Schrift noch von der erzeugten:

1. **Häufige Paare hängen zusammen** („ch", „sch", „er", „en"). In Druckschrift stehen bei uns alle Buchstaben einzeln.
2. **Die Regler stehen auf Standardwerten.** Wie schräg, wie unruhig und wie weit jemand wirklich schreibt,
   muss man heute selbst schätzen und einstellen.

## Teil 1: Schriftprobe ausmessen

**Ablauf:** Einstellungen → Zeile „Schriftprobe" → „Ausmessen". Es öffnet sich ein Fenster mit drei langen
Schreibzeilen (gleiche Hilfslinien wie im Zeichenfeld). Man schreibt zwei, drei Sätze so, wie man normal
schreibt, und tippt „Auswerten". Die App zeigt, was sie gemessen hat (z. B. „Neigung 9° rechts"), und stellt
die Regler erst nach „Übernehmen" um.

**Was gemessen wird** (neue Datei `js/sample.js`, reine Funktionen):

| Wert | Wie gemessen | Stellt ein |
|---|---|---|
| Neigung | Hauptrichtung aller steilen Strich-Stücke. Dieselbe Messung läuft über die gezeichneten Buchstaben der Schrift; eingestellt wird der **Unterschied**. | `pen.slant` |
| Unruhe | Wie stark die Unterkanten der Buchstaben um die Schreiblinie streuen (Unterlängen ausgenommen). | `pen.jitter` |
| Wortabstand | Lücken zwischen Buchstaben-Gruppen; die großen Lücken sind Wortlücken. | `pen.wordSpacing` |
| Buchstabenabstand | Die kleinen Lücken – nur wenn die Probe überwiegend unverbunden ist. | `pen.letterSpacing` |
| Verbunden? | Wenige Gruppen pro Wort → Hinweis „Du schreibst verbunden: Schreibstil ‚Halb verbunden' passt besser". | nur Hinweis |

Die Variation (Form) lässt sich so nicht messen und bleibt beim Regler.

**Prüfung:** Die App erzeugt selbst Schrift mit bekannten Werten (z. B. Neigung 12°, Unruhe 50 %) und misst sie
wieder aus. Die Messung muss die Werte wiederfinden (Neigung ±3°, Wortabstand ±20 %, Unruhe ±25 Punkte).
Mit **echter** Handschrift kann ich hier nicht prüfen – deshalb zeigt die App die Werte nur als Vorschlag.

**Technik:** `GlyphEditor` bekommt eine einstellbare Feldgröße (`box`, Standard wie bisher), damit lange
Schreibzeilen möglich sind. Das Fenster kommt in eine neue Datei `js/views/sample.js`.

## Teil 2: Buchstaben-Paare

**Was:** Ein neues, abschaltbares Zeichen-Set „Buchstaben-Paare". Man zeichnet ein Paar wie „ch" einmal als
verbundene Form (wie jeden Buchstaben, mit 1–5 Varianten). Kommt das Paar im Text vor und ist es gezeichnet,
setzt die App es statt der zwei Einzelbuchstaben ein. Längere Paare haben Vorrang („sch" vor „ch").

**Regeln:**

- Jedes Zeichen behält seine eigene Nummer (`idx`). Radierer und Wort-Menü funktionieren weiter pro Buchstabe:
  Der Kasten des Paars wird dafür gleichmäßig auf seine Buchstaben verteilt.
- Wird **ein** Buchstabe eines Paars wegradiert, schreibt die App an dieser Stelle wieder Einzelbuchstaben
  (dabei kann der Rest des Wortes minimal rücken).
- Ein Paar wird nur genommen, wenn beide Buchstaben gleich formatiert sind (z. B. beide fett oder beide nicht).
- Variation, Unruhe, Neigung und Verbindungsstriche wirken auf ein Paar wie auf einen Buchstaben.
- Auto-Fix rückt Paare nur auf die Grundlinie (keine Größen-Angleichung).

**Technik:** `CHAR_SETS` bekommt ein Set, dessen `chars` eine Liste ist (`['ch', 'sch', …]`); `setForChar`
vergleicht künftig ganze Einträge. `layoutWord` fasst die Zeichen vorher zu Einheiten zusammen.

## Nicht dabei

- Musterblatt per Foto einlesen (Aufwand, und damit ließe sich fremde Handschrift nachbauen).
- Stiftdruck aufzeichnen.
- Paare über Wortgrenzen hinweg.

## Entscheidungen des Besitzers (30.11.2026)

1. **Paare:** kleine Liste vorgegeben (`ch sch ck st ei ie en er`), dazu eigene Paare zum Eintippen
   (im selben Feld wie „Eigene Zeichen"; 2–3 Buchstaben = Paar).
2. **Schriftprobe:** gemessene Werte zeigen, erst nach „Übernehmen" einstellen.
3. **Reihenfolge:** erst Schriftprobe, dann Paare. Beides freigegeben.
