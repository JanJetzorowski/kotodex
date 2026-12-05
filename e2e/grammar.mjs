import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { conjClass, conjugateKana } from '../src/data/conjugation.ts';
import { CHROME, connect, fakeJapaneseVoice, sleep } from './cdp.mjs';

const [, , shotsDir, dataDir, profileDir, scheme = 'dark'] = process.argv;
const kana = JSON.parse(readFileSync(`${dataDir}/kana.json`, 'utf8')).kana;
const byChar = new Map(kana.map((k) => [k.char, k]));
const words = [5, 4, 3, 2, 1].flatMap((l) => JSON.parse(readFileSync(`${dataDir}/words-n${l}.json`, 'utf8')).words);
const byId = new Map(words.map((w) => [w.id, w]));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9346', `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const problems = [];
const check = (label, ok, info = '') => { console.log(ok ? '✓' : '✗', label, info); if (!ok) problems.push(label); };

/** Test-side romaji for a kana string (units like the app: yoon, っ, ー). */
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
  const c = await connect(9346);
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
  /** Current task: word + form → expected kana. */
  const current = async () => {
    const [id, form] = (await q(`document.querySelector('[data-target]')?.dataset.target`)).split(':');
    const w = byId.get(id);
    return { w, form, kana: conjugateKana(w.kana, conjClass(w), form) };
  };

  // Tab bar: 7 tabs, labels readable at 390 px
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/grammar' });
  await sleep(1500);
  const tabs = await q(`[...document.querySelectorAll('.tab-label')].map((l) => l.textContent + (l.scrollWidth > l.clientWidth ? '…' : ''))`);
  check('7 tabs, none cut off', tabs.length === 7 && !tabs.some((t) => t.endsWith('…')), tabs.join(' | '));
  check('Grammatik tab active', (await text('.tab[aria-current="page"] .tab-label')) === 'Grammatik');
  const topics = await q(`[...document.querySelectorAll('.topic-row')].map((a) => a.dataset.topic)`);
  const groups = await q(`[...document.querySelectorAll('.topic-group')].map((g) => g.dataset.group + ':' + g.querySelectorAll('.topic-row').length).join()`);
  check('3 mode cards + 16 topics in 3 groups', (await q(`document.querySelectorAll('a.mode-card').length`)) === 3 && topics.length === 16 && groups === 'basics:5,sentences:2,forms:9', `${topics.length} | ${groups}`);
  await c.shot(`${shotsDir}/${scheme}-grammar-00-tab.png`, true);

  // Basics cards with examples from the data
  await q(`document.querySelector('.topic-row[data-topic="on-kun"]').click()`);
  await sleep(1500);
  check('on-kun: 3 kanji cards with readings + tagged example words', (await q(`document.querySelectorAll('.gt-kanji-card').length`)) === 3 && (await q(`document.querySelectorAll('.gt-kanji-card .er-tag').length`)) >= 3, await text('.gt-kanji-card'));
  await c.shot(`${shotsDir}/${scheme}-grammar-00b-onkun.png`, true);
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/grammar/t/sounds' });
  await sleep(1200);
  check('sounds: 7 words with 🔊', (await q(`document.querySelectorAll('.gt-words li').length`)) === 7 && (await q(`document.querySelectorAll('.gt-words .fc-speak').length`)) === 7);
  await q(`document.querySelectorAll('.gt-words .fc-speak')[1].click()`);
  await sleep(50);
  check('sounds: 🔊 reads おばあさん', (await q(`window.__spoken.at(-1)`)) === 'おばあさん', await q(`window.__spoken.at(-1)`));
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/grammar/t/particles' });
  await sleep(1500);
  check('particles card: 10 sentences, particles highlighted, German', (await q(`document.querySelectorAll('.gt-sentences li').length`)) === 10 && (await q(`document.querySelectorAll('.gt-mark').length`)) >= 10 && (await q(`document.querySelectorAll('.gt-sentences .tr-de').length`)) === 10, await text('.gt-sentences li'));
  check('particles card: practice link', (await q(`document.querySelector('.gt-practice')?.getAttribute('href')`)) === '#/grammar/particles');
  await c.shot(`${shotsDir}/${scheme}-grammar-00c-particles-card.png`, true);
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/grammar' });
  await sleep(1000);

  // Explanation: て-Form with an example table computed from real words
  await q(`document.querySelector('.topic-row[data-topic="te-ta"]').click()`);
  await sleep(1200);
  const rows = await q(`document.querySelectorAll('.gt-table tbody tr').length`);
  const table = await q(`document.querySelector('.gt-table tbody').textContent`);
  check('te-ta: 13 example rows incl. 行って, 書いて, 飲んで, 来て (with furigana)', rows === 13 && ['行いって', '書かいて', '飲のんで', '来きて'].every((s) => table.includes(s)), `${rows} rows`);
  const rt = await q(`[...document.querySelectorAll('.gt-table tbody tr')].find((tr) => tr.textContent.includes('泳'))?.querySelectorAll('td')[1].textContent`);
  check('te-ta: 泳ぐ → 泳いで (with furigana およ)', rt === '泳およいで', rt);
  check('Tae Kim link', (await q(`document.querySelector('.grammar-note a')?.href`))?.startsWith('https://guidetojapanese.org/learn/grammar/'));
  await c.shot(`${shotsDir}/${scheme}-grammar-01-topic.png`, true);
  await q(`document.querySelector('.gt-practice').click()`);
  await sleep(1500);
  const active = await q(`[...document.querySelectorAll('.cj-chips .chip.active')].map((b) => b.textContent.trim())`);
  check('Üben → setup with preset (Verben, て, た)', active.length === 3 && active.some((a) => a.startsWith('Verben')) && active.some((a) => a.startsWith('て-Form')) && active.some((a) => a.startsWith('Vergangenheit')), active.join(' | '));
  check('setup counts N5 forms', /\d+ Wörter · \d+ Formen/.test(await text('.ks-setup-info')), await text('.ks-setup-info'));
  await c.shot(`${shotsDir}/${scheme}-grammar-02-setup.png`, true);

  // Play: type the right form, then a wrong one
  await click('Start');
  await sleep(500);
  let t = await current();
  check('prompt: word, form label, group, slots', !!(await text('.cj-form')) && !!(await text('.cj-class')) && (await q(`document.querySelectorAll('.wr-slot').length`)) === [...t.kana].filter((ch) => !/[ゃゅょぁぃぅぇぉ]/.test(ch)).length, `${t.w.kana} ${t.form} → ${t.kana}`);
  await c.shot(`${shotsDir}/${scheme}-grammar-03-play.png`);
  await c.type(romajiOf(t.kana));
  await sleep(150);
  check('right form → counted, last card with rule', (await text('.ks-accuracy strong')) === '1' && /(Verb|Adjektiv|unregelmäßig|Ausnahme)/.test((await text('.kw-last .cj-last-text .small')) ?? ''), await text('.kw-last'));
  await q(`document.querySelector('.kw-last .fc-speak').click()`);
  await sleep(50);
  check('🔊 reads the form', (await q(`window.__spoken.at(-1)`)) === t.kana, await q(`window.__spoken.at(-1)`));
  t = await current();
  const first = romajiOf(t.kana).slice(0, 2);
  await c.type(first === 'ka' ? 'ko' : 'ka');
  await sleep(120);
  check('wrong kana → shown in red', !!(await q(`document.querySelector('.wr-slot.current.bad')`)), await text('.wr-slot.current'));
  await c.shot(`${shotsDir}/${scheme}-grammar-04-wrong.png`);
  await c.type(romajiOf(t.kana));
  await sleep(120);
  for (let i = 0; i < 3; i++) { const n = await current(); await c.type(romajiOf(n.kana)); await sleep(100); }
  check('5 forms done', (await text('.ks-accuracy strong')) === '5', await text('.ks-accuracy strong'));
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(400);
  const sum = await text('.ks-result');
  check('summary: 4 / 5, missed form with rule', sum?.includes('4 / 5') && sum.toLowerCase().includes('noch üben (1)'), sum?.slice(0, 160));
  await c.shot(`${shotsDir}/${scheme}-grammar-05-summary.png`, true);

  // Progress is stored per rule (type "grammar")
  const stored = await q(`new Promise((res) => { const r = indexedDB.open('kotodex'); r.onsuccess = () => { const tx = r.result.transaction('progress'); const all = tx.objectStore('progress').getAll(); all.onsuccess = () => res(all.result.filter((p) => p.type === 'grammar').map((p) => p.itemId)); }; })`);
  check('progress per rule', stored.length >= 1 && stored.every((id) => id.startsWith('conj:')), stored.join());

  // Adjectives only + polite → nothing to do, Start disabled
  await click('Einstellungen');
  await sleep(300);
  const chip = async (re) => { await q(`[...document.querySelectorAll('.cj-chips .chip')].find((b) => ${re}.test(b.textContent.trim())).click()`); await sleep(60); };
  for (let i = 0; i < 8 && (await q(`!!document.querySelector('.cj-chips .chip.active')`)); i++) {
    await q(`document.querySelector('.cj-chips .chip.active').click()`);
    await sleep(60);
  }
  await chip(/^い-Adj/);
  await chip(/^höflich/);
  check('adjectives + polite → hint, Start disabled', (await text('.ks-setup-info'))?.includes('nur für Verben') && (await q(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Start').disabled`)), await text('.ks-setup-info'));
  await q(`[...document.querySelectorAll('.cj-chips .chip')].find((b) => b.textContent.trim().startsWith('verneint')).click()`);
  await click('Start');
  await sleep(400);
  t = await current();
  check('い-adjective negative', t.form === 'nai' && t.kana.endsWith('くない'), `${t.w.kana} → ${t.kana}`);
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);

  // New forms: Potentialform card (table from real words) → trainer with preset
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/grammar/t/potential' });
  await sleep(1200);
  const potTable = await q(`document.querySelector('.gt-table tbody').textContent`);
  check('potential card: 11 rows incl. 食べられる, 書ける, できる, 来られる', (await q(`document.querySelectorAll('.gt-table tbody tr').length`)) === 11 && ['食たべられる', '書かける', 'できる', '来こられる'].every((x) => potTable.includes(x)), potTable.slice(0, 120));
  await c.shot(`${shotsDir}/${scheme}-grammar-06-potential.png`, true);
  await q(`document.querySelector('.gt-practice').click()`);
  await sleep(1500);
  const potActive = await q(`[...document.querySelectorAll('.cj-chips .chip.active')].map((b) => b.textContent.trim())`);
  check('potential: preset Verben + Potentialform', potActive.length === 2 && potActive.some((a) => a.startsWith('Verben')) && potActive.some((a) => a.startsWith('Potentialform')), potActive.join(' | '));
  await click('Start');
  await sleep(400);
  t = await current();
  check('potential: form label + kana answer', t.form === 'pot' && (await text('.cj-form'))?.includes('Potentialform'), `${t.w.kanji ?? t.w.kana} → ${t.kana} | ${await text('.cj-form')}`);
  await c.type(romajiOf(t.kana));
  await sleep(150);
  check('potential: right form counted, rule shown', (await text('.ks-accuracy strong')) === '1' && /(Laut|られる|できる|unregelmäßig)/.test((await text('.kw-last .cj-last-text .small')) ?? ''), await text('.kw-last'));
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);
  // ている + Willensform via URL preset; never a verb that happens by itself (咲く, 降る, 分かる)
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/grammar' });
  await sleep(500);
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/grammar/conj?kinds=verb&forms=teiru,volitional' });
  await sleep(1500);
  await click('Start');
  await sleep(400);
  const seenForms = new Set();
  let natural = true;
  for (let i = 0; i < 12; i++) {
    const n = await current();
    seenForms.add(n.form);
    if (n.form !== 'teiru' && n.form !== 'teimasu' && ['咲く', '降る', '分かる', '有る', '要る'].includes(n.w.kanji)) natural = false;
    await c.type(romajiOf(n.kana));
    await sleep(90);
  }
  check('ている/Willensform: forms asked, all typed right', [...seenForms].every((f) => ['teiru', 'teimasu', 'vol', 'mashou'].includes(f)) && seenForms.size >= 2 && (await text('.ks-accuracy strong')) === '12', `${[...seenForms].join(',')} | ${await text('.ks-accuracy strong')}`);
  check('Willensform only for verbs you do on purpose', natural);
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(300);

  // Satzbau: tiles from Tatoeba sentences
  const sentences = new Map(JSON.parse(readFileSync(`${dataDir}/sentences-n5.json`, 'utf8')).sentences.map((x) => [String(x.id), x]));
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/grammar/tiles' });
  await sleep(1500);
  const usable = [...sentences.values()].filter((x) => x.c.length >= 3).length;
  check('tiles setup: N5 sentences with 3+ tiles', (await text('.ks-setup-info'))?.startsWith(`${usable} Sätze`), await text('.ks-setup-info'));
  await c.shot(`${shotsDir}/${scheme}-grammar-06-tiles-setup.png`, true);
  await click('Start');
  await sleep(800);
  const sent = () => q(`document.querySelector('[data-target]')?.dataset.target`).then((id) => sentences.get(id));
  let st = await sent();
  check('tiles: translation + all tiles in the pool', !!(await text('.st-translation')) && (await q(`document.querySelectorAll('.st-pool .st-tile').length`)) === st.c.length, `${st.jp} (${st.c.length})`);
  check('tiles: furigana on by default', st.f.length === 0 || (await q(`document.querySelectorAll('.st-pool rt').length`)) > 0);
  await q(`document.querySelector('.reading-toggle').click()`);
  await sleep(100);
  check('tiles: switch hides furigana', (await q(`document.querySelectorAll('.st-tile rt').length`)) === 0);
  await c.shot(`${shotsDir}/${scheme}-grammar-07-tiles.png`);
  for (let i = 0; i < st.c.length; i++) { await q(`document.querySelector('.st-pool .st-tile[data-tile="${i}"]').click()`); await sleep(40); }
  await sleep(100);
  check('tiles: original order → Richtig', (await text('.wq-solution strong')) === 'Richtig!' && !!(await q(`document.querySelector('.st-answer.right')`)), await text('.wq-solution'));
  await q(`document.querySelector('.wq-solution .fc-speak').click()`);
  await sleep(50);
  check('tiles: 🔊 reads the sentence in kana', !/[一-鿿]/.test((await q(`window.__spoken.at(-1)`)) ?? '一'), await q(`window.__spoken.at(-1)`));
  await c.shot(`${shotsDir}/${scheme}-grammar-08-tiles-right.png`);
  await click('Weiter');
  await sleep(300);
  st = await sent();
  for (let i = st.c.length - 1; i >= 0; i--) { await q(`document.querySelector('.st-pool .st-tile[data-tile="${i}"]').click()`); await sleep(40); }
  await sleep(100);
  check('tiles: reversed → wrong + solution', (await text('.wq-solution strong')) === 'Richtige Reihenfolge:' && !!(await q(`document.querySelector('.st-answer.wrong')`)), st.jp);
  await c.shot(`${shotsDir}/${scheme}-grammar-09-tiles-wrong.png`);
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(400);
  check('tiles summary: 1 / 2, missed sentence listed', (await text('.big-score'))?.includes('1 / 2') && (await q(`document.querySelectorAll('.st-missed li').length`)) === 1, await text('.big-score'));
  await click('Einstellungen');
  await sleep(300);
  check('furigana switch kept in setup', (await q(`[...document.querySelectorAll('.toggle')].find((b) => b.textContent.includes('Furigana zeigen'))?.getAttribute('aria-checked')`)) === 'false');

  // Partikel: gaps in the same sentences
  await c.send('Page.navigate', { url: 'http://localhost:4173/#/grammar/particles' });
  await sleep(1500);
  check('particles setup: gaps counted', /^\d+ Lücken in \d+ Sätzen/.test((await text('.ks-setup-info')) ?? ''), await text('.ks-setup-info'));
  await c.shot(`${shotsDir}/${scheme}-grammar-10-particles-setup.png`, true);
  await click('Start');
  await sleep(800);
  const gapNow = async () => {
    const [id, off] = (await q(`document.querySelector('[data-target]')?.dataset.target`)).split(':');
    const sen = sentences.get(id);
    return { sen, particle: sen.p.find((x) => x[0] === Number(off))[1] };
  };
  let g = await gapNow();
  const opts = await q(`[...document.querySelectorAll('.pg-option')].map((b) => b.dataset.particle)`);
  check('particles: 4 options incl. the answer, never は/も', opts.length === 4 && opts.includes(g.particle) && !opts.some((o) => o === 'は' || o === 'も'), `${g.sen.jp} → ${g.particle} | ${opts.join(' ')}`);
  await c.shot(`${shotsDir}/${scheme}-grammar-11-particles.png`);
  await q(`document.querySelector('.pg-option[data-particle="${g.particle}"]').click()`);
  await sleep(100);
  check('particles: right → Richtig + gap filled', (await text('.wq-right')) === 'Richtig!' && (await text('.pg-gap')) === g.particle);
  const prev = g.sen.id;
  for (let i = 0; i < 30 && (await gapNow()).sen.id === prev; i++) await sleep(100);
  g = await gapNow();
  await q(`[...document.querySelectorAll('.pg-option')].find((b) => b.dataset.particle !== ${JSON.stringify(g.particle)}).click()`);
  await sleep(150);
  check('particles: wrong → solution + report button', !!(await q(`document.querySelector('.wq-feedback .pg-report')`)) && (await text('.pg-gap'))?.endsWith(g.particle), await text('.pg-gap'));
  await q(`document.querySelector('.pg-report').click()`);
  await sleep(300);
  const reports = await q(`new Promise((res) => { const r = indexedDB.open('kotodex'); r.onsuccess = () => { const g = r.result.transaction('settings').objectStore('settings').get('particles.reports'); g.onsuccess = () => res(g.result?.value ?? []); }; })`);
  check('particles: report stored (for review)', reports.length === 1 && reports[0].id === g.sen.id && reports[0].expected === g.particle && (await text('.pg-report'))?.startsWith('Gemeldet'), JSON.stringify(reports));
  await c.shot(`${shotsDir}/${scheme}-grammar-12-particles-wrong.png`);
  await q(`document.querySelector('.ks-top .icon-btn').click()`);
  await sleep(400);
  check('particles summary: 1 / 2', (await text('.big-score'))?.includes('1 / 2'), await text('.big-score'));
  c.close();
} catch (e) {
  problems.push('SCRIPT ' + e.stack);
} finally {
  chrome.kill();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'all good');
