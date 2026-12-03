import type { Scope } from '../../data/chapters';
import type { Word } from '../../types';

export interface ReadingConfig { scope: Scope; hint: boolean; }
export const DEFAULT_CONFIG: ReadingConfig = { scope: { level: 5, chapter: 'all' }, hint: true };
export const CONFIG_STORAGE_KEY = 'wordsReading.lastConfig';

/** Reading practice only makes sense where the kanji hide the reading. */
export const readable = (w: Word) => !!w.kanji && !w.usuallyKana;
