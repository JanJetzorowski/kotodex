import { KANJI_CHAPTER_SIZE, type Scope } from '../../data/chapters';

export type KanjiDirection = 'k-m' | 'm-k' | 'k-r';
export interface KanjiQuizConfig { direction: KanjiDirection; scope: Scope; }
export const DEFAULT_CONFIG: KanjiQuizConfig = { direction: 'k-m', scope: { level: 5, chapter: 'all' } };
export const CONFIG_STORAGE_KEY = 'kanjiQuiz.lastConfig';
/** Kanji chapters: 20 per chapter, most frequent first (file order). */
export const KANJI_CHAPTERS = { size: KANJI_CHAPTER_SIZE, order: 'given' as const };
export const DIRECTION_LABEL: Record<KanjiDirection, string> = {
  'k-m': 'Kanji → Bedeutung',
  'm-k': 'Bedeutung → Kanji',
  'k-r': 'Kanji → Lesung',
};
