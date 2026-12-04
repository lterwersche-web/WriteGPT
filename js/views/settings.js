// ─────────────────────────────────────────────────────────────
// views/settings.js – ⚙️ Einstellungen
// ─────────────────────────────────────────────────────────────

import {
  getState, update, subscribe, exportBackup, importBackup, resetFont,
  allFonts, createFont, switchFont, renameFont, deleteFont,
} from '../state.js';
import { CHAR_SETS, buildSteps, addCustomChars, addCustomPairs } from '../charsets.js';
import { openSampleDialog } from './sample.js';
import { STYLES } from '../layout.js';
import { shareOrDownload } from '../export.js';
import { icon } from '../icons.js';
import { toast, confirmDialog, promptDialog, showGoodnotesGuide, showOnboarding, SHORTCUTS, segmented, toggle, esc } from '../ui.js';
import { feedbackEnabled, openFeedbackDialog } from '../feedback.js';

export const APP_VERSION = '1.7.0';

export function createSettingsView(app) {
  const el = document.createElement('section');
  el.className = 'view view-settings';

  function render() {
    const { font } = getState();
    const steps = buildSteps(font);
    const done = steps.filter((s) => font.glyphs[s.ch]?.[s.variant]).length;

    el.innerHTML = `
      <div class="narrow">
        <header class="page-head"><h1>Einstellungen</h1></header>

        <h2 class="group-title">Meine Schriften</h2>
        <section class="card list font-list">
          ${allFonts()
            .map(
              (f) => `
            <div class="row font-row${f.active ? ' active' : ''}">
              <div class="row-text">
                <strong>${esc(f.name)} ${f.active ? '<span class="chip chip-soft">aktiv</span>' : ''}</strong>
                <span>${f.count} Zeichen gezeichnet</span>
              </div>
              <div class="row-actions">
                ${f.active ? '' : `<button class="btn btn-sm" data-act="font-use" data-id="${esc(f.id)}">Verwenden</button>`}
                <button class="btn btn-icon btn-ghost" data-act="font-rename" data-id="${esc(f.id)}" aria-label="Umbenennen">${icon('pen')}</button>
                <button class="btn btn-icon btn-ghost danger-text" data-act="font-delete" data-id="${esc(f.id)}" aria-label="Löschen">${icon('trash')}</button>
              </div>
            </div>`,
            )
            .join('')}
          <div class="row">
            <div class="row-text"><strong>Neue Schrift anlegen</strong><span>Z.B. Druck- und Schreibschrift – oder für Geschwister am selben iPad</span></div>
            <button class="btn btn-sm" data-act="font-new">${icon('plus')}<span>Neu</span></button>
          </div>
        </section>

        <h2 class="group-title">Aktive Schrift: ${esc(font.name ?? 'Meine Schrift')}</h2>
        <section class="card list">
          <div class="row row-stack">
            <div class="row-text"><strong>Schreibstil</strong><span>Wie die App deine Buchstaben zusammensetzt</span></div>
            <div class="slot-style"></div>
          </div>
          <div class="row">
            <div class="row-text"><strong>Varianten pro Zeichen</strong><span>Mehr Varianten = natürlicheres Schriftbild</span></div>
            <div class="slot-variants"></div>
          </div>
          <div class="row">
            <div class="row-text"><strong>Automatisch ausrichten</strong><span>Rückt Buchstaben auf die Grundlinie, gleicht Ausreißer bei der Größe an und entfernt verirrte Mini-Striche</span></div>
            <div class="slot-autofix"></div>
          </div>
          <div class="slot-sets"></div>
          <div class="row">
            <div class="row-text"><strong>Schriftprobe</strong><span>Ein paar Sätze frei schreiben – die App stellt Neigung, Unruhe und Abstände passend zu dir ein</span></div>
            <button class="btn btn-sm" data-act="measure-sample">Ausmessen</button>
          </div>
          <div class="row">
            <div class="row-text"><strong>Fortschritt</strong><span>${done} von ${steps.length} Zeichnungen fertig</span></div>
            <button class="btn btn-sm" data-act="font">${icon('pen')}<span>${done < steps.length ? 'Weiterzeichnen' : 'Ansehen'}</span></button>
          </div>
        </section>

        <h2 class="group-title">Daten &amp; Backup</h2>
        <section class="card list">
          <div class="row">
            <div class="row-text"><strong>Backup speichern</strong><span>Sichert deine Schrift als Datei – z.B. in iCloud Drive</span></div>
            <button class="btn btn-sm" data-act="backup">${icon('download')}<span>Speichern</span></button>
          </div>
          <div class="row">
            <div class="row-text"><strong>Backup laden</strong><span>Stellt eine gesicherte Schrift wieder her</span></div>
            <label class="btn btn-sm">${icon('upload')}<span>Datei wählen</span><input type="file" accept=".json,application/json" hidden></label>
          </div>
          <div class="row">
            <div class="row-text"><strong class="danger-text">Zeichnungen zurücksetzen</strong><span>Entfernt alle Buchstaben der aktiven Schrift (Name bleibt)</span></div>
            <button class="btn btn-sm btn-danger-soft" data-act="reset">${icon('trash')}<span>Zurücksetzen</span></button>
          </div>
        </section>
        <p class="group-note">Alles bleibt auf deinem Gerät – nichts wird hochgeladen. Tipp: Mach ab und zu ein Backup, falls du den Browser-Verlauf löschst.</p>

        <h2 class="group-title">App auf den Home-Bildschirm</h2>
        <section class="card install-card">
          <ol class="install-steps">
            <li><span class="step-num">1</span><div>Öffne WriteGPT in <strong>Safari</strong> auf deinem iPad.</div></li>
            <li><span class="step-num">2</span><div>Tippe oben auf das Teilen-Symbol <span class="inline-icon">${icon('share')}</span>.</div></li>
            <li><span class="step-num">3</span><div>Wähle <strong>„Zum Home-Bildschirm“</strong> – fertig! Die App funktioniert dann auch offline.</div></li>
          </ol>
        </section>

        <h2 class="group-title">So kommt der Text in Goodnotes</h2>
        <section class="card install-card">
          <ol class="install-steps">
            <li><span class="step-num">${icon('pen')}</span><div><strong>In Goodnotes öffnen:</strong> Der blaue Knopf unter „Schreiben“ speichert deine Seite als Goodnotes-Datei mit echter Tinte. In Goodnotes kannst du sie radieren und mit dem Lasso verschieben.
              <button class="btn btn-ghost btn-xs link-btn" data-act="gn-tip">So geht's ${icon('right')}</button></div></li>
            <li><span class="step-num">${icon('more')}</span><div><strong>Kopieren, PNG und PDF</strong> findest du unter „Mehr“ – die kann Goodnotes nicht radieren. Radiere dafür vorher hier in WriteGPT.</div></li>
          </ol>
        </section>

        <h2 class="group-title">Tastenkürzel</h2>
        <section class="card list">
          ${SHORTCUTS.map(([keys, what]) => `<div class="row shortcut-row"><span>${esc(what)}</span><kbd class="kbd-wide">${esc(keys)}</kbd></div>`).join('')}
        </section>
        <p class="group-note">Für iPad mit Tastatur (Magic Keyboard), Mac und PC. Auf Windows statt ⌘ die Strg-Taste.</p>

        <h2 class="group-title">Hilfe</h2>
        <section class="card list">
          <div class="row">
            <div class="row-text"><strong>Kurzanleitung</strong><span>In 3 Schritten zur Handschrift in Goodnotes</span></div>
            <button class="btn btn-sm" data-act="onboarding">${icon('info')}<span>Zeigen</span></button>
          </div>
          ${
            feedbackEnabled()
              ? `<div class="row">
            <div class="row-text"><strong>Feedback geben</strong><span>Sag, was nervt oder fehlt</span></div>
            <button class="btn btn-sm" data-act="feedback">${icon('chat')}<span>Schreiben</span></button>
          </div>`
              : ''
          }
        </section>

        <p class="about">WriteGPT · Version ${esc(APP_VERSION)}</p>
      </div>`;

    el.querySelector('.slot-style').append(
      segmented(
        Object.entries(STYLES).map(([value, s]) => ({ value, label: s.label })),
        font.style,
        (v) => setFont({ style: v }),
      ),
    );
    el.querySelector('.slot-variants').append(
      segmented([1, 2, 3, 4, 5].map((v) => ({ value: v, label: `${v}×` })), font.variants, (v) => setFont({ variants: Number(v) }), { small: true }),
    );

    el.querySelector('.slot-autofix').append(
      toggle(font.autoFix !== false, (v) => setFont({ autoFix: v }), 'Automatisch ausrichten'),
    );

    const sets = el.querySelector('.slot-sets');
    for (const set of CHAR_SETS.filter((s) => !s.required)) {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<div class="row-text"><strong>${set.name}</strong><span class="set-chars">${esc([...set.chars].join(' '))}</span></div>`;
      row.append(toggle(!!font.sets[set.id], (v) => setFont({ sets: { ...getState().font.sets, [set.id]: v } }), set.name));
      sets.append(row);
    }
    // Eigene Zeichen und eigene Paare: alles, was in keinem Set steht. Antippen entfernt den Eintrag wieder aus der Liste.
    const custom = [...(font.custom ?? '')];
    const pairs = font.customPairs ?? [];
    const chip = (text, act, i) => `<button class="chip chip-del" data-act="${act}" data-id="${i}" aria-label="${esc(text)} entfernen">${esc(text)}<i>×</i></button>`;
    const customRow = document.createElement('div');
    customRow.className = 'row';
    customRow.innerHTML = `
      <div class="row-text"><strong>Eigene Zeichen &amp; Paare</strong>
        ${custom.length || pairs.length
          ? `<span class="custom-chars">${custom.map((ch, i) => chip(ch, 'custom-del', i)).join('')}${pairs.map((p, i) => chip(p, 'pair-del', i)).join('')}</span>`
          : '<span>Fehlt dir ein Zeichen oder ein verbundenes Paar wie „tz“? Füg es hier hinzu und zeichne es.</span>'}
      </div>
      <button class="btn btn-sm" data-act="custom-add">${icon('plus')}<span>Hinzufügen</span></button>`;
    sets.append(customRow);

    el.querySelector('input[type="file"]').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        importBackup(await file.text());
        toast('Backup geladen!', 'success');
        render();
      } catch (err) {
        toast(err.message || 'Datei konnte nicht gelesen werden.', 'error', 4000);
      }
    });
  }

  function setFont(patch) {
    update({ font: { ...getState().font, ...patch, configured: true } });
    render();
  }

  el.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const id = btn.dataset.id;
    if (act === 'font') app.navigate('schrift');
    else if (act === 'onboarding') showOnboarding();
    else if (act === 'feedback') openFeedbackDialog({ where: 'einstellungen', version: APP_VERSION });
    else if (act === 'measure-sample') openSampleDialog();
    else if (act === 'custom-add') {
      const text = await promptDialog({ title: 'Eigene Zeichen & Paare', message: 'Tippe ein, was dir fehlt – mit Leerzeichen getrennt. Ein einzelnes Zeichen wird ein eigenes Zeichen, 2–3 Buchstaben zusammen (z.B. tz) werden ein verbundenes Paar.', placeholder: 'z.B. ∑ ✓ tz ng', confirm: 'Hinzufügen' });
      if (!text) return;
      const font = getState().font;
      const custom = addCustomChars(font, text);
      const customPairs = addCustomPairs(font, text);
      if (custom === (font.custom ?? '') && customPairs.length === (font.customPairs ?? []).length) return toast('Das gibt es alles schon.', 'info');
      setFont({ custom, customPairs });
      toast('Hinzugefügt – jetzt unter „Meine Schrift“ zeichnen.', 'success');
    } else if (act === 'pair-del') {
      // wie bei eigenen Zeichen: nur aus der Liste nehmen (das Paar wird dann nicht mehr eingesetzt)
      setFont({ customPairs: (getState().font.customPairs ?? []).filter((_, i) => i !== Number(id)) });
    } else if (act === 'custom-del') {
      // Nur aus der Zeichen-Liste nehmen – eine fertige Zeichnung bleibt gespeichert
      setFont({ custom: [...getState().font.custom].filter((_, i) => i !== Number(id)).join('') });
    }
    else if (act === 'font-new') {
      const name = await promptDialog({ title: 'Neue Schrift', message: 'Wie soll die Schrift heißen?', placeholder: 'z.B. Schreibschrift', confirm: 'Anlegen' });
      if (!name) return;
      createFont(name);
      toast(`„${name}“ angelegt – jetzt einrichten!`, 'success');
      app.navigate('schrift');
    } else if (act === 'font-use') {
      switchFont(id);
      toast(`„${getState().font.name}“ ist jetzt aktiv.`, 'success');
      render();
    } else if (act === 'font-rename') {
      const current = allFonts().find((f) => f.id === id);
      const name = await promptDialog({ title: 'Schrift umbenennen', value: current?.name ?? '', confirm: 'Speichern' });
      if (!name) return;
      renameFont(id, name);
      render();
    } else if (act === 'font-delete') {
      const target = allFonts().find((f) => f.id === id);
      const ok = await confirmDialog({
        title: `„${target?.name}“ löschen?`,
        message: 'Alle Zeichnungen dieser Schrift werden entfernt. Das kann man nicht rückgängig machen – außer du hast ein Backup.',
        confirm: 'Löschen',
        danger: true,
      });
      if (!ok) return;
      deleteFont(id);
      toast('Schrift gelöscht.', 'success');
      render();
    }
    else if (act === 'gn-tip') showGoodnotesGuide();
    else if (act === 'backup') {
      const d = new Date().toISOString().slice(0, 10);
      const file = new File([exportBackup()], `WriteGPT Backup ${d}.json`, { type: 'application/json' });
      const result = await shareOrDownload([file]);
      if (result !== 'cancelled') toast('Backup erstellt.', 'success');
    } else if (act === 'reset') {
      const ok = await confirmDialog({
        title: 'Zeichnungen wirklich zurücksetzen?',
        message: 'Alle gezeichneten Buchstaben werden entfernt. Das kann man nicht rückgängig machen – außer du hast ein Backup.',
        confirm: 'Löschen',
        danger: true,
      });
      if (ok) {
        resetFont();
        toast('Zeichnungen zurückgesetzt.', 'success');
        render();
      }
    }
  });

  subscribe((state, patch) => {
    if (('font' in patch || 'fontLibrary' in patch) && app.isVisible('einstellungen') && !el.contains(document.activeElement)) render();
  });

  return {
    el,
    show: render,
    hide() {},
  };
}
