import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { CHROME, connect, sleep } from './cdp.mjs';

const [, , shotsDir, kanaPath, profileDir, scheme = 'dark'] = process.argv;
const byChar = new Map(JSON.parse(readFileSync(kanaPath, 'utf8')).kana.map((k) => [k.char, k]));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9342', `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const problems = [];
const check = (label, ok, info = '') => { console.log(ok ? '✓' : '✗', label, info); if (!ok) problems.push(label); };
const now = Date.now();
const P = (itemId, o) => ({ itemId, type: 'kana', seen: 10, correct: 10, wrong: 0, streak: 5, bestStreak: 5, lastSeen: now, lastCorrect: now, stage: 2, confusions: {}, streakDays: 1, ...o });
const seed = [
  P('h-tsu', { stage: 1, streak: 0, seen: 8, correct: 4, wrong: 4, confusions: { 'h-shi': 3, 'h-su': 1 } }),
  P('h-shi', { streak: 1, seen: 9, correct: 8, wrong: 1, confusions: { 'h-tsu': 1 } }),
  P('h-nu', { stage: 1, streak: 0, seen: 4, correct: 1, wrong: 3, confusions: { 'h-me': 2 } }),
  P('h-o', { stage: 1, streak: 0, seen: 6, correct: 2, wrong: 4 }),
  P('h-ki', { stage: 1, streak: 1, seen: 3, correct: 2, wrong: 1 }),
  P('h-a', { stage: 4, streak: 25, seen: 30, correct: 30 }),
];

try {
  const c = await connect(9342);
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
  const click = (label) => q(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(label)}).click()`);
  const current = () => q(`document.querySelector('.ks-current')?.textContent`);
  const answerRight = async () => { const k = byChar.get(await current()); await c.type(k.romaji[0]); await sleep(50); };

  // Empty state on a fresh profile
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kana/weak' });
  await sleep(1200);
  check('empty: hint + Start disabled', (await text('.ks-setup .card'))?.includes('Noch keine Problemzeichen') && await q(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Start').disabled`));
  await click('Verwechsler');
  await sleep(200);
  check('empty pairs hint', (await text('.ks-setup .card'))?.includes('Noch keine Verwechslungen'));
  await click('Problemzeichen');

  // Seed and reload
  await q(`new Promise((r) => { const o = indexedDB.open('kotodex'); o.onsuccess = () => { const tx = o.result.transaction('progress', 'readwrite'); for (const p of ${JSON.stringify(seed)}) tx.objectStore('progress').put(p); tx.oncomplete = () => { o.result.close(); r(); }; }; })`);
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kana' });
  await c.send('Page.reload');
  await sleep(500);
  // wait for the tab instead of a fixed delay (navigate + reload can take longer when all suites run)
  for (let i = 0; i < 40 && !(await q(`document.querySelectorAll('a.mode-card').length`)); i++) await sleep(150);
  check('Kana tab has the card', (await q(`[...document.querySelectorAll('a.mode-card')].map((a) => a.getAttribute('href')).join(',')`)).includes('#/kana/weak'));
  await c.shot(`${shotsDir}/${scheme}-weak-00-tab.png`);
  await q(`[...document.querySelectorAll('a.mode-card')].find((a) => a.getAttribute('href') === '#/kana/weak').click()`);
  await sleep(800);
  const chips = await q(`[...document.querySelectorAll('.weak-chips li .jp')].map((e) => e.textContent).join('')`);
  check('weakest first, flawless excluded', chips.startsWith('ぬ') && !chips.includes('あ'), chips);
  await c.shot(`${shotsDir}/${scheme}-weak-01-setup.png`, true);

  // Items run: a mistake resets the streak, then finish everything
  await click('Start');
  await sleep(400);
  check('progress label 0 / 5', (await text('.ks-accuracy strong')) === '0 / 5', await text('.ks-accuracy strong'));
  let k = byChar.get(await current());
  await c.type(k.romaji[0]); await sleep(60);
  await q('0'); // noop
  const k2 = byChar.get(await current());
  await c.type(k2.romaji.includes('shi') ? 'ka' : 'shi'); await sleep(120);
  check('mistake → retype, streak dots empty', (await q(`document.querySelectorAll('.weak-streak .on').length`)) === 0);
  await c.shot(`${shotsDir}/${scheme}-weak-02-play.png`);
  await c.type(k2.romaji[0]); await sleep(60);
  for (let i = 0; i < 60 && !(await q(`!!document.querySelector('.ks-result')`)); i++) await answerRight();
  await sleep(300);
  const sum = await text('.ks-result');
  check('items: "Alle geschafft!" 5 / 5', sum?.includes('Alle geschafft!') && sum.includes('5 / 5'), sum?.slice(0, 120));
  await c.shot(`${shotsDir}/${scheme}-weak-03-done.png`, true);

  // Pairs round
  await click('Einstellungen');
  await sleep(300);
  await click('Verwechsler');
  await sleep(200);
  const pairs = await q(`[...document.querySelectorAll('.weak-pairs li')].map((l) => l.innerText.replace(/\\s+/g, ''))`);
  check('pairs listed by count', pairs[0]?.startsWith('し↔つ') && pairs.length >= 3, JSON.stringify(pairs));
  const allowed = new Set(await q(`[...document.querySelectorAll('.weak-pairs li .jp')].map((e) => e.textContent)`));
  await click('Start');
  await sleep(400);
  const seen = [];
  for (let i = 0; i < 40 && !(await q(`!!document.querySelector('.ks-result')`)); i++) { seen.push(await current()); await answerRight(); }
  await sleep(300);

  check('only pair members shown', seen.every((ch) => allowed.has(ch)), seen.join(''));
  let triple = false;
  for (let i = 2; i < seen.length; i++) if (seen[i] === seen[i - 1] && seen[i] === seen[i - 2]) triple = true;
  check('never three in a row', !triple);
  check('round of 20', seen.length === 20, String(seen.length));
  const per = await q(`[...document.querySelectorAll('.weak-chips.result li .small')].map((x) => x.textContent)`);
  const totalShown = per.reduce((acc, x) => acc + Number(x.split('/')[1]), 0);
  check('pairs summary per kana adds up to 20', (await text('.ks-result'))?.includes('Runde geschafft!') && totalShown === 20, JSON.stringify(per));
  await c.shot(`${shotsDir}/${scheme}-weak-04-pairs.png`, true);

  // Kanadex → Üben (focus)
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dex' });
  await sleep(1000);
  await q(`[...document.querySelectorAll('.dex-cell')].find((b) => b.querySelector('.dex-char')?.textContent === 'つ').click()`);
  await sleep(300);
  await click('Üben');
  await sleep(800);
  check('focus route', (await q('location.hash')) === '#/kana/weak?k=h-tsu', await q('location.hash'));
  const focusChips = await q(`[...document.querySelectorAll('.weak-chips li .jp')].map((e) => e.textContent).join('')`);
  check('focus: つ + partners', focusChips === 'つしす', focusChips);
  check('focus subtitle', (await text('.page-header p'))?.includes('Fokus auf つ'));
  await c.shot(`${shotsDir}/${scheme}-weak-05-focus.png`);
  await click('Start');
  await sleep(400);
  for (let i = 0; i < 40 && !(await q(`!!document.querySelector('.ks-result')`)); i++) await answerRight();
  await sleep(300);
  check('focus done', (await text('.ks-result'))?.includes('Fokus: つ'));
  await click('Zurück');
  await sleep(500);
  check('back to Dex', (await q('location.hash')) === '#/dex');
  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'all good');
