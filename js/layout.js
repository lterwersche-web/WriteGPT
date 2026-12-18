// ─────────────────────────────────────────────────────────────
// layout.js – Wo landet welcher Buchstabe auf der Seite?
// ─────────────────────────────────────────────────────────────
// Eingabe:  Blöcke (aus markdown.js) + deine Schrift + Stift-Einstellungen
// Ausgabe:  Seiten mit fertigen Strichen in Millimetern
//
//   { pages: [{ strokes: [{ pts: [x,y,x,y…], w }], ghosts, missing, glyphs }],
//     geo: { width, height, margin }, missingChars: ['ß', …], key, area, overflowLines }
//
//   glyphs = pro Zeichen eine Box { idx, ch, x0, y0, x1, y1, strokes } → Radierer & Antippen
//
// Alles in Millimetern (mm) – so passt es 1:1 auf A4 & Co.

import { hash, rng, rangeFn } from './random.js';
import { glyphMetrics, getVariants, resolveChar, fixVariant, normVariant } from './glyphs.js';
import { isLetter, activePairs } from './charsets.js';
import { deformGlyph, smoothNoise, softLimit } from './variation.js';

// Ausgemessen an leeren Seiten, die aus Goodnotes als PDF exportiert wurden
// (Größe "Goodnotes-Standard"). PDF rechnet in Punkt: 1 pt = 25,4/72 mm.
export const PT = 25.4 / 72;
// Zeilenabstand, damit die Schrift genau auf dem Goodnotes-Papier sitzt:
// Liniert breit = 25 pt, Kariert = 2 Kästchen à 16 pt
export const GOODNOTES_LINE = { lined: 25 * PT, grid: 32 * PT };

export const PAGE_FORMATS = {
  GN: { width: 455.04 * PT, height: 588.45 * PT, label: 'Goodnotes' },
  A4: { width: 210, height: 297, label: 'A4' },
  A5: { width: 148, height: 210, label: 'A5' },
  A6: { width: 148, height: 105, label: 'Karte' }, // Karteikarte (A6 quer)
  Letter: { width: 215.9, height: 279.4, label: 'Letter' },
};

// Die drei Schreibstile
//   spacing = Abstand zwischen Buchstaben (in Einheiten)
//   connect = Buchstaben verbinden?
//   gap     = Abstand Ende → Anfang beim Verbinden
//   overlap = wie weit sich Buchstaben überlappen dürfen
//   reach   = maximale Länge eines Verbindungsstrichs
export const STYLES = {
  print: { label: 'Druckschrift', spacing: 0.14, connect: false },
  // Halb verbunden: nur verbinden, wenn Ende & Anfang eh schon fast aneinander liegen.
  // overlap < 0 → Buchstaben behalten einen Mini-Abstand, nur der Verbindungsstrich überbrückt ihn.
  semi: { label: 'Halb verbunden', spacing: 0.07, connect: true, gap: 0.04, overlap: -0.05, reach: 0.3 },
  // Schreibschrift: (fast) immer verbinden, Buchstaben dürfen sich leicht überlappen
  cursive: { label: 'Schreibschrift', spacing: 0.07, connect: true, gap: 0.1, overlap: 0.12, reach: 1.2 },
};

const HEADING_SCALE = { h1: 1.45, h2: 1.25, h3: 1.1 };

/** Seitengröße + Ränder in mm */
export function pageGeometry(pen) {
  const f = PAGE_FORMATS[pen.format] ?? PAGE_FORMATS.A4;
  const gn = pen.format === 'GN';
  const k = f.width / 210; // A5 bekommt kleinere Ränder
  // Goodnotes legt Linien & Kästchen auf Vielfache des Abstands ab der Ecke oben links.
  // Oberer Rand = Zeilenabstand → unsere Grundlinien landen genau auf den Linien.
  const margin = gn
    ? { top: pen.lineHeight, right: 8, bottom: 4, left: pen.lineHeight }
    : { top: 22 * k, right: 14 * k, bottom: 14 * k, left: 18 * k };
  // Seitenrand links/rechts einstellbar (ohne Angabe: Standard des Formats)
  if (pen.sideMargin >= 0) {
    // Mit Heft-Randlinie braucht es links Platz für die Linie
    margin.left = pen.paperMargin ? Math.max(pen.sideMargin, 18 * k) : pen.sideMargin;
    margin.right = pen.sideMargin;
  }
  return {
    width: f.width,
    height: f.height,
    margin,
    // Hier beginnt das Kästchen-/Punkte-Raster. Goodnotes: immer in der Ecke, egal wie breit der Rand ist.
    gridOrigin: gn ? [0, 0] : [margin.left, margin.top],
  };
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** So viele Zeilen passen auf eine Seite */
export function pageLines(pen) {
  const { height, margin } = pageGeometry(pen);
  return Math.max(1, Math.floor((height - margin.top - margin.bottom) / pen.lineHeight));
}

function normalize([x, y]) {
  const d = Math.hypot(x, y) || 1;
  return [x / d, y / d];
}

/** Verbindungsstrich (Bézier-Kurve) zwischen zwei Buchstaben */
function bridge(a, dirA, b, dirB) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (d < 0.05) return null;
  const k = d * 0.4;
  // Richtung etwas nach rechts zwingen → keine komischen Schlaufen
  const fa = normalize([Math.max(dirA[0], 0.35), dirA[1]]);
  const fb = normalize([Math.max(dirB[0], 0.35), dirB[1]]);
  const c1 = [a[0] + fa[0] * k, a[1] + fa[1] * k];
  const c2 = [b[0] - fb[0] * k, b[1] - fb[1] * k];
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, u = 1 - t;
    pts.push(
      u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b[0],
      u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b[1],
    );
  }
  return pts;
}

/** Leicht wackelige, "handgezogene" Linie (Unterstreichung, Trennlinie) */
function handLine(x0, x1, y, R, size) {
  const pts = [];
  const n = Math.max(4, Math.round((x1 - x0) / (size * 1.5)));
  const tilt = R(-0.03, 0.03) * size;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(x0 + (x1 - x0) * t, y + tilt * t + R(-0.025, 0.025) * size);
  }
  return pts;
}

/** Handgezogene Linie von A nach B (auch senkrecht) */
function handSegment(xa, ya, xb, yb, R, size) {
  const len = Math.hypot(xb - xa, yb - ya);
  const n = Math.max(3, Math.round(len / (size * 1.5)));
  const nx = -(yb - ya) / (len || 1), ny = (xb - xa) / (len || 1); // Querrichtung
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const off = (i === 0 || i === n ? 0 : R(-0.02, 0.02)) * size;
    pts.push(xa + (xb - xa) * t + nx * off, ya + (yb - ya) * t + ny * off);
  }
  return pts;
}

/** Handgezeichneter Kasten (Merkkasten) – 4 Striche, Ecken stehen leicht über */
function handBox(x0, y0, x1, y1, R, size) {
  const o = () => R(0.02, 0.12) * size; // kleiner Überstand an den Ecken
  return [
    handSegment(x0 - o(), y0 + R(-0.03, 0.03) * size, x1 + o(), y0 + R(-0.03, 0.03) * size, R, size),
    handSegment(x1 + R(-0.03, 0.03) * size, y0 - o(), x1 + R(-0.03, 0.03) * size, y1 + o(), R, size),
    handSegment(x1 + o(), y1 + R(-0.03, 0.03) * size, x0 - o(), y1 + R(-0.03, 0.03) * size, R, size),
    handSegment(x0 + R(-0.03, 0.03) * size, y1 + o(), x0 + R(-0.03, 0.03) * size, y0 - o(), R, size),
  ];
}

/**
 * Text in Wörter zerlegen. Jedes Zeichen bekommt eine feste Nummer (idx) –
 * für den Zufall und damit Radierungen wissen, zu welchem Zeichen sie gehören.
 * Jedes Wort merkt sich seinen Bereich (w0 = erste, w1 = letzte Nummer).
 */
function splitWords(runs, counter) {
  const words = [];
  let cur = [];
  const push = () => {
    if (cur.length) words.push({ chars: cur, w0: cur[0].idx, w1: cur.at(-1).idx });
    cur = [];
  };
  for (const run of runs) {
    for (const ch of run.text) {
      const idx = counter.value++;
      if (/\s/.test(ch)) push();
      else cur.push({ ch, idx, bold: run.bold, mark: run.mark, ul: run.ul, sup: run.sup, sub: run.sub });
    }
  }
  push();
  return words;
}

/** Datum auf Deutsch: 8.11.2026 */
export function germanDate(d) {
  return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}

/**
 * options:
 *   continuous – keine Seitenumbrüche (für "Kopieren")
 *   edits      – Radierungen & Neu-Würfeln (siehe state.js / edits.js)
 *   date       – Datum für die Kopfzeile (Standard: heute)
 */
export function layoutDocument(blocks, font, pen, { continuous = false, edits = null, date = new Date() } = {}) {
  const geo = pageGeometry(pen);
  const { margin } = geo;
  // Bereich: Der Text kann in einem Teil der Seite stehen (z.B. unteres Drittel, rechte Hälfte).
  // Waagerecht: Abstand von links + Zeilenlänge. Senkrecht: erste Zeile + Anzahl Zeilen.
  const pageLeft = margin.left;
  const fullRight = geo.width - margin.right;
  const left = Math.min(pageLeft + Math.max(0, pen.indent || 0), fullRight - 20);
  const jit = clamp(pen.jitter, 0, 1);
  // Echte Handschrift beginnt nicht jede Zeile an exakt derselben Stelle: Der Zeilenanfang
  // wackelt leicht und wandert nach unten hin etwas nach rechts. Dafür halten wir rechts Platz frei.
  const wobbleRoom = 0.35 * pen.size * jit;
  const areaRight = pen.lineLength > 0 ? Math.min(fullRight, left + pen.lineLength) : fullRight; // eingestelltes Zeilenende
  const right = areaRight - wobbleRoom; // hier wird wirklich umgebrochen
  const align = pen.align ?? 'left';
  const lh = pen.lineHeight;
  // Variation = wie stark sich die FORM gleicher Buchstaben unterscheidet (fehlt der Wert oder ist er kaputt: 50 %)
  const vari = typeof pen.variation === 'number' && pen.variation >= 0 ? Math.min(pen.variation, 1) : 0.5;
  // Neigung = feste Schräglage der ganzen Schrift in Grad (rechts = positiv; fehlt/kaputt → gerade)
  const slantK = Math.tan((clamp(Number.isFinite(pen.slant) ? pen.slant : 0, -30, 40) * Math.PI) / 180);
  // Unruhe (jit) = wie unruhig die Schrift SITZT. Obergrenze, damit jede Zeile auf ihrer Linie bleibt:
  // Alle Höhen-Verschiebungen zusammen dürfen höchstens B ausmachen (Anteile: Buchstabe 0,45 · Wort 0,1 ·
  // Zeilen-Versatz 0,1 · schiefe Zeile 0,35).
  const B = 0.2 * lh;
  const total = pageLines(pen);
  // Beim Kopieren (continuous) zählt nur die Breite – das Bild wird eh zugeschnitten
  const first = continuous ? 0 : clamp(pen.startLine || 0, 0, total - 1);
  const maxLines = continuous ? Infinity : pen.lineCount > 0 ? Math.min(total, first + pen.lineCount) : total;
  const style = STYLES[font.style] ?? STYLES.print;
  const seed = pen.seed >>> 0;
  // Langsame Drift: je ein eigenes weiches Rauschen für Höhe, Neigung und Größe
  const driftSeeds = [hash(seed, 0xa1), hash(seed, 0xa2), hash(seed, 0xa3)];
  const erased = edits?.erased ?? {};
  const reroll = edits?.reroll ?? {};
  const autoFix = font.autoFix !== false;
  const boldStyle = pen.boldStyle ?? 'thick';
  const headingColor = pen.headingColor || null;

  const pages = [];
  const missingChars = new Set();
  const resolveCache = new Map();
  const counter = { value: 0 };
  let key = '';
  let page;
  let lineNo = first;
  let lineCounter = 0;

  let box = null; // offener Merkkasten { page, from }

  const newPage = () => {
    // Merkkasten über den Seitenrand → hier schließen, auf der neuen Seite fortsetzen
    const continueBox = !!box;
    if (box) closeBox();
    page = { strokes: [], ghosts: [], missing: [], glyphs: [], markers: [], lines: 0 };
    // Wie stark der linke Rand auf dieser Seite nach rechts wandert (pro Seite anders)
    page.drift = rng(hash(seed, 0x99, pages.length))() * 0.25;
    pages.push(page);
    lineNo = first;
    if (continueBox) box = { page, from: first };
  };
  newPage();

  const advance = () => {
    lineNo++;
    page.lines = lineNo;
    if (lineNo >= maxLines) newPage();
  };

  // Buchstaben-Paare, die diese Schrift als verbundene Form hat (längste zuerst, damit "sch" vor "ch" gewinnt)
  const pairs = activePairs(font).filter((p) => getVariants(font, p).length).map((p) => [...p]);

  const resolve = (ch) => {
    if (!resolveCache.has(ch)) resolveCache.set(ch, resolveChar(font, ch));
    return resolveCache.get(ch);
  };

  // ── Ein Wort setzen (Buchstabe für Buchstabe) ────────────
  // Ergebnis relativ zum Wortanfang: x ab 0, Grundlinie bei y = 0
  //   strokes = sichtbare Striche, ghosts = wegradierte (nur blass in der Vorschau)
  //   glyphs  = pro Zeichen eine Box (für Radierer & Antippen)
  /** So weit ragt ein Wort nach rechts (bei Neigung mehr als seine Breite am Fuß) */
  const reach = (word) => word?.reach ?? word?.width ?? 0;

  function layoutWord(chars, sizeH, w0, w1, color = null) {
    const out = { strokes: [], ghosts: [], missing: [], glyphs: [], width: 0 };
    const lastVariant = new Map(); // pro Wort → "Neu würfeln" ändert nur dieses Wort
    let cursor = 0;
    let prev = null; // Infos über den vorherigen Buchstaben
    const isMarked = (c) => !!(c.mark || (c.bold && boldStyle === 'marker')); // Textmarker
    const isUnderlined = (c) => !!(c.ul || (c.bold && boldStyle === 'underline')); // unterstreichen

    for (let ci = 0; ci < chars.length; ci++) {
      const c = chars[ci];
      // Buchstaben-Paar ("ch", "sch" …)? Dann werden die nächsten Zeichen als EINE gezeichnete Form gesetzt.
      // Nur wenn alle sichtbar und gleich formatiert sind – sonst bleiben es Einzelbuchstaben.
      const pair = pairs.find((p) => p.every((ch, k) => {
        const o = chars[ci + k];
        return o && o.ch === ch && !erased[o.idx] && !o.sup && !o.sub && !!o.bold === !!c.bold;
      }));
      const pieces = pair ? [{ ch: pair.join('') }] : resolve(c.ch);
      const width = pen.width * (c.bold && boldStyle === 'thick' ? 1.6 : 1);
      const gone = !!erased[c.idx];
      const rec = {
        idx: c.idx, ch: c.ch, gch: null, variant: 0, w0, w1, erased: gone,
        x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity,
        size: sizeH, c: color,
        mark: isMarked(c),
        ul: isUnderlined(c),
      };
      out.glyphs.push(rec);

      if (!pieces) {
        // Zeichen fehlt → Platzhalter (nur in der Vorschau sichtbar)
        missingChars.add(c.ch);
        const w = 0.55 * sizeH;
        const h = 0.8 * sizeH;
        if (!gone) out.missing.push({ x: cursor, y: -h, w, h, ch: c.ch });
        Object.assign(rec, { x0: cursor, x1: cursor + w, y0: -h, y1: 0 });
        cursor += w + 0.12 * sizeH;
        out.width = Math.max(out.width, cursor);
        prev = null;
        continue;
      }

      pieces.forEach((piece, pi) => {
        const R = rangeFn(rng(hash(seed, c.idx, pi, reroll[c.idx] ?? 0)));
        const variants = getVariants(font, piece.ch);

        // Variante wählen – möglichst nicht zweimal dieselbe hintereinander
        let vi = Math.floor(R(0, variants.length));
        if (variants.length > 1 && lastVariant.get(piece.ch) === vi) {
          vi = (vi + 1 + Math.floor(R(0, variants.length - 1))) % variants.length;
        }
        lastVariant.set(piece.ch, vi);
        const raw = variants[vi];
        // normVariant: klein gezeichnete Schrift auf Normalgröße (steckt in fixVariant schon drin)
        const fixed = autoFix ? fixVariant(font, piece.ch, raw) : normVariant(font, raw);
        const g = glyphMetrics(fixed);
        // Form verändern – mit eigenem Zufall, damit die Varianten-Wahl oben davon unberührt bleibt
        const def = deformGlyph(g.strokes, rangeFn(rng(hash(seed, c.idx, pi, reroll[c.idx] ?? 0, 0x5e))), vari);
        // Drift: Nachbar-Buchstaben hängen zusammen, weil das Rauschen der Zeichen-Nummer folgt
        const drift = (k, len) => smoothNoise(driftSeeds[k], c.idx / len);
        if (pi === 0) {
          rec.gch = piece.ch;
          rec.variant = font.glyphs[piece.ch]?.indexOf(raw) ?? vi;
        }

        const sup = c.sup || piece.sup;
        const sub = (c.sub || piece.sub) && !sup;
        const sizeL = sizeH * (piece.scale ?? 1) * (sup || sub ? 0.62 : 1);

        // Unruhe: Größe, Drehung, Neigung und Höhe – jeweils langsame Drift + eigenes Wackeln
        const s = sizeL * (1 + jit * (0.1 * drift(2, 18) + R(-0.05, 0.05)));
        const rot = (jit * R(-3, 3) * Math.PI) / 180;
        const lean = jit * 0.11 * drift(1, 22); // Schräglage (etwa ±6°)
        // Eigenheit der Zeichnung: Was Auto-Fix zurechtgerückt hat, kommt bei Unruhe teilweise zurück (max. 0,06)
        const keep = clamp(-(fixed.dy ?? 0), -0.06, 0.06) * sizeL;
        const wob = jit * ((0.13 * drift(0, 14) + R(-0.04, 0.04)) * sizeH + keep);
        const dy =
          softLimit(wob, 0.45 * B) + // weiche Grenze: nie mehr als 0,45 · B, aber ohne "platt gedrückte" Stellen
          (piece.dy ?? 0) * sizeH +
          (sup ? -0.42 * sizeH : sub ? 0.2 * sizeH : 0);

        const cos = Math.cos(rot), sin = Math.sin(rot);
        const pivot = (g.minX + g.maxX) / 2;
        const tf = (x, y) => {
          const px = x - pivot - lean * y; // y ist über der Grundlinie negativ → oben kippt der Buchstabe
          return [(px * cos - y * sin) * s, (px * sin + y * cos) * s + dy];
        };
        const rotDir = (d) => [d[0] * cos - d[1] * sin, d[0] * sin + d[1] * cos];

        // Gleiche Rechnung wie tf(), aber direkt in der Schleife – das spart bei langen Texten spürbar Zeit
        const strokes = def.strokes.map((st) => {
          const o = new Array(st.length);
          for (let i = 0; i < st.length; i += 2) {
            const y = st[i + 1];
            const px = st[i] - pivot - lean * y;
            o[i] = (px * cos - y * sin) * s;
            o[i + 1] = (px * sin + y * cos) * s + dy;
          }
          return o;
        });

        let tMin = Infinity, tMax = -Infinity;
        for (const st of strokes) {
          for (let i = 0; i < st.length; i += 2) {
            if (st[i] < tMin) tMin = st[i];
            if (st[i] > tMax) tMax = st[i];
          }
        }

        const letter = isLetter(piece.ch) && !sup && !sub;
        // Anfangs- und Endpunkt machen die Verformung mit, sonst träfe der Verbindungsstrich daneben
        const entry = g.entry && tf(...def.map(g.entryStroke, ...g.entry));
        const exit = g.exit && tf(...def.map(g.exitStroke, ...g.exit));
        const canEnter = style.connect && letter && g.entryOk;
        const canExit = style.connect && letter && g.exitOk;

        // Normale Position: mit Abstand hinter den letzten Buchstaben
        let offset = cursor - tMin;
        let connected = false;

        // Schreibschrift: Anfang dieses Buchstabens ans Ende des letzten setzen
        if (prev?.canExit && canEnter) {
          const target = prev.exit[0] + (style.gap + pen.letterSpacing) * sizeL - entry[0];
          const minOffset = prev.maxX - style.overlap * sizeL - tMin;
          const candidate = Math.max(target, minOffset);
          const dist = Math.hypot(entry[0] + candidate - prev.exit[0], entry[1] - prev.exit[1]);
          if (dist <= style.reach * sizeL) {
            offset = candidate;
            connected = true;
          }
        }

        // Verbindungsstrich nur zwischen zwei sichtbaren Buchstaben
        if (connected && !gone && !prev.gone) {
          const b = bridge(prev.exit, prev.exitDir, [entry[0] + offset, entry[1]], rotDir(g.entryDir));
          if (b) out.strokes.push({ pts: b, w: prev.width, g: rec, c: color });
        }

        const target = gone ? out.ghosts : out.strokes;
        for (const st of strokes) {
          for (let i = 0; i < st.length; i += 2) {
            st[i] += offset;
            if (st[i] < rec.x0) rec.x0 = st[i];
            if (st[i] > rec.x1) rec.x1 = st[i];
            if (st[i + 1] < rec.y0) rec.y0 = st[i + 1];
            if (st[i + 1] > rec.y1) rec.y1 = st[i + 1];
          }
          target.push({ pts: st, w: width, g: rec, c: color });
        }

        const maxX = tMax + offset;
        cursor = maxX + (style.spacing + pen.letterSpacing + jit * R(-0.05, 0.05)) * sizeL;
        out.width = Math.max(out.width, maxX);
        prev = {
          canExit,
          exit: exit && [exit[0] + offset, exit[1]],
          exitDir: g.exitDir && rotDir(g.exitDir),
          maxX,
          width,
          gone,
        };
      });

      if (pair) {
        // Jedes Zeichen des Paars bekommt seinen eigenen Kasten (für Radierer, Antippen, Textmarker):
        // Der Kasten der Paar-Form wird gleichmäßig aufgeteilt. Die Striche hängen am ersten Zeichen.
        const x0 = rec.x0, part = (rec.x1 - rec.x0) / pair.length;
        pair.forEach((_, k) => {
          const o = chars[ci + k];
          const r = k === 0 ? rec : { ...rec, idx: o.idx, ch: o.ch, mark: isMarked(o), ul: isUnderlined(o) };
          r.x0 = x0 + part * k;
          r.x1 = x0 + part * (k + 1);
          if (k) out.glyphs.push(r);
        });
        ci += pair.length - 1;
      }
    }
    // Neigung: Erst jetzt wird das ganze Wort um die Grundlinie gekippt. So bleiben die Abstände am Fuß
    // der Buchstaben gleich (wie bei echter schräger Schrift), und Verbindungsstriche kippen einfach mit.
    if (slantK) {
      for (const list of [out.strokes, out.ghosts]) {
        for (const st of list) for (let i = 0; i < st.pts.length; i += 2) st.pts[i] -= slantK * st.pts[i + 1];
      }
      // "reach" = wie weit das gekippte Wort nach rechts ragt. Nur für "passt es noch in die Zeile?" –
      // der Abstand zum nächsten Wort richtet sich weiter nach dem Fuß der Buchstaben (out.width).
      out.reach = out.width;
      for (const st of out.strokes) for (let i = 0; i < st.pts.length; i += 2) out.reach = Math.max(out.reach, st.pts[i]);
      for (const g of out.glyphs) {
        if (!isFinite(g.x0)) continue;
        const a = -slantK * g.y0, b = -slantK * g.y1;
        g.x0 += Math.min(a, b);
        g.x1 += Math.max(a, b);
      }
    }
    return out;
  }

  /** Aufzählungspunkt • (gezeichnet, falls vorhanden – sonst ein Tinten-Punkt) */
  function bulletWord(bullet, sizeH, color = null) {
    const chars = [...bullet].map((ch) => ({ ch, idx: counter.value++ }));
    const w0 = chars[0].idx, w1 = chars.at(-1).idx;
    if (chars.every((c) => erased[c.idx] === 'close')) return null;
    if (bullet !== '•' || getVariants(font, '•').length) return layoutWord(chars, sizeH, w0, w1, color);
    const r = 0.03 * sizeH;
    const y = -0.27 * sizeH;
    const w = Math.max(pen.width * 2.2, sizeH * 0.13);
    const gone = !!erased[w0];
    const rec = { idx: w0, ch: '•', gch: null, variant: 0, w0, w1, erased: gone, x0: -w / 2, x1: r + w / 2, y0: y - w / 2, y1: y + w / 2 };
    const dot = { pts: [0, y, r, y + r * 0.3], w, g: rec, c: color };
    return { strokes: gone ? [] : [dot], ghosts: gone ? [dot] : [], missing: [], glyphs: [rec], width: r };
  }

  // ── Eine fertige Zeile auf die Seite legen ───────────────
  function commitLine(items, extra = {}) {
    const baseY = margin.top + (lineNo + 1) * lh;
    const R = rangeFn(rng(hash(seed, 0x51, lineCounter++)));
    // Ganze Zeile minimal schief + leicht verschoben (wie echt)
    const slope = (jit * R(-1, 1) * 0.35 * B) / Math.max(right - left, 1); // am Zeilenende höchstens 0,35 · B daneben
    const lift = clamp(jit * R(-0.05, 0.05) * pen.size, -0.1 * B, 0.1 * B);
    // Zeilenanfang: kleines Wackeln + langsames Wandern nach rechts (nie über den linken Rand hinaus)
    const nudge = jit * pen.size * (R(0, 0.1) + page.drift * (((lineNo - first) % total) / total));
    const map = (x, y) => [x + nudge, baseY + y + lift + slope * (x - left)];

    const lineRecs = [];
    for (const { word, x, dy = 0 } of items) {
      // Boxen der Zeichen auf die Seite übertragen (dy = jedes Wort sitzt minimal höher/tiefer)
      const recs = new Map();
      for (const gl of word.glyphs) {
        const [ax, ay] = map(gl.x0 + x, gl.y0 + dy);
        const [bx, by] = map(gl.x1 + x, gl.y1 + dy);
        const pg = { ...gl, x0: ax, x1: bx, y0: Math.min(ay, by), y1: Math.max(ay, by), strokes: [] };
        recs.set(gl, pg);
        page.glyphs.push(pg);
        lineRecs.push(pg);
      }
      const place = (list, into) => {
        for (const st of list) {
          const pts = new Array(st.pts.length);
          for (let i = 0; i < pts.length; i += 2) {
            const [X, Y] = map(st.pts[i] + x, st.pts[i + 1] + dy);
            pts[i] = X;
            pts[i + 1] = Y;
          }
          const ps = st.c ? { pts, w: st.w, c: st.c } : { pts, w: st.w };
          into.push(ps);
          recs.get(st.g)?.strokes.push(ps);
        }
      };
      place(word.strokes, page.strokes);
      place(word.ghosts, page.ghosts);
      for (const m of word.missing) {
        const [X, Y] = map(m.x + x, m.y + dy);
        page.missing.push({ x: X, y: Y, w: m.w, h: m.h, ch: m.ch });
      }
    }

    // Textmarker & Unterstreichungen: zusammenhängende markierte Zeichen finden
    const spans = (flag) => {
      const list = lineRecs.filter((g) => g[flag] && !g.erased && isFinite(g.x0)).sort((a, b) => a.idx - b.idx);
      const out = [];
      for (const g of list) {
        const last = out.at(-1);
        // gleiche Markierung, nur durch ein Leerzeichen getrennt → ein Stück
        if (last && g.idx - last.idx <= 2 && g.x0 >= last.x0) {
          Object.assign(last, { idx: g.idx, x1: Math.max(last.x1, g.x1), size: Math.max(last.size, g.size) });
        } else {
          out.push({ idx: g.idx, x0: g.x0, x1: g.x1, size: g.size, c: g.c });
        }
      }
      return out;
    };
    for (const sp of spans('mark')) {
      const pad = 0.12 * sp.size;
      const pts = handLine(sp.x0 - pad, sp.x1 + pad, -0.3 * sp.size, R, sp.size * 0.4);
      for (let i = 0; i < pts.length; i += 2) [pts[i], pts[i + 1]] = map(pts[i], pts[i + 1]);
      page.markers.push({ pts, w: 0.78 * sp.size, c: pen.markerColor || '#ffd60a' });
    }
    for (const sp of spans('ul')) {
      const pts = handLine(sp.x0 - 0.05 * sp.size, sp.x1 + 0.08 * sp.size, 0.24 * sp.size, R, sp.size);
      for (let i = 0; i < pts.length; i += 2) [pts[i], pts[i + 1]] = map(pts[i], pts[i + 1]);
      page.strokes.push(sp.c ? { pts, w: pen.width, c: sp.c } : { pts, w: pen.width });
    }

    // Unterstreichung (Überschriften) oder Trennlinie (---)
    if (extra.line) {
      const { x0, x1, y } = extra.line;
      const pts = handLine(x0, x1, y, R, pen.size);
      for (let i = 0; i < pts.length; i += 2) {
        [pts[i], pts[i + 1]] = map(pts[i], pts[i + 1]);
      }
      page.strokes.push(extra.lineColor ? { pts, w: pen.width, c: extra.lineColor } : { pts, w: pen.width });
    }
    advance();
  }

  /** Merkkasten zeichnen: um die Zeilen from … (letzte geschriebene Zeile) der Seite */
  function closeBox() {
    const { page: pg, from } = box;
    box = null;
    const to = (pg === page ? lineNo : pg.lines) - 1;
    if (to < from) return;
    const R = rangeFn(rng(hash(seed, 0xb0, pages.indexOf(pg), from)));
    const x0 = left + pen.size * 0.45;
    const x1 = right - pen.size * 0.1;
    const y0 = margin.top + from * lh + lh * 0.15;
    const y1 = margin.top + (to + 1) * lh + lh * 0.38;
    for (const pts of handBox(x0, y0, x1, y1, R, pen.size)) {
      pg.strokes.push(headingColor ? { pts, w: pen.width, c: headingColor } : { pts, w: pen.width });
    }
  }

  /** Ein paar Wörter frei auf eine Seite setzen (Kopfzeile, Seitenzahl) */
  function stampText(pg, text, x, baseY, sizeH, idxBase, alignRight = false) {
    const words = splitWords([{ text }], { value: idxBase });
    const laid = words.map((w) => layoutWord(w.chars, sizeH, w.w0, w.w1));
    const gap = pen.wordSpacing * sizeH;
    const total = laid.reduce((sum, w) => sum + w.width, 0) + gap * Math.max(0, laid.length - 1);
    let cx = alignRight ? x - total : x;
    for (const word of laid) {
      const recs = new Map();
      for (const gl of word.glyphs) {
        const pg2 = { ...gl, x0: gl.x0 + cx, x1: gl.x1 + cx, y0: gl.y0 + baseY, y1: gl.y1 + baseY, strokes: [] };
        recs.set(gl, pg2);
        pg.glyphs.push(pg2);
      }
      const place = (list, into) => {
        for (const st of list) {
          const pts = st.pts.map((v, i) => (i % 2 ? v + baseY : v + cx));
          const ps = { pts, w: st.w };
          into.push(ps);
          recs.get(st.g)?.strokes.push(ps);
        }
      };
      place(word.strokes, pg.strokes);
      place(word.ghosts, pg.ghosts);
      cx += word.width + gap;
    }
  }

  // ── Alle Blöcke durchgehen ───────────────────────────────
  let prevType = null;
  for (const block of blocks) {
    // Merkkasten endet, sobald etwas anderes als ein Zitat kommt
    if (box && block.type !== 'quote') closeBox();

    if (block.type === 'blank') {
      if (lineNo > first) advance();
      prevType = 'blank';
      continue;
    }
    if (block.type === 'hr') {
      if (pen.hrPageBreak && !continuous) {
        // --- = neue Seite (z.B. eine Karteikarte pro Thema)
        if (lineNo > first || page.strokes.length) newPage();
      } else {
        commitLine([], { line: { x0: left, x1: right, y: -0.3 * pen.size } });
      }
      prevType = 'hr';
      continue;
    }
    if (block.type === 'quote' && !box) box = { page, from: lineNo };

    const scale = HEADING_SCALE[block.type] ?? 1;
    const isHeading = scale !== 1;
    const sizeH = pen.size * scale;
    const color = isHeading ? headingColor : null;

    // Überschrift: Leerzeile davor (außer ganz oben)
    if (isHeading && lineNo > first && prevType && prevType !== 'blank') advance();

    const indentX = left + (block.indent ?? 0) * pen.size * 1.6;
    let textX = indentX;
    const items = [];
    if (block.bullet) {
      key += block.bullet;
      const bw = bulletWord(block.bullet, sizeH, color);
      if (bw) items.push({ word: bw, x: indentX, bullet: true });
      textX = indentX + Math.max((bw?.width ?? 0) + pen.size * 0.5, pen.size);
    } else if (block.hang) {
      textX = indentX + pen.size;
    }

    for (const r of block.runs) key += r.text;
    const words = splitWords(block.runs, counter);
    let x = textX;
    let lineStart = textX;
    let hasText = false;

    // last = letzte Zeile des Absatzes (wird beim Blocksatz nicht auseinandergezogen)
    const flush = (last = false) => {
      // Ausrichtung: freien Platz rechts verteilen (bei schräger Schrift ragt das letzte Wort etwas über)
      const lastWord = items.at(-1)?.word;
      const free = right - x - Math.max(0, reach(lastWord) - (lastWord?.width ?? 0));
      const mode = isHeading ? (pen.centerHeadings ? 'center' : align === 'justify' ? 'left' : align) : align;
      let shift = 0;
      if (hasText && free > 0) {
        if (mode === 'center') shift = free / 2;
        else if (mode === 'right') shift = free;
        else if (mode === 'justify' && !last) {
          // Blocksatz: Platz gleichmäßig auf die Wortabstände verteilen.
          // Nur wenn die Zeile schon fast voll ist – sonst entstehen riesige Lücken.
          const text = items.filter((it) => !it.bullet);
          if (text.length > 1 && free < (right - lineStart) * 0.15) {
            text.forEach((it, i) => (it.x += (free * i) / (text.length - 1)));
            x = right;
          }
        }
        if (shift) for (const it of items) it.x += shift;
      }
      const extra = isHeading && hasText
        ? { line: { x0: lineStart - 0.05 * sizeH + shift, x1: x + 0.08 * sizeH + shift, y: 0.3 * sizeH }, lineColor: color }
        : {};
      commitLine(items.splice(0), extra);
      x = lineStart = textX;
      hasText = false;
    };

    for (const { chars: all, w0, w1 } of words) {
      // "Zusammengerückt" wegradierte Zeichen gibt es im Layout einfach nicht
      const chars = all.filter((c) => erased[c.idx] !== 'close');
      if (!chars.length) continue;
      const R = rangeFn(rng(hash(seed, 0x77, chars[0].idx)));
      // Wortlücken schwanken – eher weiter als enger, damit zwei Wörter nie wie eines aussehen
      const gap = pen.wordSpacing * (1 + jit * R(-0.1, 0.35)) * sizeH;
      const dy = clamp(jit * R(-0.03, 0.03) * sizeH, -0.1 * B, 0.1 * B); // jedes Wort sitzt minimal höher oder tiefer
      let word = layoutWord(chars, sizeH, w0, w1, color);

      // Passt nicht mehr in die Zeile → neue Zeile
      if (hasText && x + gap + reach(word) > right) flush();

      // Wort ist länger als eine ganze Zeile → in Stücke schneiden
      let rest = chars;
      while (!hasText && reach(word) > right - x && rest.length > 1) {
        let k = rest.length - 1;
        let part = layoutWord(rest.slice(0, k), sizeH, w0, w1, color);
        while (k > 1 && reach(part) > right - x) part = layoutWord(rest.slice(0, --k), sizeH, w0, w1, color);
        items.push({ word: part, x, dy });
        x += part.width;
        hasText = true;
        flush();
        rest = rest.slice(k);
        word = layoutWord(rest, sizeH, w0, w1, color);
      }

      if (hasText) x += gap;
      items.push({ word, x, dy });
      x += word.width;
      hasText = true;
    }
    flush(true);
    prevType = block.type;
  }

  if (box) closeBox();

  // Leere letzte Seite entfernen
  const last = pages.at(-1);
  if (pages.length > 1 && !last.strokes.length && !last.missing.length && !last.glyphs.length) pages.pop();

  // Kopfzeile (Thema links, Datum rechts) & Seitenzahlen – auf jeder Seite
  const hdrSize = pen.size * 0.85;
  pages.forEach((pg, i) => {
    const base = -100000 * (i + 1); // eigene Nummern (negativ), damit sie nicht mit dem Text kollidieren
    const hdrY = margin.top - Math.min(lh * 0.3, 3);
    if (pen.headerText?.trim()) stampText(pg, pen.headerText.trim(), pageLeft, hdrY, hdrSize, base);
    if (pen.headerDate) stampText(pg, germanDate(date), fullRight, hdrY, hdrSize, base + 500, true);
    if (pen.pageNumbers && !continuous) {
      stampText(pg, String(i + 1), fullRight, geo.height - margin.bottom * 0.4, hdrSize, base + 900, true);
    }
  });

  if (continuous) {
    geo.height = margin.top + (pages[0].lines + 1) * lh + margin.bottom;
  }

  // Bereich für den Rahmen in der Vorschau (null = ganze Seite)
  const vertical = !continuous && (first > 0 || maxLines < total);
  const area = vertical || left > pageLeft || areaRight < fullRight
    ? { x0: left, x1: areaRight, y0: margin.top + first * lh, y1: margin.top + (continuous ? total : maxLines) * lh }
    : null;
  // Passt der Text nicht in den Bereich? → Zeilen zählen, die auf Folgeseiten gerutscht sind
  const overflowLines = vertical ? pages.slice(1).reduce((sum, p) => sum + Math.max(0, p.lines - first), 0) : 0;

  return { pages, geo, missingChars: [...missingChars], key, area, overflowLines };
}

/**
 * Sucht die größte Schriftgröße (in 0,1-mm-Schritten, höchstens die aktuelle),
 * bei der der Text in den gewählten Bereich passt. Der Zeilenabstand bleibt gleich,
 * damit die Schrift auf den Linien sitzt. Gibt null zurück, wenn selbst minSize nicht reicht.
 * Trick "Halbieren": immer in der Mitte probieren → wenige Versuche statt alle Größen.
 */
export function fitSizeToArea(blocks, font, pen, opts = {}, minSize = 2.5) {
  const fits = (tenths) => layoutDocument(blocks, font, { ...pen, size: tenths / 10 }, opts).overflowLines === 0;
  let hi = Math.round(pen.size * 10);
  if (fits(hi)) return hi / 10; // passt schon
  let lo = Math.round(minSize * 10);
  if (lo >= hi || !fits(lo)) return null;
  // lo passt immer, hi passt nie → Abstand halbieren, bis sie nebeneinander liegen
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo / 10;
}
