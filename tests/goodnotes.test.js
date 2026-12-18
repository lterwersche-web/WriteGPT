// Goodnotes-Datei: Die Bausteine müssen exakt die Bytes liefern, die Goodnotes selbst schreibt.
// Die Vergleichswerte stammen aus einer echten Datei (Goodnotes 7.1.40, drei Striche mit dem Kugelschreiber).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tplStroke, literalFrame, strokeRecords, crc32, zipStore, goodnotesFile, UNITS_PER_MM } from '../js/goodnotes.js';
import { TEMPLATE_IDS } from '../js/goodnotes-template.js';
import { layoutDocument } from '../js/layout.js';
import { parseChatText } from '../js/markdown.js';
import { fakeFont, PEN } from './helpers.js';
import { DEFAULT_PEN } from '../js/state.js';

const hex = (bytes) => Buffer.from(bytes).toString('hex');
const unhex = (s) => new Uint8Array(Buffer.from(s, 'hex'));
const f32 = (bits) => new Float32Array(new Uint32Array([bits]).buffer)[0];
const ascii = (s) => Buffer.from(s, 'latin1').toString('hex');

// Der "Punkt" aus der echten Datei: Start (131,08 | 240,60), Dicke 10,39
const DOT = [f32(0x4303148b), f32(0x437099eb)];
const WIDTH = f32(0x41264c99);
const DOT_TPL =
  '74706c005a000000' + ascii('vuA(v)A(S(uu))A(S(uuuu))vA(f)\0') +
  '0200994c2641' + '02000000' + '00000100' + '01000000' + '8b140343eb997043' +
  '01000000' + '8b140343eb9970438b140343eb997043' + '0100' + '00000000';

test('tplStroke: der Punkt aus der echten Datei kommt Byte für Byte gleich heraus', () => {
  assert.equal(hex(tplStroke(DOT, WIDTH)), DOT_TPL);
});

test('tplStroke: n Punkte → 1 Start + (n−1) Kurvenstücke, jedes endet exakt auf dem nächsten Punkt', () => {
  const pts = [10, 20, 30, 20, 30, 50];
  const b = tplStroke(pts, 2);
  const dv = new DataView(b.buffer);
  assert.equal(dv.getUint32(4, true), b.length, 'Gesamtlänge steht im Kopf');
  let o = 38 + 6;
  assert.equal(dv.getUint32(o, true), 3, '1 Start + 2 Stücke');
  o += 4 + 3 * 2;
  assert.equal(dv.getUint32(o, true), 1);
  assert.deepEqual([dv.getFloat32(o + 4, true), dv.getFloat32(o + 8, true)], [10, 20]);
  o += 12;
  assert.equal(dv.getUint32(o, true), 2);
  const seg = (k) => [0, 1, 2, 3].map((j) => dv.getFloat32(o + 4 + k * 16 + j * 4, true));
  assert.deepEqual(seg(0), [20, 20, 30, 20], 'Stützpunkt in der Mitte, Ende auf dem Punkt');
  assert.deepEqual(seg(1), [30, 35, 30, 50]);
});

/** Liest einen Apple-LZ4-Rahmen, der nur "wörtliche" Bytes enthält (so schreibt literalFrame) */
function readLiteralFrame(b) {
  const dv = new DataView(b.buffer, b.byteOffset);
  assert.equal(Buffer.from(b.subarray(0, 4)).toString(), 'bv41');
  const raw = dv.getUint32(4, true), comp = dv.getUint32(8, true);
  assert.equal(Buffer.from(b.subarray(12 + comp)).toString(), 'bv4$');
  let i = 12, lit = b[i++] >> 4;
  assert.equal(b[12] & 15, 0, 'keine Rückverweise');
  if (lit === 15) for (let c = 255; c === 255; ) { c = b[i++]; lit += c; }
  assert.equal(lit, raw);
  assert.equal(i + lit, 12 + comp);
  return b.subarray(i, i + lit);
}

test('literalFrame: gültiger bv41-Rahmen, Inhalt kommt unverändert zurück (auch bei 14, 15, 270 und 600 Bytes)', () => {
  for (const n of [1, 14, 15, 16, 270, 600]) {
    const raw = Uint8Array.from({ length: n }, (_, i) => (i * 7) & 255);
    assert.deepEqual([...readLiteralFrame(literalFrame(raw))], [...raw], `${n} Bytes`);
  }
});

test('strokeRecords: Kopf- und Inhalts-Datensatz des ersten echten Strichs kommen Byte für Byte gleich heraus', () => {
  const header = '0a2445423634354143452d354635322d343746312d393736312d4543334530364438383342411208080210f6fa8bd40e40c6bdc2e4edeaef936b48c0c10970852a800118';
  const body = '3ab3010a2445423634354143452d354635322d343746312d393736312d4543334530364438383342411257627634315a00000047000000f30674706c005a000000767541287629412853287575290800000a00e07641286629000200994c264102000100e80100010000008b140343eb9970430c000514005000000000006276342422140df1f0f03d15d9d8d83d1dd9d8d83d250000803f32003a080a0610e2a6dec10e4a007a08080210f6fa8bd40ea20100a80118';
  const blob = unhex(body.slice(body.indexOf('62763431'), body.indexOf('62763424') + 8));
  const out = strokeRecords({
    uuid: 'EB645ACE-5F52-47F1-9761-EC3E06D883BA',
    blob,
    color: [f32(0x3df0f0f1), f32(0x3dd8d8d9), f32(0x3dd8d8d9), 1],
    index: 0,
    seq: 155840,
    stamp: 3934453110,
    order: 3895956322,
  });
  assert.equal(hex(out), '44' + header + 'b601' + body);
});

test('strokeRecords: ab dem zweiten Strich steht die laufende Nummer dabei', () => {
  const out = hex(strokeRecords({ uuid: '05F1C03E-53A1-480F-878F-3FAAE2C96111', blob: new Uint8Array(3), color: [0, 0, 0, 1], index: 1, seq: 155841, stamp: 2682561925, order: 2485795094 }));
  assert.ok(out.includes('3a0a0a0808011096f2a8a109'), 'Feld 7 = { 1: { 1: 1, 2: 2485795094 } } wie in der echten Datei');
});

test('crc32 und ZIP: Prüfsumme stimmt, Archiv hat Kopf, Verzeichnis und Ende', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const zip = zipStore([{ name: 'a.txt', data: new TextEncoder().encode('Hallo') }, { name: 'ordner/b.bin', data: new Uint8Array(0) }]);
  const dv = new DataView(zip.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50, 'erste Datei');
  const end = zip.length - 22;
  assert.equal(dv.getUint32(end, true), 0x06054b50, 'Ende-Eintrag');
  assert.equal(dv.getUint16(end + 10, true), 2, 'zwei Dateien');
  assert.equal(dv.getUint32(dv.getUint32(end + 16, true), true), 0x02014b50, 'Verzeichnis beginnt, wo das Ende es sagt');
  assert.ok(Buffer.from(zip).includes('ordner/b.bin'));
});

/** Liest die Dateien eines unkomprimierten ZIP (über das Verzeichnis am Ende) */
function unzip(zip) {
  const dv = new DataView(zip.buffer, zip.byteOffset);
  const end = zip.length - 22;
  let o = dv.getUint32(end + 16, true);
  const files = {};
  for (let k = 0; k < dv.getUint16(end + 10, true); k++) {
    const size = dv.getUint32(o + 24, true), n = dv.getUint16(o + 28, true), local = dv.getUint32(o + 42, true);
    const name = Buffer.from(zip.subarray(o + 46, o + 46 + n)).toString();
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    files[name] = zip.subarray(start, start + size);
    assert.equal(crc32(files[name]), dv.getUint32(o + 16, true), `Prüfsumme ${name}`);
    o += 46 + n + dv.getUint16(o + 30, true) + dv.getUint16(o + 32, true);
  }
  return files;
}

test('goodnotesFile: fertige Datei hat alle Teile, neue Kennungen und pro Strich zwei Datensätze', () => {
  const pen = { ...PEN, format: 'GN', sideMargin: 3, lineHeight: (25 * 25.4) / 72 };
  const layout = layoutDocument(parseChatText('Hallo Welt'), fakeFont({ variants: 1 }), pen);
  const files = unzip(goodnotesFile(layout.pages[0], pen));
  const names = Object.keys(files);
  for (const n of ['schema.pb', 'document.info.pb', 'index.notes.pb', 'index.search.pb', 'index.attachments.pb', 'index.events.pb']) assert.ok(names.includes(n), n);
  const notes = names.find((n) => n.startsWith('notes/'));
  const search = names.find((n) => n.startsWith('search/'));
  assert.ok(notes && search && names.some((n) => n.startsWith('attachments/')));
  assert.equal(notes.slice(6), search.slice(7), 'Striche und Suche gehören zur selben Seite');
  // neue Kennungen überall – nur die Papier-Vorlage von Goodnotes bleibt
  const all = Buffer.concat(Object.values(files).map((f) => Buffer.from(f))).toString('latin1') + names.join(' ');
  assert.ok(!all.includes(TEMPLATE_IDS.page) && !all.includes(TEMPLATE_IDS.stream) && !all.includes('AAF5432F-AF75-44DD-9B22-3CC73AFC4C6A'));
  assert.ok(all.includes(TEMPLATE_IDS.paper));
  // Seiten-Kennung + 1 = Kennung der Striche (so macht es Goodnotes)
  const page = /[0-9A-F-]{36}/.exec(Buffer.from(files[search]).toString('latin1'))[0];
  assert.equal(notes.slice(6, 41), page.slice(0, 35));
  assert.equal(parseInt(notes.at(-1), 16), parseInt(page.at(-1), 16) + 1);
  // pro Strich: Kopf-Datensatz (kurz) + Inhalts-Datensatz (mit bv41-Rahmen)
  const frames = Buffer.from(files[notes]).toString('latin1').split('bv41').length - 1;
  assert.equal(frames, layout.pages[0].strokes.length);
  assert.ok(frames >= 18, `${frames} Striche`);
});

test('goodnotesFile: Koordinaten landen in Goodnotes-Einheiten auf der Seite (834 × 1079)', () => {
  assert.ok(Math.abs(UNITS_PER_MM * 25.4 - 132) < 1e-9, '132 Einheiten pro Zoll');
  const pen = { ...PEN, format: 'GN', sideMargin: 3, lineHeight: (25 * 25.4) / 72 };
  const layout = layoutDocument(parseChatText('Hallo Welt'), fakeFont({ variants: 1 }), pen);
  const files = unzip(goodnotesFile(layout.pages[0], pen));
  const notes = files[Object.keys(files).find((n) => n.startsWith('notes/'))];
  const i = Buffer.from(notes).indexOf('bv41');
  const tpl = readLiteralFrame(notes.subarray(i, i + 12 + new DataView(notes.buffer, notes.byteOffset + i).getUint32(8, true) + 4));
  const dv = new DataView(tpl.buffer, tpl.byteOffset);
  const types = dv.getUint32(44, true);
  const x = dv.getFloat32(44 + 4 + types * 2 + 4, true), y = dv.getFloat32(44 + 4 + types * 2 + 8, true);
  assert.ok(x > 10 && x < 834 && y > 10 && y < 1079, `Startpunkt ${x} | ${y}`);
  assert.ok(Math.abs(dv.getFloat32(40, true) - pen.width * UNITS_PER_MM) < 1e-4, 'Strichdicke umgerechnet');
});

test('goodnotesFile: eigene Geräte-Kennung pro Datei – die aus der Vorlage kommt nirgends mehr vor', () => {
  const pen = { ...PEN, format: 'GN', sideMargin: 3, lineHeight: (25 * 25.4) / 72 };
  const layout = layoutDocument(parseChatText('Hallo'), fakeFont({ variants: 1 }), pen);
  const TEMPLATE_ACTOR = Buffer.from('c6bdc2e4edeaef936b', 'hex'); // 7721350465938562758 in Varint-Schreibweise
  const actorOf = (bytes) => {
    const files = unzip(bytes);
    const all = Buffer.concat(Object.values(files).map((f) => Buffer.from(f)));
    assert.equal(all.indexOf(TEMPLATE_ACTOR), -1, 'Kennung der Vorlage ist weg');
    // erster Strich: Kopf = Länge (1 Byte) · Feld 1 (38 Bytes) · Feld 2 (Marke, Länge, Inhalt) · Feld 8 = Kennung (Marke 0x40 + 9 Bytes).
    // Feld 2 enthält eine Zufallszahl und ist deshalb NICHT immer gleich lang – seine Länge steht im Byte nach der Marke.
    const notes = Buffer.from(files[Object.keys(files).find((n) => n.startsWith('notes/'))]);
    const at = 1 + 38 + 2 + notes[1 + 38 + 1];
    assert.equal(notes[at], 0x40, 'an dieser Stelle beginnt Feld 8');
    const actor = notes.subarray(at + 1, at + 10);
    assert.ok(actor.subarray(0, 8).every((b) => b & 0x80) && !(actor[8] & 0x80), 'wieder 9 Bytes lang');
    // dieselbe Kennung steht in allen 8 Ereignissen und in jedem Strich-Kopf
    const count = (hay) => hay.toString('latin1').split(actor.toString('latin1')).length - 1;
    assert.equal(count(Buffer.from(files['index.events.pb'])), 8);
    assert.equal(count(notes), layout.pages[0].strokes.length);
    return actor.toString('hex');
  };
  assert.notEqual(actorOf(goodnotesFile(layout.pages[0], pen)), actorOf(goodnotesFile(layout.pages[0], pen)));
});

test('goodnotesFile: das Standard-Schwarz der App ist Byte für Byte die Tinte aus der echten Goodnotes-Datei', () => {
  // Farbe des ersten echten Strichs (siehe „strokeRecords“-Test oben): Rot, Grün, Blau, Deckkraft als Kommazahlen
  const realInk = '22140df1f0f03d15d9d8d83d1dd9d8d83d250000803f';
  const pen = { ...PEN, color: DEFAULT_PEN.color, format: 'GN', sideMargin: 3, lineHeight: (25 * 25.4) / 72 };
  const layout = layoutDocument(parseChatText('Hallo'), fakeFont({ variants: 1 }), pen);
  const files = unzip(goodnotesFile(layout.pages[0], pen));
  const notes = hex(files[Object.keys(files).find((n) => n.startsWith('notes/'))]);
  assert.ok(notes.includes(realInk), `Standard-Farbe ${DEFAULT_PEN.color} ergibt eine andere Tinte als in Goodnotes`);
});
