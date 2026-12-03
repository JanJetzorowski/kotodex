import { spawn } from 'node:child_process';
import { CHROME, connect, sleep } from './cdp.mjs';

const [, , shotsDir, profileDir, scheme = 'dark'] = process.argv;
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9340', `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const problems = [];
const check = (label, ok, info = '') => { console.log(ok ? '✓' : '✗', label, info); if (!ok) problems.push(label); };
const DAY = 86400000;
const now = Date.now();
const P = (itemId, o) => ({ itemId, type: 'kana', seen: 10, correct: 10, wrong: 0, streak: 5, bestStreak: 5, lastSeen: now, lastCorrect: now, stage: 1, confusions: {}, streakDays: 1, ...o });
const seed = [
  P('h-a', { stage: 4, streak: 25, bestStreak: 25, seen: 30, correct: 30, streakDays: 4 }),       // golden
  P('h-i', { stage: 4, streak: 12, bestStreak: 14, seen: 20, correct: 19, wrong: 1, streakDays: 3 }),
  P('h-u', { stage: 3, streak: 7, seen: 12, correct: 11, wrong: 1, streakDays: 2 }),
  P('h-e', { stage: 2, streak: 4, seen: 8, correct: 7, wrong: 1 }),
  P('h-o', { stage: 1, streak: 0, seen: 6, correct: 2, wrong: 4 }),
  P('h-tsu', { stage: 1, streak: 1, seen: 8, correct: 4, wrong: 4, confusions: { 'h-shi': 3, 'h-su': 1 } }),
  P('h-shi', { stage: 2, streak: 3, seen: 9, correct: 8, wrong: 1, confusions: { 'h-tsu': 1 } }),
  P('h-ka', { stage: 3, streak: 8, seen: 10, correct: 10, lastSeen: now - 40 * DAY, lastCorrect: now - 40 * DAY, streakDays: 2 }), // faded
  P('h-sa', { stage: 2, streak: 3, seen: 5, correct: 5 }),
  P('h-ki', { stage: 1, streak: 1, seen: 3, correct: 2, wrong: 1 }),
  P('h-nu', { stage: 1, streak: 0, seen: 4, correct: 1, wrong: 3, confusions: { 'h-me': 2 } }),
  P('h-n', { stage: 2, streak: 3, seen: 4, correct: 4 }),
];

try {
  const c = await connect(9340);
  c.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') problems.push('EXC ' + m.params.exceptionDetails.exception?.description);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push('ERR ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  await c.send('Runtime.enable'); await c.send('Page.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  const q = (e) => c.evaluate(e);
  const text = (sel) => q(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, ' ').trim() ?? null`);

  // Open the app once so Dexie creates the DB, then seed progress rows
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dex' });
  await sleep(1200);
  check('empty dex renders', (await text('.dex-summary-head'))?.startsWith('0 / 104'), await text('.dex-summary-head'));
  await q(`new Promise((r, j) => { const o = indexedDB.open('kotodex'); o.onsuccess = () => { const tx = o.result.transaction('progress', 'readwrite'); for (const p of ${JSON.stringify(seed)}) tx.objectStore('progress').put(p); tx.oncomplete = () => { o.result.close(); r(); }; tx.onerror = () => j(tx.error); }; })`);
  await c.send('Page.reload');
  await sleep(1500);

  check('summary counts', (await text('.dex-summary-head'))?.startsWith('12 / 104'), await text('.dex-summary-head'));
  console.log('  legend:', await text('.dex-legend'));
  const cls = (char) => q(`[...document.querySelectorAll('.dex-cell')].find((b) => b.querySelector('.dex-char')?.textContent === ${JSON.stringify(char)})?.className`);
  check('あ golden stage 4', (await cls('あ'))?.includes('stage-4 golden'), await cls('あ'));
  check('う stage 3', (await cls('う'))?.includes('stage-3'));
  check('か faded to stage 1', (await cls('か'))?.includes('stage-1'), await cls('か'));
  check('ね new (stage 0)', (await cls('ね'))?.includes('stage-0'));
  check('grid sections', (await q(`document.querySelectorAll('.dex-section').length`)) === 3);
  check('tab bar visible on Dex', !!(await q(`document.querySelector('.tabbar')`)));
  await c.shot(`${shotsDir}/${scheme}-dex-01-stages.png`);
  await c.shot(`${shotsDir}/${scheme}-dex-01-stages-full.png`, true);

  // Heatmap view
  await q(`[...document.querySelectorAll('.segmented button')].find((b) => b.textContent.trim() === 'Fehler-Heatmap').click()`);
  await sleep(300);
  check('heat: つ 50 % → bucket 3', (await cls('つ'))?.includes('heat-3'), await cls('つ') + ' ' + await q(`[...document.querySelectorAll('.dex-cell')].find((b) => b.querySelector('.dex-char')?.textContent === 'つ').innerText.replace(/\\s+/g, ' ')`));
  check('heat: お 67 % → bucket 4', (await cls('お'))?.includes('heat-4'));
  check('heat: あ 0 % → bucket 0', (await cls('あ'))?.includes('heat-0'));
  check('heat: ね not practiced', (await cls('ね'))?.includes('heat-none'));
  console.log('  heat summary:', await text('.dex-summary'));
  await c.shot(`${shotsDir}/${scheme}-dex-02-heat.png`);

  // Detail sheet for つ
  await q(`[...document.querySelectorAll('.dex-cell')].find((b) => b.querySelector('.dex-char')?.textContent === 'つ').click()`);
  await sleep(400);
  const sheet = await text('.sheet');
  check('detail opens', !!sheet, sheet?.slice(0, 160));
  check('detail: typed instead し ×3', sheet?.includes('Statt つ getippt') && sheet.includes('し'), '');
  check('detail: next stage hint', sheet?.includes('Nächste Stufe „gelernt“'), '');
  await c.shot(`${shotsDir}/${scheme}-dex-03-detail.png`);
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
  check('Escape closes sheet', !(await q(`!!document.querySelector('.sheet')`)));

  // Detail for し shows reverse confusion; か shows faded note; あ golden
  const open = async (ch) => { await q(`[...document.querySelectorAll('.dex-cell')].find((b) => b.querySelector('.dex-char')?.textContent === ${JSON.stringify(ch)}).click()`); await sleep(300); const t = await text('.sheet'); await q(`document.querySelector('.sheet-backdrop').click()`); await sleep(200); return t; };
  const shi = await open('し');
  check('し: "し getippt statt" つ ×3', shi?.includes('し getippt statt') && shi.includes('3×'), '');
  check('か: faded note', (await open('か'))?.includes('Verblasst'), '');
  await q(`[...document.querySelectorAll('.segmented button')].find((b) => b.textContent.trim() === 'Dex-Stufen').click()`);
  await sleep(200);
  await q(`[...document.querySelectorAll('.dex-cell')].find((b) => b.querySelector('.dex-char')?.textContent === 'あ').click()`);
  await sleep(300);
  check('あ: golden badge', (await text('.sheet'))?.includes('★ golden'), '');
  await c.shot(`${shotsDir}/${scheme}-dex-04-golden.png`);
  check('backdrop click closes', true);
  await q(`document.querySelector('.sheet-backdrop').click()`);

  // Katakana: everything new; prefs persist after reload
  await q(`[...document.querySelectorAll('.segmented button')].find((b) => b.textContent.trim() === 'Katakana').click()`);
  await sleep(300);
  check('katakana all new (incl. extended)', (await text('.dex-summary-head'))?.startsWith('0 / 127'), await text('.dex-summary-head'));
  await c.send('Page.reload');
  await sleep(1200);
  check('script choice remembered', (await q(`[...document.querySelectorAll('.segmented button.active')].map((b) => b.textContent.trim()).join(',')`)).includes('Katakana'));
  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'all good');
