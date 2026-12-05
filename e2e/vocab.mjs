import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { CHROME, connect, fakeJapaneseVoice, sleep } from './cdp.mjs';
import { toRomaji } from 'wanakana';
import { dateReadings, numberReadings, timeReadings } from '../src/data/numbers.ts';
import { imageIndex } from '../src/data/images.ts';

const [, , shotsDir, dataDir, profileDir, scheme = 'dark'] = process.argv;
const kana = JSON.parse(readFileSync(`${dataDir}/kana.json`, 'utf8')).kana;
const byChar = new Map(kana.map((k) => [k.char, k]));
const words = [5, 4, 3, 2, 1].flatMap((l) => JSON.parse(readFileSync(`${dataDir}/words-n${l}.json`, 'utf8')).words);
const byId = new Map(words.map((w) => [w.id, w]));
const pictures = imageIndex(JSON.parse(readFileSync(`${dataDir}/images.json`, 'utf8')), words);
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9344', `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const problems = [];
const check = (label, ok, info = '') => { console.log(ok ? '✓' : '✗', label, info); if (!ok) problems.push(label); };

/** Test-side romaji for a kana reading (units like the app: yoon, っ, ー). */
function romajiOf(reading) {
  const chars = [...reading];
  const units = [];
  for (let i = 0; i < chars.length; i++) {
    const two = chars[i] + (chars[i + 1] ?? '');
    if (chars[i + 1] && /[ぁぃぅぇぉゃゅょァィゥェォャュョ]/.test(chars[i + 1]) && byChar.has(two)) { units.push(two); i++; } else units.push(chars[i]);
  }
  return units.map((u, i) => {
    if (u === 'っ' || u === 'ッ') return byChar.get(units[i + 1])?.romaji[0][0] ?? 'xtu';
    if (u === 'ー') return byChar.get(units[i - 1]).romaji[0].slice(-1);
    return byChar.get(u).romaji[0];
  }).join('');
}

try {
  const c = await connect(9344);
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
  const answer = async (right) => {
    const t = await target();
    await q(`[...document.querySelectorAll('.wq-option')].find((b) => (b.dataset.id === ${JSON.stringify(t)}) === ${right}).click()`);
    await sleep(80);
    return t;
  };
  const waitNext = async (prev) => { for (let i = 0; i < 30 && (await target()) === prev; i++) await sleep(50); };
  const spoken = () => q(`window.__spoken.at(-1) ?? null`);
  const switchState = () => q(`document.querySelector('.reading-toggle')?.getAttribute('aria-pressed') ?? null`);
  const toggleState = (label) => q(`[...document.querySelectorAll('.toggle')].find((b) => b.textContent.includes(${JSON.stringify(label)}))?.getAttribute('aria-checked') ?? null`);
  const showsKanji = (w) => !!w.kanji && !w.usuallyKana;
  /** Stored word progress: row ID → seen (reading rows end in ":r"). */
  const wordRows = () => q(`new Promise((r) => { const o = indexedDB.open('kotodex'); o.onsuccess = () => { const a = o.result.transaction('progress').objectStore('progress').getAll(); a.onsuccess = () => { o.result.close(); r(Object.fromEntries(a.result.filter((p) => p.type === 'word').map((p) => [p.itemId, p.seen]))); }; }; })`);

  // Words tab
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/words' });
  await sleep(1500);
  check('words tab: 5 level rows', (await q(`document.querySelectorAll('.level-row').length`)) === 5, await text('.level-overview'));
  check('words tab: mode cards', (await q(`[...document.querySelectorAll('a.mode-card')].map((a) => a.getAttribute('href')).join()`)).includes('#/words/quiz'));
  await c.shot(`${shotsDir}/${scheme}-vocab-00-tab.png`);

  // Quiz setup: chapters
  await q(`document.querySelector('a.mode-card[href="#/words/quiz"]').click()`);
  await sleep(1200);
  const chapterCount = await q(`document.querySelectorAll('.chapter:not(.all)').length`);
  check('N5 chapters (684 / 30 → 23)', chapterCount === 23, String(chapterCount));
  await q(`[...document.querySelectorAll('.chapter')].find((b) => b.querySelector('strong')?.textContent === '1').click()`);
  await sleep(200);
  check('chapter 1 selected: 30 new', (await text('.ks-setup-info'))?.includes('30 neu'), await text('.ks-setup-info'));
  await c.shot(`${shotsDir}/${scheme}-vocab-01-setup.png`, true);
  await click('Start');
  await sleep(600);
  check('first question marked as new', !!(await q(`document.querySelector('.wq-new')`)));
  check('4 options', (await q(`document.querySelectorAll('.wq-option').length`)) === 4);
  const optionIds = await q(`[...document.querySelectorAll('.wq-option')].map((b) => b.dataset.id)`);
  const opts = optionIds.map((id) => byId.get(id));
  const tw = byId.get(await target());
  const glossOverlap = opts.filter((o) => o.id !== tw.id && (o.meaningsDe[0] && o.meaningsDe[0] === tw.meaningsDe[0]));
  check('no duplicate meaning among options', glossOverlap.length === 0, opts.map((o) => o.meaningsDe[0] ?? o.meaningsEn[0]).join(' | '));
  await c.shot(`${shotsDir}/${scheme}-vocab-02-question.png`);

  // In-round reading switch: furigana on by default, can be switched off and on during the round
  check('reading switch in the prompt, on by default', (await switchState()) === 'true');
  await q(`document.querySelector('.reading-toggle').click()`);
  await sleep(100);
  check('switch off → no furigana in prompt or options', (await switchState()) === 'false' && (await q(`document.querySelectorAll('.wq-prompt rt, .wq-options rt').length`)) === 0);
  await c.shot(`${shotsDir}/${scheme}-vocab-02b-no-furigana.png`);
  await q(`document.querySelector('.reading-toggle').click()`);
  await sleep(100);
  check('switch on again → furigana back', (await switchState()) === 'true' && (!showsKanji(tw) || (await q(`document.querySelectorAll('.wq-prompt rt').length`)) > 0), tw.kanji ?? tw.kana);
  await q(`document.querySelector('.reading-toggle').click()`); // off for the rest of the round
  await sleep(100);

  // Correct → auto next; wrong → feedback + Weiter
  let prev = await answer(true);
  check('correct → "Richtig!"', (await text('.wq-right')) === 'Richtig!');
  await waitNext(prev);
  prev = await answer(false);
  check('wrong → solution + Weiter', !!(await q(`document.querySelector('.wq-feedback')`)) && !!(await q(`document.querySelector('.wq-option.right')`)), (await text('.wq-solution'))?.slice(0, 80));
  check('switch stays off on later questions', (await switchState()) === 'false' && (await q(`document.querySelectorAll('.wq-prompt rt').length`)) === 0);
  await q(`document.querySelector('.wq-solution .fc-speak').click()`);
  await sleep(50);
  check('wrong → 🔊 reads the word', (await spoken()) === byId.get(prev).kana, `${await spoken()} vs ${byId.get(prev).kana}`);
  await c.shot(`${shotsDir}/${scheme}-vocab-03-wrong.png`);
  await click('Weiter');
  await sleep(150);

  // Dosing: always wrong → at most 8 different words
  const seenTargets = new Set([prev]);
  for (let i = 0; i < 40; i++) {
    const t = await answer(false);
    seenTargets.add(t);
    await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await sleep(60);
  }
  check('dosing: ≤ 8 words in rotation while nothing is learned', seenTargets.size <= 8, String(seenTargets.size));
  // Answer right via keys 1–4 → words get learned, new ones come in
  for (let i = 0; i < 80; i++) {
    const t = await target();
    const idx = await q(`[...document.querySelectorAll('.wq-option')].findIndex((b) => b.dataset.id === ${JSON.stringify(t)})`);
    await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: String(idx + 1), code: `Digit${idx + 1}`, text: String(idx + 1) });
    await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: String(idx + 1), code: `Digit${idx + 1}` });
    seenTargets.add(t);
    await waitNext(t);
  }
  check('learned words make room for new ones', seenTargets.size > 8, String(seenTargets.size));
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(400);
  const sum = await text('.ks-result');
  check('summary with "neu gelernt" and missed words', sum?.includes('neu gelernt') && sum.toLowerCase().includes('noch üben'), sum?.slice(0, 140));
  await c.shot(`${shotsDir}/${scheme}-vocab-04-summary.png`, true);

  await click('Einstellungen');
  await sleep(300);
  check('switch from the round is kept in the setup', (await toggleState('Furigana zeigen')) === 'false');

  // Hören → Wort: never furigana (the reading is the answer)
  await q(`[...document.querySelectorAll('.toggle')].find((b) => b.textContent.includes('Furigana zeigen')).click()`);
  await q(`[...document.querySelectorAll('.segmented button')].find((b) => b.textContent.includes('🔊')).click()`);
  await sleep(100);
  check('audio: no furigana / vorlesen option in setup', (await toggleState('Furigana zeigen')) === null && (await toggleState('Wort vorlesen')) === null);
  check('audio: counts for the reading', (await text('.skill-hint'))?.includes('Lesung'), await text('.skill-hint'));
  await click('Start');
  await sleep(600);
  const at = byId.get(await target());
  check('audio: word spoken, no reading switch, no furigana', (await q(`window.__spoken.includes(${JSON.stringify(at.kana)})`)) && (await switchState()) === null && (await q(`document.querySelectorAll('.wq-options rt').length`)) === 0, at.kana);
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);

  // De → Jp direction, word read aloud after each answer
  await q(`[...document.querySelectorAll('.segmented button')].find((b) => b.textContent.trim().startsWith('De')).click()`);
  await sleep(100);
  check('de-jp setup: furigana on again, vorlesen off', (await toggleState('Furigana zeigen')) === 'true' && (await toggleState('Wort vorlesen')) === 'false');
  check('de-jp: counts for the meaning', (await text('.skill-hint'))?.includes('Bedeutung'), await text('.skill-hint'));
  await q(`[...document.querySelectorAll('.toggle')].find((b) => b.textContent.includes('Wort vorlesen')).click()`);
  const spokenBefore = await q(`window.__spoken.length`);
  await click('Start');
  await sleep(500);
  check('de-jp: prompt shows meaning, options show words', !!(await q(`document.querySelector('.wq-prompt .wq-meaning.big')`)) && (await q(`document.querySelectorAll('.wq-option .wq-word').length`)) === 4);
  check('de-jp: reading switch on, nothing spoken before the answer', (await switchState()) === 'true' && (await q(`window.__spoken.length`)) === spokenBefore);
  await c.shot(`${shotsDir}/${scheme}-vocab-05-dejp.png`);
  const dj = await answer(true);
  check('de-jp: word read aloud after the answer', (await spoken()) === byId.get(dj).kana, `${await spoken()} vs ${byId.get(dj).kana}`);
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);

  // Lesung tippen
  const rowsBeforeReading = await wordRows();
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/words/reading' });
  await sleep(1200);
  check('reading: counts for the reading', (await text('.skill-hint'))?.includes('Lesung'), await text('.skill-hint'));
  const spokenBeforeReading = await q(`window.__spoken.length`);
  check('reading: setup counts kanji words', /\d+ Wörter mit Kanji/.test(await text('.ks-setup-info')), await text('.ks-setup-info'));
  await click('Start');
  await sleep(500);
  const r1 = byId.get(await target());
  check('reading: kanji shown without furigana', !(await q(`!!document.querySelector('.wr-kanji rt')`)) && (await text('.wr-kanji')) === r1.kanji, `${r1.kanji} (${r1.kana})`);
  check('reading: one slot per kana unit', (await q(`document.querySelectorAll('.wr-slot').length`)) >= 1);
  await c.type(romajiOf(r1.kana));
  await sleep(120);
  check('reading: word solved → last card', (await text('.ks-accuracy strong')) === '1' && (await text('.kw-last'))?.includes(r1.kana), 'target=' + r1.kanji + '/' + r1.kana + ' typed=' + romajiOf(r1.kana) + ' count=' + (await text('.ks-accuracy strong')) + ' last=' + (await text('.kw-last')) + ' board=' + (await text('.wr-board')));
  check('reading: nothing read aloud by default', (await q(`window.__spoken.length`)) === spokenBeforeReading);
  await q(`document.querySelector('.kw-last .fc-speak').click()`);
  await sleep(50);
  check('reading: 🔊 on the solved word, keyboard stays', (await spoken()) === r1.kana && (await q(`document.activeElement?.classList.contains('ks-hidden-input')`)), String(await spoken()));
  const r2 = byId.get(await target());
  const firstKana = byChar.get([...r2.kana][0]);
  await c.type(firstKana?.romaji.includes('shi') ? 'ka' : 'shi');
  await sleep(120);
  check('reading: mistake shows the kana + romaji', !!(await q(`document.querySelector('.wr-slot.current.bad')`)), await text('.wr-slot.current'));
  await c.shot(`${shotsDir}/${scheme}-vocab-06-reading.png`);
  await c.type(romajiOf(r2.kana));
  await sleep(120);
  for (let i = 0; i < 3; i++) { const w = byId.get(await target()); await c.type(romajiOf(w.kana)); await sleep(100); }
  check('reading: 5 words', (await text('.ks-accuracy strong')) === '5', await text('.ks-accuracy strong'));
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(400);
  check('reading summary', (await text('.ks-result'))?.includes('4 / 5'), (await text('.ks-result'))?.slice(0, 100));
  const rowsAfterReading = await wordRows();
  const meaningRows = (rows) => JSON.stringify(Object.entries(rows).filter(([id]) => !id.endsWith(':r')).sort());
  check('reading: answers go to the reading skill only', rowsAfterReading[`${r1.id}:r`] >= 1 && rowsAfterReading[`${r2.id}:r`] >= 1 && meaningRows(rowsAfterReading) === meaningRows(rowsBeforeReading), `${r1.id}:r=${rowsAfterReading[`${r1.id}:r`]}`);

  // Hör-Rätsel: hear a word, pick its kanji spelling (Kanji tab card → words quiz with preset)
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kanji' });
  await sleep(1000);
  check('kanji tab: Hör-Rätsel card', !!(await q(`document.querySelector('a.mode-card[href="#/words/quiz?d=audio-kanji"]')`)));
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/words/quiz?d=audio-kanji' });
  await sleep(1500);
  check('Hör-Rätsel setup', (await text('.page-header h1')) === 'Hör-Rätsel' && (await q(`document.querySelector('.segmented[aria-label="Richtung"] button.active')?.textContent`))?.includes('字'), await text('.page-header'));
  await click('Start');
  await sleep(700);
  let traps = 0;
  let allKanji = true;
  let heard = true;
  for (let i = 0; i < 8; i++) {
    const tw = byId.get(await target());
    const opts = (await q(`[...document.querySelectorAll('.wq-option')].map((b) => b.dataset.id)`)).map((id) => byId.get(id));
    if (!opts.every((o) => o.kanji && !o.usuallyKana) || (await q(`document.querySelectorAll('.wq-options rt').length`))) allKanji = false;
    if (!(await q(`window.__spoken.includes(${JSON.stringify(tw.kana)})`))) heard = false;
    if (opts.some((o) => o.id !== tw.id && [...tw.kanji].some((ch) => /[一-鿿]/.test(ch) && o.kanji.includes(ch)))) traps++;
    if (i === 0) await c.shot(`${shotsDir}/${scheme}-vocab-10-riddle.png`);
    const t = await answer(true);
    await waitNext(t);
  }
  check('Hör-Rätsel: only kanji spellings, no furigana, word spoken', allKanji && heard);
  check('Hör-Rätsel: traps share a kanji', traps >= 3, `${traps} / 8`);
  await answer(false);
  check('Hör-Rätsel: wrong → solution with furigana', (await q(`document.querySelectorAll('.wq-solution rt').length`)) > 0, await text('.wq-solution'));
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(400);

  // Bilder-Quiz: emoji → word (Words tab card → words quiz with preset, whole level)
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/words' });
  await sleep(1000);
  check('words tab: Bilder-Quiz card', !!(await q(`document.querySelector('a.mode-card[href="#/words/quiz?d=image"]')`)));
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/words/quiz?d=image' });
  await sleep(1500);
  check('Bilder-Quiz setup: title, whole level, counts for the meaning', (await text('.page-header h1')) === 'Bilder-Quiz' && (await q(`document.querySelector('.chapter.all')?.getAttribute('aria-checked')`)) === 'true' && (await text('.skill-hint'))?.includes('Bedeutung'), `${await text('.page-header h1')} | ${await text('.skill-hint')}`);
  const pictureCount = Number((await text('.chapter.all span'))?.split(' / ')[1]);
  check('Bilder-Quiz: only words with a picture', pictureCount > 20 && pictureCount < 200 && pictureCount === [...pictures.keys()].filter((id) => byId.get(id).jlpt === 5).length, String(pictureCount));
  await click('Start');
  await sleep(600);
  let picturesOk = true;
  for (let i = 0; i < 6; i++) {
    const t = await target();
    const shown = await text('.wq-image');
    const opts = await q(`[...document.querySelectorAll('.wq-option')].map((b) => b.dataset.id)`);
    const imgs = opts.map((id) => pictures.get(id));
    if (shown !== pictures.get(t) || opts.length !== 4 || imgs.some((x) => !x) || new Set(imgs).size !== 4) { picturesOk = false; console.log('  picture round', t, shown, JSON.stringify(imgs)); }
    if (i === 0) await c.shot(`${shotsDir}/${scheme}-vocab-10b-pictures.png`);
    await answer(true);
    await waitNext(t);
  }
  check('Bilder-Quiz: emoji of the target, 4 words with other pictures', picturesOk);
  check('Bilder-Quiz: reading switch in the round', (await switchState()) !== null);
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(400);
  await click('Einstellungen');
  await sleep(300);
  await q(`[...document.querySelectorAll('.segmented button')].find((b) => b.textContent === 'N1').click()`);
  await sleep(200);
  check('Bilder-Quiz: N1 has no pictures → hint, no start', (await text('.ks-setup-info'))?.includes('N5–N3') && (await q(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Start').disabled`)), await text('.ks-setup-info'));
  // Hören → Bild: hear the word, tap its picture (counts for the reading)
  await q(`[...document.querySelectorAll('.segmented button')].find((b) => b.textContent === 'N5').click()`);
  await q(`[...document.querySelectorAll('.segmented[aria-label="Richtung"] button')].find((b) => b.textContent.includes('🔊') && b.textContent.includes('🖼')).click()`);
  await sleep(200);
  check('Hören → Bild: setup in a 3-column grid, counts for the reading', (await q(`document.querySelector('.segmented.grid')?.querySelectorAll('button').length`)) === 6 && (await text('.skill-hint'))?.includes('Lesung'), await text('.skill-hint'));
  await c.shot(`${shotsDir}/${scheme}-vocab-10c-picture-setup.png`, true);
  await click('Start');
  await sleep(700);
  let hearOk = true;
  for (let i = 0; i < 5; i++) {
    const t = await target();
    const opts = await q(`[...document.querySelectorAll('.wq-options.pictures .wq-option')].map((b) => [b.dataset.id, b.textContent])`);
    const heard = await q(`window.__spoken.includes(${JSON.stringify(byId.get(t).kana)})`);
    if (opts.length !== 4 || !heard || !opts.some(([id, txt]) => id === t && txt.includes(pictures.get(t))) || new Set(opts.map(([id]) => pictures.get(id))).size !== 4) { hearOk = false; console.log('  hear round', t, JSON.stringify(opts)); }
    if (i === 0) await c.shot(`${shotsDir}/${scheme}-vocab-10d-hear-picture.png`);
    await answer(true);
    await waitNext(t);
  }
  check('Hören → Bild: word spoken, 4 different pictures incl. the right one', hearOk);
  await answer(false);
  check('Hören → Bild: wrong → word + meaning shown', !!(await text('.wq-solution')), await text('.wq-solution'));
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);

  // Lang oder kurz? – hear a real word, pick it over a long/short or っ variant
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kana' });
  await sleep(1000);
  check('kana tab: listening card', !!(await q(`document.querySelector('a.mode-card[href="#/kana/listen"]')`)));
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kana/listen' });
  await sleep(1500);
  check('listen setup: words counted', /^\d+ Wörter/.test((await text('.ks-setup-info')) ?? ''), await text('.ks-setup-info'));
  await click('Start');
  await sleep(700);
  const lt = async () => { const [id, trap] = (await target()).split('|'); return { w: byId.get(id), trap }; };
  let cur = await lt();
  const lopts = await q(`[...document.querySelectorAll('.hl-option')].map((b) => b.dataset.option)`);
  check('listen: 2 options = word + trap, word spoken', lopts.length === 2 && lopts.includes(cur.w.kana) && lopts.includes(cur.trap) && cur.trap !== cur.w.kana && (await q(`window.__spoken.at(-1)`)) === cur.w.kana, `${cur.w.kana} / ${cur.trap}`);
  await c.shot(`${shotsDir}/${scheme}-vocab-11-listen.png`);
  await q(`document.querySelector('.hl-option[data-option="${cur.w.kana}"]').click()`);
  await sleep(150);
  check('listen: right → Richtig + meaning', (await text('.wq-right')) === 'Richtig!' && !!(await text('.hl-meaning')));
  for (let i = 0; i < 30 && (await lt()).w.id === cur.w.id; i++) await sleep(100);
  cur = await lt();
  await q(`document.querySelector('.hl-option[data-option="${cur.trap}"]').click()`);
  await sleep(150);
  await q(`[...document.querySelectorAll('.hl-compare .btn')][1].click()`);
  await sleep(50);
  check('listen: wrong → compare both (your choice spoken)', (await q(`window.__spoken.at(-1)`)) === cur.trap, String(await q(`window.__spoken.at(-1)`)));
  await c.shot(`${shotsDir}/${scheme}-vocab-12-listen-wrong.png`);
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(400);
  check('listen summary: 1 / 2 + missed word', (await text('.big-score'))?.includes('1 / 2') && (await text('.kw-list'))?.includes(cur.w.kana), await text('.big-score'));

  // Lesesätze: read real sentences, tap words to look them up
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/words' });
  await sleep(1000);
  check('words tab: Lesesätze card', !!(await q(`document.querySelector('a.mode-card[href="#/words/read"]')`)));
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/words/read' });
  await sleep(2500);
  const knownInfo = await text('.ks-setup-info');
  await q(`[...document.querySelectorAll('.segmented[aria-label="Wörter"] button')].find((b) => b.textContent.trim() === 'alle').click()`);
  await sleep(300);
  const allInfo = await text('.ks-setup-info');
  check('reading setup: more sentences with "alle"', /^\d+ Sätze zum Lesen/.test(allInfo ?? '') && allInfo !== knownInfo, `${knownInfo} | ${allInfo}`);
  await click('Start');
  await sleep(600);
  const nWords = await q(`document.querySelectorAll('.rd-word').length`);
  check('reading: sentence with tappable words, furigana where kanji are not sure yet', nWords > 0 && ((await q(`document.querySelectorAll('.rd-sentence rt').length`)) > 0 || !/[一-鿿]/.test(await text('.rd-sentence'))), await text('.rd-sentence'));
  await c.shot(`${shotsDir}/${scheme}-vocab-13-reading.png`);
  await q(`document.querySelector('.rd-word').click()`);
  await sleep(400);
  check('reading: tap word → dictionary entry', !!(await q(`document.querySelector('.sheet .word-head')`)), (await text('.sheet .word-head'))?.slice(0, 60));
  await q(`document.querySelector('.sheet-backdrop').click()`);
  await sleep(200);
  await click('Übersetzung zeigen');
  await sleep(150);
  check('reading: translation revealed', !!(await text('.rd-translation')), await text('.rd-translation'));
  await click('Verstanden');
  await sleep(200);
  check('reading: counted as read + understood', (await text('.ks-accuracy strong')) === '1' && (await text('.ks-score strong')) === '1');
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);

  // Zahlen & Zeit: read (type the reading) and hear (type the digits)
  const readingOf = (shown) => {
    if (shown.includes(':')) { const [h, m] = shown.split(':').map(Number); return timeReadings(h, m)[0]; }
    if (shown.includes('月')) { const [m, d] = shown.match(/\d+/g).map(Number); return dateReadings(m, d)[0]; }
    return numberReadings(Number(shown.replace(/\./g, '')))[0];
  };
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/words/numbers' });
  await sleep(1200);
  check('numbers setup', (await text('.page-header h1')) === 'Zahlen & Zeit');
  await click('Start');
  await sleep(400);
  let shown = await target();
  await q(`document.querySelector('.nm-input').focus()`);
  await c.type(toRomaji(readingOf(shown)).replace(/ ?/g, ''));
  await click('Prüfen');
  await sleep(150);
  check('numbers: right reading accepted', (await text('.nm-solution strong')) === 'Richtig!', `${shown} → ${readingOf(shown)} | typed ${await q("document.querySelector('.nm-input').value")} | ${await text('.nm-solution')}`);
  await c.shot(`${shotsDir}/${scheme}-vocab-14-numbers.png`);
  await click('Weiter');
  await sleep(200);
  shown = await target();
  await q(`document.querySelector('.nm-input').focus()`);
  await c.type('xyz');
  await click('Prüfen');
  await sleep(150);
  check('numbers: wrong → correct reading shown', (await text('.nm-solution strong')) === 'Richtig wäre:' && (await text('.nm-solution'))?.includes(readingOf(shown)), `${shown} | ${await text('.nm-solution')}`);
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);
  await q(`[...document.querySelectorAll('.segmented[aria-label="Richtung"] button')].find((b) => b.textContent.includes('🔊')).click()`);
  await click('Start');
  await sleep(400);
  shown = await target();
  check('numbers (hear): spoken in kana', (await q(`window.__spoken.at(-1)`)) === readingOf(shown), `${shown} | ${await q(`window.__spoken.at(-1)`)}`);
  await q(`document.querySelector('.nm-input').focus()`);
  await c.type(shown.includes('月') ? shown.match(/\d+/g).join('/') : shown.replace(/\./g, ''));
  await click('Prüfen');
  await sleep(150);
  check('numbers (hear): digits accepted', (await text('.nm-solution strong')) === 'Richtig!', shown);
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);

  // Wörterdex
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dex/words' });
  await sleep(1500);
  check('wordsdex title + level chips', (await text('.page-header h1')) === 'Wörterdex' && (await q(`document.querySelectorAll('.dex-controls .segmented')[0].querySelectorAll('button').length`)) === 5);
  const summary = await text('.dex-summary-head');
  check('wordsdex counts practised words', /^(\d+) \/ 684 gesammelt/.test(summary) && Number(summary.split(' ')[0]) > 8, summary);
  check('chapter 1 open with 30 tiles', (await q(`document.querySelectorAll('.wd-grid .wd-tile').length`)) === 30);
  await c.shot(`${shotsDir}/${scheme}-vocab-07-wordsdex.png`);
  await q(`[...document.querySelectorAll('.wd-tile')].find((b) => !b.className.includes('stage-0')).click()`);
  await sleep(300);
  const detailStages = await text('.word-progress');
  check('tile → detail with both skills', /Bedeutung (gesehen|gelernt|sicher)/.test(detailStages) && detailStages.includes('Lesung'), detailStages);
  await c.shot(`${shotsDir}/${scheme}-vocab-08-detail.png`);
  await q(`document.querySelector('.sheet-backdrop').click()`);
  await q(`[...document.querySelectorAll('.dex-controls .segmented button')].find((b) => b.textContent === 'Lesung').click()`);
  await sleep(200);
  const readingSummary = await text('.dex-summary-head');
  check('wordsdex: Lesung view counts the reading skill', /^(\d+) \/ 684 gesammelt/.test(readingSummary) && Number(readingSummary.split(' ')[0]) >= 5 && readingSummary !== summary, `${readingSummary} vs ${summary}`);
  await c.shot(`${shotsDir}/${scheme}-vocab-08b-wordsdex-reading.png`);
  await q(`[...document.querySelectorAll('.dex-controls .segmented button')].find((b) => b.textContent === 'Bedeutung').click()`);
  await q(`[...document.querySelectorAll('.wd-chapter-head')][1].click()`);
  await sleep(150);
  check('open second chapter', (await q(`document.querySelectorAll('.wd-grid').length`)) === 2);
  await q(`[...document.querySelectorAll('.dex-controls .segmented button')].find((b) => b.textContent === 'N1').click()`);
  await sleep(300);
  check('N1: 113 chapters, 0 collected', (await q(`document.querySelectorAll('.wd-chapter').length`)) === 113 && (await text('.dex-summary-head'))?.startsWith('0 / 3389'), await text('.dex-summary-head'));

  // Dictionary now has level chips
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dict' });
  await sleep(1800);
  check('dictionary: all levels', (await text('.page-header p'))?.includes('N5, N4, N3, N2, N1 · 8241'), await text('.page-header p'));
  await q(`[...document.querySelectorAll('.chip')].find((b) => b.textContent === 'N1').click()`);
  await sleep(200);
  check('dictionary: N1 filter', (await text('.dict-count'))?.includes('(3389)'), await text('.dict-count'));
  await c.shot(`${shotsDir}/${scheme}-vocab-09-dict.png`);

  // Kana-Wörter level filter
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/kana/words' });
  await sleep(1200);
  check('Kana-Wörter: level picker, N5 default', (await text('.ks-setup-info'))?.includes('aus N5'), await text('.ks-setup-info'));

  // Statistik (Dex tab): areas per skill, totals, confusions – from the progress of this run
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/dex/stats' });
  await sleep(2000);
  check('stats: title + 4-way dex switch', (await text('.page-header h1')) === 'Statistik' && (await q(`document.querySelectorAll('.dex-switch button').length`)) === 4);
  const answersShown = Number((await text('.st-overview .stat strong'))?.replace(/\./g, ''));
  check('stats: answers counted', answersShown > 50, String(answersShown));
  check('stats: 6 areas, words split into meaning and reading', (await q(`document.querySelectorAll('.st-area').length`)) === 6 && /^\d+ gelernt · [1-9]\d* \/ 8\.241 gesehen/.test((await text('.st-area[data-area="word-r"] .st-area-head .small')) ?? ''), await text('.st-area[data-area="word-r"]'));
  check('stats: confusions and hardest entries listed', (await q(`document.querySelectorAll('.st-list li').length`)) >= 2, await text('.stats'));
  await c.shot(`${shotsDir}/${scheme}-vocab-15-stats.png`, true);
  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'all good');
