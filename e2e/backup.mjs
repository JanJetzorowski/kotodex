import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { CHROME, connect, sleep } from './cdp.mjs';

const [, , profileDir, backupPath, shotPath] = process.argv;
const winPath = (p) => p.replace(/^\/c\//, 'C:/');
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9334', `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const problems = [];
try {
  const c = await connect(9334);
  c.on((m) => { if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description); });
  await c.send('Runtime.enable'); await c.send('Page.enable'); await c.send('DOM.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/more' });
  await sleep(1200);
  const count = () => c.evaluate(`document.querySelectorAll('.section')[2].querySelector('.card p').innerText`);
  const status = () => c.evaluate(`document.querySelector('[role=status].small')?.innerText ?? '(none)'`);
  console.log('before:', await count());

  // Export: capture the generated file instead of downloading it
  await c.evaluate(`window.__blob = null; const orig = URL.createObjectURL; URL.createObjectURL = (b) => { window.__blob = b; return orig(b); }; HTMLAnchorElement.prototype.click = function () { window.__dl = this.download; }`);
  await c.evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Backup exportieren').click()`);
  await sleep(500);
  const json = await c.evaluate(`window.__blob.text()`);
  const b = JSON.parse(json);
  console.log('export file:', await c.evaluate('window.__dl'), '| progress', b.progress.length, '| highscores', b.highscores.length, '| app', b.app, 'v' + b.version);
  writeFileSync(backupPath, json);

  // Wipe local data (outside Dexie → reload so the page sees it)
  await c.evaluate(`new Promise((r) => { const q = indexedDB.open('kotodex'); q.onsuccess = () => { const tx = q.result.transaction(['progress', 'highscores'], 'readwrite'); tx.objectStore('progress').clear(); tx.objectStore('highscores').clear(); tx.oncomplete = () => { q.result.close(); r(); }; }; })`);
  await c.send('Page.reload');
  await sleep(1200);
  console.log('after wipe:', await count());

  // Import through the real file input
  const fileNode = async () => {
    const { root } = await c.send('DOM.getDocument');
    return (await c.send('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[type=file]' })).nodeId;
  };
  await c.send('DOM.setFileInputFiles', { nodeId: await fileNode(), files: [winPath(backupPath)] });
  await sleep(500);
  console.log('confirm box:', await c.evaluate(`document.querySelector('.confirm-box')?.innerText`));
  await c.shot(shotPath);
  await c.evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Ersetzen').click()`);
  await sleep(600);
  console.log('after import:', await count(), '|', await status());

  // Invalid file is rejected with a message
  const bad = backupPath.replace('.json', '-bad.json');
  writeFileSync(bad, '{"hello":1}');
  await c.send('DOM.setFileInputFiles', { nodeId: await fileNode(), files: [winPath(bad)] });
  await sleep(400);
  console.log('invalid file:', await status());

  // Merge: a second device's backup with one newer item, one older item, one new item and a higher record
  const check = (label, ok, info = '') => { console.log(ok ? '✓' : '✗', label, info); if (!ok) problems.push(label); };
  const now = Date.now();
  const ids = new Set(b.progress.map((p) => p.itemId));
  const newId = ['k-nu', 'k-ne', 'k-ho', 'k-me', 'k-yu'].find((id) => !ids.has(id));
  const [p0, p1] = b.progress;
  const other = {
    ...b,
    exportedAt: new Date(now).toISOString(),
    progress: [
      { ...p0, seen: p0.seen + 50, correct: p0.correct + 50, lastSeen: now + 60_000 },
      { ...p1, correct: 999, lastSeen: 1 },
      ...b.progress.slice(2),
      { itemId: newId, type: 'kana', seen: 2, correct: 2, wrong: 0, streak: 2, bestStreak: 2, lastSeen: now, lastCorrect: now, stage: 1, confusions: {} },
    ],
    highscores: b.highscores.map((h, i) => (i === 0 ? { ...h, score: h.score + 100 } : h)),
  };
  const merged = backupPath.replace('.json', '-merge.json');
  writeFileSync(merged, JSON.stringify(other));
  await c.send('DOM.setFileInputFiles', { nodeId: await fileNode(), files: [winPath(merged)] });
  await sleep(500);
  await c.evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Zusammenführen').click()`);
  await sleep(600);
  const mergeMsg = await status();
  console.log('after merge:', await count(), '|', mergeMsg);
  check('merge message', mergeMsg.startsWith('Zusammengeführt: 2 Einträge aus der Sicherung übernommen (1 neu, 1 aktueller)') && mergeMsg.includes('1 Rekord übernommen'), mergeMsg);
  const dbNow = await c.evaluate(`new Promise((r) => { const q = indexedDB.open('kotodex'); q.onsuccess = () => { const tx = q.result.transaction(['progress', 'highscores']); const a = tx.objectStore('progress').getAll(); const h = tx.objectStore('highscores').getAll(); tx.oncomplete = () => { q.result.close(); r({ progress: a.result, highscores: h.result }); }; }; })`);
  const byId = new Map(dbNow.progress.map((p) => [p.itemId, p]));
  check('newer item taken from the backup', byId.get(p0.itemId)?.correct === p0.correct + 50);
  check('older item keeps the local state', byId.get(p1.itemId)?.correct === p1.correct);
  check('new item added', byId.has(newId), newId);
  check('item count', dbNow.progress.length === b.progress.length + 1, `${dbNow.progress.length}`);
  check('higher record taken', dbNow.highscores.find((h) => h.key === b.highscores[0].key)?.score === b.highscores[0].score + 100);
  c.close();
} catch (e) {
  problems.push(e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS: ' + problems.join('\n') : 'no exceptions');
