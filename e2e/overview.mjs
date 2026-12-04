// Kanji-Übersicht (Kanjidex): selection, sorting, detail with previous/next and reading tags,
// Jōyō kanji without JLPT level, "Als Lernkarten üben". iPhone viewport.
import { spawn } from 'node:child_process';
import { CHROME, connect, sleep } from './cdp.mjs';

const [, , shotsDir, profileDir, scheme = 'dark'] = process.argv;
const PORT = 9347;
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
  await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  const q = (e) => c.evaluate(e);
  const text = (sel) => q(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, ' ').trim() ?? null`);
  const seg = (label) => q(`[...document.querySelectorAll('.segmented button')].find((b) => b.textContent.trim() === ${JSON.stringify(label)}).click()`);
  const titles = () => q(`[...document.querySelectorAll('.wd-chapter-head strong')].map((s) => s.textContent)`);
  const summary = () => text('.dex-summary-head');
  const navText = () => text('.kd-nav');
  const S = (n) => `${shotsDir}/${scheme}-overview-${n}.png`;
  const waitFor = async (expr) => { for (let i = 0; i < 40 && !(await q(expr)); i++) await sleep(150); };

  // Entry from the Kanji tab
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kanji' });
  await sleep(1500);
  check('Kanji tab has the overview card', (await q(`[...document.querySelectorAll('a.mode-card')].map((a) => a.getAttribute('href')).join()`)).includes('#/dex/kanji'));
  await q(`document.querySelector('a.mode-card[href="#/dex/kanji"]').click()`);
  await waitFor(`document.querySelector('.kd-grid')`);
  check('N5 by chapter: 4 groups, first open with 20 kanji', (await titles()).length === 4 && (await q(`document.querySelectorAll('.kd-grid .kd-cell').length`)) === 20, JSON.stringify(await titles()));
  await c.shot(S('01-n5-chapters'));

  await seg('Häufigkeit');
  await sleep(250);
  check('sorted by frequency: blocks of 20, 日 first', JSON.stringify(await titles()) === '["Häufigste 1–20","Häufigste 21–40","Häufigste 41–60","Häufigste 61–79"]' && (await text('.kd-cell .kd-cell-char')) === '日', JSON.stringify(await titles()));
  await seg('Striche');
  await sleep(250);
  check('sorted by strokes: "1 Strich" group with 一', (await titles())[0] === '1 Strich' && (await text('.kd-cell .kd-cell-char')) === '一', (await titles()).slice(0, 3).join(', '));
  await c.shot(S('02-n5-strokes'));

  await seg('Jōyō');
  await sleep(400);
  check('Jōyō: 2136 kanji', (await summary())?.includes('/ 2136'), await summary());
  await seg('Kapitel');
  await sleep(400);
  check('Jōyō by chapter ends with the kanji without JLPT level', (await titles()).at(-1)?.startsWith('Ohne JLPT-Level'), (await titles()).at(-1));
  await seg('Alle');
  await sleep(400);
  check('Alle: 2383 kanji', (await summary())?.includes('/ 2383'), await summary());

  // Detail with previous / next (N5, chapter order)
  await seg('N5');
  await sleep(300);
  await q(`document.querySelector('.kd-cell').click()`);
  await waitFor(`document.querySelector('.kd-nav')`);
  const first = await text('.detail-char');
  check('detail: position 1 / 79', (await navText())?.includes('1 / 79'), await navText());
  await q(`document.querySelector('.kd-nav button[aria-label="Nächstes Kanji"]').click()`);
  await sleep(200);
  check('next → 2 / 79, other kanji', (await navText())?.includes('2 / 79') && (await text('.detail-char')) !== first, `${await text('.detail-char')} | ${await navText()}`);
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await sleep(200);
  check('→ key → 3 / 79', (await navText())?.includes('3 / 79'), await navText());
  await q(`document.querySelector('.kd-nav button[aria-label="Vorheriges Kanji"]').click()`);
  await sleep(200);
  check('previous → 2 / 79', (await navText())?.includes('2 / 79'), await navText());
  check('readings labelled On / Kun', (await q(`[...document.querySelectorAll('.sheet .fc-reading-row .pill')].map((p) => p.textContent).join()`)) === 'On,Kun');

  // Reading tags for example words (大: 大学 → On ダイ, 大切 → On タイ, 大きい → Kun おお(きい), 大人 → special)
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dex/kanji?k=大' });
  await waitFor(`document.querySelector('.er-tag')`);
  const tags = await q(`[...document.querySelectorAll('.kd-examples li')].map((li) => li.querySelector('.fc-list-word').innerText.replace(/\\s+/g, '') + ' → ' + (li.querySelector('.er-tag')?.innerText.replace(/\\s+/g, ' ') ?? '–'))`);
  console.log('  ', tags.join(' | '));
  const tagOf = (w) => tags.find((t) => t.includes(w))?.split(' → ')[1];
  check('大学 uses On ダイ', tagOf('だいがく')?.includes('ダイ'), tagOf('だいがく'));
  check('大切 uses On タイ', tagOf('たいせつ')?.includes('タイ'), tagOf('たいせつ'));
  check('大きい uses Kun おお(きい)', tagOf('おお') && tags.some((t) => t.includes('おお(きい)')), tags.filter((t) => t.includes('Kun')).join(' | '));
  check('大人 marked as special reading', tags.some((t) => t.includes('大人 = おとな')));
  await c.shot(S('03-detail-dai'), true);

  // A Jōyō kanji without JLPT level
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dex/kanji?k=分' });
  await waitFor(`document.querySelector('.detail-title')`);
  const head = await text('.detail-title');
  check('分: Jōyō without JLPT level, German meaning', head?.includes('kein JLPT-Level') && head?.includes('Minute'), head);
  await q(`document.querySelector('.sheet .icon-btn[aria-label="Schließen"]').click()`);
  await sleep(200);
  check('deep link selected Jōyō', (await q(`[...document.querySelectorAll('.segmented button.active')].map((b) => b.textContent.trim())`)).includes('Jōyō'));

  // Selection → flashcards
  await seg('Häufigkeit');
  await sleep(300);
  await q(`document.querySelector('.kd-cards-btn').click()`);
  await waitFor(`document.querySelector('.ks-setup')`);
  check('Lernkarten opened with the selection', (await q('location.hash')) === '#/kanji/cards' && (await text('.ks-setup-info'))?.startsWith('2136 Karten'), `${await q('location.hash')} | ${await text('.ks-setup-info')}`);
  const active = await q(`[...document.querySelectorAll('.segmented button.active')].map((b) => b.textContent.trim()).join()`);
  check('cards setup: Jōyō + Häufigkeit preselected', active.includes('Jōyō') && active.includes('Häufigkeit'), active);
  await c.shot(S('04-cards-setup'));

  // One group of the overview → exactly its kanji
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dex/kanji' });
  await waitFor(`document.querySelector('.kd-group-cards')?.textContent.trim() === 'Diese 20 als Lernkarten'`);
  await sleep(400); // the stored selection (Jōyō) is applied after the first render
  const groupBtn = await q(`document.querySelector('.kd-group-cards')?.textContent.trim() ?? null`);
  check('group button under the open block', groupBtn === 'Diese 20 als Lernkarten', JSON.stringify(groupBtn));
  await q(`document.querySelector('.kd-group-cards').click()`);
  await waitFor(`document.querySelector('.ks-setup')`);
  const from = await q(`[...document.querySelectorAll('.ks-setup p.small')].find((p) => p.textContent.includes('Aus der Kanji-Übersicht'))?.innerText ?? ''`);
  const activeNow = await q(`[...document.querySelectorAll('.segmented button.active')].map((b) => b.textContent.trim()).join()`);
  check('group → flashcards with exactly that group', (await text('.ks-setup-info'))?.startsWith('20 Karten') && activeNow.includes('Übersicht') && from.includes('Jōyō · Häufigste 1–20'), `${await text('.ks-setup-info')} | ${from}`);
  await c.shot(S('05-cards-from-group'));

  // Frequency blocks in the flashcard setup
  await seg('Jōyō');
  await sleep(250);
  const blocks = await q(`document.querySelectorAll('.ks-setup .chapter-grid .chapter:not(.all)').length`);
  check('Jōyō in flashcards: 107 frequency blocks', blocks === 107, String(blocks));
  await q(`[...document.querySelectorAll('.ks-setup .chapter-grid .chapter:not(.all)')].find((b) => b.querySelector('strong').textContent === '2').click()`);
  await sleep(200);
  check('block 2 → 20 cards', (await text('.ks-setup-info'))?.startsWith('20 Karten'), await text('.ks-setup-info'));
  await q(`document.querySelector('.ks-setup .chapter-grid .chapter.all').click()`);
  await sleep(200);
  check('"Alle" → 2136 cards', (await text('.ks-setup-info'))?.startsWith('2136 Karten'), await text('.ks-setup-info'));
  await c.shot(S('06-cards-blocks'), true);
  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'all good');
