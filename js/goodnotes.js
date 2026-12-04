// ─────────────────────────────────────────────────────────────
// goodnotes.js – Seite als echte Goodnotes-Datei (.goodnotes) speichern
// ─────────────────────────────────────────────────────────────
// Warum? Ein eingefügtes Bild kann der Goodnotes-Radierer nicht radieren – echte Tinte schon.
// Eine .goodnotes-Datei enthält die Striche als Tinte. Öffnet man sie in Goodnotes, lässt sich
// die Schrift radieren, mit dem Lasso verschieben und in andere Notizbücher kopieren.
//
// Das Format ist NICHT offiziell beschrieben. Es wurde aus einer echten Datei abgelesen
// (Goodnotes 7.1.40) – ein Goodnotes-Update kann es jederzeit ändern. Aufbau:
//   ZIP-Archiv
//   ├─ index.*.pb, schema.pb …   Verzeichnisse (Protobuf) – kommen aus der Vorlage
//   ├─ attachments/<Kennung>     das Papier als PDF – kommt aus der Vorlage
//   └─ notes/<Kennung>           die Striche der Seite ← das schreiben wir neu
// Ein Strich = zwei Protobuf-Datensätze (Kopf + Inhalt). Im Inhalt steckt die Form:
//   "tpl"-Paket (Liste aus Startpunkt + Kurvenstücken) → verpackt in einen "bv41"-Rahmen (Apple LZ4).

import { strokeRuns, inkColor } from './render.js';
import { TEMPLATE_FILES, TEMPLATE_IDS } from './goodnotes-template.js';

/** Goodnotes misst in 1/132 Zoll (eine Seite „Goodnotes-Standard“ ist 834 × 1079 Einheiten groß) */
export const UNITS_PER_MM = 132 / 25.4;

// Feste Werte aus der Vorlage
const ACTOR = 7721350465938562758n; // Kennung des Geräts, das die Vorlage geschrieben hat
const FIRST_SEQ = 155840; // laufende Nummer des ersten Strichs
const SCHEMA = 24; // Format-Version von Goodnotes 7.1.40
const TPL_FORMAT = 'vuA(v)A(S(uu))A(S(uuuu))vA(f)'; // Bauplan eines Strichs im "tpl"-Paket
const UUID = /[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}/g;

// ── kleine Byte-Helfer ───────────────────────────────────────
const latin1 = (s) => Uint8Array.from(s, (ch) => ch.charCodeAt(0));
const toText = (bytes) => Array.from(bytes, (b) => String.fromCharCode(b)).join('');

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ── Protobuf (das Datenformat der Verzeichnisse und Strich-Datensätze) ──
/** Zahl in "Varint"-Schreibweise: 7 Bit pro Byte, das 8. Bit sagt "es geht weiter" */
function varint(n) {
  let v = BigInt(n);
  const out = [];
  do {
    const b = Number(v & 0x7fn);
    v >>= 7n;
    out.push(v ? b | 0x80 : b);
  } while (v);
  return out;
}
const fVar = (field, n) => [...varint(field << 3), ...varint(n)];
const fLen = (field, bytes) => [...varint((field << 3) | 2), ...varint(bytes.length), ...bytes];
const fFloat = (field, v) => {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setFloat32(0, v, true);
  return [...varint((field << 3) | 5), ...b];
};

// ── Form eines Strichs ("tpl"-Paket) ─────────────────────────
/**
 * pts = [x, y, x, y, …] in Goodnotes-Einheiten, width = Strichdicke in Einheiten.
 * Goodnotes speichert: einen Startpunkt und danach Kurvenstücke (Stützpunkt + Endpunkt).
 * Wir legen den Stützpunkt in die Mitte → jedes Stück ist eine gerade Linie zum nächsten Punkt.
 * (Die Punkte sind schon fein geglättet, siehe strokeRuns.) Ein einzelner Punkt wird ein Tupfer.
 */
export function tplStroke(pts, width) {
  const n = pts.length / 2;
  const segs = Math.max(1, n - 1);
  const head = 8 + TPL_FORMAT.length + 1;
  const out = new Uint8Array(head + 2 + 4 + 4 + (segs + 1) * 2 + 4 + 8 + 4 + segs * 16 + 2 + 4);
  const dv = new DataView(out.buffer);
  out.set(latin1('tpl\0'));
  dv.setUint32(4, out.length, true);
  out.set(latin1(TPL_FORMAT), 8);
  let o = head;
  dv.setUint16(o, 2, true); // Art des Strichs (Wert aus der echten Datei)
  dv.setFloat32(o + 2, width, true);
  o += 6;
  dv.setUint32(o, segs + 1, true); // Befehle: 0 = "setze an", 1 = "Kurve bis"
  for (let k = 1; k <= segs; k++) dv.setUint16(o + 4 + k * 2, 1, true);
  o += 4 + (segs + 1) * 2;
  dv.setUint32(o, 1, true); // ein Startpunkt
  dv.setFloat32(o + 4, pts[0], true);
  dv.setFloat32(o + 8, pts[1], true);
  o += 12;
  dv.setUint32(o, segs, true); // Kurvenstücke: Stützpunkt (x, y) + Endpunkt (x, y)
  o += 4;
  for (let k = 1; k <= segs; k++) {
    const i = Math.min(k, n - 1) * 2;
    const ax = pts[i - 2] ?? pts[0], ay = pts[i - 1] ?? pts[1];
    dv.setFloat32(o, (ax + pts[i]) / 2, true);
    dv.setFloat32(o + 4, (ay + pts[i + 1]) / 2, true);
    dv.setFloat32(o + 8, pts[i], true);
    dv.setFloat32(o + 12, pts[i + 1], true);
    o += 16;
  }
  dv.setUint16(o, 1, true); // gleichmäßige Dicke (Wert aus der echten Datei); danach: leere Liste
  return out;
}

/**
 * Verpackt Bytes in einen "bv41"-Rahmen (Apple LZ4), ohne wirklich zu komprimieren:
 * Der Block besteht nur aus "wörtlichen" Bytes – das ist gültiges LZ4 und braucht keinen Packer.
 */
export function literalFrame(raw) {
  const n = raw.length;
  const block = [Math.min(n, 15) << 4];
  if (n >= 15) {
    let rest = n - 15;
    for (; rest >= 255; rest -= 255) block.push(255);
    block.push(rest);
  }
  const out = new Uint8Array(12 + block.length + n + 4);
  const dv = new DataView(out.buffer);
  out.set(latin1('bv41'));
  dv.setUint32(4, n, true);
  dv.setUint32(8, block.length + n, true);
  out.set(block, 12);
  out.set(raw, 12 + block.length);
  out.set(latin1('bv4$'), 12 + block.length + n); // Ende-Marke
  return out;
}

/**
 * Die zwei Datensätze eines Strichs, so wie Goodnotes sie in notes/<Kennung> schreibt.
 *   uuid = Kennung des Strichs, blob = verpackte Form, color = [r, g, b, a] (0…1),
 *   index = wievielter Strich der Seite, seq = laufende Nummer,
 *   stamp/order = zwei Zufallszahlen (Goodnotes nutzt sie als Marken; Werte sind frei)
 *   actor = Kennung des Geräts, das den Strich "geschrieben" hat
 */
export function strokeRecords({ uuid, blob, color, index, seq, stamp, order, actor = ACTOR }) {
  const id = latin1(uuid);
  const mark = [...fVar(1, 2), ...fVar(2, stamp)];
  const header = [...fLen(1, id), ...fLen(2, mark), ...fVar(8, actor), ...fVar(9, seq), ...fVar(14, 5381), ...fVar(16, SCHEMA)];
  const body = fLen(7, [
    ...fLen(1, id),
    ...fLen(2, blob),
    ...fLen(4, color.flatMap((c, i) => fFloat(i + 1, c))),
    ...fLen(6, []),
    ...fLen(7, fLen(1, [...(index ? fVar(1, index) : []), ...fVar(2, order)])),
    ...fLen(9, []),
    ...fLen(15, mark),
    ...fLen(20, []),
    ...fVar(21, SCHEMA),
  ]);
  return Uint8Array.from([...varint(header.length), ...header, ...varint(body.length), ...body]);
}

// ── ZIP-Archiv (ohne Kompression) ────────────────────────────
let crcTable = null;
/** Prüfsumme CRC-32 (verlangt das ZIP-Format für jede Datei) */
export function crc32(bytes) {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** files = [{ name, data: Uint8Array }] → ZIP-Archiv ("gespeichert", also unkomprimiert) */
export function zipStore(files) {
  const parts = [];
  const dir = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nm = new TextEncoder().encode(name);
    const crc = crc32(data);
    // gemeinsamer Teil von Datei-Kopf und Verzeichnis-Eintrag: Version, UTF-8-Namen, Methode 0, Zeit, Prüfsumme, Größen
    const common = new Uint8Array(26);
    const dv = new DataView(common.buffer);
    dv.setUint16(0, 20, true);
    dv.setUint16(2, 0x0800, true);
    dv.setUint16(8, 0x21, true); // Datum 1.1.1980 (echtes Datum ist für Goodnotes egal)
    dv.setUint32(10, crc, true);
    dv.setUint32(14, data.length, true);
    dv.setUint32(18, data.length, true);
    dv.setUint16(22, nm.length, true);
    parts.push(Uint8Array.of(0x50, 0x4b, 3, 4), common, nm, data);
    const entry = new Uint8Array(46 + nm.length);
    const ev = new DataView(entry.buffer);
    entry.set([0x50, 0x4b, 1, 2, 20, 0]);
    entry.set(common, 6);
    ev.setUint32(42, offset, true);
    entry.set(nm, 46);
    dir.push(entry);
    offset += 4 + common.length + nm.length + data.length;
  }
  const dirBytes = concat(dir);
  const end = new Uint8Array(22);
  const dv = new DataView(end.buffer);
  end.set([0x50, 0x4b, 5, 6]);
  dv.setUint16(8, files.length, true);
  dv.setUint16(10, files.length, true);
  dv.setUint32(12, dirBytes.length, true);
  dv.setUint32(16, offset, true);
  return concat([...parts, dirBytes, end]);
}

// ── Alles zusammen ───────────────────────────────────────────
const newUuid = () => crypto.randomUUID().toUpperCase();
const random32 = () => Math.floor(Math.random() * 2 ** 32);

/**
 * Macht aus einer gesetzten Seite (siehe layout.js) eine .goodnotes-Datei mit echter Tinte.
 *   page = eine Seite aus layoutDocument(), pen = Stift-Einstellungen
 *   thumbnail = optional ein JPEG (Uint8Array) als Vorschaubild für die Goodnotes-Bibliothek
 * Papier und Seitengröße kommen aus der Vorlage: „Goodnotes-Standard“, liniert breit.
 */
export function goodnotesFile(page, pen, { thumbnail = null } = {}) {
  // 1) Neue Kennungen für Dokument, Seite, Ereignisse … – sonst hält Goodnotes zwei Exporte für dasselbe Notizbuch.
  //    Die Kennung der Striche ist bei Goodnotes immer "Seiten-Kennung + 1" (letzte Ziffer).
  const ids = new Map([[TEMPLATE_IDS.paper, TEMPLATE_IDS.paper]]);
  let pageId = newUuid();
  while (pageId.endsWith('F')) pageId = newUuid();
  ids.set(TEMPLATE_IDS.page, pageId);
  ids.set(TEMPLATE_IDS.stream, pageId.slice(0, -1) + (parseInt(pageId.at(-1), 16) + 1).toString(16).toUpperCase());
  // Eigene Geräte-Kennung pro Datei – so, als käme das Notizbuch von einem anderen Gerät (wie ein geteiltes Notizbuch).
  // Sonst hätten unsere Striche dieselben laufenden Nummern wie Striche, die das eigene iPad später schreibt.
  // Die Zahl liegt zwischen 2^62 und 2^63: Dann ist sie als Varint 9 Bytes lang, genau wie die der Vorlage → 1:1 tauschbar.
  const actor = (1n << 62n) | (BigInt(random32()) << 30n) | BigInt(random32() >>> 2);
  const oldActor = toText(varint(ACTOR)), newActor = toText(varint(actor));
  const swap = (text) => text.replace(UUID, (old) => ids.get(old) ?? ids.set(old, newUuid()).get(old)).replaceAll(oldActor, newActor);
  const stream = ids.get(TEMPLATE_IDS.stream);

  // 2) Striche: jede Linie der Seite wird ein Goodnotes-Strich
  const records = [];
  for (const st of page.strokes) {
    const pts = [];
    for (const run of strokeRuns(st.pts, st.w)) {
      for (let i = 0; i < run.length; i += 2) {
        const x = run[i] * UNITS_PER_MM, y = run[i + 1] * UNITS_PER_MM;
        if (pts.length && Math.abs(x - pts.at(-2)) < 1e-4 && Math.abs(y - pts.at(-1)) < 1e-4) continue; // Nahtstellen nicht doppelt
        pts.push(x, y);
      }
    }
    if (!pts.length) continue;
    const index = records.length; // wievielter Strich (leere werden nicht mitgezählt)
    const hex = inkColor(st.c || pen.color, pen.nib);
    const color = /^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) : [0.11, 0.11, 0.12];
    records.push(strokeRecords({
      uuid: newUuid(),
      blob: literalFrame(tplStroke(pts, st.w * UNITS_PER_MM)),
      color: [...color, 1],
      index,
      actor,
      seq: FIRST_SEQ + index,
      stamp: random32(),
      order: random32(),
    }));
  }

  // 3) Dateien in derselben Reihenfolge wie im Original
  const fromTemplate = (name) => ({ name: swap(name), data: latin1(swap(atob(TEMPLATE_FILES[name]))) });
  const attachment = Object.keys(TEMPLATE_FILES).find((n) => n.startsWith('attachments/'));
  const files = [
    fromTemplate('document.info.pb'),
    fromTemplate('index.search.pb'),
    fromTemplate('index.notes.pb'),
    { name: `search/${stream}`, data: Uint8Array.from(fLen(5, latin1(pageId))) }, // leerer Such-Index (Goodnotes füllt ihn selbst)
    { name: `notes/${stream}`, data: concat(records) },
    fromTemplate('index.events.pb'),
    ...(thumbnail ? [{ name: 'thumbnail.jpg', data: thumbnail }] : []),
    fromTemplate('index.attachments.pb'),
    { name: swap(attachment), data: latin1(atob(TEMPLATE_FILES[attachment])) }, // Papier-PDF: Inhalt bleibt unverändert
    fromTemplate('schema.pb'),
  ];
  return zipStore(files);
}
