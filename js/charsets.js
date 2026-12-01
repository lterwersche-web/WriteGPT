// ─────────────────────────────────────────────────────────────
// charsets.js – Welche Zeichen man zeichnen kann
// ─────────────────────────────────────────────────────────────
// Die Zeichen sind in "Sets" (Gruppen) sortiert. Pflicht-Sets sind
// immer dabei, optionale Sets kann man in der Einrichtung an-/abwählen.

export const CHAR_SETS = [
  {
    id: 'letters',
    name: 'Buchstaben & Umlaute',
    required: true,
    chars: 'abcdefghijklmnopqrstuvwxyzäöüßABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ',
  },
  {
    id: 'basics',
    name: 'Zahlen & Satzzeichen',
    required: true,
    chars: '0123456789.,!?:;-()"\'/',
  },
  {
    id: 'math',
    name: 'Mathe-Zeichen',
    required: false,
    chars: '+=×÷%<>≈²³√π°^±≠≤≥·',
  },
  {
    id: 'special',
    name: 'Sonderzeichen',
    required: false,
    chars: '@#&€$*§→•',
  },
  {
    id: 'brackets',
    name: 'Klammern & Striche',
    required: false,
    chars: '[]{}|\\_~',
  },
  {
    id: 'arrows',
    name: 'Pfeile',
    required: false,
    chars: '←↑↓⇒',
  },
  {
    // Häufige Paare, die man verbunden schreibt. Achtung: "chars" ist hier eine LISTE (jeder Eintrag = ein Paar).
    id: 'pairs',
    name: 'Buchstaben-Paare',
    required: false,
    chars: ['ch', 'sch', 'ck', 'st', 'ei', 'ie', 'en', 'er'],
  },
];

/** Ist das ein Buchstaben-Paar (mehrere Zeichen, die als EINE Form gezeichnet werden)? */
export const isPair = (ch) => [...ch].length > 1;

// Namen für Zeichen, die man auf dem Bildschirm schlecht erkennt
const CHAR_NAMES = {
  '.': 'Punkt', ',': 'Komma', '!': 'Ausrufezeichen', '?': 'Fragezeichen',
  ':': 'Doppelpunkt', ';': 'Semikolon', '-': 'Bindestrich / Minus',
  '(': 'Klammer auf', ')': 'Klammer zu', '"': 'Anführungszeichen',
  "'": 'Apostroph', '/': 'Schrägstrich', '+': 'Plus', '=': 'Gleich',
  '×': 'Mal', '÷': 'Geteilt', '%': 'Prozent', '<': 'Kleiner als',
  '>': 'Größer als', '≈': 'Ungefähr', '²': 'Hoch 2', '³': 'Hoch 3',
  '√': 'Wurzel', 'π': 'Pi', '@': 'At-Zeichen', '#': 'Raute',
  '&': 'Und-Zeichen', '€': 'Euro', '$': 'Dollar', '*': 'Sternchen',
  '§': 'Paragraf', '→': 'Pfeil nach rechts', '•': 'Aufzählungspunkt', 'ß': 'Eszett',
  '[': 'Eckige Klammer auf', ']': 'Eckige Klammer zu',
  '{': 'Geschweifte Klammer auf', '}': 'Geschweifte Klammer zu',
  '|': 'Senkrechter Strich', '\\': 'Rückstrich', '_': 'Unterstrich', '~': 'Tilde',
  '°': 'Grad', '^': 'Dach (hoch)', '±': 'Plus-Minus', '≠': 'Ungleich',
  '≤': 'Kleiner oder gleich', '≥': 'Größer oder gleich', '·': 'Malpunkt',
  '←': 'Pfeil nach links', '↑': 'Pfeil nach oben', '↓': 'Pfeil nach unten', '⇒': 'Folgepfeil',
};

// Kleine Tipps, WO im Zeichenfeld das Zeichen hingehört
const CHAR_HINTS = {
  '.': 'Klein, direkt auf die Grundlinie.',
  ',': 'Auf der Grundlinie starten, leicht nach unten ziehen.',
  ';': 'Oberer Punkt auf Mittelhöhe, Komma auf der Grundlinie.',
  ':': 'Ein Punkt auf Mittelhöhe, einer auf der Grundlinie.',
  '-': 'Kurzer Strich zwischen Grund- und Mittellinie.',
  '"': 'Zwei kleine Striche oben an der Oberlinie.',
  "'": 'Ein kleiner Strich oben an der Oberlinie.',
  '²': 'Klein und hochgestellt – oben rechts zeichnen.',
  '³': 'Klein und hochgestellt – oben rechts zeichnen.',
  '•': 'Kleiner, ausgefüllter Punkt auf Mittelhöhe.',
  '×': 'Kleines x, ungefähr in Höhe der Kleinbuchstaben.',
  '+': 'Ungefähr in Höhe der Kleinbuchstaben.',
  '=': 'Ungefähr in Höhe der Kleinbuchstaben.',
  '→': 'Ungefähr auf Mittelhöhe.',
  '←': 'Ungefähr auf Mittelhöhe.',
  '⇒': 'Ungefähr auf Mittelhöhe.',
  '|': 'Gerader Strich von der Oberlinie bis knapp unter die Grundlinie.',
  '_': 'Flacher Strich direkt auf der Grundlinie.',
  '~': 'Kleine Welle auf Mittelhöhe.',
  '°': 'Kleiner Kreis oben an der Oberlinie.',
  '^': 'Kleines Dach oben an der Oberlinie.',
  '·': 'Kleiner Punkt auf Mittelhöhe.',
};

export function isLetter(ch) {
  return /\p{L}/u.test(ch);
}

/** Beschreibung für die Zeichen-Ansicht: z.B. "Kleinbuchstabe" */
export function describeChar(ch) {
  if (isPair(ch)) return { title: 'Buchstaben-Paar', hint: 'Schreib die Buchstaben in einem Zug – so, wie du sie verbindest.' };
  let title;
  if (CHAR_NAMES[ch] && !/[a-zA-Z]/.test(ch)) title = CHAR_NAMES[ch];
  else if (/\p{Ll}/u.test(ch)) title = 'Kleinbuchstabe';
  else if (/\p{Lu}/u.test(ch)) title = 'Großbuchstabe';
  else if (/\d/.test(ch)) title = 'Zahl';
  else title = 'Zeichen';

  let hint = CHAR_HINTS[ch];
  if (!hint && /\p{Ll}/u.test(ch)) {
    hint = 'Kleinbuchstaben gehen bis zur Mittellinie. Ober- und Unterlängen (wie bei b, g) gehen darüber bzw. darunter.';
  } else if (!hint && /\p{Lu}|\d/u.test(ch)) {
    hint = 'Von der Grundlinie bis zur Oberlinie.';
  }
  return { title, hint: hint ?? '' };
}

/** Kann man dieses Zeichen überhaupt zeichnen? (Leerzeichen, unsichtbare Steuerzeichen und Akzent-Zusätze nicht) */
export function canDraw(ch) {
  return [...ch].length === 1 && !/[\s\p{C}\p{M}]/u.test(ch);
}

/** Alle Zeichen, die laut Einrichtung gezeichnet werden sollen (Sets + eigene Zeichen + eigene Paare, nichts doppelt) */
export function enabledChars(font) {
  const fromSets = CHAR_SETS
    .filter((set) => set.required || font.sets?.[set.id])
    .flatMap((set) => [...set.chars]);
  return [...new Set([...fromSets, ...(font.custom ?? ''), ...(font.customPairs ?? [])])];
}

const PAIR_SET = CHAR_SETS.find((set) => set.id === 'pairs');

/** Eigene Paare ergänzen: Wörter aus 2–3 Buchstaben, die noch kein Paar sind. Gibt die neue Liste zurück. */
export function addCustomPairs(font, text) {
  const list = [...(font.customPairs ?? [])];
  for (const word of text.split(/[\s,;]+/)) {
    if (/^\p{L}{2,3}$/u.test(word) && !PAIR_SET.chars.includes(word) && !list.includes(word)) list.push(word);
  }
  return list;
}

/** Paare, die beim Schreiben eingesetzt werden dürfen: Set an → vorgegebene Liste; eigene immer. Längste zuerst. */
export function activePairs(font) {
  const all = [...(font.sets?.pairs ? PAIR_SET.chars : []), ...(font.customPairs ?? [])];
  return [...new Set(all)].sort((a, b) => [...b].length - [...a].length);
}

/** Eigene Zeichen ergänzen: nimmt nur zeichenbare, neue Zeichen auf und gibt die neue Liste zurück */
export function addCustomChars(font, text) {
  const have = new Set([...CHAR_SETS.flatMap((set) => [...set.chars]), ...(font.custom ?? '')]);
  const fresh = [...new Set(text)].filter((ch) => canDraw(ch) && !have.has(ch));
  return (font.custom ?? '') + fresh.join('');
}

/**
 * Die Schritt-für-Schritt-Reihenfolge: a (1), a (2), a (3), b (1) …
 * Jeder Schritt = ein Zeichen in einer Variante.
 */
export function buildSteps(font) {
  const steps = [];
  for (const ch of enabledChars(font)) {
    for (let v = 0; v < font.variants; v++) steps.push({ ch, variant: v });
  }
  return steps;
}

/**
 * Wohin springt "Weiter"? Zur nächsten noch offenen Zeichnung HINTER dem aktuellen Schritt.
 * Ist dahinter nichts mehr offen, geht es einfach einen Schritt weiter.
 * (Wichtig, wenn man später von 3 auf 5 Varianten stellt: Man landet nur bei den neuen.)
 */
export function nextOpenStep(steps, isDone, from) {
  for (let i = from + 1; i < steps.length; i++) if (!isDone(steps[i])) return i;
  return from + 1;
}

/** Zu welchem Set gehört ein Zeichen? (null = gibt's in keinem Set) */
export function setForChar(ch) {
  // ganze Einträge vergleichen – sonst würde "st" im Buchstaben-Set "…rstu…" gefunden
  return CHAR_SETS.find((set) => [...set.chars].includes(ch)) ?? null;
}

// Ersatzzeichen: Wenn ein Zeichen nicht gezeichnet wurde,
// probiert die App diese Alternativen der Reihe nach aus.
// Ein Eintrag ist entweder Text ("...") oder ein Objekt:
//   s = Ersatz-Text, sup = hochgestellt, dy = verschieben, scale = Größe
export const FALLBACKS = {
  '–': ['-'], '—': ['-'], '−': ['-'], '‐': ['-'], '‑': ['-'], '_': ['-'],
  '„': ['"'], '“': ['"'], '”': ['"'], '«': ['"'], '»': ['"'],
  '‚': ["'"], '‘': ["'"], '’': ["'"], '`': ["'"], '´': ["'"],
  '…': ['...'],
  '×': ['x'], '÷': [':'], '±': ['+-'], '∓': ['-+'],
  '·': [{ s: '.', dy: -0.22 }],
  '•': [{ s: '.', dy: -0.22, scale: 1.4 }],
  '°': [{ s: 'o', sup: true, scale: 0.8 }],
  '≤': ['<=', '<'], '≥': ['>=', '>'], '≠': ['=/'], '≈': ['='],
  '→': ['->', '-'], '⇒': ['=>', '-'], '←': ['<-', '-'], '⇔': ['<=>', '='], '↔': ['<->', '-'],
  '€': ['EUR'], '&': ['+', 'und'], 'ẞ': ['SS'], 'ß': ['ss'],
  'ä': ['ae'], 'ö': ['oe'], 'ü': ['ue'], 'Ä': ['Ae'], 'Ö': ['Oe'], 'Ü': ['Ue'],
};

// Hoch- und tiefgestellte Zahlen (z.B. m², CO₂) → normale Zahl, klein & versetzt
[...'⁰¹²³⁴⁵⁶⁷⁸⁹'].forEach((ch, i) => (FALLBACKS[ch] = [{ s: String(i), sup: true }]));
[...'₀₁₂₃₄₅₆₇₈₉'].forEach((ch, i) => (FALLBACKS[ch] = [{ s: String(i), sub: true }]));
FALLBACKS['⁺'] = [{ s: '+', sup: true }];
FALLBACKS['⁻'] = [{ s: '-', sup: true }];

// Ein deutscher Satz, der fast alle Buchstaben enthält (Pangramm)
export const SAMPLE_TEXT = 'Franz jagt im komplett verwahrlosten Taxi quer durch Bayern.';
