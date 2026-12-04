import type { Scope } from '../../data/chapters';

export type Direction = 'jp-de' | 'de-jp' | 'audio';

export interface QuizConfig {
  direction: Direction;
  /** Furigana over kanji (switchable during the round; never in "audio" – there the reading is the answer). */
  furigana: boolean;
  /** Read the word aloud after each answer (only if a Japanese voice exists). */
  speakAfter: boolean;
  scope: Scope;
}

export const DEFAULT_CONFIG: QuizConfig = { direction: 'jp-de', furigana: true, speakAfter: false, scope: { level: 5, chapter: 'all' } };

/** Furigana would give the answer away when you have to recognise the word by ear. */
export const showsFurigana = (c: QuizConfig) => c.direction !== 'audio' && c.furigana;
export const CONFIG_STORAGE_KEY = 'wordsQuiz.lastConfig';
/** At most this many words are "being learned" (seen, not yet stage 2) at once. */
export const MAX_LEARNING = 8;

export const DIRECTION_LABEL: Record<Direction, string> = {
  'jp-de': 'Japanisch → Deutsch',
  'de-jp': 'Deutsch → Japanisch',
  audio: 'Hören → Wort',
};
