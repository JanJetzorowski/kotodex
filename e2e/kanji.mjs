import { spawn } from 'node:child_process';
import { CHROME, connect, fakeJapaneseVoice, sleep } from './cdp.mjs';

const [, , shotsDir, profileDir, scheme = 'dark'] = process.argv;
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9345', `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const problems = [];
const check = (label, ok, info = '') => { console.log(ok ? '✓' : '✗', label, info); if (!ok) problems.push(label); };

try {
  const c = await connect(9345);
  c.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') problems.push('EXC ' + m.params.exceptionDetails.exception?.description);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push('ERR ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  await c.send('Runtime.enable'); await c.send('Page.enable');
  await fakeJapaneseVoice(c);
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  const q = (e) => c.evaluate(e);
  const text = (sel) => q(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, ' ').trim() ?? null`);
  const click = (label) => q(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(label)}).click()`);
  const target = () => q(`document.querySelector('[data-target]')?.dataset.target`);
  const answer = async (right) => { const t = await target(); await q(`[...document.querySelectorAll('.wq-option')].find((b) => (b.dataset.id === ${JSON.stringify(t)}) === ${right}).click()`); await sleep(80); return t; };
  const waitNext = async (prev) => { for (let i = 0; i < 30 && (await target()) === prev; i++) await sleep(50); };
  const enter = async () => { await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await sleep(60); };

  // Kanji tab
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kanji' });
  await sleep(1500);
  check('kanji tab: level rows', (await text('.level-overview'))?.includes('0 / 79') && (await q(`document.querySelectorAll('.level-row').length`)) === 5, await text('.level-overview'));
  await c.shot(`${shotsDir}/${scheme}-kanji-00-tab.png`);

  // Quiz: Kanji → Bedeutung
  await q(`document.querySelector('a.mode-card[href="#/kanji/quiz"]').click()`);
  await sleep(1200);
  check('N5 kanji chapters: 4 (79 / 20)', (await q(`document.querySelectorAll('.chapter:not(.all)').length`)) === 4);
  await c.shot(`${shotsDir}/${scheme}-kanji-01-setup.png`, true);
  await click('Start');
  await sleep(500);
  check('prompt shows a big kanji', (await q(`document.querySelector('.kq-kanji')?.textContent.length`)) === 1, await text('.kq-kanji'));
  check('options show EN meanings', (await q(`document.querySelectorAll('.wq-option .tag-en').length`)) === 4);
  await c.shot(`${shotsDir}/${scheme}-kanji-02-question.png`);
  const switchState = () => q(`document.querySelector('.reading-toggle')?.getAttribute('aria-pressed') ?? null`);
  const toggleState = (label) => q(`[...document.querySelectorAll('.toggle')].find((b) => b.textContent.includes(${JSON.stringify(label)}))?.getAttribute('aria-checked') ?? null`);
  check('k-m: reading switch, off by default', (await switchState()) === 'false' && !(await q(`document.querySelector('.kq-prompt-readings')`)));
  await q(`document.querySelector('.reading-toggle').click()`);
  await sleep(100);
  check('switch on → On/Kun under the kanji', (await switchState()) === 'true' && (await q(`document.querySelectorAll('.kq-prompt-readings .kr-tag').length`)) >= 1, await text('.kq-prompt-readings'));
  await c.shot(`${shotsDir}/${scheme}-kanji-02b-readings.png`);
  const spokenBefore = await q(`window.__spoken.length`);
  let prev = await answer(true);
  await waitNext(prev);
  check('readings stay on for the next kanji', !!(await q(`document.querySelector('.kq-prompt-readings .kr-tag')`)));
  prev = await answer(false);
  check('wrong → solution with readings + examples', !!(await q(`document.querySelector('.kq-solution-kanji')`)) && (await q(`document.querySelectorAll('.kq-solution-text .kr-tag').length`)) >= 1, (await text('.kq-solution-text'))?.slice(0, 120));
  const exRows = await q(`document.querySelectorAll('.kq-examples li').length`);
  check('examples with which reading + 🔊 each', exRows >= 1 && (await q(`document.querySelectorAll('.kq-examples .fc-speak').length`)) === exRows && (await q(`document.querySelectorAll('.kq-examples .er-tag').length`)) >= 1, String(exRows));
  check('nothing spoken before 🔊', (await q(`window.__spoken.length`)) === spokenBefore);
  await q(`document.querySelector('.kq-examples .fc-speak').click()`);
  await sleep(50);
  const said = await q(`window.__spoken.at(-1) ?? ''`);
  check('🔊 reads the example word in kana (not the bare kanji)', /^[ぁ-ゖァ-ヺー]+$/.test(said) && (await q(`document.querySelector('.kq-examples .fc-speak').getAttribute('aria-label')`)) === `${said} anhören`, said);
  await c.shot(`${shotsDir}/${scheme}-kanji-03-wrong.png`);
  await enter();
  const seen = new Set([prev]);
  for (let i = 0; i < 30; i++) { seen.add(await answer(false)); await enter(); }
  check('dosing: ≤ 8 kanji while nothing is learned', seen.size <= 8, String(seen.size));
  for (let i = 0; i < 60; i++) {
    const t = await target();
    const idx = await q(`[...document.querySelectorAll('.wq-option')].findIndex((b) => b.dataset.id === ${JSON.stringify(t)})`);
    await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: String(idx + 1), code: `Digit${idx + 1}`, text: String(idx + 1) });
    await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: String(idx + 1), code: `Digit${idx + 1}` });
    seen.add(t);
    await waitNext(t);
  }
  check('learned kanji make room for new ones', seen.size > 8, String(seen.size));
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(400);
  check('summary', (await text('.ks-result'))?.includes('neu gelernt'), (await text('.ks-result'))?.slice(0, 100));

  // Bedeutung → Kanji (look-alikes) and Kanji → Lesung
  await click('Einstellungen');
  await sleep(300);
  check('switch from the round is kept in the setup', (await toggleState('Lesung zeigen')) === 'true');
  await q(`[...document.querySelectorAll('.segmented button')].find((b) => b.textContent.includes('Abc')).click()`);
  await sleep(100);
  check('m-k: no reading option in setup', (await toggleState('Lesung zeigen')) === null);
  check('vorlesen off by default', (await toggleState('Beispielwort vorlesen')) === 'false');
  await q(`[...document.querySelectorAll('.toggle')].find((b) => b.textContent.includes('Beispielwort vorlesen')).click()`);
  await click('Start');
  await sleep(500);
  check('m-k: 4 kanji options in a grid', (await q(`document.querySelectorAll('.kq-grid .kq-option-kanji').length`)) === 4);
  check('m-k: no reading switch', (await switchState()) === null);
  const spokenMk = await q(`window.__spoken.length`);
  await answer(true);
  const saidMk = await q(`window.__spoken.at(-1) ?? ''`);
  check('m-k: example word read aloud after the answer', (await q(`window.__spoken.length`)) === spokenMk + 1 && /^[ぁ-ゖァ-ヺー]+$/.test(saidMk), saidMk);
  await c.shot(`${shotsDir}/${scheme}-kanji-04-mk.png`);
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);
  await click('Einstellungen'); // one answer given → summary first
  await sleep(300);
  await q(`[...document.querySelectorAll('.segmented button')].find((b) => b.textContent.includes('Lesung')).click()`);
  await sleep(100);
  check('k-r: counts for the reading, nothing learned there yet', (await text('.skill-hint'))?.includes('Lesung') && (await text('.ks-setup-info'))?.startsWith('0 gelernt · 0 in Arbeit'), `${await text('.skill-hint')} | ${await text('.ks-setup-info')}`);
  await click('Start');
  await sleep(500);
  check('k-r: reading options', (await q(`document.querySelectorAll('.kq-reading').length`)) === 4, await text('.wq-options'));
  check('k-r: no reading switch, no readings in the prompt', (await switchState()) === null && !(await q(`document.querySelector('.kq-prompt-readings')`)));
  await c.shot(`${shotsDir}/${scheme}-kanji-05-kr.png`);
  const krTarget = await answer(true);
  await sleep(200);
  const krRow = await q(`new Promise((r) => { const o = indexedDB.open('kotodex'); o.onsuccess = () => { const a = o.result.transaction('progress').objectStore('progress').get(${JSON.stringify(krTarget + ':r')}); a.onsuccess = () => { o.result.close(); r(a.result ?? null); }; }; })`);
  check('k-r: answer stored as reading progress', krRow?.type === 'kanji' && krRow.seen === 1 && krRow.correct === 1, JSON.stringify(krRow));
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);

  // Kanjidex
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dex/kanji' });
  await sleep(1500);
  check('kanjidex: title + dex switch incl. Statistik', (await text('.page-header h1')) === 'Kanjidex' && (await q(`document.querySelectorAll('.dex-switch button').length`)) === 4);
  check('kanjidex: chapter 1 with 20 tiles', (await q(`document.querySelectorAll('.kd-grid .kd-cell').length`)) === 20);
  const collected = await text('.dex-summary-head');
  check('kanjidex counts practised kanji', /^(\d+) \/ 79/.test(collected) && Number(collected.split(' ')[0]) > 8, collected);
  await c.shot(`${shotsDir}/${scheme}-kanji-06-dex.png`);
  await q(`[...document.querySelectorAll('.dex-controls .segmented button')].find((b) => b.textContent === 'Lesung').click()`);
  await sleep(200);
  check('kanjidex: Lesung view = only the k-r answer', (await text('.dex-summary-head'))?.startsWith('1 / 79 gesammelt'), await text('.dex-summary-head'));
  await c.shot(`${shotsDir}/${scheme}-kanji-06b-dex-reading.png`);
  await q(`[...document.querySelectorAll('.dex-controls .segmented button')].find((b) => b.textContent === 'Bedeutung').click()`);
  await sleep(200);
  await q(`[...document.querySelectorAll('.kd-cell')].find((b) => b.querySelector('.kd-cell-char').textContent === '日').click()`);
  await sleep(300);
  const sheet = await text('.sheet');
  check('detail: readings, meaning, examples', sheet?.includes('ニチ') && sheet.includes('day') && sheet.includes('Beispielwörter') && sheet.includes('Sonne'), sheet?.slice(0, 160));
  check('detail: stage per skill', (await q(`document.querySelectorAll('.sheet .skill-row').length`)) === 2, await text('.sheet .skill-stages'));
  await q(`document.querySelector('.sheet-backdrop').click()`);
  await sleep(200);
  await c.send('Page.navigate', { url: `http://localhost:4173/#/dex/kanji?k=${encodeURIComponent(krTarget.replace('kanji-', ''))}` });
  await sleep(1500);
  check('detail of the k-r kanji: Lesung gesehen, Bedeutung separate', (await text('.sheet .skill-row[data-skill="reading"]'))?.includes('gesehen'), await text('.sheet .skill-stages'));
  await c.shot(`${shotsDir}/${scheme}-kanji-07-detail.png`);
  await q(`document.querySelector('.sheet-backdrop').click()`);
  await sleep(200);

  // Deep link + parts navigation
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dex/kanji?k=%E8%AA%9E' });
  await sleep(1500);
  check('deep link opens 語', (await text('.sheet .detail-char')) === '語', await text('.sheet .detail-char'));
  const partLinks = await q(`[...document.querySelectorAll('.kd-part.link')].map((b) => b.textContent)`);
  check('parts that are kanji are links (言 口 五)', ['言', '口', '五'].every((p) => partLinks.includes(p)), JSON.stringify(partLinks));
  await q(`[...document.querySelectorAll('.kd-part.link')].find((b) => b.textContent === '言').click()`);
  await sleep(200);
  check('tap part → shows 言', (await text('.sheet .detail-char')) === '言');
  await q(`document.querySelector('.sheet-backdrop').click()`);

  // Dictionary → word → kanji
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dict' });
  await sleep(1800);
  await q(`(() => { const i = document.querySelector('.dict-search input'); i.focus(); })()`);
  await c.send('Input.insertText', { text: 'eigo' });
  await sleep(300);
  await q(`document.querySelector('.dict-item').click()`);
  await sleep(500);
  const wk = await q(`[...document.querySelectorAll('.word-kanji a')].map((a) => a.textContent).join('')`);
  check('word detail lists its kanji', wk === '英語', wk);
  await c.shot(`${shotsDir}/${scheme}-kanji-08-wordkanji.png`);
  await q(`[...document.querySelectorAll('.word-kanji a')].find((a) => a.textContent === '語').click()`);
  await sleep(1500);
  check('kanji link → Kanjidex with 語', (await q('decodeURIComponent(location.hash)')) === '#/dex/kanji?k=語' && (await text('.sheet .detail-char')) === '語', await q('decodeURIComponent(location.hash)'));

  // Bausteine-Pfad: stages of 10, each kanji after its parts, words only from known kanji, cards per stage
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kanji' });
  await sleep(1000);
  check('kanji tab: Bausteine-Pfad card', !!(await q(`document.querySelector('a.mode-card[href="#/kanji/path"]')`)));
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kanji/path' });
  await sleep(2000);
  check('path: N5 = 8 stages of 10', (await text('.page-header h1')) === 'Bausteine-Pfad' && (await q(`document.querySelectorAll('[data-etappe]').length`)) === 8 && (await text('.path-summary'))?.startsWith('8 Etappen'), await text('.path-summary'));
  const openStage = async (n) => {
    if ((await q(`document.querySelector('[data-etappe="${n}"] .wd-chapter-head').getAttribute('aria-expanded')`)) !== 'true') await q(`document.querySelector('[data-etappe="${n}"] .wd-chapter-head').click()`);
    await sleep(200);
  };
  await openStage(1);
  await c.shot(`${shotsDir}/${scheme}-kanji-09a-path.png`);
  check('path stage 1: 10 kanji rows, new Bausteine, words', (await q(`document.querySelectorAll('[data-etappe="1"] .path-row').length`)) === 10 && (await q(`document.querySelectorAll('[data-etappe="1"] .path-part').length`)) >= 1 && (await q(`document.querySelectorAll('[data-etappe="1"] .path-words li').length`)) >= 3);
  const order = await q(`[...document.querySelectorAll('[data-etappe]')].map((s) => s.querySelector('.path-preview').textContent).join('')`);
  check('path: 木 before 休, 日 before 間 (parts first)', order.indexOf('木') < order.indexOf('休') && order.indexOf('日') < order.indexOf('間') && order.length === 79, order);
  const kyuStage = await q(`[...document.querySelectorAll('[data-etappe]')].find((s) => s.querySelector('.path-preview').textContent.includes('休')).dataset.etappe`);
  await openStage(kyuStage);
  const kyuRow = await text(`[data-etappe="${kyuStage}"] .path-row[data-kanji="休"]`);
  check('path: 休 = 亻 Mensch + 木 Baum', kyuRow?.includes('亻 Mensch') && kyuRow.includes('木'), kyuRow);
  for (let n = 1; n <= Number(kyuStage); n++) await openStage(n);
  check('path: 亻 introduced once, in that stage or before', (await q(`document.querySelectorAll('.path-part[data-part="亻"]').length`)) === 1);
  await q(`document.querySelector('.path-row[data-kanji="休"]').scrollIntoView({ block: 'center' })`);
  await sleep(200);
  await c.shot(`${shotsDir}/${scheme}-kanji-09b-path-stage.png`);
  await q(`window.scrollTo(0, 0)`);
  await q(`document.querySelector('[data-etappe="${kyuStage}"] .path-row[data-kanji="休"]').click()`);
  await sleep(400);
  check('path: tap → kanji detail with Eselsbrücke', (await text('.sheet .detail-char')) === '休' && !!(await q(`document.querySelector('.sheet textarea')`)), await text('.sheet .detail-char'));
  await q(`document.querySelector('.sheet-backdrop').click()`);
  await sleep(200);
  await q(`[...document.querySelectorAll('[data-etappe="1"] .path-actions button')].find((b) => b.textContent.includes('Kanji')).click()`);
  await sleep(1500);
  check('path → flashcards with exactly that stage', (await q('location.hash')) === '#/kanji/cards' && (await text('.ks-setup-info'))?.startsWith('10 Karten') && (await text('.ks-setup'))?.includes('Aus dem Bausteine-Pfad: Etappe 1'), await text('.ks-setup-info'));

  // Bausteine: components with real radical forms, kanji per component, flashcards
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kanji' });
  await sleep(1200);
  check('kanji tab: Bausteine card', !!(await q(`document.querySelector('a.mode-card[href="#/kanji/parts"]')`)));
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kanji/parts' });
  await sleep(1500);
  const tiles = await q(`[...document.querySelectorAll('.part-tile')].map((b) => b.dataset.part)`);
  check('parts: N5 grid, radical forms instead of substitutes', tiles.length > 30 && tiles.includes('亻') && !tiles.includes('化'), tiles.slice(0, 12).join(' '));
  await c.shot(`${shotsDir}/${scheme}-kanji-09-parts.png`);
  await q(`document.querySelector('.part-tile[data-part="亻"]').click()`);
  await sleep(500);
  const ps = await text('.sheet');
  check('parts: 亻 = Mensch, left, from 化, kanji 休', ps?.includes('Mensch') && ps.includes('links im Kanji') && ps.includes('化') && !!(await q(`document.querySelector('.part-kanji-tile[data-kanji="休"]')`)), ps?.slice(0, 160));
  await c.shot(`${shotsDir}/${scheme}-kanji-10-part-detail.png`);
  const nCards = await q(`document.querySelector('.sheet .part-kanji').querySelectorAll('.part-kanji-tile').length`);
  await q(`document.querySelector('.part-cards-btn').click()`);
  await sleep(1500);
  check('parts → flashcards with exactly these kanji', (await q('location.hash')) === '#/kanji/cards' && (await text('.ks-setup-info'))?.startsWith(`${nCards} Karten`) && (await text('.ks-setup'))?.includes('Baustein 亻'), `${nCards} | ${await text('.ks-setup-info')}`);
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dex/kanji?k=%E4%BB%8A' });
  await sleep(1500);
  const imaParts = await q(`[...document.querySelectorAll('.kd-part')].map((e) => e.tagName + ':' + e.textContent + ':' + (e.getAttribute('href') ?? ''))`);
  check('今: 个 (only the roof) links to Bausteine, not to the kanji 个', imaParts.some((x) => x.startsWith('A:个:#/kanji/parts?p=')), imaParts.join(' | '));
  await q(`document.querySelector('.sheet-backdrop')?.click()`);

  // Meine Eselsbrücke: typed text is saved, survives browsing to another kanji and back
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dex/kanji?k=%E4%BC%91' });
  await sleep(1500);
  check('休 detail: mnemonic field with parts hint', !!(await q(`document.querySelector('.mnemonic-input')`)) && (await text('.mnemonic-foot'))?.includes('亻 Mensch'), await text('.mnemonic-foot'));
  await q(`document.querySelector('.mnemonic-input').focus()`);
  await c.type('Ein Mensch lehnt am Baum');
  await sleep(1200);
  check('mnemonic saved', (await text('.mnemonic-status')) === 'Gespeichert', await text('.mnemonic-status'));
  await c.shot(`${shotsDir}/${scheme}-kanji-11-mnemonic.png`);
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await sleep(300);
  check('arrow keys while typing do not browse', (await text('.sheet .detail-char')) === '休', await text('.sheet .detail-char'));
  await q(`document.querySelector('.mnemonic-input').blur()`);
  await q(`[...document.querySelectorAll('.kd-nav .btn')].pop().click()`);
  await sleep(400);
  const other = await text('.sheet .detail-char');
  check('next kanji has its own (empty) mnemonic', other !== '休' && (await q(`document.querySelector('.mnemonic-input').value`)) === '', other);
  await q(`[...document.querySelectorAll('.kd-nav .btn')][0].click()`);
  await sleep(400);
  check('back to 休: mnemonic still there', (await text('.sheet .detail-char')) === '休' && (await q(`document.querySelector('.mnemonic-input').value`)) === 'Ein Mensch lehnt am Baum');
  const stored = await q(`new Promise((res) => { const r = indexedDB.open('kotodex'); r.onsuccess = () => { const g = r.result.transaction('settings').objectStore('settings').get('mnemonic:休'); g.onsuccess = () => res(g.result?.value?.text ?? null); }; })`);
  check('mnemonic stored in settings (part of the backup)', stored === 'Ein Mensch lehnt am Baum', String(stored));
  await q(`document.querySelector('.sheet-backdrop')?.click()`);

  // Kanji-Speed: countdown hides the kanji, 15 s round, record saved
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kanji/speed' });
  await sleep(1500);
  await q(`[...document.querySelectorAll('.segmented[aria-label="Zeit"] button')].find((b) => b.textContent.trim() === '15 s').click()`);
  await sleep(100);
  await click('Start');
  await sleep(300);
  check('speed: countdown hides the kanji', !!(await q(`document.querySelector('.ks-countdown')`)) && !(await q(`document.querySelector('.kq-kanji')`)));
  await sleep(2300);
  let rightAnswers = 0;
  for (let i = 0; i < 6; i++) {
    const t = await q(`document.querySelector('[data-target]').dataset.target`);
    await q(`document.querySelector('.wq-option[data-id="${t}"]').click()`);
    rightAnswers++;
    await sleep(120);
  }
  const t2 = await q(`document.querySelector('[data-target]').dataset.target`);
  await q(`[...document.querySelectorAll('.wq-option')].find((b) => b.dataset.id !== ${JSON.stringify('x')} && b.dataset.id !== document.querySelector('[data-target]').dataset.target).click()`);
  await sleep(100);
  check('speed: combo + score, wrong shows the answer', (await text('.ks-score strong')) !== '0' && !!(await q(`document.querySelector('.wq-option.right[data-id="${t2}"]')`)), await text('.ks-stats'));
  await c.shot(`${shotsDir}/${scheme}-kanji-12-speed.png`);
  await sleep(14000);
  const res = await text('.ks-result');
  check('speed: result with record', res?.includes('Neuer Rekord') && res.includes('Punkte') && res.includes(`✓`) === false, res?.slice(0, 120));
  await click('Einstellungen');
  await sleep(400);
  check('speed: record shown in setup', (await text('.ks-setup-info'))?.startsWith('Rekord:'), await text('.ks-setup-info'));

  // Info page lists KANJIDIC2
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/more/info' });
  await sleep(1200);
  check('info lists KANJIDIC2 + KRADFILE', (await text('main'))?.includes('KANJIDIC2') && (await text('main')).includes('KRADFILE'));
  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'all good');
