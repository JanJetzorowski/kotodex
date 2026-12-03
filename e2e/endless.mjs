import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { CHROME, connect, sleep } from './cdp.mjs';

const [, , shotsDir, kanaPath, profileDir, scheme = 'dark'] = process.argv;
const byChar = new Map(JSON.parse(readFileSync(kanaPath, 'utf8')).kana.map((k) => [k.char, k]));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9339', `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const problems = [];
const check = (label, ok, info = '') => { console.log(ok ? '✓' : '✗', label, info); if (!ok) problems.push(label); };

try {
  const c = await connect(9339);
  c.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') problems.push('EXC ' + m.params.exceptionDetails.exception?.description);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push('ERR ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  await c.send('Runtime.enable'); await c.send('Page.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });

  const q = (expr) => c.evaluate(expr);
  const text = (sel) => q(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, ' ').trim() ?? null`);
  const click = (label) => q(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(label)}).click()`);
  const current = () => q(`document.querySelector('.ks-current')?.textContent`);
  const typeCorrect = async (n) => { for (let i = 0; i < n; i++) { const k = byChar.get(await current()); await c.type(k.romaji[0]); await sleep(60); } };

  // Kana tab → card is active and links to the mode
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kana' });
  await sleep(1200);
  check('Kana-Endlos card is a link', (await q(`[...document.querySelectorAll('a.mode-card')].map((a) => a.getAttribute('href')).join(',')`)).includes('#/kana/endless'));
  await c.shot(`${shotsDir}/endless-00-kana-tab.png`);
  await q(`[...document.querySelectorAll('a.mode-card')].find((a) => a.getAttribute('href') === '#/kana/endless').click()`);
  await sleep(800);
  check('setup shown', (await text('.page-header h1')) === 'Kana-Endlos', await text('.ks-setup-info'));
  check('no duration selector', !(await q(`[...document.querySelectorAll('.segmented button')].some((b) => b.textContent.trim().endsWith(' s'))`)));
  check('tab bar hidden', !(await q(`!!document.querySelector('.tabbar')`)));
  await c.shot(`${shotsDir}/endless-01-setup.png`, true);

  // Start: no countdown, kana right away
  await click('Start');
  await sleep(400);
  check('kana visible immediately (no countdown)', !!(await current()) && !(await q(`!!document.querySelector('.ks-countdown')`)), await current());
  check('accuracy starts as –', (await text('.ks-accuracy strong')) === '–');
  await typeCorrect(5);
  check('accuracy after 5 correct', (await text('.ks-accuracy strong')) === '100 %', await text('.ks-accuracy strong'));
  check('streak 5', (await text('.ks-stats')).includes('Serie 5'), await text('.ks-stats'));
  // Mistake → retype
  const k = byChar.get(await current());
  await c.type(k.romaji.includes('shi') ? 'ka' : 'shi');
  await sleep(120);
  check('mistake: solution under kana', (await text('.ks-solution')) === k.romaji[0], await text('.ks-solution'));
  check('accuracy 83 % after 5/6', (await text('.ks-accuracy strong')) === '83 %', await text('.ks-accuracy strong'));
  check('streak reset', (await text('.ks-stats')).includes('Serie 0'));
  await c.shot(`${shotsDir}/endless-02-mistake.png`);
  await c.type(k.romaji[0]);
  await sleep(100);
  await typeCorrect(12);
  check('streak 12 is "hot"', await q(`document.querySelector('.ks-combo').classList.contains('hot')`), await text('.ks-stats'));
  check('count 18', (await text('.ks-score strong')) === '18', await text('.ks-score strong'));
  await c.shot(`${shotsDir}/endless-03-streak.png`);

  // End with ✕ → summary
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(400);
  const sum = await text('.ks-result');
  check('summary shown', !!sum && sum.includes('Gut geübt'), sum?.slice(0, 200));
  check('summary has mistake list', sum?.toLowerCase().includes('fehler (1)'));
  await c.shot(`${shotsDir}/endless-04-summary.png`, true);

  // Again → straight into a new session; Escape without answers → back to setup
  await click('Weiter üben');
  await sleep(400);
  check('new session', (await text('.ks-score strong')) === '0');
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(300);
  check('Escape with no answers → setup', !!(await q(`document.querySelector('.ks-setup')`)));

  // Progress was recorded through the shared service
  const n = await q(`new Promise((r) => { const o = indexedDB.open('kotodex'); o.onsuccess = () => { const a = o.result.transaction('progress').objectStore('progress').getAll(); a.onsuccess = () => r(a.result.length); }; })`);
  check('progress stored', n > 0, `${n} items`);
  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'all good');
