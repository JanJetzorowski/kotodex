// Data pipeline: downloads JMdict (eng + ger, via scriptin/jmdict-simplified) and the
// JLPT lists (Jonathan Waller, with JMdict IDs, via stephenmk/yomitan-jlpt-vocab) into
// data-raw/, joins them and writes compact files to public/data/.
//
//   npm run data                 # all levels N5–N1 (default)
//   npm run data -- --levels 5,4 # only some levels (the app shows what words-meta.json lists)
//   npm run data -- --refresh    # re-download even if the raw files exist
//
// Raw downloads are untrusted data: they only ever get parsed as JSON / CSV.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { download, getJson, jmdictRelease, OUT, RAW, ROOT, untarFirst } from './lib.ts';

const JLPT_REPO = 'stephenmk/yomitan-jlpt-vocab';
interface JmGloss { lang: string; text: string; type?: string | null }
interface JmSense { partOfSpeech: string[]; appliesToKanji: string[]; appliesToKana: string[]; misc: string[]; gloss: JmGloss[] }
interface JmWord {
  id: string;
  kanji: { text: string; common: boolean; tags: string[] }[];
  kana: { text: string; common: boolean; tags: string[]; appliesToKanji: string[] }[];
  sense: JmSense[];
}
interface JmFile { version: string; dictDate: string; tags: Record<string, string>; words: JmWord[] }

interface Word {
  id: string;
  kanji?: string;
  kana: string;
  meaningsDe: string[];
  meaningsEn: string[];
  jlpt: 5 | 4 | 3 | 2 | 1;
  pos: string[];
  /** JMdict "uk": usually written in kana alone. */
  usuallyKana?: boolean;
  /** Corrected via data-manual/overrides.json – for Jan to review. */
  manual?: boolean;
  shortDe?: string;
  deFromEn?: boolean;
}

interface Translation { short: string; senses?: string[] }

interface Override {
  word?: string;
  /** Only apply to this spelling (when one JMdict entry is listed with several spellings); "余り【あんまり】" = spelling + reading. */
  onlyFor?: string;
  /** The JLPT list points at the wrong JMdict entry – use this one instead. */
  useSeq?: string;
  /** The JLPT list pairs the spelling with a reading that does not fit its definition (反る listed as かえる for
   *  "to warp" = そる) – use this reading; it must exist in the (target) entry. */
  kana?: string;
  /** Merged JMdict entries (開ける/明ける): move these English senses, given by their first gloss, to the front. */
  leadSenses?: string[];
  keepGlossesDe?: string[];
  removeGlossesDe?: string[];
  /** German glosses are unusable – show English instead. */
  dropDe?: boolean;
  reason: string;
}

const args = process.argv.slice(2);
const levels = (args.includes('--levels') ? args[args.indexOf('--levels') + 1] : '5,4,3,2,1')
  .split(',').map(Number).filter((n): n is Word['jlpt'] => [1, 2, 3, 4, 5].includes(n));
const MAX_SENSES = 6;

/** RFC-4180-ish CSV parser (quoted fields, escaped quotes, CRLF). */
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

/** JMdict tags that make a spelling a poor display form: irregular okurigana, outdated / rare / search-only / irregular kanji. */
const POOR_SPELLING = new Set(['io', 'oK', 'rK', 'sK', 'iK']);

/**
 * Waller sometimes lists an outdated spelling (明い, 終る, 曲る, 不便 for ふびん). If JMdict marks it as such and has a
 * regular spelling for the same reading, use that one (common first); otherwise keep the listed spelling.
 */
function standardSpelling(entry: JmWord, kanji: string | undefined, kana: string): string | undefined {
  const listed = kanji && entry.kanji.find((k) => k.text === kanji);
  if (!listed || !listed.tags.some((t) => POOR_SPELLING.has(t))) return kanji;
  const reading = entry.kana.find((r) => r.text === kana);
  const fits = (text: string) => !reading || reading.appliesToKanji.includes('*') || reading.appliesToKanji.includes(text);
  const better = entry.kanji.filter((k) => !k.tags.some((t) => POOR_SPELLING.has(t)) && fits(k.text));
  return (better.find((k) => k.common) ?? better[0])?.text ?? kanji;
}

function applies(list: string[], value: string | undefined): boolean {
  return !value || list.includes('*') || list.includes(value);
}

/** Gloss lists per sense, only senses valid for the chosen spelling + reading, duplicates removed. */
function senseGlosses(entry: JmWord | undefined, lang: string, kanji: string | undefined, kana: string): string[][] {
  if (!entry) return [];
  return entry.sense
    .filter((s) => applies(s.appliesToKanji, kanji) && applies(s.appliesToKana, kana))
    .map((s) => [...new Set(s.gloss.filter((g) => g.lang === lang).map((g) => g.text.trim()))])
    .filter((g) => g.length > 0);
}

/** Moves the senses whose first gloss is listed to the front, in that order; each must exist in the source. */
function leadSenses(senses: string[][], lead: string[], id: string): string[][] {
  const picked = lead.map((g) => {
    const sense = senses.find((s) => s[0] === g);
    if (!sense) throw new Error(`override ${id}: no English sense starting with "${g}"`);
    return sense;
  });
  return [...picked, ...senses.filter((s) => !picked.includes(s))];
}

/** Applies a manual correction; every gloss it names must exist in the source. */
function applyOverride(senses: string[][], o: Override, id: string): string[][] {
  const all = new Set(senses.flat());
  for (const g of [...(o.keepGlossesDe ?? []), ...(o.removeGlossesDe ?? [])]) {
    if (!all.has(g)) throw new Error(`override ${id}: gloss "${g}" not found in source`);
  }
  if (o.dropDe) return [];
  if (o.keepGlossesDe) return [o.keepGlossesDe];
  const remove = new Set(o.removeGlossesDe ?? []);
  return senses.map((s) => s.filter((g) => !remove.has(g))).filter((s) => s.length > 0);
}

/**
 * German glosses that are clearly proper names instead of the word's meaning (WaDoku lists
 * homographic places, people and works in the same entry), e.g. "Kita (Stadtbezirk in Sapporo,
 * Präf. Hokkaidō)", "Arthur Penn (amerik. Theater- und Filmregisseur; 1922-2010)",
 * "Die Nase (Roman von Akutagawa Ryūnosuke; 1916)". Deliberately narrow: "Angebot (engl. supply)"
 * or era names like "Meiji-Zeit (1868-1912)" are kept.
 */
const PLACE = /\((?=[^)]*(Präf\.|Stadtbezirk|Verwaltungsbezirk|Stadt (in|im|an) |Gemeinde in|Provinz in))/;
const PERSON = /\((amerik|engl|brit|franz|dt|ital|russ|span|österr|schweiz|niederl|poln|chin|korean|japan|schwed|norw|dän|griech|kanad|austral|ungar|tschech)\.[^)]*\b(1[0-9]{3}|20[0-9]{2})\b/;
const PERSON2 = /^[A-ZÄÖÜ][\p{L}.'-]+( [A-ZÄÖÜ][\p{L}.'-]+)+ \([^)]*[a-zäöüß]{4,}[^)]*[;,] ?1[0-9]{3}-/u;
const WORK = /\((Roman|Film|Oper|Gedicht|Theaterstück|Erzählung|Novelle|Manga|Anime) von /;
const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');

/** Works are never a word's meaning; places/people only count as noise if the English doesn't name them too (関東 = Kantō). */
export function isNameGloss(g: string, englishMeanings: string[]): boolean {
  if (WORK.test(g)) return true;
  if (!PLACE.test(g) && !PERSON.test(g) && !PERSON2.test(g)) return false;
  const name = plain(g.split('(')[0]);
  return !(name && plain(englishMeanings.join(' ')).includes(name));
}

const join2 = (senses: string[][]) => senses.map((s) => s.join('; ')).slice(0, MAX_SENSES);

async function main() {
  mkdirSync(join(RAW, 'jmdict'), { recursive: true });
  mkdirSync(join(RAW, 'jlpt'), { recursive: true });

  console.log('JMdict (jmdict-simplified, latest release)');
  const { release, asset } = await jmdictRelease();
  const files: Record<'eng' | 'ger', string> = { eng: '', ger: '' };
  for (const lang of ['eng', 'ger'] as const) {
    const a = asset(`jmdict-${lang}`);
    files[lang] = join(RAW, 'jmdict', a.name);
    await download(a.browser_download_url, files[lang]);
  }

  console.log(`JLPT lists (${JLPT_REPO})`);
  const commit = (await getJson<{ sha: string }>(`https://api.github.com/repos/${JLPT_REPO}/commits/main`)).sha;
  for (const lvl of [5, 4, 3, 2, 1]) {
    await download(`https://raw.githubusercontent.com/${JLPT_REPO}/${commit}/original_data/n${lvl}.csv`, join(RAW, 'jlpt', `n${lvl}.csv`));
  }

  console.log('Parsing JMdict …');
  const eng = JSON.parse(untarFirst(readFileSync(files.eng), '.json').toString('utf8')) as JmFile;
  const ger = JSON.parse(untarFirst(readFileSync(files.ger), '.json').toString('utf8')) as JmFile;
  const engById = new Map(eng.words.map((w) => [w.id, w]));
  const gerById = new Map(ger.words.map((w) => [w.id, w]));
  console.log(`  eng ${eng.version} (${eng.dictDate}): ${eng.words.length} entries · ger: ${ger.words.length} entries`);

  // One override per JMdict entry, or a list with one per spelling (onlyFor) when an entry is listed with several.
  const overrides = (JSON.parse(readFileSync(join(ROOT, 'data-manual', 'overrides.json'), 'utf8')) as { entries: Record<string, Override | Override[]> }).entries;
  const usedOverrides = new Set<string>();
  const translations = (JSON.parse(readFileSync(join(ROOT, 'data-manual', 'translations', 'words-de.json'), 'utf8')) as { words: Record<string, Translation> }).words;
  const usedTranslations = new Set<string>();
  const suspicious: string[] = [];
  const spellingFixes: string[] = [];
  const usedPos = new Set<string>();
  const summary: Record<string, unknown> = {};
  /** A word belongs to the easiest level it appears in (levels are processed N5 → N1). */
  const emitted = new Set<string>();
  let duplicates = 0;
  const emittedIds = new Set<string>();
  for (const lvl of levels.slice().sort((a, b) => b - a)) {
    const rows = parseCsv(readFileSync(join(RAW, 'jlpt', `n${lvl}.csv`), 'utf8'));
    const words: Word[] = [];
    const seen = new Set<string>();
    let missing = 0, spellingMismatch = 0, noGerman = 0, nameGlosses = 0;
    for (const r of rows) {
      const override = [overrides[r.jmdict_seq] ?? []].flat().find((o) => !o.onlyFor || o.onlyFor === (r.kanji || r.kana) || o.onlyFor === `${r.kanji}【${r.kana}】`);
      if (override) usedOverrides.add(r.jmdict_seq);
      if (override?.useSeq) r.jmdict_seq = override.useSeq;
      const entry = engById.get(r.jmdict_seq);
      if (!entry) { missing++; continue; }
      if (override?.kana && !entry.kana.some((k) => k.text === override.kana)) throw new Error(`override ${r.jmdict_seq}: reading "${override.kana}" not in entry ${entry.id}`);
      const kana = override?.kana ?? r.kana;
      const kanji = standardSpelling(entry, r.kanji || undefined, kana);
      if (kanji !== (r.kanji || undefined)) spellingFixes.push(`N${lvl} ${r.kanji}【${kana}】 → ${kanji}`);
      if ((kanji && !entry.kanji.some((k) => k.text === kanji)) || !entry.kana.some((k) => k.text === kana)) spellingMismatch++;
      const id = `jm-${r.jmdict_seq}`;
      const key = `${id}|${kanji ?? ''}|${kana}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (emitted.has(key)) { duplicates++; continue; }
      emitted.add(key);
      let enSenses = senseGlosses(entry, 'eng', kanji, kana);
      if (override?.leadSenses) enSenses = leadSenses(enSenses, override.leadSenses, r.jmdict_seq);
      const en = join2(enSenses);
      let deSenses = senseGlosses(gerById.get(r.jmdict_seq), 'ger', kanji, kana);
      if (override && (override.keepGlossesDe || override.removeGlossesDe || override.dropDe)) deSenses = applyOverride(deSenses, override, r.jmdict_seq);
      const before = deSenses.flat().length;
      deSenses = deSenses.map((sense) => sense.filter((g) => !isNameGloss(g, en))).filter((sense) => sense.length > 0);
      nameGlosses += before - deSenses.flat().length;
      const de = join2(deSenses);
      if (!override) de.forEach((s, i) => { if (s.length > 140) suspicious.push(`  ${r.jmdict_seq} ${kanji ?? kana} DE${i + 1}: ${s.slice(0, 100)}…`); });
      if (!de.length) noGerman++;
      const firstSense = entry.sense.find((s) => applies(s.appliesToKanji, kanji) && applies(s.appliesToKana, kana));
      const pos = firstSense?.partOfSpeech ?? [];
      pos.forEach((p) => usedPos.add(p));
      // Same entry listed with two readings → keep both, make the id unique.
      let uniqueId = emittedIds.has(id) ? `${id}-${kana}` : id;
      for (let n = 2; emittedIds.has(uniqueId); n++) uniqueId = `${id}-${kana}-${n}`;
      emittedIds.add(uniqueId);
      const usuallyKana = !!kanji && !!firstSense?.misc.includes('uk');
      const tr = translations[uniqueId];
      if (tr) usedTranslations.add(uniqueId);
      const deFromEn = !de.length && !!tr?.senses?.length;
      if (deFromEn) de.push(...tr!.senses!);
      words.push({ id: uniqueId, ...(kanji ? { kanji } : {}), kana, meaningsDe: de, meaningsEn: en, jlpt: lvl, pos, ...(usuallyKana ? { usuallyKana } : {}), ...(override ? { manual: true } : {}), ...(tr?.short ? { shortDe: tr.short } : {}), ...(deFromEn ? { deFromEn } : {}) });
    }
    const file = `words-n${lvl}.json`;
    writeFileSync(join(OUT, file), JSON.stringify({ version: 1, jlpt: lvl, words }) + '\n');
    summary[`n${lvl}`] = { file, words: words.length, missing, spellingMismatch, noGerman, nameGlosses };
    console.log(`  N${lvl}: ${words.length} words (missing in JMdict: ${missing}, spelling not in entry: ${spellingMismatch}, no German: ${noGerman}, name glosses removed: ${nameGlosses})`);
  }

  const unusedTr = Object.keys(translations).filter((k) => !usedTranslations.has(k));
  console.log(`Translations: ${usedTranslations.size} used${unusedTr.length && levels.length === 5 ? `, ${unusedTr.length} unused (ids no longer exist): ${unusedTr.slice(0, 10).join(', ')}` : ''}`);
  if (duplicates) console.log(`Skipped ${duplicates} words already listed in an easier level.`);
  if (spellingFixes.length) {
    console.log(`Standard spelling instead of the listed outdated/rare one (${spellingFixes.length}):`);
    spellingFixes.forEach((line) => console.log(`  ${line}`));
  }
  if (suspicious.length > 40) {
    console.log(`Review: ${suspicious.length} very long German senses (possibly mixed-up glosses) – first 40:`);
    suspicious.slice(0, 40).forEach((line) => console.log(line));
  } else if (suspicious.length) {
    console.log('Review (very long German senses, possibly mixed-up glosses – add to data-manual/overrides.json if wrong):');
    suspicious.forEach((line) => console.log(line));
  }
  const unused = Object.keys(overrides).filter((k) => !usedOverrides.has(k));
  if (unused.length && levels.length === 5) console.log('Unused overrides:', unused.join(', '));
  const posTags = Object.fromEntries([...usedPos].sort().map((p) => [p, eng.tags[p] ?? p]));
  const meta = {
    version: 1,
    generatedAt: new Date().toISOString().slice(0, 10),
    levels: levels.slice().sort((a, b) => b - a),
    jmdict: { source: 'https://github.com/scriptin/jmdict-simplified', release: release.tag_name, version: eng.version, dictDate: eng.dictDate },
    jlpt: { source: `https://github.com/${JLPT_REPO}`, commit },
    posTags,
  };
  writeFileSync(join(OUT, 'words-meta.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log('Done:', JSON.stringify(summary));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
