// Lernkarten (flashcards): browse + review for kanji, browse for words. iPhone viewport.
import { spawn } from 'node:child_process';
import { CHROME, connect, sleep } from './cdp.mjs';

const [, , shotsDir, profileDir, scheme = 'dark'] = process.argv;
const PORT = 9346;
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const problems = [];
const check = (label, ok, info = '') => { console.log(ok ? '✓' : '✗', label, info); if (!ok) problems.push(label); };

try {
  const c = await connect(PORT);
  c.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') problems.push('EXC ' + m.params.exceptionDetails.exception?.description);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push('ERR ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  await c.send('Runtime.enable'); await c.send('Page.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  const q = (e) => c.evaluate(e);
  const text = (sel) => q(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, ' ').trim() ?? null`);
  const click = (label) => q(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(label)}).click()`);
  const has = (sel) => q(`!!document.querySelector(${JSON.stringify(sel)})`);
  const counter = () => text('.ks-top .ks-accuracy strong');
  const cardId = () => q(`document.querySelector('[data-card]')?.dataset.card`);
  const hidden = () => q(`[...document.querySelectorAll('button.fc-hidden')].map((b) => b.dataset.section).join(',')`);
  const key = async (k, code, vk) => {
    await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk });
    await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk });
    await sleep(120);
  };
  const swipe = async (fromX, toX, y = 420) => {
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fromX, y }] });
    for (let i = 1; i <= 5; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: fromX + ((toX - fromX) * i) / 5, y }] });
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(150);
  };
  const dbKanji = () => q(`new Promise((r) => { const o = indexedDB.open('kotodex'); o.onsuccess = () => { const a = o.result.transaction('progress').objectStore('progress').getAll(); a.onsuccess = () => { o.result.close(); r(a.result.filter((p) => p.type === 'kanji').map((p) => ({ id: p.itemId, correct: p.correct, wrong: p.wrong }))); }; }; })`);
  const S = (n) => `${shotsDir}/${scheme}-cards-${n}.png`;

  // ---- Kanji: entry + setup ----
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kanji' });
  await sleep(1500);
  check('kanji tab lists Lernkarten first', (await text('.mode-card strong')) === 'Lernkarten', await text('.mode-card strong'));
  await q(`document.querySelector('a.mode-card[href="#/kanji/cards"]').click()`);
  await sleep(1200);
  check('setup: browse + chapter 1 of N5 = 20 cards', (await text('.ks-setup-info'))?.startsWith('20 Karten'), await text('.ks-setup-info'));
  check('setup: kanji order options', (await q(`[...document.querySelectorAll('.segmented')].map((s) => s.innerText.replace(/\\s+/g, ' ')).join(' | ')`)).includes('Häufigkeit Striche Kapitel Gemischt'));
  await c.shot(S('01-setup'), true);

  // ---- Browse ----
  await click('Start');
  await sleep(500);
  check('browse: counter 1 / 20', (await counter()) === '1 / 20', await counter());
  check('browse: most frequent kanji first (日)', (await text('.fc-front-kanji')) === '日', await text('.fc-front-kanji'));
  check('browse: all three parts hidden', (await hidden()) === 'meaning,reading,extra', await hidden());
  await c.shot(S('02-front'));
  await q(`document.querySelector('button.fc-hidden[data-section=meaning]').click()`);
  await sleep(200);
  check('tap one part → only that part opens', (await hidden()) === 'reading,extra' && (await text('section[data-section=meaning]'))?.length > 10, await text('section[data-section=meaning]'));
  await c.shot(S('03-meaning'));
  await q(`document.querySelector('.fc-card').click()`);
  await sleep(250);
  check('tap the card → everything open', (await hidden()) === '', await hidden());
  check('readings with On + Kun', (await text('section[data-section=reading]'))?.includes('On') && (await text('section[data-section=reading]'))?.includes('Kun'), await text('section[data-section=reading]'));
  check('example words with furigana', (await q(`document.querySelectorAll('section[data-section=extra] li ruby').length`)) > 0);
  await c.shot(S('04-open'), true);

  const first = await cardId();
  await click('Weiter ›');
  await sleep(200);
  check('Weiter → 2 / 20, parts hidden again', (await counter()) === '2 / 20' && (await hidden()) === 'meaning,reading,extra', `${await counter()} | ${await hidden()}`);
  await click('‹');
  await sleep(200);
  check('‹ → back to the first card', (await cardId()) === first);
  await swipe(320, 80);
  check('swipe left → next card', (await counter()) === '2 / 20', await counter());
  await swipe(80, 320);
  check('swipe right → previous card', (await counter()) === '1 / 20', await counter());
  await key('ArrowRight', 'ArrowRight', 39);
  check('→ key → next card', (await counter()) === '2 / 20', await counter());
  await key(' ', 'Space', 32);
  check('space → reveal all', (await hidden()) === '', await hidden());
  await key(' ', 'Space', 32);
  check('space again → next card', (await counter()) === '3 / 20', await counter());
  for (let i = 0; i < 17; i++) { await click('Weiter ›'); await sleep(40); }
  check('last card: button says Fertig', !!(await q(`[...document.querySelectorAll('.fc-footer button')].find((b) => b.textContent.trim() === 'Fertig')`)));
  await click('Fertig');
  await sleep(400);
  check('browse summary', (await text('.ks-result h1')) === 'Stapel durchgeblättert!' && (await text('.big-score'))?.startsWith('20'), `${await text('.ks-result h1')} | ${await text('.big-score')}`);
  check('browsing does not touch the Dex', (await dbKanji()).length === 0);
  await c.shot(S('05-browse-done'));

  // ---- Review ----
  await click('Jetzt wiederholen');
  await sleep(500);
  check('review: 20 cards left, only "Aufdecken"', (await counter()) === '20' && (await text('.fc-footer')) === 'Aufdecken', `${await counter()} | ${await text('.fc-footer')}`);
  await c.shot(S('06-review-front'));
  await click('Aufdecken');
  await sleep(200);
  check('after reveal: Nochmal / Gewusst', (await text('.fc-footer')) === 'Nochmal Gewusst', await text('.fc-footer'));
  await c.shot(S('07-review-open'), true);
  const missed = await cardId();
  await click('Nochmal');
  await sleep(200);
  for (let i = 0; i < 4; i++) {
    await q(`document.querySelector('button.fc-hidden[data-section=reading]').click()`); // revealing one part is enough to rate
    await sleep(80);
    await click('Gewusst');
    await sleep(120);
  }
  check('"Nochmal" card comes back after 4 cards', (await cardId()) === missed, `${await cardId()} vs ${missed}`);
  check('counter: 16 left, 4 known', (await counter()) === '16' && (await text('.ks-score'))?.includes('✓ 4'), `${await counter()} | ${await text('.ks-score')}`);
  await sleep(300);
  const rows = await dbKanji();
  check('review answers reach the Dex', rows.length === 5 && rows.find((r) => r.id === missed)?.wrong === 1 && rows.filter((r) => r.correct === 1).length === 4, JSON.stringify(rows));
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(500);
  check('review summary', (await text('.ks-result h1')) === 'Gut geübt!' && (await text('.big-score'))?.startsWith('80 %'), `${await text('.ks-result h1')} | ${await text('.big-score')}`);
  check('missed card listed under "Noch üben"', (await q(`document.querySelector('.ks-result .section-title').textContent`)) === 'Noch üben (1)' && (await text('.ks-result .kw-list'))?.startsWith('日'), await text('.ks-result .kw-list'));
  await c.shot(S('08-review-done'), true);

  // ---- Setup: levels + Jōyō ----
  await click('Einstellungen');
  await sleep(300);
  check('setup remembers review mode', (await q(`document.querySelector('.segmented button.active')?.textContent`)) === 'Wiederholen');
  // Review the reading: separate Dex skill, the meaning answers above stay untouched
  await click('Lesung');
  await sleep(200);
  check('review Lesung: counts for the reading, nothing learned yet', (await text('.ks-setup-info'))?.includes('0 gelernt · 0 in Arbeit · 20 neu (Lesung)'), await text('.ks-setup-info'));
  await click('Start');
  await sleep(500);
  await click('Aufdecken');
  await sleep(150);
  const readCard = await cardId();
  await click('Gewusst');
  await sleep(300);
  const rowsReading = await dbKanji();
  check('review Lesung: stored as reading progress only', rowsReading.length === 6 && rowsReading.some((r) => r.id === `${readCard}:r` && r.correct === 1) && rowsReading.filter((r) => !r.id.endsWith(':r')).length === 5, JSON.stringify(rowsReading));
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(400);
  await click('Einstellungen');
  await sleep(300);
  await click('Level');
  await sleep(200);
  const n5 = await text('.ks-setup-info');
  await q(`[...document.querySelectorAll('.fc-levels button')].find((b) => b.textContent.startsWith('N4')).click()`);
  await sleep(200);
  check('levels: N5 + N4 combined', (await text('.ks-setup-info'))?.startsWith('245 Karten'), `${n5} → ${await text('.ks-setup-info')}`);
  await q(`[...document.querySelectorAll('.fc-levels button')].find((b) => b.textContent.startsWith('N5')).click()`);
  await q(`[...document.querySelectorAll('.fc-levels button')].find((b) => b.textContent.startsWith('N4')).click()`);
  await sleep(200);
  check('the last selected level cannot be switched off', (await q(`document.querySelectorAll('.fc-levels button[aria-pressed=true]').length`)) === 1, await text('.ks-setup-info'));
  await c.shot(S('09-setup-levels'), true);
  await click('Jōyō');
  await sleep(200);
  check('Jōyō: first frequency block = 20 cards', (await text('.ks-setup-info'))?.startsWith('20 Karten'), await text('.ks-setup-info'));

  // ---- Words ----
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/words' });
  await sleep(1200);
  check('words tab lists Lernkarten first', (await text('.mode-card strong')) === 'Lernkarten');
  await q(`document.querySelector('a.mode-card[href="#/words/cards"]').click()`);
  await sleep(1200);
  check('words setup: no Häufigkeit / Jōyō', !(await q(`document.querySelector('.ks-setup').innerText.includes('Häufigkeit') || document.querySelector('.ks-setup').innerText.includes('Jōyō')`)));
  check('words setup: chapter 1 = 30 cards', (await text('.ks-setup-info'))?.startsWith('30 Karten'), await text('.ks-setup-info'));
  await click('Wiederholen');
  await click('Lesung');
  await sleep(200);
  const readable = Number((await text('.ks-setup-info'))?.split(' ')[0]);
  check('words review Lesung: only words written with kanji', readable > 5 && readable < 30, await text('.ks-setup-info'));
  await click('Durchblättern');
  await sleep(200);
  await click('Start');
  await sleep(500);
  // find a word with kanji (front shows kanji, reading reveals furigana)
  for (let i = 0; i < 29 && !(await has('[data-section=extra]')); i++) { await click('Weiter ›'); await sleep(60); }
  check('word with kanji: 3 parts incl. "Kanji im Wort"', (await hidden()) === 'meaning,reading,extra', `${await text('.fc-front-word')} | ${await hidden()}`);
  await c.shot(S('10-word-front'));
  await q(`document.querySelector('button.fc-hidden[data-section=reading]').click()`);
  await sleep(200);
  check('reading revealed → furigana on the front', (await q(`document.querySelectorAll('.fc-front-word ruby').length`)) > 0, await text('.fc-front-word'));
  await q(`document.querySelector('.fc-card').click()`);
  await sleep(250);
  check('word meaning shows German', ((await text('section[data-section=meaning] .fc-main')) ?? '').length > 0, await text('section[data-section=meaning]'));
  await c.shot(S('11-word-open'), true);
  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'all good');
