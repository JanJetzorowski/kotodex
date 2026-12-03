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
  c.close();
} catch (e) {
  problems.push(e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS: ' + problems.join('\n') : 'no exceptions');
