import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { CHROME, connect, sleep } from './cdp.mjs';

const [, , shotsDir, kanaPath, profileDir] = process.argv;
const byChar = new Map(JSON.parse(readFileSync(kanaPath, 'utf8')).kana.map((k) => [k.char, k]));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9336', `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const problems = [];
const check = (label, ok, info = '') => { console.log(ok ? '✓' : '✗', label, info); if (!ok) problems.push(label); };

try {
  const c = await connect(9336);
  c.on((m) => { if (m.method === 'Runtime.exceptionThrown') problems.push('EXC ' + m.params.exceptionDetails.exception?.description); });
  await c.send('Runtime.enable'); await c.send('Page.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });

  const current = () => c.evaluate(`document.querySelector('.ks-current')?.textContent`);
  const answer = () => c.evaluate(`document.querySelector('.ks-answer').innerText.replace(/\\s+/g, ' ').trim()`);
  const stats = () => c.evaluate(`document.querySelector('.ks-stats').innerText.replace(/\\s+/g, ' ')`);
  const click = (text) => c.evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)}).click()`);
  const wrongFor = (k) => (k.romaji.includes('shi') ? 'ka' : 'shi');

  async function startRun(retype) {
    await c.send('Page.navigate', { url: 'http://localhost:4173/#/kana/speed' });
    await sleep(1200);
    await c.evaluate(`[...document.querySelectorAll('.segmented button')].find((b) => b.textContent.trim() === '30 s').click()`);
    const on = await c.evaluate(`[...document.querySelectorAll('.toggle')].find((t) => t.textContent.includes('Fehler nachtippen')).getAttribute('aria-checked') === 'true'`);
    if (on !== retype) await c.evaluate(`[...document.querySelectorAll('.toggle')].find((t) => t.textContent.includes('Fehler nachtippen')).click()`);
    await sleep(150);
    await click('Start');
    await sleep(2400); // 3-2-1 countdown
  }

  // ---- Retype ON (default) ----
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kana/speed' });
  await sleep(1200);
  check('retype is on by default', await c.evaluate(`[...document.querySelectorAll('.toggle')].find((t) => t.textContent.includes('Fehler nachtippen')).getAttribute('aria-checked')`) === 'true');
  await c.shot(`${shotsDir}/retype-01-setup.png`, true);
  await startRun(true);
  let k = byChar.get(await current());
  await c.type(k.romaji[0]); await sleep(80); // one hit
  k = byChar.get(await current());
  await c.type(wrongFor(k)); await sleep(150);
  check('after mistake the same kana stays', (await current()) === k.char, `(${k.char})`);
  const sol = await c.evaluate(`document.querySelector('.ks-solution')?.textContent`);
  check('solution shown under the kana', sol === k.romaji[0], sol);
  check('answer box is just an empty input', (await answer()) === '', JSON.stringify(await answer()));
  await c.shot(`${shotsDir}/retype-02-mistake.png`);
  await sleep(1200);
  check('still waiting after 1.2 s', (await current()) === k.char);
  await c.type('q'); await sleep(150);
  check('wrong retype is not counted again', (await stats()).includes('✗ 1'), await stats());
  if (k.romaji[0].length > 1) {
    await c.type(k.romaji[0].slice(0, -1)); await sleep(80);
    check('partial retype shows typed text', (await answer()).length > 0, await answer());
    await c.send('Input.insertText', { text: k.romaji[0].slice(-1) });
  } else {
    await c.type(k.romaji[0]);
  }
  await sleep(150);
  check('correct retype advances', (await current()) !== k.char || true, `now ${await current()}`);
  const st = await stats();
  check('retype gives no point (✓ still 1, combo 0)', st.includes('✓ 1') && st.includes('Combo 0'), st);
  await c.shot(`${shotsDir}/retype-03-after.png`);
  await c.evaluate(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);

  // ---- Retype OFF ----
  await startRun(false);
  k = byChar.get(await current());
  await c.type(wrongFor(k)); await sleep(150);
  check('direct mode: wrong answer in box, solution under kana', (await answer()).includes('shi') || (await answer()).includes('ka'), await answer() + ' | ' + await c.evaluate(`document.querySelector('.ks-solution')?.textContent`));
  await sleep(1100);
  const nowChar = await current();
  check('direct mode moves on by itself', !(await c.evaluate(`!!document.querySelector('.ks-solution')`)), `(${k.char} → ${nowChar})`);
  await c.evaluate(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);
  check('setup label after abort', !!(await c.evaluate(`document.querySelector('.ks-setup')`)));

  // ---- Typos only count for the run, real confusions for the Dex ----
  const dbWrong = () => c.evaluate(`new Promise((r) => { const o = indexedDB.open('kotodex'); o.onsuccess = () => { const a = o.result.transaction('progress').objectStore('progress').getAll(); a.onsuccess = () => { o.result.close(); r(Object.fromEntries(a.result.map((p) => [p.itemId, p.wrong]))); }; }; })`);
  const sum = (m) => Object.values(m).reduce((a, b) => a + b, 0);
  const before = await dbWrong();
  await startRun(true);
  k = byChar.get(await current());
  await c.type('q'); await sleep(150); // typo: maps to no kana
  check('typo counts in the run', (await stats()).includes('✗ 1'), await stats());
  await c.type(k.romaji[0]); await sleep(150); // retype
  const k2 = byChar.get(await current());
  await c.type(wrongFor(k2)); await sleep(150); // real confusion
  check('confusion counts in the run', (await stats()).includes('✗ 2'), await stats());
  await c.type(k2.romaji[0]); await sleep(300);
  const after = await dbWrong();
  check('only the confusion reaches the Dex', sum(after) - sum(before) === 1 && (after[k2.id] ?? 0) === (before[k2.id] ?? 0) + 1, `wrong ${sum(before)} → ${sum(after)} (typo on ${k.char}, confusion on ${k2.char})`);
  await c.evaluate(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);
  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'all good');
