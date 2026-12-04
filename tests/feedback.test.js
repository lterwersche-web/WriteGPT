import { test } from 'node:test';
import assert from 'node:assert/strict';

const { FEEDBACK_URL, feedbackEnabled, deviceKind, sendFeedback } = await import('../js/feedback.js');
// Die erlaubten Werte kennt der Zwischendienst – die App muss genau dieselben schicken
const { DEVICES } = await import('../feedback-worker/worker.js');

test('deviceKind: erkennt die Geräte-Art aus der Browser-Kennung', () => {
  const kinds = {
    iphone: deviceKind('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1', 5),
    ipadAlt: deviceKind('Mozilla/5.0 (iPad; CPU OS 15_0 like Mac OS X) AppleWebKit/605.1.15 Version/15.0 Mobile/15E148 Safari/604.1', 5),
    // iPadOS gibt sich als Mac aus – nur die Finger-Punkte verraten das iPad
    ipad: deviceKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', 5),
    mac: deviceKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', 0),
    android: deviceKind('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36', 5),
    windows: deviceKind('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36', 0),
    leer: deviceKind('', 0),
    linux: deviceKind('Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/130.0'),
  };
  assert.deepEqual(kinds, { iphone: 'iphone', ipadAlt: 'ipad', ipad: 'ipad', mac: 'mac', android: 'android', windows: 'windows', leer: 'sonstiges', linux: 'sonstiges' });
  for (const k of Object.values(kinds)) assert.ok(DEVICES.includes(k), `${k} muss der Dienst kennen`);
});

test('Feedback ist aus, solange keine Adresse eingetragen ist', { skip: FEEDBACK_URL !== '' && 'Adresse ist eingetragen' }, () => {
  assert.equal(feedbackEnabled(), false);
});

test('feedbackEnabled passt zur Adresse', () => {
  assert.equal(feedbackEnabled(), FEEDBACK_URL !== '');
});

test('sendFeedback ohne Adresse → false, es wird nichts verschickt', async () => {
  let calls = 0;
  const ok = await sendFeedback({ kind: 'lob', text: 'Super App', where: 'schreiben', version: '1.8.0' }, { url: '', fetchImpl: async () => (calls++, new Response(null, { status: 204 })) });
  assert.equal(ok, false);
  assert.equal(calls, 0);
});

test('sendFeedback schickt genau die fünf erlaubten Angaben – sonst nichts', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => (calls.push({ url, init }), new Response(null, { status: 204 }));
  const ok = await sendFeedback({ kind: 'problem', text: '  Der Export hängt \n', where: 'schreiben', version: '1.8.0', geheim: 'mein Text', font: {} }, { url: 'https://dienst.example', fetchImpl });
  assert.equal(ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://dienst.example');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0].init.body), { kind: 'problem', text: 'Der Export hängt', where: 'schreiben', version: '1.8.0', device: 'sonstiges' });
});

test('sendFeedback: Daumen haben leeren Text', async () => {
  let body;
  await sendFeedback({ kind: 'daumen-hoch', where: 'goodnotes-export', version: '1.8.0' }, { url: 'https://dienst.example', fetchImpl: async (_, init) => ((body = JSON.parse(init.body)), new Response(null, { status: 204 })) });
  assert.equal(body.text, '');
});

test('sendFeedback: Ablehnung, Netzfehler und Hänger ergeben false – nie einen Absturz', async () => {
  const url = 'https://dienst.example';
  const fb = { kind: 'lob', text: 'Super App', where: 'schreiben', version: '1.8.0' };
  assert.equal(await sendFeedback(fb, { url, fetchImpl: async () => new Response('{"error":"zu-viel"}', { status: 429 }) }), false);
  assert.equal(await sendFeedback(fb, { url, fetchImpl: async () => { throw new TypeError('Failed to fetch'); } }), false);
  // Der Dienst antwortet nie: wie der echte fetch bricht dieser erst ab, wenn das Abbruch-Signal kommt
  const never = (_, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('abgebrochen', 'AbortError'))));
  const start = Date.now();
  assert.equal(await sendFeedback(fb, { url, fetchImpl: never, timeoutMs: 30 }), false);
  assert.ok(Date.now() - start < 500, 'Zeitgrenze greift');
});

test('App und Zwischendienst passen zusammen: was sendFeedback schickt, nimmt der Dienst an', async () => {
  const { handle, KINDS } = await import('../feedback-worker/worker.js');
  const env = { GITHUB_TOKEN: 't', REPO: 'a/b', ALLOWED_ORIGIN: 'https://app.example' };
  const written = [];
  const github = async (url, init = {}) => {
    if (init.method === 'POST') written.push(JSON.parse(init.body));
    return new Response(JSON.stringify(init.method === 'POST' ? { number: 1 } : []), { status: 200 });
  };
  // Statt übers Netz geht die Anfrage direkt in den Dienst (der Browser hängt die Herkunft selbst an)
  const viaWorker = (url, init) => handle(new Request(url, { ...init, headers: { ...init.headers, Origin: env.ALLOWED_ORIGIN } }), env, github);
  for (const kind of KINDS) {
    const text = kind.startsWith('daumen') ? '' : 'Das ist ein Test';
    assert.equal(await sendFeedback({ kind, text, where: 'goodnotes-export', version: '1.8.0' }, { url: 'https://dienst.example', fetchImpl: viaWorker }), true, kind);
  }
  assert.equal(written.length, 3 + 2 * 2); // 3 Einträge + je Daumen: Sammel-Eintrag und Kommentar
});
