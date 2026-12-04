# Feedback einrichten (einmalig, ca. 15 Minuten)

Damit die Feedback-Knöpfe in WriteGPT erscheinen, brauchst du drei Dinge:

```
WriteGPT (App)  ──►  Zwischendienst (Cloudflare)  ──►  Postfach (privates GitHub-Projekt)
 kennt keinen         kennt den Schlüssel               hier liest du – und Claude – das Feedback
 Schlüssel
```

- **Postfach:** ein privates GitHub-Projekt. Jede Rückmeldung wird dort ein Eintrag („Issue“).
- **Schlüssel:** erlaubt genau eines – in diesem einen Projekt Einträge lesen und schreiben.
- **Zwischendienst:** ein Mini-Programm bei Cloudflare (kostenlos). Nur er kennt den Schlüssel.
  Die App ist öffentlich – läge der Schlüssel dort, könnte ihn jeder auslesen.

> **Wichtig:** Den Schlüssel **nie** in den Chat oder ins Projekt kopieren – nur ins Feld „Secret“ bei Cloudflare.

Solange du das hier nicht gemacht hast, ist in der App nichts vom Feedback zu sehen. Es geht also nichts kaputt.

Die Namen von Knöpfen können bei dir etwas anders heißen – GitHub und Cloudflare bauen ihre Seiten öfter um.
Die Schritte sind am 4.12.2026 mit den Hilfeseiten abgeglichen (Links ganz unten).

---

## 1. Postfach anlegen (GitHub)

1. Auf [github.com](https://github.com) oben rechts auf **+** → **New repository**.
2. **Owner:** `lterwersche-web` · **Repository name:** `WriteGPT-feedback`
3. Sichtbarkeit: **Private** auswählen. ← wichtig, sonst kann jeder das Feedback lesen
4. **Create repository**.

## 2. Schlüssel erzeugen (GitHub)

1. Oben rechts auf dein Profilbild → **Settings**.
2. Links ganz unten: **Developer settings** → **Personal access tokens** → **Fine-grained tokens**.
3. **Generate new token**.
4. **Token name:** `WriteGPT Feedback`
5. **Expiration:** ein Jahr (über „Custom“ ein Datum wählen). Stell dir eine Erinnerung für kurz davor.
6. **Resource owner:** `lterwersche-web`
7. **Repository access:** **Only select repositories** → `WriteGPT-feedback` auswählen.
8. **Permissions** → **Repository permissions** → **Issues** → **Read and write**.
   („Metadata: Read-only“ schaltet GitHub von selbst dazu – das ist richtig so.)
9. **Generate token**.
10. Den Schlüssel kopieren (beginnt mit `github_pat_`). GitHub zeigt ihn **nur dieses eine Mal**.
    Lass den Tab offen, bis Schritt 3 fertig ist.

## 3. Zwischendienst anlegen (Cloudflare)

1. Auf [dash.cloudflare.com](https://dash.cloudflare.com) ein kostenloses Konto anlegen (E-Mail bestätigen).
   Du brauchst keine eigene Domain und keine Kreditkarte.
2. Links im Menü: **Workers & Pages** (steht evtl. unter „Compute“).
3. **Create application** → **Start with Hello World!** (oder „Create Worker“).
4. Name: `writegpt-feedback` → **Deploy**.
5. **Edit code**. Im Editor alles löschen.
6. Den Inhalt der Datei [`feedback-worker/worker.js`](../feedback-worker/worker.js) aus diesem Projekt kopieren
   (auf GitHub die Datei öffnen → Knopf **Copy raw file**) und einfügen → **Deploy**.
7. Zurück zum Worker → **Settings** → **Variables and Secrets** → **Add**. Drei Einträge:

   | Type | Variable name | Value |
   |---|---|---|
   | **Secret** | `GITHUB_TOKEN` | der Schlüssel aus Schritt 2 |
   | Text | `REPO` | `lterwersche-web/WriteGPT-feedback` |
   | Text | `ALLOWED_ORIGIN` | `https://lterwersche-web.github.io` |

   Achte auf die genaue Schreibweise (Großbuchstaben, kein `/` am Ende der Adresse).
8. **Deploy**, damit die Einträge gelten.
9. Oben auf der Seite des Workers steht seine Adresse, etwa `https://writegpt-feedback.DEIN-NAME.workers.dev`.

**Schnelltest:** Öffne diese Adresse im Browser. Steht dort `{"error":"herkunft"}`, ist der Code angekommen.
(Die Meldung ist richtig: Der Dienst nimmt nur Anfragen an, die aus der App kommen.)
Ob die drei Einträge aus Punkt 7 stimmen, zeigt dieser Test **nicht** – das klärt erst das Test-Feedback in Schritt 5.

## 4. Claude das Postfach lesen lassen

1. [github.com/apps/claude/installations/select_target](https://github.com/apps/claude/installations/select_target) öffnen.
2. Dein Konto `lterwersche-web` wählen.
3. Bei **Repository access** das Projekt `WriteGPT-feedback` zusätzlich auswählen → **Save**.

## 5. Claude die Adresse schicken

Schick Claude die Adresse aus Schritt 3.9 (die Adresse ist nicht geheim – der Schlüssel schon).
Claude trägt sie in `js/feedback.js` ein, schickt ein Test-Feedback und prüft, ob es im Postfach ankommt.
Erst dann erscheinen die Feedback-Knöpfe in der App.

---

## Danach

**Feedback ansehen:** [github.com/lterwersche-web/WriteGPT-feedback/issues](https://github.com/lterwersche-web/WriteGPT-feedback/issues)
– neueste oben, filterbar nach den Etiketten `problem`, `idee`, `lob`. Die Daumen sammeln sich als Kommentare
in einem Eintrag „Daumen: Goodnotes-Export“. Erledigt = Eintrag schließen.
GitHub schickt dir dafür keine E-Mail (die Einträge legt technisch „du selbst“ per Schlüssel an) –
schau ab und zu rein, oder sag Claude: „Lies das Feedback“.

**Der Schlüssel läuft ab:** Dann meldet die App „Senden hat nicht geklappt“. Schritt 2 wiederholen und bei
Cloudflare unter **Settings → Variables and Secrets** den Wert von `GITHUB_TOKEN` ersetzen → **Deploy**.

**Der Schlüssel ist jemandem in die Hände gefallen:** Auf GitHub unter **Fine-grained tokens** den Schlüssel
löschen („Delete“/„Revoke“) – ab dann ist er wertlos. Danach wie bei „läuft ab“ einen neuen eintragen.

**Was der Dienst annimmt:** Rückmeldungen mit höchstens 2000 Zeichen. Bei etwa 20 Rückmeldungen und 60 Daumen
pro Stunde (für alle zusammen) bremst er und lehnt den Rest ab.

**Ehrlich dazu – das sind Bremsen, keine Mauern:**
- Die Prüfung „kommt aus deiner App“ hält Browser und normale Nutzer ab. Wer sich auskennt, kann die Herkunft fälschen.
- Die Bremse zählt im Dienst selbst mit. Cloudflare startet bei viel Betrieb aber mehrere Kopien des Dienstes,
  und jede zählt für sich – im Extremfall kommt also mehr durch als 20 pro Stunde.
- Das Schlimmste, was passieren kann: Müll im Postfach. An die App, an deinen Schlüssel oder an andere Projekte
  kommt darüber niemand.
- Wird es mal zu viel: Sag Claude Bescheid (dann kommt die Adresse aus der App, das Feedback ist wieder unsichtbar)
  oder lösch den Worker bei Cloudflare.

**Was nie verschickt wird:** der Text aus „Dein Text“, deine Handschrift, Namen oder Kennungen.
Gesendet werden nur: Art, Feedback-Text, Bereich der App, App-Version, Geräte-Art.

---

Hilfeseiten, mit denen die Schritte abgeglichen sind:
[GitHub – Persönliche Zugriffsschlüssel verwalten](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) ·
[Cloudflare – Worker im Dashboard anlegen](https://developers.cloudflare.com/workers/get-started/dashboard/) ·
[Cloudflare – Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
