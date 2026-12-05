// Sync through a (simulated) GitHub gist: requests to api.github.com are answered by a fake API inside the test.
import { spawn } from 'node:child_process';
import { CHROME, connect, sleep } from './cdp.mjs';

const [, , shotsDir, profileDir, scheme = 'dark'] = process.argv;
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9347', `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const problems = [];
const check = (label, ok, info = '') => { console.log(ok ? '✓' : '✗', label, info); if (!ok) problems.push(label); };

/** Fake GitHub: one account with its gists (id → file content). */
const gists = {};
const requests = [];
const CORS = [
  { name: 'Access-Control-Allow-Origin', value: '*' },
  { name: 'Access-Control-Allow-Headers', value: 'Authorization, Accept, Content-Type, X-GitHub-Api-Version' },
  { name: 'Access-Control-Allow-Methods', value: 'GET, POST, PATCH, OPTIONS' },
  { name: 'Content-Type', value: 'application/json' },
];

try {
  const c = await connect(9347);
  c.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') problems.push('EXC ' + m.params.exceptionDetails.exception?.description);
  });
  const reply = (requestId, status, body) => c.send('Fetch.fulfillRequest', {
    requestId, responseCode: status, responseHeaders: CORS, body: Buffer.from(body === undefined ? '' : JSON.stringify(body)).toString('base64'),
  });
  c.on(async (m) => {
    if (m.method !== 'Fetch.requestPaused') return;
    const { requestId, request } = m.params;
    const path = request.url.replace('https://api.github.com', '');
    if (request.method === 'OPTIONS') return reply(requestId, 204);
    requests.push({ method: request.method, path, auth: request.headers.Authorization, body: request.postData });
    if (request.headers.Authorization !== 'Bearer tok') return reply(requestId, 401, { message: 'Bad credentials' });
    if (path.startsWith('/gists?')) return reply(requestId, 200, Object.keys(gists).map((id) => ({ id, files: { 'kotodex-sync.json': {} } })));
    if (path === '/gists' && request.method === 'POST') {
      gists.g1 = JSON.parse(request.postData).files['kotodex-sync.json'].content;
      return reply(requestId, 201, { id: 'g1', files: {} });
    }
    const id = path.split('/')[2];
    if (request.method === 'PATCH') {
      gists[id] = JSON.parse(request.postData).files['kotodex-sync.json'].content;
      return reply(requestId, 200, { id, files: {} });
    }
    return gists[id] ? reply(requestId, 200, { id, files: { 'kotodex-sync.json': { content: gists[id] } } }) : reply(requestId, 404, {});
  });
  await c.send('Runtime.enable'); await c.send('Page.enable');
  await c.send('Fetch.enable', { patterns: [{ urlPattern: 'https://api.github.com/*' }] });
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  const q = (e) => c.evaluate(e);
  const text = (sel) => q(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, ' ').trim() ?? null`);
  const click = (label) => q(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(label)}).click()`);
  const idb = (store, key) => q(`new Promise((res) => { const r = indexedDB.open('kotodex'); r.onsuccess = () => { const g = r.result.transaction(${JSON.stringify(store)}).objectStore(${JSON.stringify(store)}).get(${JSON.stringify(key)}); g.onsuccess = () => res(g.result ?? null); }; })`);

  // Some local progress + a mnemonic, then connect
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/more' });
  await sleep(1500);
  await q(`new Promise((res) => { const r = indexedDB.open('kotodex'); r.onsuccess = () => { const tx = r.result.transaction(['progress', 'settings'], 'readwrite'); tx.objectStore('progress').put({ itemId: 'h-a', type: 'kana', seen: 3, correct: 3, wrong: 0, streak: 3, bestStreak: 3, lastSeen: 1000, lastCorrect: 1000, stage: 1, confusions: {} }); tx.objectStore('settings').put({ key: 'mnemonic:日', value: { text: 'Sonne', at: 1000 } }); tx.oncomplete = res; }; })`);
  check('sync section with token link', (await text('.section:last-of-type'))?.toLowerCase().includes('abgleich iphone ↔ pc') && (await q(`document.querySelector('a[href^="https://github.com/settings/tokens/new?scopes=gist"]')`)) !== null, await text('.section:last-of-type'));
  await c.shot(`${shotsDir}/${scheme}-sync-00-setup.png`, true);
  await q(`document.querySelector('.sync-input').focus()`);
  await c.type('wrong');
  await click('Verbinden');
  await sleep(800);
  check('wrong token → clear message', (await text('.section:last-of-type [role="status"]'))?.includes('lehnt den Token ab'), await text('.section:last-of-type [role="status"]'));
  await click('Trennen');
  await sleep(300);
  await q(`document.querySelector('.sync-input').focus()`);
  await c.type('tok');
  await click('Verbinden');
  await sleep(1200);
  check('first sync creates the secret gist', !!gists.g1 && (await text('.section:last-of-type [role="status"]'))?.includes('Gist angelegt'), await text('.section:last-of-type [role="status"]'));
  const pushed = JSON.parse(gists.g1);
  check('gist has progress + mnemonic, never the token', pushed.progress.some((p) => p.itemId === 'h-a') && pushed.settings.some((s) => s.key === 'mnemonic:日') && !gists.g1.includes('"tok"') && !pushed.settings.some((s) => s.key.startsWith('sync.')));
  check('created as secret gist', JSON.parse(requests.find((r) => r.method === 'POST').body).public === false);
  await c.shot(`${shotsDir}/${scheme}-sync-01-connected.png`, true);

  // The other device synced meanwhile: newer mnemonic + another kana
  const other = JSON.parse(gists.g1);
  other.progress.push({ itemId: 'h-i', type: 'kana', seen: 5, correct: 4, wrong: 1, streak: 2, bestStreak: 4, lastSeen: 5000, lastCorrect: 5000, stage: 1, confusions: {} });
  other.settings = other.settings.map((s) => (s.key === 'mnemonic:日' ? { key: s.key, value: { text: 'Sonne geht auf', at: 9000 } } : s));
  gists.g1 = JSON.stringify(other);
  await click('Jetzt abgleichen');
  await sleep(1200);
  check('second sync merges the other device', (await idb('progress', 'h-i'))?.seen === 5 && (await idb('settings', 'mnemonic:日'))?.value.text === 'Sonne geht auf', await text('.section:last-of-type [role="status"]'));
  check('… and pushes the combined state', requests.at(-1).method === 'PATCH' && JSON.parse(gists.g1).progress.length >= 2);
  check('status shows the last sync', (await text('.section:last-of-type'))?.includes('Letzter Abgleich'));
  check('token stays local', (await idb('settings', 'sync.token'))?.value === 'tok');
  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'all good');
