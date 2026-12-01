// ─────────────────────────────────────────────────────────────
// sample.js – Eine frei geschriebene Schriftprobe ausmessen
// ─────────────────────────────────────────────────────────────
// Man schreibt ein paar Sätze so, wie man normal schreibt. Daraus liest die App:
//   • Neigung          – wie schräg die Schrift steht
//   • Unruhe           – wie stark die Buchstaben um die Schreiblinie tanzen
//   • Wortabstand      – die großen Lücken
//   • Buchstabenabstand – die kleinen Lücken (nur bei unverbundener Schrift)
// Alles sind reine Funktionen: Striche rein, Zahlen raus.
// Einheiten wie überall: 1 = Grundlinie → Oberlinie, Grundlinie bei y = 0, y zeigt nach unten.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

const STEEP = Math.tan((50 * Math.PI) / 180); // nur Stücke, die höchstens 50° von der Senkrechten abweichen
// Die Unterkanten der Buchstaben streuen aus zwei Gründen: wegen der Unruhe (Sitz) und wegen der Variation (Form).
// Beide Anteile sind an Schrift gemessen, die die App selbst erzeugt hat (in Einheiten):
const SPREAD_PER_JITTER = 0.0514; // Streuung bei Unruhe 100 %, ohne Variation
const SPREAD_PER_VARIATION = 0.033; // Streuung bei Variation 100 %, ohne Unruhe

/**
 * Hauptneigung in Grad (rechts = positiv). Idee: Alle steilen Strich-Stücke anschauen und mitteln,
 * wie weit sie pro Höhe zur Seite laufen. Runde Formen heben sich dabei auf (links wie rechts gleich viel).
 * Gibt null zurück, wenn es keine steilen Stücke gibt.
 */
export function dominantSlant(strokes) {
  let k = 0; // seitlicher Versatz pro Höhe (= Tangens der Neigung)
  for (let pass = 0; pass < 3; pass++) {
    let sum = 0, weight = 0;
    for (const s of strokes) {
      for (let i = 2; i < s.length; i += 2) {
        let dx = s[i] - s[i - 2], dy = s[i + 1] - s[i - 1];
        if (dy > 0) { dx = -dx; dy = -dy; } // jedes Stück "von unten nach oben" betrachten
        if (-dy < 1e-6) continue;
        const t = dx / -dy;
        // "steil" wird ab dem 2. Durchlauf an der bisherigen Schätzung gemessen – sonst zählt schräge Schrift schief
        if (Math.abs(t - k) > STEEP) continue;
        const len = Math.hypot(dx, dy);
        sum += t * len;
        weight += len;
      }
    }
    if (!weight) return null;
    k = sum / weight;
  }
  return (Math.atan(k) * 180) / Math.PI;
}

/**
 * Neigung, die schon in den gezeichneten Buchstaben einer Schrift steckt (Grad).
 * Nur Kleinbuchstaben: Daraus besteht Text vor allem – so passt der Wert am besten zur Schriftprobe.
 */
export function fontSlant(font) {
  const strokes = [];
  for (const [ch, list] of Object.entries(font?.glyphs ?? {})) {
    if (!/^\p{Ll}$/u.test(ch)) continue;
    for (const v of list ?? []) if (v?.strokes) strokes.push(...v.strokes);
  }
  return dominantSlant(strokes) ?? 0;
}

/**
 * Striche einer Zeile zu Gruppen zusammenfassen, die sich waagerecht überlappen (≈ Buchstaben oder ganze Wörter).
 *   kAll = ganze Neigung der Probe: damit wird "gerade gestellt", um zu entscheiden, was zusammengehört
 *   kPen = nur der Anteil, den der Regler "Neigung" beisteuern soll: damit werden die Lücken GEMESSEN.
 *          (Die Schräge, die schon in den gezeichneten Buchstaben steckt, zählt beim Schreiben zur Breite dazu.)
 */
function groupsOf(strokes, kAll, kPen) {
  const boxes = [];
  for (const s of strokes) {
    if (s.length < 2) continue;
    const b = { a0: Infinity, a1: -Infinity, x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (let i = 0; i < s.length; i += 2) {
      const y = s[i + 1];
      b.a0 = Math.min(b.a0, s[i] + kAll * y); b.a1 = Math.max(b.a1, s[i] + kAll * y);
      b.x0 = Math.min(b.x0, s[i] + kPen * y); b.x1 = Math.max(b.x1, s[i] + kPen * y);
      b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
    }
    boxes.push(b);
  }
  boxes.sort((p, q) => p.a0 - q.a0);
  const out = [];
  for (const b of boxes) {
    const last = out.at(-1);
    if (last && b.a0 <= last.a1 + 0.01) {
      last.a1 = Math.max(last.a1, b.a1);
      last.x0 = Math.min(last.x0, b.x0); last.x1 = Math.max(last.x1, b.x1);
      last.y0 = Math.min(last.y0, b.y0); last.y1 = Math.max(last.y1, b.y1);
    } else {
      out.push(b);
    }
  }
  return out;
}

/** Lücken in "klein" (zwischen Buchstaben) und "groß" (zwischen Wörtern) teilen */
function splitGaps(gaps) {
  const g = [...gaps].sort((a, b) => a - b);
  if (!g.length) return { letter: [], word: [] };
  // Beste Trennstelle: die beiden Haufen liegen möglichst weit auseinander (Otsu-Verfahren)
  let best = 0, bestScore = -1;
  const total = g.reduce((a, b) => a + b, 0);
  let lowSum = 0;
  for (let i = 0; i < g.length - 1; i++) {
    lowSum += g[i];
    const n0 = i + 1, n1 = g.length - n0;
    const score = n0 * n1 * (lowSum / n0 - (total - lowSum) / n1) ** 2;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  const low = g.slice(0, best + 1), high = g.slice(best + 1);
  const m0 = low.reduce((a, b) => a + b, 0) / low.length;
  const m1 = high.length ? high.reduce((a, b) => a + b, 0) / high.length : m0;
  // Zwei echte Haufen? Sonst ist alles dieselbe Sorte – dann entscheidet die Größe.
  if (high.length && m1 > 1.4 * m0 && m1 - m0 > 0.12) return { letter: low, word: high };
  return median(g) > 0.33 ? { letter: [], word: g } : { letter: g, word: [] };
}

/**
 * Misst eine Schriftprobe aus.
 *   lines     = pro Schreibzeile die Striche [[x, y, x, y, …], …]
 *   fontSlant = Neigung, die schon in den gezeichneten Buchstaben steckt (wird abgezogen)
 *   spacing   = Grundabstand des Schreibstils (Druckschrift 0,14)
 *   variation = aktueller Regler "Variation" – dessen Anteil an der Streuung wird herausgerechnet
 * Rückgabe: { slant, jitter, wordSpacing, letterSpacing, joined, letters, words } – oder null bei zu wenig Schrift.
 */
export function measureSample(lines, { fontSlant = 0, spacing = 0.14, variation = 0.5 } = {}) {
  const all = lines.flat();
  const deg = dominantSlant(all);
  if (deg === null) return null;
  const rad = Math.PI / 180;
  const kAll = Math.tan(deg * rad);
  // Schrägen addieren sich als "Versatz pro Höhe" – deshalb hier abziehen, nicht bei den Grad-Zahlen
  const kPen = kAll - Math.tan(fontSlant * rad);

  let ink = 0;
  for (const s of all) for (let i = 2; i < s.length; i += 2) ink += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);

  const gaps = [];
  const bottoms = []; // Abstand jeder Unterkante zum Zeilen-Mittel
  let letters = 0, written = 0;
  for (const line of lines) {
    const groups = groupsOf(line, kAll, kPen);
    if (!groups.length) continue;
    written++;
    letters += groups.length;
    for (let i = 1; i < groups.length; i++) gaps.push(groups[i].x0 - groups[i - 1].x1);
    // Punkte und Kommas zählen für die Unruhe nicht mit
    const big = groups.filter((g) => g.y1 - g.y0 > 0.15 || g.x1 - g.x0 > 0.15);
    if (big.length < 3) continue;
    const mid = median(big.map((g) => g.y1));
    for (const g of big) if (g.y1 - mid < 0.22) bottoms.push(g.y1 - mid); // tiefer = Unterlänge (g, p, y …)
  }

  const { letter, word } = splitGaps(gaps);
  // Mindestens ein paar Wörter: sonst wären die Werte geraten
  if (word.length < 2 || ink < 15 || bottoms.length < 3) return null;

  const words = word.length + written;
  const joined = letters / words < 2;
  const mean = bottoms.reduce((a, b) => a + b, 0) / bottoms.length;
  const spread = Math.sqrt(bottoms.reduce((a, b) => a + (b - mean) ** 2, 0) / bottoms.length);
  const round2 = (v) => Math.round(v * 100) / 100;

  return {
    slant: Math.round(clamp(Math.atan(kPen) / rad, -20, 30)),
    // Gesamt-Streuung² = Unruhe-Anteil² + Variations-Anteil² → nach der Unruhe auflösen
    jitter: round2(clamp(Math.sqrt(Math.max(0, spread ** 2 - (SPREAD_PER_VARIATION * variation) ** 2)) / SPREAD_PER_JITTER, 0, 1)),
    wordSpacing: round2(clamp(median(word), 0.25, 1.2)),
    letterSpacing: joined || !letter.length ? null : round2(clamp(median(letter) - spacing, -0.15, 0.4)),
    joined,
    letters,
    words,
  };
}
