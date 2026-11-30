import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseChatText, parseInline, latexToText } from '../js/markdown.js';

const text = (block) => block.runs.map((r) => r.text).join('');

test('Überschriften werden erkannt und # entfernt', () => {
  const blocks = parseChatText('# Titel\n## Unter\n#### Klein');
  assert.deepEqual(blocks.map((b) => b.type), ['h1', 'h2', 'h3']);
  assert.equal(text(blocks[0]), 'Titel');
});

test('**fett** wird zu einem fetten Textstück ohne Sternchen', () => {
  const runs = parseInline('Das ist **wichtig** und *kursiv*.');
  assert.equal(runs.map((r) => r.text).join(''), 'Das ist wichtig und kursiv.');
  assert.equal(runs.find((r) => r.text === 'wichtig').bold, true);
});

test('Einzelnes ** ohne Partner bleibt stehen', () => {
  assert.equal(parseInline('5 ** 2').map((r) => r.text).join(''), '5 ** 2');
});

test('Multiplikation mit * wird nicht als kursiv verschluckt', () => {
  assert.equal(parseInline('3 * 4 = 12').map((r) => r.text).join(''), '3 * 4 = 12');
});

test('Listen bekommen Aufzählungszeichen und Ebenen', () => {
  const blocks = parseChatText('- Eins\n  - Zwei\n- Drei\n1. Erstens\n2) Zweitens');
  assert.deepEqual(blocks.map((b) => [b.type, b.bullet, b.indent]), [
    ['li', '•', 1],
    ['li', '•', 2],
    ['li', '•', 1],
    ['li', '1.', 1],
    ['li', '2.', 1],
  ]);
});

test('Leerzeilen werden zusammengefasst und am Rand entfernt', () => {
  const blocks = parseChatText('\n\nA\n\n\n\nB\n\n');
  assert.deepEqual(blocks.map((b) => b.type), ['p', 'blank', 'p']);
});

test('Links, Code und Emojis werden aufgeräumt', () => {
  const [b] = parseChatText('✅ Siehe [Doku](https://x.de) und `code` 🚀');
  assert.equal(text(b), 'Siehe Doku und code');
});

test('Code-Blöcke: Zäune weg, Inhalt bleibt', () => {
  const blocks = parseChatText('```js\nlet a = 1;\n```');
  assert.equal(blocks.length, 1);
  assert.equal(text(blocks[0]), 'let a = 1;');
});

test('Trennlinie und Tabellen', () => {
  const blocks = parseChatText('---\n| A | B |\n|---|---|\n| 1 | 2 |');
  assert.equal(blocks[0].type, 'hr');
  assert.equal(text(blocks[1]), 'A – B');
  assert.equal(text(blocks[2]), '1 – 2');
});

test('LaTeX: Brüche, Wurzeln, Symbole', () => {
  assert.equal(latexToText('\\frac{a+b}{2}'), '(a+b)/2');
  assert.equal(latexToText('\\sqrt{x} \\cdot \\pi'), '√x · π');
  assert.equal(latexToText('a \\leq b'), 'a ≤ b');
});

test('LaTeX: Hochzahlen werden zu hochgestelltem Text', () => {
  const [b] = parseChatText('Fläche: \\(A = r^2 \\pi\\)');
  const sup = b.runs.find((r) => r.sup);
  assert.equal(sup.text, '2');
  assert.equal(text(b), 'Fläche: A = r2 π');
});

test('Eingerückte Zeile unter Listenpunkt gehört dazu', () => {
  const blocks = parseChatText('- Punkt\n  weiter geht es');
  assert.equal(blocks[1].hang, true);
  assert.equal(blocks[1].indent, 1);
});

// ── Harte Zeilenumbrüche (Text aus PDF, E-Mail …) ────────────
import { unwrapHardBreaks } from '../js/markdown.js';

const blockTexts = (src) => parseChatText(src).map((b) => (b.runs ? b.runs.map((r) => r.text).join('') : `<${b.type}>`));

test('Umbrüche: nur wegen der Breite umgebrochene Zeilen fließen wieder zusammen', () => {
  const src = [
    'Die Photosynthese ist der Prozess, bei dem Pflanzen die Energie',
    'der Sonne in Zucker umwandeln. Dabei nehmen sie Wasser und Kohlen-',
    'dioxid auf und geben Sauerstoff ab.',
    '',
    'Ohne diesen Vorgang gäbe es kein Leben auf der Erde, denn fast alle',
    'Lebewesen brauchen den Sauerstoff zum Atmen.',
  ].join('\n');
  assert.deepEqual(blockTexts(src), [
    'Die Photosynthese ist der Prozess, bei dem Pflanzen die Energie der Sonne in Zucker umwandeln. Dabei nehmen sie Wasser und Kohlendioxid auf und geben Sauerstoff ab.',
    '<blank>',
    'Ohne diesen Vorgang gäbe es kein Leben auf der Erde, denn fast alle Lebewesen brauchen den Sauerstoff zum Atmen.',
  ]);
});

test('Umbrüche: kurze eigene Zeilen bleiben eigene Zeilen', () => {
  assert.deepEqual(blockTexts('Name: Max\nKlasse: 9b\nDatum: heute'), ['Name: Max', 'Klasse: 9b', 'Datum: heute']);
});

test('Umbrüche: ein Satz pro Zeile bleibt so (die Zeilen sind nicht "voll")', () => {
  const src = 'Die Zelle ist der kleinste Baustein des Lebens.\nDas Mitochondrium liefert Energie.\nDer Zellkern enthält die DNA und steuert alle Vorgänge der Zelle.';
  assert.equal(unwrapHardBreaks(src), src);
});

test('Umbrüche: ein langer Satz und danach eine kurze Zeile bleiben getrennt (Satz war zu Ende)', () => {
  const src = 'Das hier ist ein ziemlich langer erster Satz mit vielen Wörtern.\nKurz.';
  assert.equal(unwrapHardBreaks(src), src);
});

test('Umbrüche: sehr lange Zeilen sind ganze Absätze und werden nicht verbunden', () => {
  const long = 'Wort '.repeat(60).trim();
  const src = `${long}\n${long} und noch mehr\n${long}`;
  assert.equal(unwrapHardBreaks(src), src);
});

test('Umbrüche: Listen, Überschriften und Code bleiben unangetastet', () => {
  const src = [
    '# Eine Überschrift, die ziemlich lang ist und fast die ganze Zeile füllt',
    '- Ein Listenpunkt, der ebenfalls ziemlich lang ist und die Zeile füllt',
    '- Noch ein Listenpunkt, der genauso lang ist wie der Punkt davor hier',
    '```',
    'const eineZiemlichLangeZeileCode = "die auf keinen Fall verbunden wird";',
    'const nochEineZiemlichLangeZeile = "die auch auf keinen Fall dazugehört";',
    '```',
  ].join('\n');
  assert.equal(unwrapHardBreaks(src), src);
});

test('Umbrüche: Bindestrich am Zeilenende – Silbentrennung verschwindet, echter Bindestrich bleibt', () => {
  const a = 'In diesem Text geht es um die Photosynthese und um das Kohlen-\ndioxid, das die Pflanzen aus der Luft aufnehmen und dann umwandeln.';
  assert.ok(unwrapHardBreaks(a).includes('das Kohlendioxid, das'));
  const b = 'In diesem Text geht es um Unterschiede und um das bekannte Nord-\nSüd-Gefälle, das man in vielen Ländern der Welt beobachten kann heute.';
  assert.ok(unwrapHardBreaks(b).includes('Nord-Süd-Gefälle'));
});
