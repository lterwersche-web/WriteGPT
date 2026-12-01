// ─────────────────────────────────────────────────────────────
// sample.js (Ansicht) – Fenster "Schriftprobe"
// ─────────────────────────────────────────────────────────────
// Man schreibt ein paar Sätze frei auf drei lange Zeilen. Die App misst daraus
// Neigung, Unruhe und Abstände (siehe ../sample.js) und zeigt die Werte als Vorschlag.
// Erst "Übernehmen" stellt die Regler wirklich um.

import { getState, update } from '../state.js';
import { GlyphEditor, isPenSeen, isFingerAllowed, setFingerAllowed } from '../editor.js';
import { icon } from '../icons.js';
import { measureSample, fontSlant } from '../sample.js';
import { STYLES } from '../layout.js';
import { toast, de } from '../ui.js';

const PX_PER_UNIT = 56; // so groß ist eine Schreibzeile auf dem Bildschirm (Oberlinie → Grundlinie)
const LINE_BOX = { top: -1.25, bottom: 0.62 }; // etwas flacher als das Zeichenfeld – man schreibt ja nur Zeilen

const percent = (v) => `${Math.round(v * 100)} %`;
const slantText = (v) => (v === 0 ? 'gerade' : `${Math.abs(v)}° ${v > 0 ? 'rechts' : 'links'}`);
const spacingText = (v) => (Math.abs(v) < 0.005 ? 'normal' : `${v < 0 ? 'enger' : 'weiter'} (${v > 0 ? '+' : '−'}${de(Math.abs(v), 2)})`);

/** Öffnet das Fenster. onApply wird aufgerufen, nachdem die Regler umgestellt wurden. */
export function openSampleDialog({ onApply } = {}) {
  const dlg = document.createElement('dialog');
  dlg.className = 'dialog sample-dialog';
  dlg.innerHTML = `
    <h3>Schriftprobe</h3>
    <div class="sample-write">
      <p class="dialog-body">Schreib zwei, drei Sätze so, wie du <strong>normal</strong> schreibst – zum Beispiel:
        „Heute schreibe ich ganz normal und so sieht meine Schrift aus.“ Nutze ruhig alle Zeilen.</p>
      <div class="sample-lines"></div>
      <p class="sample-error">Bitte etwas mehr schreiben – ein paar Wörter auf jeder Zeile.</p>
      <div class="dialog-actions">
        <button class="btn btn-ghost sample-finger" data-act="finger" aria-pressed="false" title="Mit dem Finger schreiben (ohne Apple Pencil)">${icon('finger')}<span>Finger</span></button>
        <button class="btn" data-act="cancel">Abbrechen</button>
        <button class="btn" data-act="clear">Leeren</button>
        <button class="btn btn-primary" data-act="measure">Auswerten</button>
      </div>
    </div>
    <div class="sample-result" hidden>
      <p class="dialog-body">Das habe ich aus deiner Probe gemessen. Es ist ein Vorschlag – du kannst die Regler danach jederzeit nachstellen.</p>
      <dl class="sample-values"></dl>
      <p class="sample-hint" hidden></p>
      <div class="dialog-actions">
        <button class="btn" data-act="back">Zurück</button>
        <button class="btn btn-primary" data-act="apply">Übernehmen</button>
      </div>
    </div>`;
  document.body.append(dlg);
  dlg.showModal();

  const $ = (sel) => dlg.querySelector(sel);
  // Erst nach showModal() steht die echte Breite fest → jetzt die Schreibzeilen anlegen.
  // Schmale Bildschirme (Handy) bekommen mehr Zeilen, weil dort weniger Wörter in eine Zeile passen.
  const linesEl = $('.sample-lines');
  const hosts = Array.from({ length: linesEl.clientWidth < 520 ? 5 : 3 }, () => {
    const host = document.createElement('div');
    host.className = 'sample-line';
    linesEl.append(host);
    return host;
  });
  const width = Math.max(6, linesEl.clientWidth / PX_PER_UNIT);
  // Die Meldung behält immer ihren Platz (nur unsichtbar) – sonst würden die Schreibzeilen unter dem Stift wegrutschen
  const TOO_LITTLE = $('.sample-error').textContent;
  const showError = (text) => {
    if (text) $('.sample-error').textContent = text;
    $('.sample-error').classList.toggle('visible', !!text);
  };
  // Schalter "Finger": nur zeigen, wenn ein Stift benutzt wurde (sonst schreibt der Finger sowieso)
  const paintFinger = () => {
    const btn = $('[data-act="finger"]');
    btn.hidden = !isPenSeen();
    btn.classList.toggle('active', isFingerAllowed());
    btn.setAttribute('aria-pressed', isFingerAllowed());
  };
  const onFinger = (why) => {
    paintFinger();
    if (why === 'ignored') showError('Dein Finger wird ignoriert, weil hier schon ein Apple Pencil benutzt wurde. Tippe auf „Finger“, um mit dem Finger zu schreiben.');
  };
  const editors = hosts.map((host) => new GlyphEditor(host, { box: { width, ...LINE_BOX }, labels: false, onChange: () => showError(false), onFinger }));
  paintFinger();
  let result = null;

  const close = () => {
    dlg.close();
    dlg.remove();
  };

  const show = () => {
    const { pen, font } = getState();
    const row = (label, before, after) => `<div><dt>${label}</dt><dd><span>${before}</span><i>→</i><strong>${after}</strong></dd></div>`;
    $('.sample-values').innerHTML =
      row('Neigung', slantText(pen.slant ?? 0), slantText(result.slant)) +
      row('Unruhe', percent(pen.jitter), percent(result.jitter)) +
      row('Wortabstand', percent(pen.wordSpacing), percent(result.wordSpacing)) +
      row('Buchstabenabstand', spacingText(pen.letterSpacing), result.letterSpacing === null ? 'bleibt (nicht messbar)' : spacingText(result.letterSpacing));
    const hint = $('.sample-hint');
    hint.hidden = !(result.joined && font.style === 'print');
    hint.textContent = 'Du schreibst verbunden. Der Schreibstil „Halb verbunden“ passt wahrscheinlich besser zu dir (Einstellungen → Schreibstil).';
    $('.sample-write').hidden = true;
    $('.sample-result').hidden = false;
  };

  dlg.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'cancel') close();
    else if (act === 'finger') {
      setFingerAllowed(!isFingerAllowed());
      paintFinger();
      showError(false);
    }
    else if (act === 'clear') editors.forEach((ed) => ed.clear());
    else if (act === 'back') {
      $('.sample-write').hidden = false;
      $('.sample-result').hidden = true;
    } else if (act === 'measure') {
      const { pen, font } = getState();
      result = measureSample(editors.map((ed) => ed.getData()?.strokes ?? []), {
        fontSlant: fontSlant(font),
        spacing: (STYLES[font.style] ?? STYLES.print).spacing,
        variation: pen.variation ?? 0.5,
      });
      if (result) show();
      else showError(TOO_LITTLE);
    } else if (act === 'apply') {
      const patch = { slant: result.slant, jitter: result.jitter, wordSpacing: result.wordSpacing };
      if (result.letterSpacing !== null) patch.letterSpacing = result.letterSpacing;
      update({ pen: { ...getState().pen, ...patch } });
      close();
      toast('Regler eingestellt – schau dir die Vorschau an.', 'success');
      onApply?.();
    }
  });
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
}
