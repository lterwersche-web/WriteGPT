import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deformGlyph, smoothNoise, softLimit } from '../js/variation.js';
import { rng, rangeFn } from '../js/random.js';

const R = (seed) => rangeFn(rng(seed));
const LETTER = [[0.4, 0, 0.4, -1, 0.85, -1, 0.85, 0], [0.4, -0.5, 0.67, -0.5]]; // Hauptstrich + Querstrich
const DOT = [[0.5, -0.02, 0.5, -0.02]]; // ein "Punkt": zweimal dieselbe Stelle

/** Abstände der Strich-Anfänge und -Enden zum Original */
function endShifts(out, src = LETTER) {
  const d = [];
  src.forEach((s, i) => {
    const o = out[i];
    d.push(Math.hypot(o[0] - s[0], o[1] - s[1]), Math.hypot(o.at(-2) - s.at(-2), o.at(-1) - s.at(-1)));
  });
  return d;
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

test('Variation 0 → exakt dieselben Striche', () => {
  assert.equal(deformGlyph(LETTER, R(1), 0).strokes, LETTER);
  assert.deepEqual(deformGlyph(LETTER, R(1), 0).map(1, 0.3, -0.2), [0.3, -0.2]);
  assert.equal(deformGlyph(LETTER, R(1), NaN).strokes, LETTER);
});

test('gleicher Zufall → gleiches Ergebnis, anderer Zufall → andere Form', () => {
  assert.deepEqual(deformGlyph(LETTER, R(7), 0.6).strokes, deformGlyph(LETTER, R(7), 0.6).strokes);
  assert.notDeepEqual(deformGlyph(LETTER, R(7), 0.6).strokes, deformGlyph(LETTER, R(8), 0.6).strokes);
});

test('mehr Variation → größere Abweichung, aber begrenzt', () => {
  let low = 0, high = 0, max = 0;
  for (let seed = 1; seed <= 40; seed++) {
    low += mean(endShifts(deformGlyph(LETTER, R(seed), 0.3).strokes));
    const d = endShifts(deformGlyph(LETTER, R(seed), 1).strokes);
    high += mean(d);
    max = Math.max(max, ...d);
  }
  assert.ok(low > 0, 'bei 30 % bewegt sich etwas');
  assert.ok(high > low * 2, `100 % (${high}) soll deutlich mehr sein als 30 % (${low})`);
  assert.ok(max < 0.3, `größte Abweichung ${max} bleibt unter 0,3 Einheiten`);
});

test('Strichzahl bleibt, Enden passen zu map() – auch mit Zittern', () => {
  for (const v of [0.4, 1]) {
    const { strokes, map } = deformGlyph(LETTER, R(3), v);
    assert.equal(strokes.length, LETTER.length);
    LETTER.forEach((src, si) => {
      const o = strokes[si];
      assert.deepEqual([o[0], o[1]], map(si, src[0], src[1]));
      assert.deepEqual([o.at(-2), o.at(-1)], map(si, src.at(-2), src.at(-1)));
    });
  }
});

test('gerade Stücke können sich biegen (bekommen Zwischenpunkte)', () => {
  const { strokes } = deformGlyph(LETTER, R(5), 0.5);
  assert.ok(strokes[0].length > LETTER[0].length);
});

test('Punkt-Strich: keine NaN, gleiche Strichzahl', () => {
  const { strokes } = deformGlyph(DOT, R(9), 1);
  assert.equal(strokes.length, 1);
  assert.equal(strokes[0].length % 2, 0);
  assert.ok(strokes[0].length >= 2 && strokes[0].every(Number.isFinite));
});

test('Leerer Strich (kaputte Datei): bleibt leer, die anderen Striche bekommen keine NaN', () => {
  const { strokes } = deformGlyph([[], LETTER[0]], R(4), 1);
  assert.deepEqual(strokes[0], []);
  assert.ok(strokes[1].length > 0 && strokes[1].every(Number.isFinite));
});

test('softLimit: bleibt unter der Grenze, ohne flache Stelle, kleine Werte fast unverändert', () => {
  const cap = 0.5;
  for (const v of [-9, -0.6, -0.5, 0.5, 0.6, 9]) assert.ok(Math.abs(softLimit(v, cap)) < cap, `Wert ${v}`);
  assert.ok(softLimit(1.0, cap) > softLimit(0.75, cap), 'auch über der Grenze noch unterscheidbar (kein hartes Kappen)');
  assert.ok(softLimit(0.75, cap) > softLimit(0.5, cap));
  assert.ok(Math.abs(softLimit(0.05, cap) - 0.05) < 0.001);
  assert.equal(softLimit(0, cap), 0);
  assert.equal(softLimit(-0.3, cap), -softLimit(0.3, cap));
});

test('smoothNoise: zwischen −1 und 1, Nachbarn ähnlich, wiederholbar', () => {
  let lo = Infinity, hi = -Infinity;
  for (let t = -5; t < 60; t += 0.01) {
    const n = smoothNoise(42, t);
    lo = Math.min(lo, n); hi = Math.max(hi, n);
    assert.ok(Math.abs(smoothNoise(42, t + 0.01) - n) < 0.1);
  }
  assert.ok(lo >= -1 && hi <= 1 && lo < -0.5 && hi > 0.5);
  assert.equal(smoothNoise(42, 3.7), smoothNoise(42, 3.7));
  assert.notEqual(smoothNoise(42, 3.7), smoothNoise(43, 3.7));
});

test('smoothNoise: Stützwerte sind breit gestreut und hängen nicht zusammen (kein langsames Hochzählen)', () => {
  const v = Array.from({ length: 600 }, (_, i) => smoothNoise(7, i));
  const m = v.reduce((a, b) => a + b) / v.length;
  const varc = v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length;
  let cov = 0;
  for (let i = 1; i < v.length; i++) cov += (v[i] - m) * (v[i - 1] - m);
  assert.ok(Math.sqrt(varc) > 0.5, `Streuung ${Math.sqrt(varc)}`);
  assert.ok(Math.abs(cov / (v.length - 1) / varc) < 0.15, `Nachbarn hängen zusammen: ${cov / (v.length - 1) / varc}`);
});
