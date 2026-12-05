// Sentence pipeline: Tatoeba (CC BY 2.0 FR) → public/data/sentences-n{L}.json + sentences-meta.json.
//
// Keeps only checked example sentences (Tanaka corpus B-lines marked with "~"), without problem tags, short, with a
// German (preferred) or English translation. Each sentence gets a JLPT level from its words (B-line → JMdict → our
// word lists; hardest word wins, sentences with words outside the lists are dropped). kuromojin (IPADIC) splits it at
// build time into tiles (bunsetsu) and marks particles for gap exercises; furigana come from Tatoeba's transcriptions
// (fallback: tokenizer readings). Nothing of the tokenizer ships with the app.
//
//   npm run data:sentences              # needs public/data/words-n*.json (npm run data:words)
//   npm run data:sentences -- --refresh # re-download the Tatoeba exports
//
// Raw downloads are untrusted data: they only ever get parsed as TSV / JSON.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tokenize, type KuromojiToken } from 'kuromojin';
import { toHiragana } from 'wanakana';
import { alignFurigana } from '../src/pages/dictionary/furigana.ts';
import { bunzip2, download, OUT, RAW, ROOT, untarFirst, untarPlainFirst } from './lib.ts';

const T = 'https://downloads.tatoeba.org/exports';
const DIR = join(RAW, 'tatoeba');
const FILES: [string, string][] = [
  [`${T}/per_language/jpn/jpn_sentences.tsv.bz2`, 'jpn_sentences.tsv.bz2'],
  [`${T}/per_language/jpn/jpn-deu_links.tsv.bz2`, 'jpn-deu_links.tsv.bz2'],
  [`${T}/per_language/jpn/jpn-eng_links.tsv.bz2`, 'jpn-eng_links.tsv.bz2'],
  [`${T}/per_language/deu/deu_sentences.tsv.bz2`, 'deu_sentences.tsv.bz2'],
  [`${T}/per_language/eng/eng_sentences.tsv.bz2`, 'eng_sentences.tsv.bz2'],
  [`${T}/per_language/jpn/jpn_transcriptions.tsv.bz2`, 'jpn_transcriptions.tsv.bz2'],
  [`${T}/per_language/jpn/jpn_tags.tsv.bz2`, 'jpn_tags.tsv.bz2'],
  [`${T}/jpn_indices.tar.bz2`, 'jpn_indices.tar.bz2'],
];
/** Tatoeba tags that mark a sentence as doubtful. */
const BAD_TAGS = /needs native check|not for wwwjdic|not a sentence|check translation|copyright|unnatural|incorrect/i;
const MIN_LEN = 4;
const MAX_LEN = 24;
/** Per level – keeps the offline cache small (German first, then shorter sentences). */
const MAX_PER_LEVEL = 1500;
/** JMdict parts of speech of grammar words (they do not decide the level). */
const FUNCTION_POS = new Set(['prt', 'aux', 'aux-v', 'aux-adj', 'cop', 'conj', 'suf', 'pref', 'int']);
/** Kanji spellings that do not count as the normal way of writing the word. */
const KANA_SPELLING_TAGS = new Set(['sK', 'rK', 'oK', 'iK']);
/** Particles offered as gaps (the app decides which ones it really asks). */
const GAP_PARTICLES = new Set(['は', 'が', 'を', 'に', 'で', 'へ', 'と', 'も', 'の', 'から', 'まで', 'より']);

interface JmEntry { id: string; kanji: { text: string; common: boolean; tags: string[] }[]; kana: { text: string; common: boolean }[]; sense: { partOfSpeech: string[]; misc: string[] }[] }

export interface Sentence {
  /** Tatoeba sentence id. */
  id: number;
  jp: string;
  de?: string;
  /** German translated by Claude (data-manual/translations/sentences-de.json) – the English is kept for comparison. */
  dc?: boolean;
  en?: string;
  /** Furigana: [start, length, reading] over jp. */
  f: [number, number, string][];
  /** Character offsets where a tile (bunsetsu) starts; the first is always 0. */
  c: number[];
  /** Particles: [offset, particle, IPADIC sub-type (格助詞, 係助詞, 連体化, 引用 …)]. */
  p: [number, string, string][];
  /**
   * One letter per tile: a = part with a case/topic particle, x = adverb / time word, m = modifier of the next tile
   * (の, attributive adjective, 連体詞, な), v = clause that is not the end (verb, conjunction), e = end, o = other.
   * The app accepts other orders only for sentences without "v", moving a/x parts (m stays glued to the next tile).
   */
  t: string;
  /** Words from our lists: [offset, length, word id] (from the Tanaka B-line, for tap-to-look-up and "known words"). */
  w: [number, number, string][];
}

async function plain(name: string): Promise<string> {
  const isTar = name.endsWith('.tar.bz2');
  const out = join(DIR, name.replace(/\.tar\.bz2$/, '.csv').replace(/\.bz2$/, ''));
  if (!existsSync(out) || statSync(out).mtimeMs < statSync(join(DIR, name)).mtimeMs) {
    let buf = await bunzip2(readFileSync(join(DIR, name)));
    if (isTar) buf = untarPlainFirst(buf, '.csv');
    writeFileSync(out, buf);
  }
  return readFileSync(out, 'utf8');
}
const rows = (s: string) => s.split('\n').filter(Boolean).map((l) => l.replace(/\r$/, '').split('\t'));

// ---------- B-lines (Tanaka corpus index) ----------

interface BToken { head: string; reading?: string; seq?: string; /** How the word appears in the sentence. */ surface?: string }
function parseBLine(line: string): BToken[] {
  return line.trim().split(/\s+/).map((t) => {
    const m = /^([^([{~]+)(?:\(([^)]+)\))?(?:\[\d+\])?(?:\{([^}]*)\})?~?$/.exec(t);
    if (!m) return { head: t.replace(/[~[{(].*$/, '') };
    const inner = m[2];
    const base = { head: m[1], ...(m[3] ? { surface: m[3] } : {}) };
    return inner?.startsWith('#') ? { ...base, seq: inner.slice(1) } : { ...base, ...(inner ? { reading: inner } : {}) };
  });
}

// ---------- Tiles and particles (kuromojin / IPADIC) ----------

const CONTENT = new Set(['名詞', '動詞', '形容詞', '副詞', '連体詞', '接続詞', '感動詞', '接頭詞']);

export function tileTypes(tokens: readonly KuromojiToken[], starts: number[]): string {
  return starts.map((start, k) => {
    if (k === starts.length - 1) return 'e';
    const end = starts[k + 1];
    const tile = tokens.slice(start, end);
    // A verb (or a conjunction / quote particle) inside a tile that is not the end = clause: its parts may sit in
    // earlier tiles, so the sentence is only accepted in its original order.
    if (tile.some((t) => t.pos === '動詞' || (t.pos === '助詞' && (t.pos_detail_1 === '接続助詞' || t.pos_detail_2 === '引用')))) return 'v';
    let j = tile.length - 1;
    while (j > 0 && tile[j].pos === '記号') j--;
    const last = tile[j];
    const next = tokens[end];
    const hasAdjective = tile.some((t) => t.pos === '形容詞');
    if (last.pos === '助詞') {
      if (last.pos_detail_1 === '連体化') return 'm';
      if (['格助詞', '係助詞', '副助詞'].includes(last.pos_detail_1)) return hasAdjective ? 'v' : 'a';
      return 'o';
    }
    if (last.pos === '連体詞') return 'm';
    if (last.pos === '形容詞') return next?.pos === '名詞' ? 'm' : 'v';
    if (last.pos === '助動詞') return last.surface_form === 'な' && next?.pos === '名詞' ? 'm' : 'v';
    if (last.pos === '副詞' || (last.pos === '名詞' && last.pos_detail_1 === '副詞可能')) return 'x';
    return 'o';
  }).join('');
}

/** Token indices where a new tile starts: content words open a tile, particles / auxiliaries / punctuation attach. */
export function tileStarts(tokens: readonly KuromojiToken[]): number[] {
  const starts = [0];
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    const prev = tokens[i - 1];
    if (!CONTENT.has(t.pos)) continue;
    if (prev.pos === '接頭詞') continue;
    if (t.pos_detail_1 === '接尾' || t.pos_detail_1 === '非自立') continue;
    if (t.pos === '名詞' && prev.pos === '名詞' && prev.pos_detail_1 !== '副詞可能' && t.pos_detail_1 !== '副詞可能') continue;
    if (t.pos === '動詞' && prev.pos === '名詞' && prev.pos_detail_1 === 'サ変接続') continue;
    if (t.pos === '動詞' && prev.pos === '動詞') continue;
    starts.push(i);
  }
  return starts;
}

function furiganaFromTranscription(text: string, jp: string): [number, number, string][] | null {
  const out: [number, number, string][] = [];
  let plainText = '';
  const re = /\[([^|\]]+)\|([^\]]+)\]|([^[]+)/g;
  for (let m; (m = re.exec(text));) {
    if (m[3] !== undefined) { plainText += m[3]; continue; }
    const base = [...m[1]];
    const readings = m[2].split('|');
    const start = [...plainText].length;
    if (readings.length === base.length) readings.forEach((r, i) => r && out.push([start + i, 1, r]));
    else out.push([start, base.length, readings.join('')]);
    plainText += m[1];
  }
  return plainText === jp ? out : null;
}

function furiganaFromTokens(tokens: readonly KuromojiToken[]): [number, number, string][] {
  const out: [number, number, string][] = [];
  let pos = 0;
  for (const t of tokens) {
    const len = [...t.surface_form].length;
    if (/[一-鿿々〆]/.test(t.surface_form) && t.reading && t.reading !== '*') {
      let off = pos;
      for (const seg of alignFurigana(t.surface_form, toHiragana(t.reading))) {
        const l = [...seg.text].length;
        if (seg.rt) out.push([off, l, seg.rt]);
        off += l;
      }
    }
    pos += len;
  }
  return out;
}

// ---------- main ----------

async function main() {
  mkdirSync(DIR, { recursive: true });
  console.log('Tatoeba exports');
  for (const [url, name] of FILES) await download(url, join(DIR, name));

  console.log('Word lists + JMdict …');
  const levelOfSeq = new Map<string, number>();
  /** JMdict seq → our words (id + reading), to link B-line words to word ids. */
  const ourWords = new Map<string, { id: string; kana: string }[]>();
  for (const lvl of [5, 4, 3, 2, 1]) {
    const f = join(OUT, `words-n${lvl}.json`);
    if (!existsSync(f)) continue;
    for (const w of JSON.parse(readFileSync(f, 'utf8')).words as { id: string; kana: string }[]) {
      const seq = w.id.replace(/^jm-/, '').replace(/-.*$/, '');
      ourWords.set(seq, [...(ourWords.get(seq) ?? []), { id: w.id, kana: w.kana }]);
      levelOfSeq.set(seq, Math.max(levelOfSeq.get(seq) ?? 0, lvl));
    }
  }
  const jmFile = readdirSync(join(RAW, 'jmdict')).filter((f) => f.startsWith('jmdict-eng-') && f.endsWith('.json.tgz')).sort().pop();
  if (!jmFile) throw new Error('JMdict missing – run `npm run data:words` first');
  const jm = JSON.parse(untarFirst(readFileSync(join(RAW, 'jmdict', jmFile)), '.json').toString('utf8')) as { words: JmEntry[] };
  const bySpelling = new Map<string, JmEntry[]>();
  const bySeq = new Map<string, JmEntry>();
  for (const e of jm.words) {
    bySeq.set(e.id, e);
    for (const s of [...e.kanji, ...e.kana]) bySpelling.set(s.text, [...(bySpelling.get(s.text) ?? []), e]);
  }

  const kanjiLevel = new Map<string, number>();
  for (const lvl of [5, 4, 3, 2, 1]) {
    const f = join(OUT, `kanji-n${lvl}.json`);
    if (existsSync(f)) for (const k of JSON.parse(readFileSync(f, 'utf8')).kanji as { char: string }[]) kanjiLevel.set(k.char, lvl);
  }

  /**
   * Level of a B-line word: 5–1, 0 = does not count (grammar word, expression or kana form of a common word),
   * null = too hard / unknown. Words outside the JLPT lists are estimated by their hardest kanji (JLPT kanji lists).
   */
  function tokenLevel(b: BToken): number | null {
    const entries = resolveEntries(b);
    if (entries.length && entries.every(isGrammarEntry)) return 0;
    const levels = entries.map((e) => levelOfSeq.get(e.id)).filter((l): l is number => !!l);
    if (levels.length) return Math.max(...levels);
    if (!entries.length) return null;
    const pos = entries.flatMap((e) => e.sense.flatMap((s) => s.partOfSpeech));
    if (pos.some((p) => FUNCTION_POS.has(p))) return 0;
    const common = entries.some((e) => [...e.kanji, ...e.kana].some((x) => x.common));
    const surface = b.surface ?? b.head;
    const kanji = [...surface].filter((ch) => /[一-鿿々]/.test(ch) && ch !== '々');
    if (!kanji.length) return common || pos.includes('exp') ? 0 : null;
    if (!common && !pos.includes('exp')) return null;
    const kl = kanji.map((ch) => kanjiLevel.get(ch));
    return kl.every((l): l is number => !!l) ? Math.min(...kl) : null;
  }

  /**
   * JMdict entries a B-line word means. A bare kana headword (は, に, よ) is the kana-only entry (the particle), not a
   * homograph with kanji (羽, 荷, 夜); without such an entry, one usually written in kana (これ = 此れ).
   */
  function resolveEntries(b: BToken): JmEntry[] {
    if (b.seq) return [bySeq.get(b.seq)].filter((e): e is JmEntry => !!e);
    let entries = bySpelling.get(b.head) ?? [];
    if (/[一-鿿々]/.test(b.head)) entries = entries.filter((e) => e.kanji.some((k) => k.text === b.head));
    else {
      // A grammar entry written in kana wins (は is the particle, not 羽; の = 乃[sK] is the particle, not 野).
      // Otherwise every entry with this reading – content words in kana (ところ = 所).
      const kanaish = entries.filter((e) => e.kanji.every((k) => k.tags.some((t) => KANA_SPELLING_TAGS.has(t))) || e.sense[0]?.misc?.includes('uk'));
      const grammar = kanaish.filter((e) => e.sense.some((x) => x.partOfSpeech.some((p) => FUNCTION_POS.has(p))));
      if (grammar.length) entries = grammar;
      // Prefer entries whose main reading is exactly this (は = the particle, not はあ which lists は as a variant).
      const primary = entries.filter((e) => e.kana[0]?.text === b.head);
      if (primary.length) entries = primary;
    }
    if (b.reading) entries = entries.filter((e) => e.kana.some((k) => k.text === b.reading));
    return entries;
  }

  /** Only grammar senses (particles, auxiliaries, conjunctions …): learned early, whatever level Waller gives them. */
  const isGrammarEntry = (e: JmEntry) => e.sense.every((x) => x.partOfSpeech.every((p) => FUNCTION_POS.has(p) || p === 'exp'));

  /** Our word id for a B-line word (the reading picks between two words of one entry), or null. */
  function wordIdOf(b: BToken): string | null {
    const entries = resolveEntries(b);
    if (entries.length && entries.every(isGrammarEntry)) return null;
    for (const e of entries) {
      const list = ourWords.get(e.id);
      if (!list) continue;
      return (b.reading ? list.find((x) => x.kana === b.reading) : undefined)?.id ?? list[0].id;
    }
    return null;
  }

  /** Word spans in the sentence: each B-line word is searched (as it appears) from where the previous one ended. */
  function wordSpans(jp: string, bline: string): [number, number, string][] {
    const chars = [...jp];
    const out: [number, number, string][] = [];
    let cursor = 0;
    for (const b of parseBLine(bline)) {
      const needle = [...(b.surface ?? b.head)];
      let at = -1;
      for (let i = cursor; i + needle.length <= chars.length; i++) {
        if (needle.every((ch, j) => chars[i + j] === ch)) { at = i; break; }
      }
      if (at < 0) continue;
      cursor = at + needle.length;
      const id = wordIdOf(b);
      if (id) out.push([at, needle.length, id]);
    }
    return out;
  }

  console.log('Tatoeba …');
  const jpn = new Map(rows(await plain('jpn_sentences.tsv.bz2')).map((r) => [r[0], r[2]]));
  const bad = new Set(rows(await plain('jpn_tags.tsv.bz2')).filter((r) => BAD_TAGS.test(r[1])).map((r) => r[0]));
  const good = new Map(rows(await plain('jpn_indices.tar.bz2')).filter((r) => r[2]?.includes('~')).map((r) => [r[0], r[2]]));
  const deLinks = rows(await plain('jpn-deu_links.tsv.bz2'));
  const enLinks = rows(await plain('jpn-eng_links.tsv.bz2'));
  const want = new Set([...good.keys()]);
  const deIds = new Set(deLinks.filter((r) => want.has(r[0])).map((r) => r[1]));
  const enIds = new Set(enLinks.filter((r) => want.has(r[0])).map((r) => r[1]));
  const deText = new Map(rows(await plain('deu_sentences.tsv.bz2')).filter((r) => deIds.has(r[0])).map((r) => [r[0], r[2]]));
  const enText = new Map(rows(await plain('eng_sentences.tsv.bz2')).filter((r) => enIds.has(r[0])).map((r) => [r[0], r[2]]));
  /** Shortest translation – usually the most literal one. */
  const translations = (links: string[][], texts: Map<string, string>) => {
    const m = new Map<string, string>();
    for (const [j, t] of links) {
      const s = texts.get(t);
      if (s && (!m.has(j) || s.length < m.get(j)!.length)) m.set(j, s);
    }
    return m;
  };
  const de = translations(deLinks, deText);
  const en = translations(enLinks, enText);
  const excludeFile = join(ROOT, 'data-manual', 'sentences-exclude.json');
  const excluded = new Set(Object.keys(existsSync(excludeFile) ? JSON.parse(readFileSync(excludeFile, 'utf8')).exclude : {}));
  const manualFile = join(ROOT, 'data-manual', 'translations', 'sentences-de.json');
  const manualDe: Record<string, string> = existsSync(manualFile) ? JSON.parse(readFileSync(manualFile, 'utf8')).sentences : {};
  const transcription = new Map(rows(await plain('jpn_transcriptions.tsv.bz2')).filter((r) => r[2] === 'Hrkt').map((r) => [r[0], r[4]]));

  const stats = { checked: good.size, bad: 0, length: 0, noTranslation: 0, latin: 0, quotes: 0, unknownWords: 0, kept: 0, furiganaTatoeba: 0, furiganaTokenizer: 0 };
  const byLevel = new Map<number, Sentence[]>([[5, []], [4, []], [3, []], [2, []], [1, []]]);
  const unknown = new Map<string, number>();
  for (const [id, bline] of good) {
    const jp = jpn.get(id);
    if (!jp) continue;
    if (bad.has(id) || excluded.has(id)) { stats.bad++; continue; }
    const len = [...jp].length;
    if (len < MIN_LEN || len > MAX_LEN) { stats.length++; continue; }
    if (/[A-Za-zＡ-Ｚａ-ｚ\s]/.test(jp)) { stats.latin++; continue; }
    if (/[「」『』"“”]/.test(jp)) { stats.quotes++; continue; }
    if (!de.has(id) && !en.has(id)) { stats.noTranslation++; continue; }
    const levels = parseBLine(bline).map(tokenLevel);
    if (process.env.DEBUG_ID === id) console.log(id, parseBLine(bline).map((b, i) => `${b.head}:${levels[i]}`).join(" "));
    if (levels.some((l) => l === null) || !levels.some((l) => l)) {
      stats.unknownWords++;
      if (process.env.DEBUG_UNKNOWN) parseBLine(bline).forEach((b, i) => { if (levels[i] === null) unknown.set(b.head, (unknown.get(b.head) ?? 0) + 1); });
      continue;
    }
    const level = Math.min(...levels.filter((l): l is number => !!l));

    const tokens = await tokenize(jp);
    const offsets: number[] = [];
    let pos = 0;
    for (const t of tokens) { offsets.push(pos); pos += [...t.surface_form].length; }
    const starts = tileStarts(tokens);
    const c = starts.map((i) => offsets[i]);
    const t = tileTypes(tokens, starts);
    const p: [number, string, string][] = tokens
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => t.pos === '助詞' && GAP_PARTICLES.has(t.surface_form) && t.pos_detail_1 !== '接続助詞')
      .map(({ t, i }) => [offsets[i], t.surface_form, t.pos_detail_2 === '引用' || t.pos_detail_2 === '連語' ? t.pos_detail_2 : t.pos_detail_1]);
    const tr = transcription.get(id);
    let f = tr ? furiganaFromTranscription(tr, jp) : null;
    if (f) stats.furiganaTatoeba++;
    else { f = furiganaFromTokens(tokens); stats.furiganaTokenizer++; }

    byLevel.get(level)!.push({
      id: Number(id), jp,
      ...(de.has(id) ? { de: de.get(id) } : manualDe[id] ? { de: manualDe[id], dc: true, en: en.get(id) } : { en: en.get(id) }),
      f, c, p, t, w: wordSpans(jp, bline),
    });
    stats.kept++;
  }

  /** Tatoeba German first, then Claude's translations, then English only. */
  const rank = (s: Sentence) => (s.de && !s.dc ? 0 : s.dc ? 1 : 2);
  const counts: Record<string, { sentences: number; german: number; translated: number }> = {};
  for (const [lvl, all] of byLevel) {
    const list = all
      .sort((a, b) => rank(a) - rank(b) || a.jp.length - b.jp.length || a.id - b.id)
      .slice(0, MAX_PER_LEVEL)
      .sort((a, b) => a.id - b.id);
    writeFileSync(join(OUT, `sentences-n${lvl}.json`), JSON.stringify({ version: 1, jlpt: lvl, sentences: list }) + '\n');
    counts[`n${lvl}`] = { sentences: list.length, german: list.filter((s) => s.de && !s.dc).length, translated: list.filter((s) => s.dc).length };
  }
  const exportDate = statSync(join(DIR, 'jpn_sentences.tsv.bz2')).mtime.toISOString().slice(0, 10);
  writeFileSync(join(OUT, 'sentences-meta.json'), JSON.stringify({
    version: 1, generatedAt: new Date().toISOString(), levels: [5, 4, 3, 2, 1],
    tatoeba: { source: 'https://tatoeba.org', license: 'CC BY 2.0 FR', downloaded: exportDate }, counts,
  }, null, 1) + '\n');
  console.log(stats);
  if (unknown.size) console.log('Most frequent words outside the lists:', [...unknown].sort((x, y) => y[1] - x[1]).slice(0, 80).map(([w, n]) => `${w} ${n}`).join(', '));
  console.log(counts);
}

main().catch((e) => { console.error(e); process.exit(1); });
