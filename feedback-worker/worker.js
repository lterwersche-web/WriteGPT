// ─────────────────────────────────────────────────────────────
// worker.js – Zwischendienst für Feedback (läuft bei Cloudflare, NICHT in der App)
//
// Was er tut: Die App schickt eine Rückmeldung hierher. Der Dienst prüft sie und legt sie als
// Eintrag („Issue“) im privaten GitHub-Projekt ab – das ist das Feedback-Postfach.
//
// Warum es ihn gibt: Zum Schreiben ins Postfach braucht man einen geheimen Schlüssel.
// Die App ist öffentlich, dort könnte ihn jeder auslesen. Dieser Dienst ist der EINZIGE Ort,
// der den Schlüssel kennt.
//
// Drei Einstellungen (bei Cloudflare eintragen, siehe docs/feedback-einrichten.md):
//   GITHUB_TOKEN    geheimer Schlüssel für das Postfach (als „Secret“!)
//   REPO            das Postfach, z.B. "name/WriteGPT-feedback"
//   ALLOWED_ORIGIN  Adresse der App, z.B. "https://name.github.io" – nur von dort wird angenommen
//
// Wichtig: Der Text einer Rückmeldung ist fremder Text. Er wird nur abgelegt, nie ausgeführt.
// ─────────────────────────────────────────────────────────────

export const KINDS = ['problem', 'idee', 'lob', 'daumen-hoch', 'daumen-runter'];
export const WHERE = ['schreiben', 'schrift', 'einstellungen', 'goodnotes-export'];
export const DEVICES = ['ipad', 'iphone', 'mac', 'android', 'windows', 'sonstiges'];

const TITLES = { problem: 'Problem', idee: 'Idee', lob: 'Lob' };
const THUMBS = { 'daumen-hoch': '👍', 'daumen-runter': '👎' };
const MAX_CHARS = 4096; // so lang darf die ganze Anfrage höchstens sein
const MAX_BYTES = MAX_CHARS * 4; // ein Zeichen braucht höchstens 4 Bytes – mehr lesen wir gar nicht erst ein
const HOUR = 3600_000;
// Bremse gegen Flut: höchstens so viele pro Stunde (alle Nutzer zusammen)
const MAX_FEEDBACK_PER_HOUR = 20;
const MAX_THUMBS_PER_HOUR = 60;

// Bremse im Dienst selbst: die Zeitpunkte der Anfragen, die er in der letzten Stunde zu GitHub durchgelassen hat.
// Sie greift sofort. Erst bei GitHub nachzuzählen reicht nicht: Kommen viele Anfragen gleichzeitig,
// sehen alle noch den alten Stand und rutschen zusammen durch.
// shortcut: zählt nur in dieser laufenden Kopie des Dienstes (Cloudflare startet bei Bedarf mehrere) – GitHub zählt
// deshalb als zweite Bremse weiter. Bei echtem Missbrauch: bei Cloudflare „Rate Limiting“ für den Worker einschalten.
const BRAKE = { feedback: [], thumb: [], creating: false };

/** Ist in dieser Stunde noch Platz? Wenn ja, zählt die Anfrage gleich mit. */
function takeSlot(times, max) {
  const now = Date.now();
  while (times.length && now - times[0] >= HOUR) times.shift(); // älter als eine Stunde zählt nicht mehr
  if (times.length >= max) return false;
  times.push(now);
  return true;
}

export default { fetch: (request, env) => handle(request, env) };

/** Nimmt eine Anfrage an und antwortet. fetchImpl und brake sind nur für die Tests austauschbar. */
export async function handle(request, env, fetchImpl = fetch, brake = BRAKE) {
  // 1) Nur von der eigenen App. (Kein Schutz gegen Profis – die können die Herkunft fälschen. Dafür gibt es die Bremse.)
  const origin = request.headers.get('Origin');
  if (!env.ALLOWED_ORIGIN || origin !== env.ALLOWED_ORIGIN) return reply(403, 'herkunft');
  const cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };

  // 2) Der Browser fragt vorab mit OPTIONS, ob er senden darf
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { ...cors, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' },
    });
  }
  if (request.method !== 'POST') return reply(405, 'methode', { ...cors, Allow: 'POST, OPTIONS' });

  // 3) Inhalt prüfen – erst die Größe, dann jedes Feld
  const raw = await readLimited(request, MAX_BYTES);
  if (raw === null || raw.length > MAX_CHARS) return reply(413, 'zu-gross', cors);
  const data = parse(raw);
  if (!data) return reply(400, 'ungueltig', cors);

  // 4) Ins Postfach legen
  if (!env.GITHUB_TOKEN || !env.REPO) return reply(502, 'postfach', cors);
  const thumb = data.kind in THUMBS;
  // Wichtig: Diese Prüfung steht VOR dem ersten „await“ – so kann sich keine zweite Anfrage dazwischenschieben.
  const free = thumb ? takeSlot(brake.thumb, MAX_THUMBS_PER_HOUR) : takeSlot(brake.feedback, MAX_FEEDBACK_PER_HOUR);
  if (!free) return reply(429, 'zu-viel', cors);
  const github = (method, path, body) => githubCall(env, fetchImpl, method, path, body);
  try {
    const done = thumb ? await addThumb(github, data, brake) : await addFeedback(github, data);
    return done ? new Response(null, { status: 204, headers: cors }) : reply(429, 'zu-viel', cors);
  } catch (err) {
    // Nur ins eigene Protokoll (Cloudflare) – nach außen geht weder der Schlüssel noch GitHubs Antwort
    console.error('Postfach nicht erreichbar:', err?.message?.startsWith('GitHub ') ? err.message : 'Netzfehler');
    return reply(502, 'postfach', cors);
  }
}

/** Antwort mit kurzem Fehler-Namen, z.B. {"error":"ungueltig"} */
function reply(status, error, headers = {}) {
  return new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

/** Liest den Inhalt der Anfrage – bricht ab, sobald er größer als max Bytes wird (→ null) */
async function readLimited(request, max) {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > max) {
      reader.cancel().catch(() => {});
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** Prüft jedes Feld. Gibt die sauberen Angaben zurück – oder null, wenn etwas nicht stimmt. */
function parse(raw) {
  let d;
  try {
    d = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!d || typeof d !== 'object') return null;
  if (!KINDS.includes(d.kind) || !WHERE.includes(d.where) || !DEVICES.includes(d.device)) return null;
  if (typeof d.version !== 'string' || !/^\d{1,3}(\.\d{1,3}){1,2}$/.test(d.version)) return null;
  if (typeof d.text !== 'string') return null;
  const text = d.text.trim();
  // Daumen haben keinen Text, alles andere 3 bis 2000 Zeichen
  if (d.kind in THUMBS ? text !== '' : text.length < 3 || text.length > 2000) return null;
  return { kind: d.kind, where: d.where, device: d.device, version: d.version, text };
}

/** Ein Aufruf bei GitHub. Alles außer „hat geklappt“ wird zum Fehler. */
async function githubCall(env, fetchImpl, method, path, body) {
  const res = await fetchImpl(`https://api.github.com/repos/${env.REPO}/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'writegpt-feedback',
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  return res.json();
}

/** Problem / Idee / Lob → neuer Eintrag. false = Bremse hat gegriffen. */
async function addFeedback(github, { kind, text, where, version, device }) {
  const latest = await github('GET', `issues?state=all&sort=created&direction=desc&per_page=${MAX_FEEDBACK_PER_HOUR}`);
  const oldest = latest[MAX_FEEDBACK_PER_HOUR - 1];
  if (oldest && Date.now() - new Date(oldest.created_at).getTime() < HOUR) return false;
  // Titel: eine Zeile, höchstens 60 Zeichen ([...] zählt ganze Zeichen – so wird kein Emoji halbiert)
  const short = [...text.replace(/\s+/g, ' ')].slice(0, 60).join('');
  // Der Text steht in einem „Kasten“ (~~~~). Darin wird nichts ausgeführt: keine Links, keine @Erwähnungen, keine Bilder.
  // Damit er den Kasten nicht selbst schließen kann, werden ~~~ darin entschärft.
  const safe = text.replace(/~{3,}/g, '~ ~ ~');
  await github('POST', 'issues', {
    title: `[${TITLES[kind]}] ${short}`,
    labels: [kind],
    body: `~~~~text\n${safe}\n~~~~\n\n\`${where} · ${version} · ${device}\``,
  });
  return true;
}

/** Daumen → Kommentar in EINEM Sammel-Eintrag (sonst gäbe es hunderte Einträge). false = Bremse. */
async function addThumb(github, { kind, version, device }, brake) {
  let [issue] = await github('GET', 'issues?labels=daumen&state=open&per_page=1');
  if (!issue) {
    // Legt gerade eine andere Anfrage den Sammel-Eintrag an? Dann nicht noch einen – sonst gäbe es viele davon.
    if (brake.creating) return false;
    brake.creating = true;
    try {
      issue = await github('POST', 'issues', {
        title: 'Daumen: Goodnotes-Export',
        labels: ['daumen'],
        body: 'Sammel-Eintrag: Jeder Kommentar ist ein Daumen nach einem Goodnotes-Export.',
      });
    } finally {
      brake.creating = false;
    }
  }
  const since = new Date(Date.now() - HOUR).toISOString();
  const recent = await github('GET', `issues/${issue.number}/comments?since=${encodeURIComponent(since)}&per_page=${MAX_THUMBS_PER_HOUR}`);
  if (recent.length >= MAX_THUMBS_PER_HOUR) return false;
  await github('POST', `issues/${issue.number}/comments`, { body: `${THUMBS[kind]} · ${version} · ${device}` });
  return true;
}
