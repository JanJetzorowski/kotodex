import type { Scope } from '../../data/chapters';

/**
 * audio-kanji = Hör-Rätsel: hear the word, pick how it is written in kanji · image = Bild → Wort (emoji) ·
 * audio-image = Hören → Bild: hear the word, pick its emoji.
 */
export type Direction = 'jp-de' | 'de-jp' | 'audio' | 'audio-kanji' | 'image' | 'audio-image';
export const DIRECTIONS: Direction[] = ['jp-de', 'de-jp', 'audio', 'audio-kanji', 'image', 'audio-image'];
export const isAudio = (d: Direction) => d === 'audio' || d === 'audio-kanji' || d === 'audio-image';
/** Directions of the picture quiz (only words with an emoji). */
export const isPicture = (d: Direction) => d === 'image' || d === 'audio-image';
/** Hearing (→ word, kanji or picture) trains the reading = how the word sounds; word ↔ meaning / picture the meaning. */
export const directionSkill = (d: Direction): Skill => (isAudio(d) ? 'reading' : 'meaning');
import type { Word } from '../../types';
import type { Skill } from '../../services/progress';
import { hasImage } from '../../data/images';
/** Hör-Rätsel only uses words that are written with kanji. */
export const writtenWithKanji = (w: Word) => !!w.kanji && !w.usuallyKana;
/** Words a direction can ask (and take wrong answers from): Hör-Rätsel = written with kanji, Bild = has a picture. */
export function poolFilter(d: Direction): (w: Word) => boolean {
  if (d === 'audio-kanji') return writtenWithKanji;
  if (isPicture(d)) return hasImage;
  return () => true;
}

/**
 * Wrong options for the Hör-Rätsel: the words of the level plus words of any level that share a kanji with the
 * target – you only have to recognise the word you hear, the traps may be unknown words.
 */
export function riddlePool(target: Word, levelWords: Word[], allKanjiWords: Word[]): Word[] {
  const chars = [...new Set(target.kanji ?? '')].filter((ch) => /[一-鿿々]/.test(ch));
  const extra = allKanjiWords.filter((w) => w.jlpt !== target.jlpt && chars.some((ch) => w.kanji!.includes(ch)));
  return [...levelWords, ...extra];
}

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
export const showsFurigana = (c: QuizConfig) => !isAudio(c.direction) && c.furigana;
export const CONFIG_STORAGE_KEY = 'wordsQuiz.lastConfig';
/** At most this many words are "being learned" (seen, not yet stage 2) at once. */
export const MAX_LEARNING = 8;

export const DIRECTION_LABEL: Record<Direction, string> = {
  'jp-de': 'Japanisch → Deutsch',
  'de-jp': 'Deutsch → Japanisch',
  audio: 'Hören → Wort',
  'audio-kanji': 'Hör-Rätsel (Hören → Kanji)',
  image: 'Bild → Wort',
  'audio-image': 'Hören → Bild',
};
