// Dictionary search over romaji, kana, kanji, German and English.
import { toHiragana, toRomaji } from 'wanakana';
import type { Word } from '../../types';

interface Indexed {
  w: Word;
  kana: string; // hiragana-normalized reading
  kanji: string;
  romaji: string;
  loose: string;
  de: string[][]; // per gloss: [full gloss, ...tokens]
  en: string[][];
}

const JAPANESE = /[぀-ヿ㐀-鿿豈-﫿]/;

/** Romaji without long vowels and separators: "toukyou", "tōkyō", "tokyo" → "tokyo". */
export function looseRomaji(r: string): string {
  return r.toLowerCase().replace(/[^a-z]/g, '').replace(/ou/g, 'o').replace(/([aiueo])\1+/g, '$1');
}

/** Splits "a; b (x; y); c" at top-level semicolons only. */
export function splitGlosses(sense: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of sense) {
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
    if (ch === ';' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  return parts;
}

function glosses(senses: string[], english: boolean): string[][] {
  const out: string[][] = [];
  for (const sense of senses) {
    for (const raw of splitGlosses(sense)) {
      const clean = raw.replace(/\([^)]*\)|\{[^}]*\}|\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
      if (!clean) continue;
      const variants = english && clean.startsWith('to ') ? [clean, clean.slice(3)] : [clean];
      for (const v of variants) out.push([v, ...v.split(/[^\p{L}\p{N}]+/u).filter(Boolean)]);
    }
  }
  return out;
}

export function buildIndex(words: Word[]): Indexed[] {
  return words.map((w) => {
    const romaji = toRomaji(w.kana).toLowerCase();
    return {
      w,
      kana: toHiragana(w.kana),
      kanji: w.kanji ?? '',
      romaji: romaji.replace(/[^a-z]/g, ''),
      loose: looseRomaji(romaji),
      de: glosses(w.shortDe ? [w.shortDe, ...w.meaningsDe] : w.meaningsDe, false),
      en: glosses(w.meaningsEn, true),
    };
  });
}

function meaningScore(list: string[][], q: string, exact: number, word: number, contains: number): number {
  let best = 0;
  for (const [full, ...tokens] of list) {
    if (full === q) return exact;
    if (tokens.some((t) => t.startsWith(q))) best = Math.max(best, word);
    else if (q.length >= 3 && full.includes(q)) best = Math.max(best, contains);
  }
  return best;
}

function score(e: Indexed, raw: string): number {
  const q = raw.trim();
  if (!q) return 0;
  if (JAPANESE.test(q)) {
    const qk = toHiragana(q);
    if (e.kanji === q) return 100;
    if (e.kana === qk) return 95;
    if (e.kanji && e.kanji.startsWith(q)) return 80;
    if (e.kana.startsWith(qk)) return 75;
    if (e.kanji.includes(q)) return 50;
    if (e.kana.includes(qk)) return 45;
    return 0;
  }
  const qm = q.toLowerCase();
  const qr = qm.replace(/[^a-z]/g, '');
  let s = 0;
  if (qr) {
    const ql = looseRomaji(qr);
    if (e.romaji === qr) s = 100;
    else if (e.loose === ql) s = 90;
    else if (qr.length >= 2 && e.romaji.startsWith(qr)) s = 70;
    else if (ql.length >= 2 && e.loose.startsWith(ql)) s = 60;
  }
  s = Math.max(s, meaningScore(e.de, qm, 88, 58, 30), meaningScore(e.en, qm, 85, 55, 28));
  return s;
}

/** Ranked results (best first); ties: easier JLPT level, then shorter reading. */
export function search(index: Indexed[], query: string): Word[] {
  return index
    .map((e) => ({ e, s: score(e, query) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.e.w.jlpt - a.e.w.jlpt || a.e.kana.length - b.e.kana.length)
    .map((x) => x.e.w);
}

/** Default list without a query: gojūon order of the reading. */
export function sortByReading(index: Indexed[]): Word[] {
  const coll = new Intl.Collator('ja');
  return index.slice().sort((a, b) => coll.compare(a.kana, b.kana)).map((e) => e.w);
}
