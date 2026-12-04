// German meanings translated from English (EN → DE) – workflow helper.
// Rules + agent prompt: data-manual/translations/README.md
//
//   node scripts/translations.mjs status
//   node scripts/translations.mjs prepare words 3 [--chunk 450]   → data-raw/translate/words-n3-01.input.json …
//   node scripts/translations.mjs prepare kanji 3 [--chunk 400]   → data-raw/translate/kanji-n3-01.input.json …
//   node scripts/translations.mjs prepare kanji joyo               → Jōyō kanji without JLPT level (kanji-joyo.json)
//   (translate each *.input.json into a matching *.de.json, e.g. with parallel subagents)
//   node scripts/translations.mjs merge                           → validates and merges into data-manual/translations
//   npm run data                                                  → rebuild public/data with the translations
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const WORK = join(ROOT, 'data-raw', 'translate');
const TR = join(ROOT, 'data-manual', 'translations');
const DATA = join(ROOT, 'public', 'data');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const clean = (s) => String(s).replace(/\s+/g, ' ').trim();

const [cmd, kind, levelArg] = process.argv.slice(2);
const chunkArg = process.argv.indexOf('--chunk');
const wordsDeFile = join(TR, 'words-de.json');
const kanjiDeFile = join(TR, 'kanji-de.json');

function status() {
  const wordsDe = readJson(wordsDeFile).words;
  const kanjiDe = readJson(kanjiDeFile).kanji;
  for (const l of [5, 4, 3, 2, 1]) {
    const w = existsSync(join(DATA, `words-n${l}.json`)) ? readJson(join(DATA, `words-n${l}.json`)).words : [];
    const k = existsSync(join(DATA, `kanji-n${l}.json`)) ? readJson(join(DATA, `kanji-n${l}.json`)).kanji : [];
    console.log(`N${l}: words ${w.filter((x) => wordsDe[x.id]).length}/${w.length} · kanji ${k.filter((x) => kanjiDe[x.char]).length}/${k.length}`);
  }
  const joyo = existsSync(join(DATA, 'kanji-joyo.json')) ? readJson(join(DATA, 'kanji-joyo.json')).kanji : [];
  if (joyo.length) console.log(`Jōyō (no JLPT level): kanji ${joyo.filter((x) => kanjiDe[x.char]).length}/${joyo.length}`);
  if (existsSync(WORK)) {
    for (const f of readdirSync(WORK).filter((x) => x.endsWith('.input.json')).sort()) {
      console.log(`  ${f}: ${existsSync(join(WORK, f.replace('.input.json', '.de.json'))) ? 'translated' : 'open'}`);
    }
  }
}

function prepare() {
  const level = levelArg === 'joyo' && kind === 'kanji' ? 'joyo' : Number(levelArg);
  if (!['words', 'kanji'].includes(kind) || ![1, 2, 3, 4, 5, 'joyo'].includes(level)) throw new Error('usage: prepare <words|kanji> <level|joyo>');
  const size = chunkArg > 0 ? Number(process.argv[chunkArg + 1]) : kind === 'words' ? 450 : 400;
  mkdirSync(WORK, { recursive: true });
  let items;
  if (kind === 'words') {
    const done = readJson(wordsDeFile).words;
    items = readJson(join(DATA, `words-n${level}.json`)).words
      .filter((w) => !done[w.id])
      .map((w) => {
        const allSenses = !w.meaningsDe.length || !!w.deFromEn;
        return { id: w.id, word: w.kanji || w.kana, kana: w.kana, en: allSenses ? w.meaningsEn : [w.meaningsEn[0]], allSenses };
      });
  } else {
    const done = readJson(kanjiDeFile).kanji;
    items = readJson(join(DATA, level === 'joyo' ? 'kanji-joyo.json' : `kanji-n${level}.json`)).kanji
      .filter((k) => !done[k.char])
      .map((k) => ({ char: k.char, readings: [k.on.join('・'), k.kun.join('・')].filter(Boolean).join(' / '), en: k.meaningsEn }));
  }
  let n = 0;
  for (let i = 0; i < items.length; i += size) {
    n++;
    const file = join(WORK, `${kind}-${level === 'joyo' ? 'joyo' : `n${level}`}-${String(n).padStart(2, '0')}.input.json`);
    writeFileSync(file, '[' + items.slice(i, i + size).map((x) => JSON.stringify(x)).join(',\n') + ']\n');
    console.log(`wrote ${file} (${Math.min(size, items.length - i)} entries)`);
  }
  if (!items.length) console.log('nothing to translate');
}

function merge() {
  const words = readJson(wordsDeFile);
  const kanji = readJson(kanjiDeFile);
  const problems = [];
  for (const f of readdirSync(WORK).filter((x) => x.endsWith('.input.json')).sort()) {
    const outFile = join(WORK, f.replace('.input.json', '.de.json'));
    if (!existsSync(outFile)) { console.log(`${f}: not translated yet`); continue; }
    const input = readJson(join(WORK, f));
    const out = readJson(outFile);
    let merged = 0;
    for (const it of input) {
      if (f.startsWith('words-')) {
        const t = out[it.id];
        if (!t || !clean(t.short ?? '')) { problems.push(`${f} ${it.id} ${it.word}: missing short`); continue; }
        if (it.allSenses && (!Array.isArray(t.senses) || t.senses.length !== it.en.length)) { problems.push(`${f} ${it.id} ${it.word}: senses ${t.senses?.length} vs ${it.en.length}`); continue; }
        words.words[it.id] = { short: clean(t.short), ...(it.allSenses ? { senses: t.senses.map(clean) } : {}) };
      } else {
        const t = out[it.char];
        if (!Array.isArray(t) || !t.length) { problems.push(`${f} ${it.char}: missing`); continue; }
        kanji.kanji[it.char] = [...new Set(t.map(clean).filter(Boolean))].slice(0, 6);
      }
      merged++;
    }
    console.log(`${f}: merged ${merged}/${input.length}`);
  }
  writeFileSync(wordsDeFile, JSON.stringify(words, null, 1) + '\n');
  writeFileSync(kanjiDeFile, JSON.stringify(kanji, null, 1) + '\n');
  console.log(problems.length ? `PROBLEMS (not merged):\n${problems.join('\n')}` : 'no problems – now run: npm run data');
}

if (cmd === 'status') status();
else if (cmd === 'prepare') prepare();
else if (cmd === 'merge') merge();
else console.log('usage: node scripts/translations.mjs status | prepare <words|kanji> <level> [--chunk n] | merge');
