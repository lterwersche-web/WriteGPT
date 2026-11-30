// ─────────────────────────────────────────────────────────────
// variation.js – Jeder Buchstabe ein bisschen anders
// ─────────────────────────────────────────────────────────────
// Eine echte Hand schreibt kein "e" zweimal gleich. Deshalb wird die
// gezeichnete Form bei jedem Vorkommen im Text leicht verändert:
//   1. Zerren      – eigene Neigung, etwas breiter/schmaler, höher/flacher
//   2. Verbiegen   – sanfte Wellen schieben Teile des Buchstabens unterschiedlich
//   3. Einzelteile – i-Punkt, t-Strich & Co. sitzen jedes Mal etwas woanders
//   4. Zittern     – bei viel Variation wackelt der Strich leicht
// Die gespeicherten Zeichnungen werden dabei nie verändert.

import { hash } from './random.js';

/**
 * Zufallswert −1…1 für eine ganze Stelle i. hash() allein zählt bei i, i+1, i+2 … fast gleichmäßig hoch –
 * deshalb werden die Bits hier noch einmal kräftig durchgemischt (Standard-Mischer "fmix32").
 */
function lattice(seed, i) {
  let h = hash(seed, i + 100000); // +100000: auch links von 0 saubere Zahlen
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 2147483648 - 1;
}

/** Weiches Rauschen: gleiche Stelle → gleicher Wert, Nachbarn ähnlich. Ergebnis zwischen −1 und 1. */
export function smoothNoise(seed, t) {
  const i = Math.floor(t);
  const f = t - i;
  const a = lattice(seed, i);
  const b = lattice(seed, i + 1);
  return a + (b - a) * f * f * (3 - 2 * f); // weich überblenden statt Knick
}

/**
 * Weiche Grenze: Kleine Werte bleiben fast unverändert, große nähern sich der Grenze nur an.
 * Besser als hartes Abschneiden – dort säßen bei viel Unruhe viele Buchstaben exakt gleich hoch.
 */
export function softLimit(value, cap) {
  return cap > 0 ? cap * Math.tanh(value / cap) : 0;
}

const STEP = 0.15; // längere gerade Stücke werden geteilt, damit sie sich biegen können (in Einheiten)
const FADE = 0.12; // so lang läuft das Zittern an den Strich-Enden aus

/** Teilt lange Stücke eines Strichs in kürzere – die Form bleibt exakt gleich */
function subdivide(pts) {
  if (pts.length < 2) return []; // leerer Strich (z.B. aus einer kaputten Backup-Datei) bleibt leer
  const out = [pts[0], pts[1]];
  for (let i = 2; i < pts.length; i += 2) {
    const ax = pts[i - 2], ay = pts[i - 1], bx = pts[i], by = pts[i + 1];
    const n = Math.min(24, Math.ceil(Math.hypot(bx - ax, by - ay) / STEP));
    for (let k = 1; k <= n; k++) out.push(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
  }
  return out;
}

/** Länge und Kasten eines Strichs; "tiny" = winziges Teil wie ein i-Punkt */
function measure(pts) {
  let len = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    if (i) len += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
  }
  return { len, x0, x1, y0, y1, tiny: len < 0.12 || Math.hypot(x1 - x0, y1 - y0) < 0.16 };
}

// Was sich pro gezeichneter Form nie ändert (Maße, Hauptstrich, fein geteilte Striche),
// wird nur einmal berechnet – das spart bei langen Texten viel Zeit.
const prepared = new WeakMap();
function prepare(strokes) {
  let p = prepared.get(strokes);
  if (p) return p;
  const info = strokes.map(measure);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, main = 0;
  info.forEach((s, i) => {
    x0 = Math.min(x0, s.x0); x1 = Math.max(x1, s.x1);
    y0 = Math.min(y0, s.y0); y1 = Math.max(y1, s.y1);
    if (s.len > info[main].len) main = i; // Hauptstrich = der längste
  });
  p = { info, main, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, fine: strokes.map(subdivide) };
  prepared.set(strokes, p);
  return p;
}

/**
 * Verformt die Striche EINES Buchstaben-Vorkommens.
 *   strokes = [[x, y, x, y, …], …] in Einheiten
 *   R       = Zufallsfunktion (min, max) – bestimmt, WIE verformt wird
 *   v       = Stärke 0…1 (0 = exakt wie gezeichnet)
 * Rückgabe: { strokes, map } – map(strichNr, x, y) schickt einen einzelnen Punkt durch
 * dieselbe Verformung (für Anfangs- und Endpunkt bei Schreibschrift; ohne das Zittern).
 */
export function deformGlyph(strokes, R, v) {
  if (!(v > 0) || !strokes.length) return { strokes, map: (_, x, y) => [x, y] };
  const { info, main, cx, cy, fine } = prepare(strokes);
  const TAU = 2 * Math.PI;

  // 1. Zerren
  const shear = v * R(-0.1, 0.1); // etwa ±6° Neigung
  const sx = 1 + v * R(-0.1, 0.1);
  const sy = 1 + v * R(-0.08, 0.08);
  // 2. Verbiegen: je Richtung zwei Wellen, etwa so lang wie ein Buchstabe hoch ist
  const A = v * 0.045;
  const f1 = TAU / R(0.9, 1.8), p1 = R(0, TAU), f2 = TAU / R(0.9, 1.8), p2 = R(0, TAU);
  const f3 = TAU / R(0.9, 1.8), p3 = R(0, TAU), f4 = TAU / R(0.9, 1.8), p4 = R(0, TAU);
  // … in der Mitte des Buchstabens heben sich die Wellen auf: er bleibt, wo er ist
  const bx0 = A * (Math.sin(f1 * cy + p1) + 0.5 * Math.sin(f2 * cx + p2));
  const by0 = A * (Math.sin(f3 * cx + p3) + 0.5 * Math.sin(f4 * cy + p4));
  // 3. Einzelteile: alles außer dem Hauptstrich rutscht ein Stück (winzige Teile etwas mehr)
  const offX = [], offY = [];
  info.forEach((s, i) => {
    const k = i === main ? 0 : s.tiny ? 0.055 : 0.04;
    offX.push(v * R(-k, k) - bx0);
    offY.push(v * R(-k, k) - by0);
  });
  // 4. Zittern – erst ab der Mitte des Reglers
  const shake = Math.max(0, v - 0.5) * 2 * 0.012;
  const shakeSeed = Math.floor(R(0, 1e9));

  const moveX = (si, x, y) =>
    cx + (x - cx) * sx - shear * (y - cy) + A * (Math.sin(f1 * y + p1) + 0.5 * Math.sin(f2 * x + p2)) + offX[si];
  const moveY = (si, x, y) =>
    cy + (y - cy) * sy + A * (Math.sin(f3 * x + p3) + 0.5 * Math.sin(f4 * y + p4)) + offY[si];

  const out = fine.map((pts, si) => {
    const o = new Array(pts.length);
    for (let i = 0; i < pts.length; i += 2) {
      o[i] = moveX(si, pts[i], pts[i + 1]);
      o[i + 1] = moveY(si, pts[i], pts[i + 1]);
    }
    if (!(shake > 0) || o.length < 6) return o;
    // Quer zur Strichrichtung wackeln. Anfang und Ende bleiben exakt (wichtig für Verbindungsstriche).
    const res = o.slice();
    const total = info[si].len || 1;
    let s = 0;
    for (let i = 2; i < o.length - 2; i += 2) {
      s += Math.hypot(o[i] - o[i - 2], o[i + 1] - o[i - 1]);
      const dx = o[i + 2] - o[i - 2], dy = o[i + 3] - o[i - 1];
      const d = Math.hypot(dx, dy) || 1;
      const fade = Math.max(0, Math.min(1, s / FADE, (total - s) / FADE));
      const n = shake * fade * (smoothNoise(shakeSeed + si, s / 0.22) + 0.5 * smoothNoise(shakeSeed + si + 7, s / 0.09));
      res[i] = o[i] - (dy / d) * n;
      res[i + 1] = o[i + 1] + (dx / d) * n;
    }
    return res;
  });
  return { strokes: out, map: (si, x, y) => [moveX(si, x, y), moveY(si, x, y)] };
}
