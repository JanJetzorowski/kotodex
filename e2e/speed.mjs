import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { CHROME, connect, sleep } from './cdp.mjs';

const [, , shotsDir, kanaPath, profileDir, scheme = 'dark'] = process.argv;
const kana = JSON.parse(readFileSync(kanaPath, 'utf8')).kana;
const byChar = new Map(kana.map((k) => [k.char, k]));
const PORT = 9333;
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profileDir}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', 'about:blank',
], { stdio: 'ignore' });

const log = (...a) => console.log('·', ...a);
const problems = [];
try {
  const c = await connect(PORT);
  c.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') problems.push('EXCEPTION ' + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) problems.push(m.params.type.toUpperCase() + ' ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push('LOG ' + m.params.entry.text + ' ' + (m.params.entry.url ?? ''));
  });
  await c.send('Runtime.enable'); await c.send('Log.enable'); await c.send('Page.enable'); await c.send('Network.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  const S = (n) => `${shotsDir}/${scheme}-${n}.png`;

  await c.send('Page.navigate', { url: 'http://localhost:4173/' });
  await sleep(1500);
  await c.shot(S('01-kana-tab'));
  log('title', await c.evaluate('document.title'), '| tabs:', await c.evaluate(`[...document.querySelectorAll('.tab-label')].map(e=>e.textContent).join(',')`));

  await c.evaluate(`document.querySelector('a.mode-card').click()`);
  await sleep(600);
  log('route', await c.evaluate('location.hash'));
  // choose 15 s
  await c.evaluate(`[...document.querySelectorAll('.segmented button')].find(b=>b.textContent.trim()==='15 s').click()`);
  await sleep(200);
  log('setup info:', await c.evaluate(`document.querySelector('.ks-setup-info').innerText.replace(/\\n/g,' | ')`));
  await c.shot(S('02-setup'));

  await c.evaluate(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Start').click()`);
  await sleep(300);
  log('input focused:', await c.evaluate(`document.activeElement?.className`));
  log('countdown:', await c.evaluate(`document.querySelector('.ks-countdown')?.textContent`), '| kana visible:', await c.evaluate(`!!document.querySelector('.ks-current')`), '| next:', JSON.stringify(await c.evaluate(`[...document.querySelectorAll('.ks-next span')].map(s=>s.textContent).join('')`)));
  await c.shot(S('03-countdown'));
  await c.type('ka');
  log('typing during countdown ignored:', await c.evaluate(`document.querySelector('.ks-answer').innerText`), '| timer', await c.evaluate(`document.querySelector('.ks-timer').innerText.split(String.fromCharCode(10)).join(' ')`));
  await sleep(2000);
  log('after countdown kana:', await c.evaluate(`document.querySelector('.ks-current')?.textContent`), '| stats', await c.evaluate(`document.querySelector('.ks-stats').innerText.split(String.fromCharCode(10)).join(' ')`));

  const current = () => c.evaluate(`document.querySelector('.ks-current')?.textContent`);
  const typeCorrect = async (n) => {
    for (let i = 0; i < n; i++) {
      const ch = await current();
      const k = byChar.get(ch);
      await c.type(k.romaji[k.romaji.length > 1 && i % 2 ? 1 : 0]); // alternate variant spellings
      await sleep(60);
    }
  };
  // Partial input shows live kana conversion
  await typeCorrect(1);
  const ch = await current(); const k = byChar.get(ch);
  if (k.romaji[0].length > 1) { await c.type(k.romaji[0].slice(0, -1)); await sleep(80); log('partial display:', await c.evaluate(`document.querySelector('.ks-answer').innerText`)); await c.type(k.romaji[0].slice(-1)); }
  await typeCorrect(4);
  // Wrong answer: type "shi" unless shi is correct
  const t = byChar.get(await current());
  const wrong = t.romaji.includes('shi') ? 'ka' : 'shi';
  await c.type(wrong);
  await sleep(120);
  log('wrong reveal:', await c.evaluate(`document.querySelector('.ks-answer').innerText.replace(/\\n/g,' ')`), '| target', t.char);
  await c.shot(S('04-wrong'));
  await sleep(1000);
  await typeCorrect(11);
  await c.type('q'); // typo (no kana) – counts for the run only
  await sleep(150);
  await typeCorrect(1); // retype
  await sleep(100);
  log('stats:', await c.evaluate(`document.querySelector('.ks-stats').innerText.replace(/\\n/g,' ')`), '| score', await c.evaluate(`document.querySelector('.ks-score strong').textContent`));
  await c.shot(S('05-combo'));

  // wait for the 15 s clock to run out
  for (let i = 0; i < 40 && !(await c.evaluate(`!!document.querySelector('.ks-result')`)); i++) await sleep(500);
  await sleep(400);
  log('result:', await c.evaluate(`document.querySelector('.ks-result').innerText.slice(0,260).replace(/\\n/g,' | ')`));
  const typoNote = await c.evaluate(`document.querySelector('.ks-result [role=note]')?.innerText ?? ''`);
  log('typo note:', typoNote);
  if (!typoNote.startsWith('1 Vertipper')) problems.push('SCRIPT typo note missing on the result screen');
  await c.shot(S('06-result'));
  await c.shot(S('06-result-full'), true);

  const prog = await c.evaluate(`new Promise(r=>{const q=indexedDB.open('kotodex');q.onsuccess=()=>{const tx=q.result.transaction(['progress','highscores']);const a=tx.objectStore('progress').getAll();const b=tx.objectStore('highscores').getAll();tx.oncomplete=()=>r({progress:a.result.length,withConfusion:a.result.filter(p=>Object.keys(p.confusions).length).map(p=>p.itemId+'→'+JSON.stringify(p.confusions)),highscores:b.result.map(h=>h.key+'='+h.score)})}})`);
  log('db:', JSON.stringify(prog));

  // Back to setup shows the record
  await c.evaluate(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Einstellungen').click()`);
  await sleep(300);
  log('setup after run:', await c.evaluate(`document.querySelector('.ks-setup-info').innerText.replace(/\\n/g,' | ')`));

  // Settings + Info
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/more' });
  await sleep(800);
  await c.shot(S('07-settings'));
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/more/info' });
  await sleep(1800);
  await c.shot(S('08-info'), true);
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dex' });
  await sleep(500);
  await c.shot(S('09-dex'));

  // Offline: reload with network disabled, app + data must come from the service worker
  log('sw controller:', await c.evaluate(`!!navigator.serviceWorker.controller`));
  await c.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kana/speed' });
  await sleep(1500);
  log('offline setup renders:', await c.evaluate(`!!document.querySelector('.ks-setup') && document.querySelector('.ks-setup-info')?.innerText.replace(/\\n/g,' | ')`));
  await c.shot(S('10-offline'));
  await c.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'no console errors');
