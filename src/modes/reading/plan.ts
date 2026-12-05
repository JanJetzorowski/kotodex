// Reading practice: which sentences you can read with the words you know, and where furigana are still needed.
import type { Sentence } from '../../data/sentences';
import { effectiveStage } from '../../services/progress';
import type { Progress } from '../../types';

export type ReadFilter = 'known' | 'one-new' | 'all';
export type FuriganaMode = 'unsure' | 'always' | 'never';

/** Words of the sentence you have not learned yet (stage < 2 = "gelernt"). */
export function unknownWords(s: Sentence, words: Map<string, Progress>, now = Date.now()): string[] {
  return [...new Set((s.w ?? []).map(([, , id]) => id))].filter((id) => effectiveStage(words.get(id), now) < 2);
}

export function readable(s: Sentence, filter: ReadFilter, words: Map<string, Progress>, now = Date.now()): boolean {
  if (filter === 'all') return true;
  if (!s.w?.length) return false;
  const n = unknownWords(s, words, now).length;
  return filter === 'known' ? n === 0 : n <= 1;
}

const KANJI = /[一-鿿々]/;

/** Furigana over a part only if it contains a kanji you do not know for sure yet (stage < 3 = "sicher"). */
export function needsFurigana(text: string, mode: FuriganaMode, kanji: Map<string, Progress>, now = Date.now()): boolean {
  if (mode !== 'unsure') return mode === 'always';
  return [...text].some((ch) => KANJI.test(ch) && effectiveStage(kanji.get(`kanji-${ch}`), now) < 3);
}

export const readItemId = (id: number) => `read:${id}`;
