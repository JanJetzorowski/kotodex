// Helpers around word meanings shared by the word modes, the dictionary and the dex.
import type { Word } from '../types';

/** Main German meaning: the short translation of the first English sense if available, else the first German sense. */
export function primaryDe(w: Word): string | null {
  return w.shortDe ?? w.meaningsDe[0] ?? null;
}

/** True if what primaryDe shows was translated from English (not WaDoku). */
export function primaryDeTranslated(w: Word): boolean {
  return !!w.shortDe || !!w.deFromEn;
}

export function primaryEn(w: Word): string {
  return w.meaningsEn[0] ?? '';
}

const norm = (s: string) => s.replace(/\([^)]*\)|\{[^}]*\}|\[[^\]]*\]/g, ' ').replace(/^to /, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Gloss set of the first sense (DE + EN), used to avoid two "correct" options. */
export function primaryGlosses(w: Word): Set<string> {
  const out = new Set<string>();
  for (const sense of [w.shortDe, w.meaningsDe[0], w.meaningsEn[0]]) {
    for (const g of (sense ?? '').split(';')) {
      const n = norm(g);
      if (n) out.add(n);
    }
  }
  return out;
}

/** Two words would both fit the same question. */
export function wordsConflict(a: Word, b: Word): boolean {
  if (a.id === b.id || a.kana === b.kana || (a.kanji && a.kanji === b.kanji)) return true;
  const ga = primaryGlosses(a);
  for (const g of primaryGlosses(b)) if (ga.has(g)) return true;
  return false;
}

/** Rough word class from JMdict POS codes. */
export function posFamily(w: Word): string {
  const p = w.pos.find((x) => x !== 'vi' && x !== 'vt') ?? '';
  if (p.startsWith('v')) return 'verb';
  if (p.startsWith('adj-i') || p === 'adj-ix') return 'adj-i';
  if (p.startsWith('adj')) return 'adj-na';
  if (p.startsWith('adv')) return 'adv';
  if (p.startsWith('n') || p === 'pn') return 'noun';
  return p || 'other';
}

/** Hör-Rätsel: words that share a kanji with the target make the best traps (学校 / 高校 / 学生). */
export function sharedKanjiSimilarity(a: Word, b: Word): number {
  const shared = [...new Set(a.kanji ?? '')].filter((ch) => /[一-鿿々]/.test(ch) && (b.kanji ?? '').includes(ch)).length;
  return shared * 3 + wordSimilarity(a, b);
}

export function wordSimilarity(a: Word, b: Word): number {
  return (posFamily(a) === posFamily(b) ? 2 : 0) + (Math.abs(a.kana.length - b.kana.length) <= 1 ? 1 : 0);
}
