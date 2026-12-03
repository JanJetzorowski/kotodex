// Helpers around kanji meanings shared by the kanji quiz, the Kanjidex and the word details.
import type { Kanji, Word } from '../types';
import { readingsText } from './kanji';
import { primaryDe } from './wordMeaning';

/** English meanings (from KANJIDIC2), first few. */
export function kanjiMeaningEn(k: Kanji, n = 3): string {
  return k.meaningsEn.slice(0, n).join('; ');
}

/** German meanings (translated from the English), first few – or null. */
export function kanjiMeaningDe(k: Kanji, n = 3): string | null {
  return k.meaningsDe.length ? k.meaningsDe.slice(0, n).join('; ') : null;
}

/** German via the word that consists of this kanji alone (水 → みず: Wasser), if any. */
export function kanjiGerman(k: Kanji, wordsById: Map<string, Word>): { word: Word; de: string } | null {
  for (const id of k.asWord ?? []) {
    const w = wordsById.get(id);
    const de = w && primaryDe(w);
    if (w && de) return { word: w, de };
  }
  return null;
}

const firstMeanings = (k: Kanji) => new Set([...k.meaningsEn.slice(0, 2), ...k.meaningsDe.slice(0, 2)].map((m) => m.toLowerCase()));

/** Two kanji would both fit the same question (same meaning or identical readings). */
export function kanjiConflict(a: Kanji, b: Kanji): boolean {
  if (a.char === b.char) return true;
  if (readingsText(a) === readingsText(b)) return true;
  const ma = firstMeanings(a);
  for (const m of firstMeanings(b)) if (ma.has(m)) return true;
  return false;
}

/** Look-alikes first: shared parts, similar stroke count. */
export function kanjiSimilarity(a: Kanji, b: Kanji): number {
  const parts = new Set(a.parts ?? []);
  const shared = (b.parts ?? []).filter((p) => parts.has(p)).length;
  return shared * 2 + (Math.abs(a.strokes - b.strokes) <= 2 ? 1 : 0);
}
