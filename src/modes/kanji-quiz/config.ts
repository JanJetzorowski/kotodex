import { KANJI_CHAPTER_SIZE, type Scope } from '../../data/chapters';

export type KanjiDirection = 'k-m' | 'm-k' | 'k-r';
export interface KanjiQuizConfig {
  direction: KanjiDirection;
  scope: Scope;
  /** On/Kun under the kanji in "Kanji → Bedeutung" (switchable during the round). */
  readings: boolean;
  /** Read the first example word aloud after each answer (only if a Japanese voice exists). */
  speakAfter: boolean;
}
export const DEFAULT_CONFIG: KanjiQuizConfig = { direction: 'k-m', scope: { level: 5, chapter: 'all' }, readings: false, speakAfter: false };
/** Only where the reading is not the answer and the kanji is the prompt. */
export const canShowReadings = (d: KanjiDirection) => d === 'k-m';
export const CONFIG_STORAGE_KEY = 'kanjiQuiz.lastConfig';
/** Kanji chapters: 20 per chapter, most frequent first (file order). */
export const KANJI_CHAPTERS = { size: KANJI_CHAPTER_SIZE, order: 'given' as const };
export const DIRECTION_LABEL: Record<KanjiDirection, string> = {
  'k-m': 'Kanji → Bedeutung',
  'm-k': 'Bedeutung → Kanji',
  'k-r': 'Kanji → Lesung',
};
