// Core data model (see CLAUDE.md → Datenmodell).

export type ItemType = 'kana' | 'word' | 'kanji' | 'grammar';
export type Stage = 0 | 1 | 2 | 3 | 4;

export type KanaScript = 'hira' | 'kata';
export type KanaGroup = 'basic' | 'dakuten' | 'handakuten' | 'yoon' | 'extended';

export interface Kana {
  id: string;
  char: string;
  /** Accepted romaji spellings; the first one is canonical Hepburn. */
  romaji: string[];
  script: KanaScript;
  group: KanaGroup;
}

export interface Word {
  id: string;
  kanji?: string;
  kana: string;
  meaningsDe: string[];
  meaningsEn: string[];
  jlpt: 5 | 4 | 3 | 2 | 1;
  pos: string[];
  image?: string;
  manual?: boolean;
  /** JMdict "uk": usually written in kana alone (kanji spelling is shown as secondary). */
  usuallyKana?: boolean;
  /** Short German main meaning, translated from the first English sense (data-manual/translations). */
  shortDe?: string;
  /** meaningsDe were translated from English (JMdict has no German for this word). */
  deFromEn?: boolean;
}

export interface Kanji {
  id: string;
  char: string;
  on: string[];
  kun: string[];
  meaningsDe: string[];
  meaningsEn: string[];
  strokes: number;
  jlpt?: number;
  examples: string[]; // Word IDs
  /** Reading each example word uses (codes, see data/kanjiReadings.ts), parallel to examples. */
  exampleReadings?: string[];
  parts?: string[];
  mnemonic?: string;
  manual?: boolean;
  /** KANJIDIC newspaper frequency rank (1 = most frequent). */
  freq?: number;
  /** KANJIDIC2 school grade: 1–6 Kyōiku, 8 rest of Jōyō, 9/10 name kanji. */
  grade?: number;
  /** Word IDs where this kanji alone is the word (水 → みず) – source of a German meaning. */
  asWord?: string[];
  /** meaningsDe were translated from the English KANJIDIC2 meanings. */
  deFromEn?: boolean;
}

export interface Progress {
  itemId: string;
  type: ItemType;
  seen: number;
  correct: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  lastSeen: number;
  lastCorrect: number;
  stage: Stage;
  /** Wrong answer (item ID) → count. */
  confusions: Record<string, number>;
  /** Number of distinct days with a correct answer during the current streak. */
  streakDays?: number;
  /** Local date (YYYY-MM-DD) of the last correct answer counted in streakDays. */
  lastStreakDay?: string;
}
