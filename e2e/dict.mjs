import { spawn } from 'node:child_process';
import { CHROME, connect, sleep } from './cdp.mjs';

const [, , shotsDir, profileDir, scheme = 'dark'] = process.argv;
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9341', `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const problems = [];
const check = (label, ok, info = '') => { console.log(ok ? '✓' : '✗', label, info); if (!ok) problems.push(label); };

try {
  const c = await connect(9341);
  c.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') problems.push('EXC ' + m.params.exceptionDetails.exception?.description);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push('ERR ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  await c.send('Runtime.enable'); await c.send('Page.enable'); await c.send('Network.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  const q = (e) => c.evaluate(e);
  const text = (sel) => q(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, ' ').trim() ?? null`);
  const items = (n = 3) => q(`[...document.querySelectorAll('.dict-item')].slice(0, ${n}).map((b) => b.innerText.replace(/\\s+/g, ' ').trim())`);
  const setQuery = async (v) => {
    await q(`(() => { const i = document.querySelector('.dict-search input'); i.focus(); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await c.send('Input.insertText', { text: v });
    await sleep(250);
  };

  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dict' });
  await sleep(1500);
  check('header', (await text('.page-header'))?.includes('N5, N4, N3, N2, N1 · 8275 Wörter'), await text('.page-header p'));
  check('default list', (await text('.dict-count'))?.includes('Alle Wörter (8275)'), JSON.stringify(await items(3)));
  check('50 shown + more button', (await q(`document.querySelectorAll('.dict-item').length`)) === 50 && (await text('.dict-more'))?.includes('8225 weitere'));
  check('level chips Alle + N5..N1', (await q(`document.querySelectorAll('.chip').length`)) === 6);
  const chip = (label) => q(`[...document.querySelectorAll('.chip')].find((b) => b.innerText.trim() === ${JSON.stringify(label)}).click()`);
  const activeChips = () => q(`[...document.querySelectorAll('.chip.active')].map((b) => b.innerText.trim()).join(',')`);
  await chip('N5'); await chip('N4'); await sleep(200);
  check('multi-select N5 + N4', (await text('.dict-count'))?.includes('N5 + N4 (1324)') && (await activeChips()) === 'N5,N4', `${await text('.dict-count')} | ${await activeChips()}`);
  await chip('N5'); await sleep(200);
  check('toggle N5 off → only N4', (await text('.dict-count'))?.includes('N4 (640)') && (await activeChips()) === 'N4', await text('.dict-count'));
  for (const l of ['N5', 'N3', 'N2', 'N1']) await chip(l);
  await sleep(200);
  check('all levels picked → "Alle"', (await text('.dict-count'))?.includes('Alle Wörter (8275)') && (await activeChips()) === 'Alle', await activeChips());
  await chip('N3'); await chip('Alle'); await sleep(200);
  check('"Alle" resets the selection', (await text('.dict-count'))?.includes('Alle Wörter (8275)') && (await activeChips()) === 'Alle', await activeChips());
  await c.shot(`${shotsDir}/${scheme}-dict-01-list.png`);

  await setQuery('taberu');
  const t1 = await items(3);
  check('romaji "taberu" → 食べる first', t1[0]?.includes('食') && t1[0].includes('essen'), JSON.stringify(t1));
  check('furigana ruby rendered', (await q(`document.querySelector('.dict-item ruby rt')?.textContent`)) === 'た');
  await c.shot(`${shotsDir}/${scheme}-dict-02-taberu.png`);
  await setQuery('essen');
  check('German "essen"', (await items(3)).some((x) => x.includes('食べる') || x.includes('食')), JSON.stringify(await items(3)));
  await setQuery('てれび');
  check('hiragana finds katakana word', (await items(1))[0]?.includes('テレビ'), JSON.stringify(await items(1)));
  await setQuery('kohi');
  check('loose romaji "kohi" → コーヒー', (await items(1))[0]?.includes('コーヒー'), JSON.stringify(await items(1)));
  await setQuery('pond');
  check('English "pond" → 池', (await items(1))[0]?.includes('池'), JSON.stringify(await items(1)));
  await setQuery('kaku');
  const kaku = await items(4);
  check('書く now has a translated German meaning', kaku.some((x) => x.includes('書') && x.includes('schreiben')), JSON.stringify(kaku));
  await setQuery('kono');
  check('usually-kana: この shown as kana with kanji aside', (await items(1))[0]?.startsWith('この'), JSON.stringify(await items(1)));
  await setQuery('zzqx');
  check('no results message', (await text('.dict-count')) === '0 Treffer' && !!(await q(`document.querySelector('.card')`)));

  // Detail sheet
  await setQuery('taberu');
  await q(`document.querySelector('.dict-item').click()`);
  await sleep(350);
  const sheet = await text('.sheet');
  check('detail: reading + romaji', sheet?.includes('たべる · taberu'), sheet?.slice(0, 120));
  check('detail: POS German', sheet?.includes('Ichidan-Verb'), '');
  check('detail: main meaning (translated) + WaDoku + English', sheet?.includes('Bedeutung') && sheet.includes('aus dem Englischen übersetzt') && sheet.includes('Weitere deutsche Bedeutungen') && sheet.includes('to eat'), '');
  check('detail: source line', sheet?.includes('JMdict (EDRDG)'), '');
  await c.shot(`${shotsDir}/${scheme}-dict-03-detail.png`);
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
  check('Escape closes', !(await q(`!!document.querySelector('.sheet')`)));
  await setQuery('yon');
  await q(`[...document.querySelectorAll('.dict-item')].find((b) => b.innerText.includes('四')).click()`);
  await sleep(300);
  const yon = await text('.sheet');
  check('manual entry 四: only "vier; 4" + review note', yon?.includes('vier; 4') && !yon.includes('Ruine') && yon.includes('von Hand bereinigt'), '');
  await q(`document.querySelector('.sheet-backdrop').click()`);
  await setQuery('kono');
  await q(`document.querySelector('.dict-item').click()`);
  await sleep(300);
  check('この detail shows kanji note', (await text('.sheet'))?.includes('meist in Kana geschrieben'), '');
  await c.shot(`${shotsDir}/${scheme}-dict-04-kono.png`);
  await q(`document.querySelector('.sheet-backdrop').click()`);

  // Info page shows data sources + JMdict version
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/more/info' });
  await sleep(1200);
  const info = await text('main');
  check('info: EDRDG notice + version', info?.includes('Electronic Dictionaries Research Group') && info.includes('Stand: JMdict 3.6.2'), '');

  // Offline: dictionary still works from the service worker cache
  await c.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dict' });
  await sleep(1500);
  check('offline dictionary', (await text('.page-header p'))?.includes('8275 Wörter'), await text('.page-header p'));
  await c.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'all good');
