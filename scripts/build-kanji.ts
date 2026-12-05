// Kanji pipeline: KANJIDIC2 (readings, meanings, strokes, frequency) + KRADFILE (parts)
// via scriptin/jmdict-simplified, JLPT levels from Jonathan Waller's lists (read from
// davidluzgouveia/kanji-data – only the "jlpt_new" field, no WaniKani content).
// Example words come from the word files built by build-data.ts (run that first); which reading
// each example uses comes from JmdictFurigana (Doublevil, CC BY-SA like JMdict).
// Jōyō kanji without a JLPT level (KANJIDIC2 grade 1–8) go to kanji-joyo.json.
//
//   npm run data:kanji
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readingInWord, type FuriganaPart } from '../src/data/kanjiReadings.ts';
import { download, getJson, jmdictRelease, OUT, RAW, ROOT, untarFirst, type Release } from './lib.ts';

const KANJI_DATA_REPO = 'davidluzgouveia/kanji-data';
const FURIGANA_REPO = 'Doublevil/JmdictFurigana';
/** KANJIDIC2 grade 1–6 = Kyōiku, 8 = rest of the Jōyō list (9/10 = name kanji). */
const isJoyoGrade = (g?: number | null) => !!g && g <= 8;
const MAX_EXAMPLES = 8;

interface KdChar {
  literal: string;
  misc: { grade?: number | null; strokeCounts: number[]; frequency?: number | null };
  readingMeaning?: { groups: { readings: { type: string; value: string }[]; meanings: { lang: string; value: string }[] }[] } | null;
}
interface Word { id: string; kanji?: string; kana: string; jlpt: number; usuallyKana?: boolean }
interface RadicalForm { glyph: string; en?: string; de?: string; note?: string; source: string }
interface Kanji {
  id: string;
  char: string;
  on: string[];
  kun: string[];
  meaningsDe: string[];
  meaningsEn: string[];
  strokes: number;
  jlpt?: number;
  freq?: number;
  grade?: number;
  examples: string[];
  /** Reading used by each example word (codes from src/data/kanjiReadings.ts), parallel to examples. */
  exampleReadings: string[];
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
  for (const prefix of ['kanjidic2-en', 'kradfile', 'radkfile']) {
    const a = asset(prefix);
    files[prefix] = join(dir, a.name);
    await download(a.browser_download_url, files[prefix]);
  }
  console.log(`JLPT kanji levels (${KANJI_DATA_REPO})`);
  const commit = (await getJson<{ sha: string }>(`https://api.github.com/repos/${KANJI_DATA_REPO}/commits/master`)).sha;
  const levelsFile = join(dir, 'kanji-data.json');
  await download(`https://raw.githubusercontent.com/${KANJI_DATA_REPO}/${commit}/kanji.json`, levelsFile);
  console.log(`Furigana (${FURIGANA_REPO}, latest release)`);
  const furiRelease = await getJson<Release>(`https://api.github.com/repos/${FURIGANA_REPO}/releases/latest`);
  const furiAsset = furiRelease.assets.find((a) => a.name === 'JmdictFurigana.json.tar.gz');
  if (!furiAsset) throw new Error(`no JmdictFurigana.json.tar.gz in ${furiRelease.tag_name}`);
  const furiFile = join(dir, `JmdictFurigana-${furiRelease.tag_name.replace(/[^\w.+-]/g, '_')}.json.tar.gz`);
  await download(furiAsset.browser_download_url, furiFile);

  const kd = JSON.parse(untarFirst(readFileSync(files['kanjidic2-en']), '.json').toString('utf8')) as { version: string; dictDate: string; characters: KdChar[] };
  const krad = (JSON.parse(untarFirst(readFileSync(files.kradfile), '.json').toString('utf8')) as { kanji: Record<string, string[]> }).kanji;
  const radk = (JSON.parse(untarFirst(readFileSync(files.radkfile), '.json').toString('utf8')) as { radicals: Record<string, { strokeCount: number; code: string | null }> }).radicals;
  // KRADFILE substitutes (化 for 亻 …) → real radical form, see data-manual/radical-forms.json.
  const forms = (JSON.parse(readFileSync(join(ROOT, 'data-manual', 'radical-forms.json'), 'utf8')) as { forms: Record<string, RadicalForm> }).forms;
  const unmapped = Object.entries(radk).filter(([ch, r]) => r.code && !forms[ch]).map(([ch]) => ch);
  if (unmapped.length) throw new Error(`RADKFILE substitutes without entry in data-manual/radical-forms.json: ${unmapped.join(' ')}`);
  const glyphOf = (p: string) => forms[p]?.glyph ?? p;
  const partsDe = (JSON.parse(readFileSync(join(ROOT, 'data-manual', 'translations', 'parts-de.json'), 'utf8')) as { parts: Record<string, string> }).parts;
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
  const furiText = untarFirst(readFileSync(furiFile), '.json').toString('utf8').replace(/^\uFEFF/, '');
  const furigana = new Map<string, FuriganaPart[]>();
  for (const f of JSON.parse(furiText) as { text: string; reading: string; furigana: FuriganaPart[] }[]) furigana.set(`${f.text}|${f.reading}`, f.furigana);
  const readingStats: Record<string, number> = { on: 0, kun: 0, special: 0, other: 0, unknown: 0 };

  const wordsWith = new Map<string, Word[]>();
  for (const w of words) {
    if (!w.kanji || w.usuallyKana) continue;
    for (const ch of new Set(w.kanji)) {
      if (!wordsWith.has(ch)) wordsWith.set(ch, []);
      wordsWith.get(ch)!.push(w);
    }
  }

  function makeEntry(char: string, c: KdChar, lvl: number | undefined): Kanji {
    const readings = c.readingMeaning?.groups.flatMap((g) => g.readings) ?? [];
    const meanings = c.readingMeaning?.groups.flatMap((g) => g.meanings).filter((m) => m.lang === 'en').map((m) => m.value) ?? [];
    const containing = (wordsWith.get(char) ?? []).slice().sort((a, b) => b.jlpt - a.jlpt || a.kana.length - b.kana.length);
    const asWord = containing.filter((w) => w.kanji === char).map((w) => w.id);
    const on = readings.filter((r) => r.type === 'ja_on').map((r) => r.value);
    const kun = readings.filter((r) => r.type === 'ja_kun').map((r) => r.value);
    // One example per reading first (日: 毎日 ニチ, 五日 か, 明日 = あした …), then the easiest/shortest words.
    const coded = containing.map((w) => {
      const parts = furigana.get(`${w.kanji}|${w.kana}`);
      return { w, code: parts ? readingInWord(char, parts, on, kun) : '' };
    });
    const readingKey = (code: string) => (code[0] === 's' || code[0] === 'x' ? code[0] : code);
    const firstPerReading = coded.filter((x, i) => x.code && coded.findIndex((y) => readingKey(y.code) === readingKey(x.code)) === i);
    const chosen = [...firstPerReading, ...coded.filter((x) => !firstPerReading.includes(x))].slice(0, MAX_EXAMPLES);
    const examples = chosen.map((x) => x.w.id);
    const exampleReadings = chosen.map(({ code }) => {
      readingStats[!code ? 'unknown' : code[0] === 'o' ? 'on' : code[0] === 'k' ? 'kun' : code[0] === 's' ? 'special' : 'other']++;
      return code;
    });
    const entry: Kanji = {
      id: `kanji-${char}`,
      char,
      on,
      kun,
      meaningsDe: kanjiDe[char] ?? [],
      ...(kanjiDe[char]?.length ? { deFromEn: true } : {}),
      meaningsEn: meanings,
      strokes: c.misc.strokeCounts[0],
      ...(lvl ? { jlpt: lvl } : {}),
      ...(c.misc.frequency ? { freq: c.misc.frequency } : {}),
      ...(c.misc.grade ? { grade: c.misc.grade } : {}),
      examples,
      exampleReadings,
      ...(asWord.length ? { asWord } : {}),
      parts: [...new Set((krad[char] ?? []).filter((p) => p !== char).map(glyphOf))],
    };
    if (kanjiDe[char]?.length) translated++;
    return entry;
  }

  const perLevel = new Map<number, Kanji[]>();
  const listed = new Set<string>();
  let missing = 0;
  for (const [char, info] of Object.entries(levelData)) {
    const lvl = info.jlpt_new;
    if (!lvl) continue;
    const c = byChar.get(char);
    if (!c) { missing++; continue; }
    listed.add(char);
    if (!perLevel.has(lvl)) perLevel.set(lvl, []);
    perLevel.get(lvl)!.push(makeEntry(char, c, lvl));
  }
  const byFreq = (a: Kanji, b: Kanji) => (a.freq ?? 1e9) - (b.freq ?? 1e9) || a.char.localeCompare(b.char);
  const joyoExtra = kd.characters.filter((c) => isJoyoGrade(c.misc.grade) && !listed.has(c.literal)).map((c) => makeEntry(c.literal, c, undefined)).sort(byFreq);

  const levels = [...perLevel.keys()].sort((a, b) => b - a);
  const counts: Record<string, number> = {};
  for (const lvl of levels) {
    // Most frequent first (KANJIDIC newspaper rank), unranked ones last.
    const list = perLevel.get(lvl)!.sort(byFreq);
    writeFileSync(join(OUT, `kanji-n${lvl}.json`), JSON.stringify({ version: 1, jlpt: lvl, kanji: list }) + '\n');
    counts[`n${lvl}`] = list.length;
    const noExample = list.filter((k) => k.examples.length === 0).length;
    console.log(`  N${lvl}: ${list.length} kanji (${noExample} without example word in the JLPT word lists)`);
  }
  writeFileSync(join(OUT, 'kanji-joyo.json'), JSON.stringify({ version: 1, jlpt: null, kanji: joyoExtra }) + '\n');

  // Components (Bausteine): every part used by our kanji, with meaning, strokes and the kanji that contain it
  // (easiest level first, then most frequent).
  const allKanji = [...levels.flatMap((l) => perLevel.get(l)!), ...joyoExtra];
  const kradOf = new Map<string, string[]>();
  for (const [ch, f] of Object.entries(forms)) kradOf.set(f.glyph, [...(kradOf.get(f.glyph) ?? []), ch]);
  const users = new Map<string, Kanji[]>();
  for (const k of allKanji) for (const g of k.parts) users.set(g, [...(users.get(g) ?? []), k]);
  const ourByChar = new Map(allKanji.map((k) => [k.char, k]));
  const levelRank = (k: Kanji) => (k.jlpt ? 6 - k.jlpt : 6);
  /** "radical (no. 1)" / "Radikal Nr. 1" says nothing about the meaning of a component. */
  const noRadical = (list: string[]) => { const kept = list.filter((m) => !/radikal|radical/i.test(m)); return kept.length ? kept : list; };
  const parts = [...users.entries()].map(([g, list]) => {
    const subs = (kradOf.get(g) ?? []).filter((ch) => ch !== g || forms[ch]);
    const subForms = subs.map((ch) => forms[ch]);
    // A substitute that stays visible (个 for the roof 𠆢) must not get the meaning of the whole kanji.
    const own = subs.includes(g) ? undefined : ourByChar.get(g);
    const kd = subs.includes(g) ? undefined : byChar.get(g);
    const side = (f: RadicalForm) => f.note?.replace(' im Kanji', '');
    const en = subForms.some((f) => f.en)
      ? subForms.map((f) => (subForms.length > 1 ? `${f.en} (${side(f)})` : f.en)).filter(Boolean).join(' / ')
      : own ? noRadical(own.meaningsEn).slice(0, 2).join(', ') : kd?.readingMeaning?.groups?.[0]?.meanings.filter((m) => m.lang === 'en').slice(0, 2).map((m) => m.value).join(', ') ?? '';
    const de = subForms.some((f) => f.de)
      ? subForms.map((f) => (subForms.length > 1 ? `${f.de} (${side(f)})` : f.de)).filter(Boolean).join(' / ')
      : own?.meaningsDe.length ? noRadical(own.meaningsDe).slice(0, 2).join(', ') : (partsDe[g] ?? '');
    // "~…" in parts-de.json = description of the shape, not a meaning.
    const shape = de.startsWith('~');
    const note = subForms.length === 1 ? subForms[0].note : shape ? de.slice(1) : undefined;
    const strokes = subs.length ? radk[subs[0]]?.strokeCount : radk[g]?.strokeCount ?? kd?.misc.strokeCounts[0];
    const sorted = list.slice().sort((a, b) => levelRank(a) - levelRank(b) || (a.freq ?? 1e9) - (b.freq ?? 1e9) || a.char.localeCompare(b.char));
    return {
      g, ...(subs.length ? { sub: subs } : {}), ...(strokes ? { s: strokes } : {}), ...(en ? { en } : {}), ...(de && !shape ? { de } : {}),
      ...(note ? { note } : {}), ...(own && !subs.length ? { kanji: true } : {}), k: sorted.map((k) => k.char),
    };
  }).sort((a, b) => b.k.length - a.k.length || (a.s ?? 99) - (b.s ?? 99));
  writeFileSync(join(OUT, 'parts.json'), JSON.stringify({ version: 1, parts }) + '\n');
  console.log(`  Components: ${parts.length} (${parts.filter((p) => !p.de && !p.note).length} without German meaning or shape note)`);
  const joyoTotal = [...perLevel.values()].flat().filter((k) => isJoyoGrade(k.grade)).length + joyoExtra.length;
  console.log(`  Jōyō without JLPT level: ${joyoExtra.length} kanji (${joyoExtra.filter((k) => k.examples.length === 0).length} without example word) · Jōyō total ${joyoTotal}`);
  console.log(`  Example readings: ${JSON.stringify(readingStats)}`);
  console.log(`  German meanings (translated): ${translated} kanji`);
  if (missing) console.log(`  ${missing} listed kanji not in KANJIDIC2 – skipped`);

  writeFileSync(join(OUT, 'kanji-meta.json'), JSON.stringify({
    version: 1,
    generatedAt: new Date().toISOString().slice(0, 10),
    levels,
    kanjidic: { source: 'https://github.com/scriptin/jmdict-simplified', release: release.tag_name, version: kd.version, dictDate: kd.dictDate },
    jlpt: { source: `https://github.com/${KANJI_DATA_REPO}`, commit, origin: 'Jonathan Waller, tanos.co.uk (CC BY)' },
    counts,
    joyoExtra: joyoExtra.length,
    furigana: { source: `https://github.com/${FURIGANA_REPO}`, release: furiRelease.tag_name },
  }, null, 2) + '\n');
  console.log('Done:', JSON.stringify(counts));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
