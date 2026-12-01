// Tests für die Schriftprobe: Die App erzeugt Schrift mit BEKANNTEN Werten und muss sie wieder herausmessen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dominantSlant, measureSample, fontSlant } from '../js/sample.js';
import { layoutDocument, pageGeometry } from '../js/layout.js';
import { parseChatText } from '../js/markdown.js';
import { fakeFont, PEN } from './helpers.js';

const TEXT = ['nun kann man einen namen nennen und mehr', 'immer neue namen kann man nun nennen', 'man kann nun mehr namen nennen und'];

/** Eine "geschriebene" Zeile: Text setzen lassen und die Striche zurück in Einheiten rechnen (Grundlinie y = 0) */
function writeLine(text, pen = {}, seed = 1) {
  const p = { ...PEN, variation: 0.5, jitter: 0.3, seed, ...pen };
  const l = layoutDocument(parseChatText(text), fakeFont({ variants: 1 }), p);
  assert.equal(l.pages[0].lines, 1, 'Testtext muss in eine Zeile passen');
  const baseY = pageGeometry(p).margin.top + p.lineHeight;
  return l.pages[0].strokes.map((s) => s.pts.map((v, i) => (i % 2 ? (v - baseY) / p.size : v / p.size)));
}
const sample = (pen) => TEXT.map((t, i) => writeLine(t, pen, i + 1));

test('Neigung wird wiedergefunden (auf 3° genau)', () => {
  for (const slant of [12, -8, 0, 22]) {
    const m = measureSample(sample({ slant }));
    assert.ok(Math.abs(m.slant - slant) <= 3, `eingestellt ${slant}°, gemessen ${m.slant}°`);
    assert.ok(Number.isInteger(m.slant));
  }
});

test('Die Neigung der gezeichneten Buchstaben wird abgezogen', () => {
  const lines = sample({ slant: 15 });
  const less = measureSample(lines, { fontSlant: 10 }).slant;
  assert.ok(Math.abs(less - (measureSample(lines).slant - 10)) <= 1, `mit abgezogener Schrift-Neigung: ${less}°`);
  assert.ok(Math.abs(dominantSlant(lines.flat()) - 15) <= 3);
});

test('Wortabstand wird wiedergefunden (auf 20 % genau)', () => {
  for (const wordSpacing of [0.4, 0.8]) {
    const m = measureSample(sample({ wordSpacing }));
    assert.ok(Math.abs(m.wordSpacing / wordSpacing - 1) <= 0.2, `eingestellt ${wordSpacing}, gemessen ${m.wordSpacing}`);
  }
});

test('Buchstabenabstand wird wiedergefunden (auf 0,06 genau)', () => {
  for (const letterSpacing of [0, 0.2]) {
    const m = measureSample(sample({ letterSpacing }));
    assert.equal(m.joined, false);
    assert.ok(Math.abs(m.letterSpacing - letterSpacing) <= 0.06, `eingestellt ${letterSpacing}, gemessen ${m.letterSpacing}`);
  }
});

test('Unruhe wird wiedergefunden (auf 25 Punkte genau) – die Variation wird dabei herausgerechnet', () => {
  for (const jitter of [0, 0.5, 1]) {
    for (const seedShift of [0, 40]) {
      const lines = TEXT.map((t, i) => writeLine(t, { jitter, variation: 0.5 }, seedShift + i + 1));
      const m = measureSample(lines, { variation: 0.5 });
      assert.ok(Math.abs(m.jitter - jitter) <= 0.25, `eingestellt ${jitter}, gemessen ${m.jitter}`);
    }
  }
  const calm = measureSample(sample({ jitter: 0, variation: 0 }), { variation: 0 }).jitter;
  assert.ok(calm < 0.1, `ganz ruhige Schrift: ${calm}`);
});

test('Verbunden geschriebene Probe: kein Buchstabenabstand messbar, Hinweis "verbunden"', () => {
  // jedes Wort ist EIN durchgehender Zickzack-Strich
  const word = (x, n) => {
    const pts = [];
    for (let i = 0; i <= n * 2; i++) pts.push(x + i * 0.25, i % 2 ? -0.5 : 0);
    return pts;
  };
  const line = () => { let x = 0.3; return [3, 4, 2, 5].map((n) => { const w = word(x, n); x = w.at(-2) + 0.6; return w; }); };
  const m = measureSample([line(), line(), line()]);
  assert.equal(m.joined, true);
  assert.equal(m.letterSpacing, null);
  assert.ok(Math.abs(m.wordSpacing - 0.6) < 0.05);
});

test('Zu wenig geschrieben (leer, ein Wort, nur Punkte) → kein Ergebnis', () => {
  assert.equal(measureSample([[], [], []]), null);
  assert.equal(measureSample([writeLine('nun'), [], []]), null);
  assert.equal(measureSample([[[1, 0, 1, 0], [2, 0, 2.01, 0], [3, 0, 3, 0.01]], [], []]), null);
  assert.equal(dominantSlant([[1, 0, 2, 0]]), null, 'nur waagerechte Striche: keine Neigung');
});

test('Schräg GEZEICHNETE Buchstaben: Neigung und Wortabstand stimmen trotzdem', () => {
  // Schrift, deren Buchstaben schon in der Zeichnung 11° nach rechts kippen
  const font = fakeFont({ variants: 1 });
  const lean = Math.tan((11 * Math.PI) / 180);
  for (const list of Object.values(font.glyphs)) {
    for (const v of list) v.strokes = v.strokes.map((s) => s.map((val, i) => (i % 2 ? val : val - lean * s[i + 1])));
  }
  const drawn = fontSlant(font);
  assert.ok(Math.abs(drawn - 11) < 1.5, `Schrift-Neigung ${drawn}`);
  assert.equal(fontSlant({ glyphs: {} }), 0, 'leere Schrift: gerade');
  assert.equal(fontSlant(fakeFont()), 0, 'gerade gezeichnet: 0');
  const pen = { ...PEN, variation: 0.5, jitter: 0.3, slant: 10, wordSpacing: 0.7 };
  const lines = TEXT.map((t, i) => {
    const p = { ...pen, seed: i + 1 };
    const l = layoutDocument(parseChatText(t), font, p);
    const baseY = pageGeometry(p).margin.top + p.lineHeight;
    return l.pages[0].strokes.map((s) => s.pts.map((v, k) => (k % 2 ? (v - baseY) / p.size : v / p.size)));
  });
  const m = measureSample(lines, { fontSlant: drawn });
  assert.ok(Math.abs(m.slant - 10) <= 3, `Neigung: eingestellt 10°, gemessen ${m.slant}°`);
  assert.ok(Math.abs(m.wordSpacing / 0.7 - 1) <= 0.15, `Wortabstand: eingestellt 0,7, gemessen ${m.wordSpacing}`);
  assert.ok(Math.abs(m.letterSpacing) <= 0.06, `Buchstabenabstand: eingestellt 0, gemessen ${m.letterSpacing}`);
});
