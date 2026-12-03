import type { Scope } from '../../data/chapters';

export type Direction = 'jp-de' | 'de-jp' | 'audio';

export interface QuizConfig {
  direction: Direction;
  furigana: boolean;
  scope: Scope;
}

export const DEFAULT_CONFIG: QuizConfig = { direction: 'jp-de', furigana: true, scope: { level: 5, chapter: 'all' } };
export const CONFIG_STORAGE_KEY = 'wordsQuiz.lastConfig';
/** At most this many words are "being learned" (seen, not yet stage 2) at once. */
export const MAX_LEARNING = 8;

export const DIRECTION_LABEL: Record<Direction, string> = {
  'jp-de': 'Japanisch → Deutsch',
  'de-jp': 'Deutsch → Japanisch',
  audio: 'Hören → Wort',
};
