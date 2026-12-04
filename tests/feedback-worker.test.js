import { test } from 'node:test';
import assert from 'node:assert/strict';

// Der Dienst schreibt bei Fehlern eine Zeile ins Protokoll – in den Tests stört das nur.
console.error = () => {};

const ENV = { GITHUB_TOKEN: 'geheim-123', REPO: 'besitzer/postfach', ALLOWED_ORIGIN: 'https://app.example' };
const API = 'https://api.github.com/repos/besitzer/postfach/';
const GOOD = { kind: 'problem', text: 'Der Export hängt', where: 'schreiben', version: '1.8.0', device: 'ipad' };
const minutesAgo = (m) => new Date(Date.now() - m * 60_000).toISOString();

/** Ein nachgebautes GitHub: merkt sich jede Anfrage und antwortet wie das echte (nur das, was der Dienst braucht) */
function fakeGithub({ issues = [], thumbsIssue = null, comments = [], status = 200 } = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ method, url, headers: init.headers ?? {}, body: init.body ? JSON.parse(init.body) : null });
    const answer = (data, code = 200) => new Response(JSON.stringify(data), { status: code });
    if (status !== 200) return answer({ message: 'Bad credentials – GEHEIMER-GITHUB-TEXT' }, status);
    const path = url.slice(API.length);
    if (method === 'GET' && /^issues\/\d+\/comments\?/.test(path)) return answer(comments);
    if (method === 'GET' && path.startsWith('issues?labels=daumen')) return answer(thumbsIssue ? [thumbsIssue] : []);
    if (method === 'GET' && path.startsWith('issues?')) return answer(issues);
    if (method === 'POST' && path === 'issues') return answer({ number: 12 }, 201);
    if (method === 'POST' && /^issues\/\d+\/comments$/.test(path)) return answer({ id: 1 }, 201);
    return answer({ message: 'Not Found' }, 404);
  };
  return { fetchImpl, calls };
}

/** Baut eine Anfrage, wie sie die App schickt */
const post = (body, { origin = ENV.ALLOWED_ORIGIN, method = 'POST' } = {}) =>
  new Request('https://dienst.example/', {
    method,
    headers: { 'Content-Type': 'application/json', ...(origin && { Origin: origin }) },
    body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });

const worker = await import('../feedback-worker/worker.js');
const { KINDS, WHERE, DEVICES } = worker;
// Der Dienst zählt selbst mit (Bremse). Damit sich die Tests nicht gegenseitig ausbremsen, bekommt jeder Aufruf
// eine frische Zählung – außer ein Test gibt bewusst eine gemeinsame mit.
const freshBrake = () => ({ feedback: [], thumb: [], creating: false });
const handle = (request, env, fetchImpl, brake = freshBrake()) => worker.handle(request, env, fetchImpl, brake);
const posts = (calls) => calls.filter((c) => c.method === 'POST');
const errorOf = async (res) => (await res.json()).error;

test('Listen der erlaubten Werte', () => {
  assert.deepEqual(KINDS, ['problem', 'idee', 'lob', 'daumen-hoch', 'daumen-runter']);
  assert.deepEqual(WHERE, ['schreiben', 'schrift', 'einstellungen', 'goodnotes-export']);
  assert.deepEqual(DEVICES, ['ipad', 'iphone', 'mac', 'android', 'windows', 'sonstiges']);
});

test('gültiges Problem → 204 und genau ein neuer Eintrag im Postfach', async () => {
  const gh = fakeGithub();
  const res = await handle(post(GOOD), ENV, gh.fetchImpl);
  assert.equal(res.status, 204);
  assert.equal(posts(gh.calls).length, 1);
  const call = posts(gh.calls)[0];
  assert.equal(call.url, API + 'issues');
  assert.equal(call.body.title, '[Problem] Der Export hängt');
  assert.deepEqual(call.body.labels, ['problem']);
  assert.ok(call.body.body.includes('Der Export hängt'));
  assert.ok(call.body.body.includes('`schreiben · 1.8.0 · ipad`'));
  assert.equal(call.headers.Authorization, 'Bearer geheim-123');
  assert.equal(call.headers['User-Agent'], 'writegpt-feedback');
  assert.equal(call.headers.Accept, 'application/vnd.github+json');
  assert.equal(call.headers['X-GitHub-Api-Version'], '2022-11-28');
});

test('Idee und Lob bekommen ihr Etikett und ihren Titel-Anfang', async () => {
  for (const [kind, prefix] of [['idee', '[Idee] '], ['lob', '[Lob] ']]) {
    const gh = fakeGithub();
    assert.equal((await handle(post({ ...GOOD, kind }), ENV, gh.fetchImpl)).status, 204);
    const { body } = posts(gh.calls)[0];
    assert.ok(body.title.startsWith(prefix), body.title);
    assert.deepEqual(body.labels, [kind]);
  }
});

test('fieser Text: bleibt im Kasten, Titel ist kurz und einzeilig', async () => {
  const gh = fakeGithub();
  const text = '# Titel\n@jemand <img src=x>\n~~~\nende ' + 'ä'.repeat(100);
  assert.equal((await handle(post({ ...GOOD, text }), ENV, gh.fetchImpl)).status, 204);
  const { title, body } = posts(gh.calls)[0].body;
  assert.ok(!/[\r\n]/.test(title));
  assert.ok(title.startsWith('[Problem] # Titel @jemand'));
  assert.ok([...title.slice('[Problem] '.length)].length <= 60);
  assert.ok(body.startsWith('~~~~text\n'));
  assert.ok(body.includes('~ ~ ~'));
  const inside = body.slice('~~~~text\n'.length, body.lastIndexOf('\n~~~~'));
  assert.ok(!inside.includes('~~~'), 'zwischen den Zäunen darf kein ~~~ stehen');
  assert.ok(inside.includes('@jemand <img src=x>'));
});

test('Titel schneidet ein Emoji nicht in der Mitte durch', async () => {
  const gh = fakeGithub();
  await handle(post({ ...GOOD, text: 'x'.repeat(59) + '😀😀' }), ENV, gh.fetchImpl);
  const { title } = posts(gh.calls)[0].body;
  assert.equal(title, '[Problem] ' + 'x'.repeat(59) + '😀');
});

test('Textlänge: 3 bis 2000 Zeichen', async () => {
  const status = async (text) => (await handle(post({ ...GOOD, text }), ENV, fakeGithub().fetchImpl)).status;
  assert.equal(await status('a'.repeat(2000)), 204);
  assert.equal(await status('a'.repeat(2001)), 400);
  assert.equal(await status('abc'), 204);
  assert.equal(await status('ab'), 400);
  assert.equal(await status('     '), 400);
  assert.equal(await status('  ab  '), 400);
});

test('ungültige Angaben → 400 und kein Aufruf bei GitHub', async () => {
  const bad = [
    { ...GOOD, kind: 'werbung' },
    { ...GOOD, where: 'irgendwo' },
    { ...GOOD, device: 'toaster' },
    { ...GOOD, version: '1.8.0; drop' },
    { ...GOOD, version: 180 },
    { ...GOOD, text: 12345 },
    { kind: 'problem', text: 'Der Export hängt', where: 'schreiben', version: '1.8.0' },
    '{"kind": "problem", ',
    'null',
    '[1,2,3]',
    '"hallo"',
  ];
  for (const body of bad) {
    const gh = fakeGithub();
    const res = await handle(post(body), ENV, gh.fetchImpl);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(await errorOf(res), 'ungueltig');
    assert.equal(gh.calls.length, 0);
  }
});

test('zu große Anfrage → 413', async () => {
  for (const size of [5000, 200_000]) {
    const gh = fakeGithub();
    const res = await handle(post({ ...GOOD, text: 'a'.repeat(size) }), ENV, gh.fetchImpl);
    assert.equal(res.status, 413);
    assert.equal(await errorOf(res), 'zu-gross');
    assert.equal(gh.calls.length, 0);
  }
});

test('2000 Zeichen mit Umlauten und Emoji sind NICHT zu groß (Zeichen zählen, nicht Bytes)', async () => {
  const res = await handle(post({ ...GOOD, text: '€'.repeat(2000) }), ENV, fakeGithub().fetchImpl);
  assert.equal(res.status, 204);
});

test('falsche oder fehlende Herkunft → 403 und kein Aufruf bei GitHub', async () => {
  for (const origin of ['https://boese.example', 'https://app.example.boese.example', 'null', null]) {
    const gh = fakeGithub();
    const res = await handle(post(GOOD, { origin }), ENV, gh.fetchImpl);
    assert.equal(res.status, 403, String(origin));
    assert.equal(await errorOf(res), 'herkunft');
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal(gh.calls.length, 0);
  }
});

test('Dienst ohne eingestellte Herkunft lässt niemanden durch', async () => {
  const res = await handle(post(GOOD, { origin: null }), { ...ENV, ALLOWED_ORIGIN: undefined }, fakeGithub().fetchImpl);
  assert.equal(res.status, 403);
});

test('GET → 405', async () => {
  const gh = fakeGithub();
  const res = await handle(post(null, { method: 'GET' }), ENV, gh.fetchImpl);
  assert.equal(res.status, 405);
  assert.equal(gh.calls.length, 0);
});

test('OPTIONS (Vorab-Frage des Browsers) → 204 mit den Erlaubnis-Kopfzeilen', async () => {
  const res = await handle(post(null, { method: 'OPTIONS' }), ENV, fakeGithub().fetchImpl);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://app.example');
  assert.equal(res.headers.get('Access-Control-Allow-Methods'), 'POST, OPTIONS');
  assert.equal(res.headers.get('Access-Control-Allow-Headers'), 'Content-Type');
  assert.equal(res.headers.get('Vary'), 'Origin');
});

test('Bremse: 20 Einträge in den letzten 10 Minuten → 429, nichts wird angelegt', async () => {
  const gh = fakeGithub({ issues: Array.from({ length: 20 }, (_, i) => ({ number: i, created_at: minutesAgo(10 - i / 4) })) });
  const res = await handle(post(GOOD), ENV, gh.fetchImpl);
  assert.equal(res.status, 429);
  assert.equal(await errorOf(res), 'zu-viel');
  assert.equal(posts(gh.calls).length, 0);
  assert.ok(gh.calls[0].url.includes('issues?state=all&sort=created&direction=desc&per_page=20'));
});

test('Bremse greift nicht, wenn der 20. Eintrag älter als eine Stunde ist – oder es weniger als 20 gibt', async () => {
  const old = Array.from({ length: 20 }, (_, i) => ({ number: i, created_at: minutesAgo(i === 19 ? 120 : i) }));
  assert.equal((await handle(post(GOOD), ENV, fakeGithub({ issues: old }).fetchImpl)).status, 204);
  const few = Array.from({ length: 19 }, (_, i) => ({ number: i, created_at: minutesAgo(1) }));
  assert.equal((await handle(post(GOOD), ENV, fakeGithub({ issues: few }).fetchImpl)).status, 204);
});

const THUMB = { kind: 'daumen-hoch', text: '', where: 'goodnotes-export', version: '1.8.0', device: 'ipad' };

test('Daumen hoch: landet als Kommentar im vorhandenen Sammel-Eintrag', async () => {
  const gh = fakeGithub({ thumbsIssue: { number: 7 } });
  assert.equal((await handle(post(THUMB), ENV, gh.fetchImpl)).status, 204);
  assert.equal(posts(gh.calls).length, 1);
  assert.equal(posts(gh.calls)[0].url, API + 'issues/7/comments');
  assert.equal(posts(gh.calls)[0].body.body, '👍 · 1.8.0 · ipad');
  assert.ok(gh.calls[0].url.includes('issues?labels=daumen&state=open&per_page=1'));
});

test('Daumen runter → 👎', async () => {
  const gh = fakeGithub({ thumbsIssue: { number: 7 } });
  await handle(post({ ...THUMB, kind: 'daumen-runter' }), ENV, gh.fetchImpl);
  assert.equal(posts(gh.calls)[0].body.body, '👎 · 1.8.0 · ipad');
});

test('Daumen ohne Sammel-Eintrag: erst den Eintrag anlegen, dann der Kommentar', async () => {
  const gh = fakeGithub();
  assert.equal((await handle(post(THUMB), ENV, gh.fetchImpl)).status, 204);
  const [first, second] = posts(gh.calls);
  assert.equal(first.url, API + 'issues');
  assert.equal(first.body.title, 'Daumen: Goodnotes-Export');
  assert.deepEqual(first.body.labels, ['daumen']);
  assert.equal(second.url, API + 'issues/12/comments');
  assert.equal(posts(gh.calls).length, 2);
});

test('Daumen mit Text → 400', async () => {
  const gh = fakeGithub({ thumbsIssue: { number: 7 } });
  assert.equal((await handle(post({ ...THUMB, text: 'Werbung' }), ENV, gh.fetchImpl)).status, 400);
  assert.equal(gh.calls.length, 0);
});

test('Bremse für Daumen: 60 in der letzten Stunde → 429', async () => {
  const gh = fakeGithub({ thumbsIssue: { number: 7 }, comments: Array.from({ length: 60 }, (_, i) => ({ id: i })) });
  const res = await handle(post(THUMB), ENV, gh.fetchImpl);
  assert.equal(res.status, 429);
  assert.equal(posts(gh.calls).length, 0);
  const url = gh.calls.find((c) => c.url.includes('/comments?')).url;
  const since = new Date(decodeURIComponent(url.match(/since=([^&]+)/)[1])).getTime();
  assert.ok(Math.abs(Date.now() - 3600_000 - since) < 5000, 'since = vor einer Stunde');
  assert.ok(url.includes('per_page=60'));
});

test('GitHub lehnt ab (z.B. Schlüssel abgelaufen) → 502, ohne Schlüssel oder GitHub-Text zu verraten', async () => {
  for (const body of [GOOD, THUMB]) {
    const gh = fakeGithub({ status: 401 });
    const res = await handle(post(body), ENV, gh.fetchImpl);
    assert.equal(res.status, 502);
    const text = await res.text();
    assert.equal(text, '{"error":"postfach"}');
    assert.ok(!text.includes('geheim-123') && !text.includes('GEHEIMER-GITHUB-TEXT'));
  }
});

test('Netzfehler zu GitHub → 502', async () => {
  const res = await handle(post(GOOD), ENV, async () => { throw new TypeError('fetch failed: geheim-123'); });
  assert.equal(res.status, 502);
  assert.equal(await res.text(), '{"error":"postfach"}');
});

test('Schlüssel oder Postfach nicht eingestellt → 502, kein Aufruf', async () => {
  for (const env of [{ ...ENV, GITHUB_TOKEN: '' }, { ...ENV, REPO: undefined }]) {
    const gh = fakeGithub();
    assert.equal((await handle(post(GOOD), env, gh.fetchImpl)).status, 502);
    assert.equal(gh.calls.length, 0);
  }
});

test('alle Antworten an die richtige Herkunft tragen die Erlaubnis-Kopfzeile (sonst sieht die App nur „Netzfehler“)', async () => {
  const cases = [
    [post(GOOD), fakeGithub(), 204],
    [post({ ...GOOD, kind: 'x' }), fakeGithub(), 400],
    [post(GOOD), fakeGithub({ status: 500 }), 502],
    [post(null, { method: 'GET' }), fakeGithub(), 405],
  ];
  for (const [req, gh, status] of cases) {
    const res = await handle(req, ENV, gh.fetchImpl);
    assert.equal(res.status, status);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://app.example');
  }
});

// ── Bremse im Dienst selbst: muss auch halten, wenn viele Anfragen GLEICHZEITIG kommen ──
// (Das nachgebaute GitHub zählt nicht mit – genau wie das echte „zu spät“ zählt, wenn alle auf einmal fragen.)
const countBy = (list) => list.reduce((n, x) => ({ ...n, [x]: (n[x] ?? 0) + 1 }), {});
const together = (n, body, gh, brake) => Promise.all(Array.from({ length: n }, () => handle(post(body), ENV, gh.fetchImpl, brake)));

test('100 Rückmeldungen gleichzeitig → nur 20 kommen durch, der Rest kostet keinen GitHub-Aufruf', async () => {
  const gh = fakeGithub();
  const brake = freshBrake();
  const res = await together(100, GOOD, gh, brake);
  assert.deepEqual(countBy(res.map((r) => r.status)), { 204: 20, 429: 80 });
  assert.equal(posts(gh.calls).length, 20);
  assert.equal(gh.calls.length, 40); // je durchgelassener Anfrage: einmal nachzählen + einmal anlegen
  const late = await handle(post(GOOD), ENV, gh.fetchImpl, brake);
  assert.equal(late.status, 429);
  assert.equal(await errorOf(late), 'zu-viel');
  assert.equal(gh.calls.length, 40);
});

test('100 Daumen gleichzeitig → nur 60 kommen durch', async () => {
  const gh = fakeGithub({ thumbsIssue: { number: 7 } });
  const res = await together(100, { ...GOOD, kind: 'daumen-hoch', text: '', where: 'goodnotes-export' }, gh, freshBrake());
  assert.deepEqual(countBy(res.map((r) => r.status)), { 204: 60, 429: 40 });
  assert.equal(posts(gh.calls).length, 60);
});

test('200 Daumen gleichzeitig, Sammel-Eintrag fehlt noch → es entsteht genau EIN Sammel-Eintrag', async () => {
  const gh = fakeGithub();
  const res = await together(200, { ...GOOD, kind: 'daumen-runter', text: '', where: 'goodnotes-export' }, gh, freshBrake());
  assert.equal(posts(gh.calls).filter((c) => c.url === API + 'issues').length, 1);
  assert.deepEqual(countBy(res.map((r) => r.status)), { 204: 1, 429: 199 });
});

test('ohne eigene Zählung gilt die des Dienstes: die 21. Rückmeldung wird abgelehnt', async () => {
  const fresh = await import('../feedback-worker/worker.js?bremse');
  const gh = fakeGithub();
  for (let i = 0; i < 20; i++) assert.equal((await fresh.handle(post(GOOD), ENV, gh.fetchImpl)).status, 204);
  assert.equal((await fresh.handle(post(GOOD), ENV, gh.fetchImpl)).status, 429);
  assert.equal(posts(gh.calls).length, 20);
});

test('nach einer Stunde ist wieder Platz', async () => {
  const gh = fakeGithub();
  const brake = { ...freshBrake(), feedback: Array(20).fill(Date.now() - 3600_000 - 1000) };
  assert.equal((await handle(post(GOOD), ENV, gh.fetchImpl, brake)).status, 204);
  assert.equal(brake.feedback.length, 1); // die alten Zeitpunkte sind weg, nur der neue zählt
});
