// Kanji pipeline: KANJIDIC2 (readings, meanings, strokes, frequency) + KRADFILE (parts)
// via scriptin/jmdict-simplified, JLPT levels from Jonathan Waller's lists (read from
// davidluzgouveia/kanji-data – only the "jlpt_new" field, no WaniKani content).
// Example words come from the word files built by build-data.ts (run that first).
//
//   npm run data:kanji
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { download, getJson, jmdictRelease, OUT, RAW, ROOT, untarFirst } from './lib.ts';

const KANJI_DATA_REPO = 'davidluzgouveia/kanji-data';
const MAX_EXAMPLES = 8;

interface KdChar {
  literal: string;
  misc: { grade?: number | null; strokeCounts: number[]; frequency?: number | null };
  readingMeaning?: { groups: { readings: { type: string; value: string }[]; meanings: { lang: string; value: string }[] }[] } | null;
}
interface Word { id: string; kanji?: string; kana: string; jlpt: number; usuallyKana?: boolean }
interface Kanji {
  id: string;
  char: string;
  on: string[];
  kun: string[];
  meaningsDe: string[];
  meaningsEn: string[];
  strokes: number;
  jlpt: number;
  freq?: number;
  grade?: number;
  examples: string[];
  asWord?: string[];
  parts: string[];
  deFromEn?: boolean;
}

async function main() {
  const dir = join(RAW, 'kanji');
  mkdirSync(dir, { recursive: true });

  console.log('KANJIDIC2 + KRADFILE (jmdict-simplified, latest release)');
  const { release, asset } = await jmdictRelease();
  const files: Record<string, string> = {};
  for (const prefix of ['kanjidic2-en', 'kradfile']) {
    const a = asset(prefix);
    files[prefix] = join(dir, a.name);
    await download(a.browser_download_url, files[prefix]);
  }
  console.log(`JLPT kanji levels (${KANJI_DATA_REPO})`);
  const commit = (await getJson<{ sha: string }>(`https://api.github.com/repos/${KANJI_DATA_REPO}/commits/master`)).sha;
  const levelsFile = join(dir, 'kanji-data.json');
  await download(`https://raw.githubusercontent.com/${KANJI_DATA_REPO}/${commit}/kanji.json`, levelsFile);

  const kd = JSON.parse(untarFirst(readFileSync(files['kanjidic2-en']), '.json').toString('utf8')) as { version: string; dictDate: string; characters: KdChar[] };
  const krad = (JSON.parse(untarFirst(readFileSync(files.kradfile), '.json').toString('utf8')) as { kanji: Record<string, string[]> }).kanji;
  const levelData = JSON.parse(readFileSync(levelsFile, 'utf8')) as Record<string, { jlpt_new?: number | null }>;
  const byChar = new Map(kd.characters.map((c) => [c.literal, c]));
  const kanjiDe = (JSON.parse(readFileSync(join(ROOT, 'data-manual', 'translations', 'kanji-de.json'), 'utf8')) as { kanji: Record<string, string[]> }).kanji;
  let translated = 0;

  const words: Word[] = [];
  for (const lvl of [5, 4, 3, 2, 1]) {
    const p = join(OUT, `words-n${lvl}.json`);
    if (!existsSync(p)) throw new Error(`${p} missing – run "npm run data:words" first`);
    words.push(...(JSON.parse(readFileSync(p, 'utf8')) as { words: Word[] }).words);
  }
  const wordsWith = new Map<string, Word[]>();
  for (const w of words) {
    if (!w.kanji || w.usuallyKana) continue;
    for (const ch of new Set(w.kanji)) {
      if (!wordsWith.has(ch)) wordsWith.set(ch, []);
      wordsWith.get(ch)!.push(w);
    }
  }

  const perLevel = new Map<number, Kanji[]>();
  let missing = 0;
  for (const [char, info] of Object.entries(levelData)) {
    const lvl = info.jlpt_new;
    if (!lvl) continue;
    const c = byChar.get(char);
    if (!c) { missing++; continue; }
    const readings = c.readingMeaning?.groups.flatMap((g) => g.readings) ?? [];
    const meanings = c.readingMeaning?.groups.flatMap((g) => g.meanings).filter((m) => m.lang === 'en').map((m) => m.value) ?? [];
    const containing = (wordsWith.get(char) ?? []).slice().sort((a, b) => b.jlpt - a.jlpt || a.kana.length - b.kana.length);
    const asWord = containing.filter((w) => w.kanji === char).map((w) => w.id);
    const entry: Kanji = {
      id: `kanji-${char}`,
      char,
      on: readings.filter((r) => r.type === 'ja_on').map((r) => r.value),
      kun: readings.filter((r) => r.type === 'ja_kun').map((r) => r.value),
      meaningsDe: kanjiDe[char] ?? [],
      ...(kanjiDe[char]?.length ? { deFromEn: true } : {}),
      meaningsEn: meanings,
      strokes: c.misc.strokeCounts[0],
      jlpt: lvl,
      ...(c.misc.frequency ? { freq: c.misc.frequency } : {}),
      ...(c.misc.grade ? { grade: c.misc.grade } : {}),
      examples: containing.slice(0, MAX_EXAMPLES).map((w) => w.id),
      ...(asWord.length ? { asWord } : {}),
      parts: (krad[char] ?? []).filter((p) => p !== char),
    };
    if (kanjiDe[char]?.length) translated++;
    if (!perLevel.has(lvl)) perLevel.set(lvl, []);
    perLevel.get(lvl)!.push(entry);
  }

  const levels = [...perLevel.keys()].sort((a, b) => b - a);
  const counts: Record<string, number> = {};
  for (const lvl of levels) {
    // Most frequent first (KANJIDIC newspaper rank), unranked ones last.
    const list = perLevel.get(lvl)!.sort((a, b) => (a.freq ?? 1e9) - (b.freq ?? 1e9) || a.char.localeCompare(b.char));
    writeFileSync(join(OUT, `kanji-n${lvl}.json`), JSON.stringify({ version: 1, jlpt: lvl, kanji: list }) + '\n');
    counts[`n${lvl}`] = list.length;
    const noExample = list.filter((k) => k.examples.length === 0).length;
    console.log(`  N${lvl}: ${list.length} kanji (${noExample} without example word in the JLPT word lists)`);
  }
  console.log(`  German meanings (translated): ${translated} kanji`);
  if (missing) console.log(`  ${missing} listed kanji not in KANJIDIC2 – skipped`);

  writeFileSync(join(OUT, 'kanji-meta.json'), JSON.stringify({
    version: 1,
    generatedAt: new Date().toISOString().slice(0, 10),
    levels,
    kanjidic: { source: 'https://github.com/scriptin/jmdict-simplified', release: release.tag_name, version: kd.version, dictDate: kd.dictDate },
    jlpt: { source: `https://github.com/${KANJI_DATA_REPO}`, commit, origin: 'Jonathan Waller, tanos.co.uk (CC BY)' },
    counts,
  }, null, 2) + '\n');
  console.log('Done:', JSON.stringify(counts));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
