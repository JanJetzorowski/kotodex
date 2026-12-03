import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { CHROME, connect, sleep } from './cdp.mjs';

const [, , shotsDir, kanaPath, profileDir, scheme = 'dark'] = process.argv;
const byChar = new Map(JSON.parse(readFileSync(kanaPath, 'utf8')).kana.map((k) => [k.char, k]));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9343', `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const problems = [];
const check = (label, ok, info = '') => { console.log(ok ? '✓' : '✗', label, info); if (!ok) problems.push(label); };

/** Romaji for the units currently on screen (test-side reimplementation). */
function romajiFor(units) {
  return units.map((u, i) => {
    if (u === 'っ' || u === 'ッ') return byChar.get(units[i + 1])?.romaji[0][0] ?? 'xtu';
    if (u === 'ー') return byChar.get(units[i - 1]).romaji[0].slice(-1);
    return byChar.get(u).romaji[0];
  });
}

try {
  const c = await connect(9343);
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
  const units = () => q(`[...document.querySelectorAll('.kw-unit .kw-char')].map((e) => e.textContent)`);
  const typeWord = async () => { const r = romajiFor(await units()); await c.type(r.join('')); await sleep(80); return r; };

  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kana' });
  await sleep(1200);
  check('Kana tab card', (await q(`[...document.querySelectorAll('a.mode-card')].map((a) => a.getAttribute('href')).join(',')`)).includes('#/kana/words'));
  await q(`[...document.querySelectorAll('a.mode-card')].find((a) => a.getAttribute('href') === '#/kana/words').click()`);
  await sleep(1000);
  console.log('  setup:', await text('.segmented'), '|', await text('.ks-setup-info'));
  await c.shot(`${shotsDir}/${scheme}-words-01-setup.png`);
  await click('Start');
  await sleep(500);

  // Backspace
  const u0 = await units();
  const r0 = romajiFor(u0);
  if (r0[0].length > 1) {
    await c.type(r0[0][0]); await sleep(60);
    await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
    await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
    await sleep(80);
    check('Backspace clears the partial input', (await text('.ks-answer'))?.includes('Romaji tippen'), await text('.ks-answer'));
  }
  // First word clean
  const w1 = (await units()).join('');
  await typeWord();
  check('word 1 solved', (await text('.ks-accuracy strong')) === '1', `${w1} → ${await text('.ks-accuracy strong')}`);
  check('last-word card with meaning', (await text('.kw-last'))?.length > 2, await text('.kw-last'));
  // Second word with a mistake on the first unit
  const u2 = await units();
  const first = byChar.get(u2[0]);
  await c.type(first?.romaji.includes('shi') ? 'ka' : 'shi');
  await sleep(120);
  check('mistake: unit red + solution shown', (await q(`!!document.querySelector('.kw-unit.current.bad')`)) && (await text('.kw-unit.current .kw-sol')) === (first ? first.romaji[0] : ''), await text('.kw-unit.current .kw-sol'));
  await c.shot(`${shotsDir}/${scheme}-words-02-mistake.png`);
  await typeWord();
  check('word 2 solved after retype', (await text('.ks-accuracy strong')) === '2');
  check('streak reset after error', (await text('.ks-stats'))?.includes('Serie 0'));
  for (let i = 0; i < 6; i++) await typeWord();
  check('8 words', (await text('.ks-accuracy strong')) === '8', await text('.ks-accuracy strong'));
  await c.shot(`${shotsDir}/${scheme}-words-03-play.png`);
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(400);
  const sum = await text('.ks-result');
  check('summary', sum?.includes('Gut gelesen!') && sum.includes('8') && sum.toLowerCase().includes('wörter mit fehlern'), sum?.slice(0, 160));
  await c.shot(`${shotsDir}/${scheme}-words-04-summary.png`, true);

  // Katakana words (long vowels, small tsu, extended katakana)
  await click('Einstellungen');
  await sleep(300);
  await q(`[...document.querySelectorAll('.segmented button')].find((b) => b.textContent.includes('Katakana')).click()`);
  await click('Start');
  await sleep(500);
  const kataWords = [];
  for (let i = 0; i < 25; i++) { kataWords.push((await units()).join('')); await typeWord(); }
  check('25 katakana words without errors', (await text('.ks-accuracy strong')) === '25' && (await text('.ks-stats'))?.includes('✗ 0'), `${kataWords.slice(0, 12).join(' ')} … | ${await text('.ks-stats')}`);
  check('includes ー words', kataWords.some((w) => w.includes('ー')), '');
  await c.shot(`${shotsDir}/${scheme}-words-05-kata.png`);
  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'all good');
