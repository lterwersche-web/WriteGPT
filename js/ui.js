// ─────────────────────────────────────────────────────────────
// ui.js – Wiederverwendbare UI-Bausteine
// ─────────────────────────────────────────────────────────────

import { icon } from './icons.js';

/** Kurzer Hinweis unten am Bildschirm ("Kopiert ✓") */
export function toast(message, type = 'info', ms = 2600) {
  let host = document.querySelector('.toast-host');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toast-host';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.append(host);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  const ic = type === 'success' ? 'check' : type === 'error' ? 'warning' : 'sparkle';
  el.innerHTML = `${icon(ic)}<span></span>`;
  el.querySelector('span').textContent = message;
  host.append(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

/** Schöner Bestätigungs-Dialog. Gibt true/false zurück. */
export function confirmDialog({ title, message, confirm = 'OK', cancel = 'Abbrechen', danger = false }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog';
    dlg.innerHTML = `
      <h3></h3>
      <p></p>
      <div class="dialog-actions">
        <button class="btn" value="cancel"></button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" value="ok"></button>
      </div>`;
    dlg.querySelector('h3').textContent = title;
    dlg.querySelector('p').textContent = message;
    const [btnCancel, btnOk] = dlg.querySelectorAll('button');
    btnCancel.textContent = cancel;
    btnOk.textContent = confirm;
    const close = (result) => {
      dlg.close();
      dlg.remove();
      resolve(result);
    };
    btnCancel.onclick = () => close(false);
    btnOk.onclick = () => close(true);
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(false);
    });
    document.body.append(dlg);
    dlg.showModal();
  });
}

/**
 * Info-Fenster mit einem Button. body = HTML (nur eigene, feste Texte!)
 * Ergebnis: true = Button getippt, false = anders geschlossen (z.B. Esc)
 */
export function infoDialog({ title, body, confirm = 'Alles klar' }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog dialog-info';
    dlg.innerHTML = `<h3></h3><div class="dialog-body">${body}</div>
      <div class="dialog-actions"><button class="btn btn-primary"></button></div>`;
    dlg.querySelector('h3').textContent = title;
    const btn = dlg.querySelector('button');
    btn.textContent = confirm;
    const close = (result) => {
      dlg.close();
      dlg.remove();
      resolve(result);
    };
    btn.onclick = () => close(true);
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(false);
    });
    document.body.append(dlg);
    dlg.showModal();
  });
}

/** Dialog mit Eingabefeld. Gibt den Text zurück – oder null bei "Abbrechen". */
export function promptDialog({ title, message = '', value = '', placeholder = '', confirm = 'OK' }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog';
    dlg.innerHTML = `
      <h3></h3>
      ${message ? '<p></p>' : ''}
      <input class="text-field dialog-input" type="text" maxlength="40">
      <div class="dialog-actions">
        <button class="btn" value="cancel">Abbrechen</button>
        <button class="btn btn-primary" value="ok"></button>
      </div>`;
    dlg.querySelector('h3').textContent = title;
    if (message) dlg.querySelector('p').textContent = message;
    const input = dlg.querySelector('input');
    Object.assign(input, { value, placeholder });
    const [btnCancel, btnOk] = dlg.querySelectorAll('button');
    btnOk.textContent = confirm;
    const close = (result) => {
      dlg.close();
      dlg.remove();
      resolve(result);
    };
    btnCancel.onclick = () => close(null);
    btnOk.onclick = () => close(input.value.trim() || null);
    input.onkeydown = (e) => {
      if (e.key === 'Enter') close(input.value.trim() || null);
    };
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(null);
    });
    document.body.append(dlg);
    dlg.showModal();
    input.focus();
    input.select();
  });
}

/** Kurzanleitung: In 3 Schritten zur Handschrift in Goodnotes */
export function showOnboarding() {
  return infoDialog({
    title: 'Willkommen bei WriteGPT 👋',
    confirm: 'Los geht’s',
    body: `
      <p>Jeder Text in <strong>deiner</strong> Handschrift – in 3 Schritten:</p>
      <ol class="onboarding-steps">
        <li><span class="ob-icon">${icon('font')}</span><div><strong>Buchstaben zeichnen</strong>
          <span>Unter „Meine Schrift“ jedes Zeichen einmal mit dem Apple Pencil zeichnen (ca. 15–20 Min., wird automatisch gespeichert).</span></div></li>
        <li><span class="ob-icon">${icon('paste')}</span><div><strong>Text einfügen</strong>
          <span>Unter „Schreiben“ z.B. eine ChatGPT-Antwort einfügen – Überschriften, Listen & Formeln werden automatisch umgewandelt.</span></div></li>
        <li><span class="ob-icon">${icon('pen')}</span><div><strong>Ab nach Goodnotes</strong>
          <span>„In Goodnotes öffnen“ antippen – dort ist deine Schrift echte Tinte, die du radieren und verschieben kannst. Kopieren und PDF gibt es unter „Mehr“.</span></div></li>
      </ol>`,
  });
}

/** Übersicht der Tastenkürzel */
export const SHORTCUTS = [
  ['⌘ ⇧ C', 'Text als Bild kopieren'],
  ['⌘ ⇧ S', 'In Goodnotes öffnen'],
  ['⌘ E', 'Radierer an/aus'],
  ['⌘ Z', 'Radieren/Würfeln rückgängig (außerhalb des Textfelds)'],
  ['Esc', 'Menüs schließen'],
  ['↵ / ← →', 'Beim Zeichnen: weiter / vor & zurück'],
];

/**
 * Anleitung: So kommt die Schrift als echte Tinte nach Goodnotes.
 * start = true → beim allerersten Export; der Knopf heißt dann „Verstanden, los“ und der Aufrufer exportiert danach.
 */
export function showGoodnotesGuide({ start = false } = {}) {
  return infoDialog({
    title: 'So kommt deine Schrift in Goodnotes',
    confirm: start ? 'Verstanden, los' : 'Alles klar',
    body: `
      <ol class="onboarding-steps">
        <li><span class="ob-icon">${icon('share')}</span><div><strong>„In Goodnotes öffnen“ antippen</strong>
          <span>Im Teilen-Menü <strong>Goodnotes</strong> wählen. Am Computer wird die Datei gespeichert – dann die Datei öffnen.</span></div></li>
        <li><span class="ob-icon">${icon('docs')}</span><div><strong>Goodnotes legt ein neues Notizbuch an</strong>
          <span>Darin liegt deine Seite.</span></div></li>
        <li><span class="ob-icon">${icon('eraser')}</span><div><strong>Deine Schrift ist dort echte Tinte</strong>
          <span>Radieren, mit dem Lasso verschieben – oder mit dem Lasso kopieren und in dein eigentliches Notizbuch einsetzen.</span></div></li>
      </ol>
      <div class="guide-note">
        <strong>Gut zu wissen</strong>
        <ul>
          <li>Mehrere Seiten = mehrere Dateien, eine pro Seite.</li>
          <li>Das Papier ist „liniert breit“ – in Goodnotes kannst du es umstellen.</li>
          <li>Textmarker und Füller-Verlauf kommen noch nicht mit.</li>
          <li>Das geht nur mit der Seitengröße „Goodnotes“.</li>
          <li>Kopieren, PNG und PDF findest du unter „Mehr“ – die kann Goodnotes aber nicht radieren.</li>
        </ul>
      </div>`,
  });
}

/**
 * Segment-Schalter (wie bei iOS): [ A | B | C ]
 * options = [{ value, label }], onChange(value)
 */
export function segmented(options, value, onChange, { small = false } = {}) {
  const el = document.createElement('div');
  el.className = `segmented${small ? ' segmented-sm' : ''}`;
  el.setAttribute('role', 'radiogroup');
  const set = (v) => {
    for (const b of el.children) {
      const on = b.dataset.value === String(v);
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on);
    }
  };
  for (const o of options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.value = o.value;
    b.setAttribute('role', 'radio');
    b.textContent = o.label;
    b.onclick = () => {
      set(o.value);
      onChange(o.value);
    };
    el.append(b);
  }
  set(value);
  el.setValue = set;
  return el;
}

/** An/Aus-Schalter (wie bei iOS) */
export function toggle(checked, onChange, label = '') {
  const el = document.createElement('label');
  el.className = 'switch';
  el.innerHTML = '<input type="checkbox" role="switch"><span class="switch-track"></span>';
  const input = el.querySelector('input');
  input.checked = checked;
  if (label) input.setAttribute('aria-label', label);
  input.onchange = () => onChange(input.checked);
  el.setValue = (v) => (input.checked = v);
  return el;
}

/**
 * Schieberegler mit Beschriftung + Wert.
 * format(v) → Text für die Anzeige, z.B. "4,5 mm"
 */
/** Schieberegler. hint (optional) = kurze Erklär-Zeile darunter */
export function slider({ label, min, max, step, value, format, onInput, hint = '' }) {
  const el = document.createElement('div');
  el.className = 'slider-row';
  el.innerHTML = `
    <div class="slider-head"><span class="slider-label"></span><span class="slider-value"></span></div>
    <input type="range">${hint ? '<p class="slider-hint"></p>' : ''}`;
  if (hint) el.querySelector('.slider-hint').textContent = hint;
  el.querySelector('.slider-label').textContent = label;
  const out = el.querySelector('.slider-value');
  const input = el.querySelector('input');
  Object.assign(input, { min, max, step, value });
  input.setAttribute('aria-label', label);
  const paint = () => {
    out.textContent = format(Number(input.value));
    const pct = ((input.value - min) / (max - min)) * 100;
    input.style.setProperty('--pct', `${pct}%`);
  };
  input.oninput = () => {
    paint();
    onInput(Number(input.value));
  };
  paint();
  el.setValue = (v) => {
    input.value = v;
    paint();
  };
  return el;
}

/** Zahl deutsch formatieren: 4.5 → "4,5" */
export function de(n, digits = 1) {
  return n.toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

/** HTML-Sonderzeichen entschärfen (Sicherheit!) */
export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
