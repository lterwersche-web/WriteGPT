// ─────────────────────────────────────────────────────────────
// feedback.js – Rückmeldungen an den Zwischendienst schicken
//
// Die App kennt KEINEN geheimen Schlüssel. Sie schickt nur fünf Angaben an den Zwischendienst
// (feedback-worker/worker.js); der legt sie im privaten Postfach ab.
// Verschickt wird nie: dein Text aus „Dein Text“, deine Handschrift, ein Name oder eine Kennung.
// ─────────────────────────────────────────────────────────────

import { segmented, toast } from './ui.js';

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

/**
 * Fenster „Feedback“: Art wählen (Problem / Idee / Lob), Text schreiben, senden.
 * where = Bereich der App, aus dem es geöffnet wurde. Ergebnis: true = gesendet, false = abgebrochen.
 */
export function openFeedbackDialog({ where, version, kind = 'problem' }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog dialog-feedback';
    dlg.innerHTML = `
      <h3>Feedback</h3>
      <div class="slot-kind"></div>
      <textarea class="text-field" rows="5" maxlength="2000" placeholder="Was ist dir aufgefallen?" aria-label="Dein Feedback"></textarea>
      <p class="dialog-error" role="alert" hidden>Senden hat nicht geklappt. Bist du online?</p>
      <p class="dialog-note">Wird anonym gesendet: nur dein Text, der Bereich, die App-Version und die Geräte-Art.</p>
      <div class="dialog-actions">
        <button class="btn" value="cancel">Abbrechen</button>
        <button class="btn btn-primary" value="ok" disabled>Senden</button>
      </div>`;
    const kinds = [
      { value: 'problem', label: 'Problem' },
      { value: 'idee', label: 'Idee' },
      { value: 'lob', label: 'Lob' },
    ];
    dlg.querySelector('.slot-kind').append(segmented(kinds, kind, (v) => (kind = v)));
    const input = dlg.querySelector('textarea');
    const error = dlg.querySelector('.dialog-error');
    const [btnCancel, btnOk] = dlg.querySelectorAll('.dialog-actions button');
    let sending = false;
    // „Senden“ geht erst ab 3 Zeichen – und nicht, während schon gesendet wird (sonst käme es bei Doppeltipp zweimal an)
    const paint = () => {
      btnOk.disabled = sending || input.value.trim().length < 3;
      btnCancel.disabled = sending;
    };
    const close = (result) => {
      dlg.close();
      dlg.remove();
      resolve(result);
    };
    input.oninput = paint;
    btnCancel.onclick = () => close(false);
    btnOk.onclick = async () => {
      if (sending) return;
      sending = true;
      error.hidden = true;
      paint();
      const ok = await sendFeedback({ kind, text: input.value, where, version });
      sending = false;
      if (ok) {
        close(true);
        toast('Danke! Dein Feedback ist angekommen.', 'success');
      } else {
        // Fenster bleibt offen, der Text geht nicht verloren. Die Meldung steht IM Fenster – Hinweise unten am Bildschirm lägen hinter dem Fenster.
        error.hidden = false;
        paint();
      }
    };
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      if (!sending) close(false);
    });
    document.body.append(dlg);
    dlg.showModal();
    input.focus();
  });
}
