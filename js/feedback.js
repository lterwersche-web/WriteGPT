// ─────────────────────────────────────────────────────────────
// feedback.js – Rückmeldungen an den Zwischendienst schicken
//
// Die App kennt KEINEN geheimen Schlüssel. Sie schickt nur fünf Angaben an den Zwischendienst
// (feedback-worker/worker.js); der legt sie im privaten Postfach ab.
// Verschickt wird nie: dein Text aus „Dein Text“, deine Handschrift, ein Name oder eine Kennung.
// ─────────────────────────────────────────────────────────────

/** Adresse des Zwischendiensts. Leer = Feedback ist ausgeschaltet, alle Feedback-Knöpfe bleiben versteckt. */
export const FEEDBACK_URL = '';

export const feedbackEnabled = () => FEEDBACK_URL !== '';

/** Grobe Geräte-Art aus der Browser-Kennung – hilft beim Einordnen („nur auf dem iPad kaputt?“) */
export function deviceKind(userAgent = '', maxTouchPoints = 0) {
  if (/iPhone|iPod/.test(userAgent)) return 'iphone';
  // iPadOS gibt sich als „Macintosh“ aus – ein echter Mac hat aber keinen Touch-Bildschirm
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return 'ipad';
  if (/Macintosh/.test(userAgent)) return 'mac';
  if (/Android/.test(userAgent)) return 'android';
  if (/Windows/.test(userAgent)) return 'windows';
  return 'sonstiges';
}

/**
 * Schickt eine Rückmeldung. kind = 'problem' | 'idee' | 'lob' | 'daumen-hoch' | 'daumen-runter'.
 * Ergebnis: true = angekommen, false = hat nicht geklappt (kein Netz, Dienst lehnt ab, zu langsam). Wirft nie.
 */
export async function sendFeedback({ kind, text = '', where, version }, { url = FEEDBACK_URL, fetchImpl = fetch, timeoutMs = 10000 } = {}) {
  if (!url) return false;
  const device = typeof navigator === 'undefined' ? 'sonstiges' : deviceKind(navigator.userAgent, navigator.maxTouchPoints);
  // Zeitgrenze: Nach timeoutMs bricht der „Abbruch-Knopf“ (AbortController) die Anfrage ab
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, text: text.trim(), where, version, device }),
      signal: stop.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
