// Tests für die "echte" Handschrift: Variation (Form) und Unruhe (Sitz auf der Zeile)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutDocument, pageGeometry } from '../js/layout.js';
import { parseChatText } from '../js/markdown.js';
import { glyphMetrics, fixVariant } from '../js/glyphs.js';
import { fakeFont, fakeGlyph, PEN } from './helpers.js';

const lay = (text, pen = {}, font = fakeFont(), opts = {}) =>
  layoutDocument(parseChatText(text), font, { ...PEN, ...pen }, opts);
const glyphs = (l) => l.pages.flatMap((p) => p.glyphs);
const allPts = (l) => l.pages.flatMap((p) => p.strokes.flatMap((s) => s.pts));
const WILD = { jitter: 1, variation: 1 };
const LONG = 'nun kann man einen neuen namen nennen und immer noch mehr sehen '.repeat(12);

/** Form eines Zeichens, unabhängig von Ort und Größe (auf den eigenen Kasten bezogen) */
const shape = (g) =>
  g.strokes.map((s) => s.pts.map((v, i) => +((i % 2 ? (v - g.y0) / (g.y1 - g.y0) : (v - g.x0) / (g.x1 - g.x0))).toFixed(3)));

/** Wie weit sitzt die Unterkante jedes Zeichens neben seiner Schreiblinie? (mm) */
function baselineOffsets(l, pen) {
  const geo = pageGeometry(pen);
  return glyphs(l).map((g) => {
    const k = Math.round((g.y1 - geo.margin.top) / pen.lineHeight);
    return g.y1 - (geo.margin.top + k * pen.lineHeight);
  });
}
const spread = (a) => {
  const m = a.reduce((x, y) => x + y, 0) / a.length;
  return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length);
};

test('Variation: gleicher Buchstabe bekommt jedes Mal eine andere Form – und das wiederholbar', () => {
  const font = fakeFont({ variants: 1 });
  const plain = glyphs(lay('aaaa', { jitter: 0, variation: 0 }, font));
  assert.deepEqual(shape(plain[0]), shape(plain[2]), 'ohne Variation: gleiche Form');
  const varied = glyphs(lay('aaaa', { jitter: 0, variation: 0.6 }, font));
  assert.notDeepEqual(shape(varied[0]), shape(varied[2]), 'mit Variation: andere Form');
  assert.deepEqual(allPts(lay('aaaa', { jitter: 0, variation: 0.6 }, font)), allPts(lay('aaaa', { jitter: 0, variation: 0.6 }, font)));
});

test('Variation 0 + Unruhe 0: Striche exakt wie gezeichnet', () => {
  const pen = { ...PEN, jitter: 0, variation: 0 };
  const [g] = glyphs(lay('a', pen, fakeFont({ variants: 1 })));
  const src = fakeGlyph('a').strokes;
  assert.deepEqual(g.strokes.map((s) => s.pts.length), src.map((s) => s.length), 'keine zusätzlichen Punkte');
  assert.ok(Math.abs(g.x1 - g.x0 - 0.45 * pen.size) < 1e-9);
  assert.ok(Math.abs(g.y1 - g.y0 - 0.5 * pen.size) < 1e-9);
});

test('Unruhe 100 %: Grundlinie höchstens 0,2 × Zeilenabstand daneben (auch bei engen Zeilen)', () => {
  const pen = { ...PEN, lineHeight: 5.64, jitter: 1, variation: 0 };
  const off = baselineOffsets(lay(LONG, pen), pen);
  assert.ok(off.length > 300);
  const worst = Math.max(...off.map(Math.abs));
  assert.ok(worst <= 0.2 * pen.lineHeight + 0.01, `größte Abweichung ${worst} mm`);
});

test('Unruhe wirkt sichtbar: bei 0 % sitzt alles exakt, bei 100 % streuen Höhe und Größe deutlich', () => {
  const calm = { ...PEN, jitter: 0, variation: 0 };
  const wild = { ...PEN, jitter: 1, variation: 0 };
  assert.ok(spread(baselineOffsets(lay(LONG, calm), calm)) < 1e-6);
  const s = spread(baselineOffsets(lay(LONG, wild), wild));
  assert.ok(s >= 0.055 * PEN.size, `Höhen-Streuung ${s} mm`);
  const heights = glyphs(lay('n'.repeat(300), wild)).map((g) => g.y1 - g.y0);
  const rel = spread(heights) / (heights.reduce((a, b) => a + b) / heights.length);
  assert.ok(rel >= 0.04, `Größen-Streuung ${rel}`);
});

test('Rechte Kante hält auch bei 100/100', () => {
  const pen = { ...PEN, ...WILD };
  const geo = pageGeometry(pen);
  const l = lay(LONG, pen);
  const maxX = Math.max(...allPts(l).filter((_, i) => i % 2 === 0));
  assert.ok(maxX <= geo.width - geo.margin.right, `rechts: ${maxX}`);
  assert.ok(l.pages[0].lines > 3);
});

test('"Neu würfeln" ändert bei 100/100 nur dieses Wort', () => {
  const font = fakeFont({ variants: 3 });
  const base = lay('eins zwei drei', WILD, font);
  const rolled = lay('eins zwei drei', WILD, font, { edits: { reroll: { 5: 1, 6: 1, 7: 1, 8: 1 } } });
  // Form relativ zum Wortanfang (das Wort danach darf nach links/rechts rücken, aber nicht anders aussehen)
  const word = (l, w0) => {
    const gs = glyphs(l).filter((g) => g.w0 === w0);
    return gs.flatMap((g) => g.strokes.flatMap((s) => s.pts.map((v, i) => (i % 2 ? v : v - gs[0].x0))));
  };
  // 0,05 mm Spielraum: Rückt ein Wort zur Seite, wandert es auf einer schiefen Zeile minimal mit
  const same = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.05);
  assert.ok(!same(word(rolled, 5), word(base, 5)), '"zwei" sieht anders aus');
  assert.ok(same(word(rolled, 0), word(base, 0)), '"eins" bleibt gleich');
  assert.ok(same(word(rolled, 10), word(base, 10)), '"drei" bleibt gleich');
});

test('Radierer (Lücke) verschiebt bei 100/100 kein anderes Zeichen', () => {
  const base = lay('abc def', WILD);
  const gap = lay('abc def', WILD, fakeFont(), { edits: { erased: { 1: 'gap' } } });
  const boxes = (l) => glyphs(l).filter((g) => g.idx !== 1).map((g) => [g.idx, g.x0, g.x1, g.y0, g.y1]);
  assert.deepEqual(boxes(gap), boxes(base));
});

test('Schreibschrift 100/100: Verbindungsstrich endet genau am Anfang des nächsten Buchstabens', () => {
  const l = lay('nennen kann man immer', WILD, fakeFont({ style: 'cursive', variants: 1 }));
  let bridges = 0;
  for (const g of glyphs(l)) {
    if (g.strokes.length !== 3) continue; // 3 = Verbindungsstrich + die 2 Striche des Test-Buchstabens
    const b = g.strokes[0].pts, first = g.strokes[1].pts;
    assert.ok(Math.hypot(b.at(-2) - first[0], b.at(-1) - first[1]) < 0.02, `Zeichen ${g.idx}: Lücke am Verbindungsstrich`);
    bridges++;
  }
  assert.ok(bridges >= 10, `nur ${bridges} Verbindungen gefunden`);
});

test('Schreibschrift 100/100: Verbindung passt auch, wenn der Buchstabe mit einem Pünktchen beginnt', () => {
  // "i" mit dem Punkt als ERSTEM Strich → Anfangspunkt hängt an Strich Nr. 1, nicht 0
  const font = fakeFont({ style: 'cursive', variants: 1 });
  const body = fakeGlyph('n').strokes[0];
  font.glyphs.i = [{ strokes: [[0.6, -0.8, 0.62, -0.78], body] }];
  assert.equal(glyphMetrics(font.glyphs.i[0]).entryStroke, 1);
  let checked = 0;
  for (const g of glyphs(lay('nin nin nin nin', WILD, font))) {
    if (g.ch !== 'i') continue;
    const [bridge, , main] = g.strokes; // Verbindungsstrich, Pünktchen, Hauptstrich
    assert.equal(g.strokes.length, 3);
    assert.ok(Math.hypot(bridge.pts.at(-2) - main.pts[0], bridge.pts.at(-1) - main.pts[1]) < 0.02, `Zeichen ${g.idx}`);
    checked++;
  }
  assert.equal(checked, 4);
});

test('Eigenheit: eine höher gezeichnete Variante sitzt bei Unruhe 100 % höher (max. 0,06), bei 0 % nicht', () => {
  const normal = fakeFont({ variants: 1 });
  const floating = fakeFont({ variants: 1 });
  floating.glyphs.a = [{ strokes: fakeGlyph('a').strokes.map((s) => s.map((v, i) => (i % 2 ? v - 0.1 : v))) }];
  const bottom = (font, jitter) => glyphs(lay('na', { jitter, variation: 0 }, font)).find((g) => g.ch === 'a').y1;
  assert.ok(Math.abs(bottom(floating, 0) - bottom(normal, 0)) < 1e-9, 'bei 0 % exakt ausgerichtet');
  const diff = bottom(floating, 1) - bottom(normal, 1);
  assert.ok(diff < -0.1 && diff >= -0.06 * PEN.size - 1e-9, `Unterschied ${diff} mm (y zeigt nach unten)`);
});

test('glyphMetrics nennt die Striche von Anfang und Ende, fixVariant merkt sich die Verschiebung', () => {
  const m = glyphMetrics(fakeGlyph('n'));
  assert.equal(m.entryStroke, 0);
  assert.equal(m.exitStroke, 0);
  const font = fakeFont();
  const floating = { strokes: fakeGlyph('a').strokes.map((s) => s.map((v, i) => (i % 2 ? v - 0.25 : v))) };
  assert.ok(Math.abs(fixVariant(font, 'a', floating).dy - 0.25) < 0.02);
});

test('Kaputte Einstellung (Variation fehlt, NaN oder Text): Layout läuft, alle Koordinaten sind Zahlen', () => {
  const { variation: _weg, ...ohne } = PEN;
  const standard = allPts(layoutDocument(parseChatText('Hallo Welt'), fakeFont(), { ...ohne, variation: 0.5 }));
  for (const variation of [undefined, NaN, 'viel', null]) {
    const pts = allPts(layoutDocument(parseChatText('Hallo Welt'), fakeFont(), { ...ohne, variation }));
    assert.ok(pts.length > 0 && pts.every(Number.isFinite));
    assert.deepEqual(pts, standard, `Variation ${variation} → Standard 50 %`);
  }
});

// ── Neigung (feste Schräglage) ───────────────────────────────
test('Neigung: Schrift kippt nach rechts, die Fußpunkte auf der Grundlinie bleiben stehen', () => {
  const font = fakeFont({ variants: 1 });
  const calm = { jitter: 0, variation: 0 };
  const straight = glyphs(lay('nlnl', { ...calm, slant: 0 }, font));
  const slanted = glyphs(lay('nlnl', { ...calm, slant: 20 }, font));
  const k = Math.tan((20 * Math.PI) / 180);
  for (let i = 0; i < 4; i++) {
    // Hauptstrich der Test-Buchstaben: unten links → oben links → …
    const a = straight[i].strokes[0].pts, b = slanted[i].strokes[0].pts;
    const height = a[1] - a[3];
    assert.ok(height > 1);
    assert.ok(Math.abs(b[0] - a[0]) < 1e-9, 'unten bleibt der Buchstabe stehen');
    assert.ok(Math.abs(b[2] - a[2] - k * height) < 1e-6, 'oben wandert er nach rechts');
    assert.ok(slanted[i].x1 >= Math.max(...slanted[i].strokes.flatMap((s) => s.pts.filter((_, j) => j % 2 === 0))) - 1e-9, 'Kasten umschließt die Striche');
  }
});

test('Neigung: negativ kippt nach links; fehlt der Wert oder ist er kaputt, bleibt die Schrift gerade', () => {
  const font = fakeFont({ variants: 1 });
  const calm = { jitter: 0, variation: 0 };
  const topX = (pen) => glyphs(lay('l', { ...calm, ...pen }, font))[0].strokes[0].pts[2];
  assert.ok(topX({ slant: -15 }) < topX({ slant: 0 }));
  for (const slant of [undefined, NaN, 'schief']) assert.equal(topX({ slant }), topX({ slant: 0 }));
});

test('Neigung 25° + 100/100: rechte Kante hält weiterhin', () => {
  const pen = { ...PEN, ...WILD, slant: 25 };
  const geo = pageGeometry(pen);
  const maxX = Math.max(...allPts(lay(LONG, pen)).filter((_, i) => i % 2 === 0));
  assert.ok(maxX <= geo.width - geo.margin.right, `rechts: ${maxX}`);
});

test('Neigung: die Wortlücke auf der Grundlinie bleibt so groß wie bei gerader Schrift', () => {
  const font = fakeFont({ variants: 1 });
  const calm = { jitter: 0, variation: 0 };
  // Lücke zwischen dem Fuß des letzten Buchstabens von Wort 1 (unten rechts) und dem Fuß des ersten von Wort 2 (unten links)
  const gap = (slant) => {
    const g = glyphs(lay('null lll', { ...calm, slant }, font));
    return g[4].strokes[0].pts[0] - g[3].strokes[0].pts[6];
  };
  assert.ok(gap(0) > 1);
  assert.ok(Math.abs(gap(20) - gap(0)) < 1e-6, `gerade ${gap(0)} mm, schräg ${gap(20)} mm`);
  assert.ok(Math.abs(gap(-15) - gap(0)) < 1e-6);
});
