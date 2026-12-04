export type TilesPrompt = 'translation' | 'audio';

export interface TilesConfig {
  /** JLPT level of the sentences (= their hardest word). */
  level: number;
  /** What you see: the translation, or you only hear the sentence. */
  prompt: TilesPrompt;
  /** Furigana on the tiles (switchable during the round). */
  furigana: boolean;
  /** Read the sentence aloud after each answer. */
  speak: boolean;
}

export const DEFAULT_CONFIG: TilesConfig = { level: 5, prompt: 'translation', furigana: true, speak: false };
export const CONFIG_STORAGE_KEY = 'sentenceTiles.lastConfig';
/** Two tiles are too easy to order. */
export const MIN_TILES = 3;
export const usableForTiles = (s: { c: number[] }) => s.c.length >= MIN_TILES;
/** Progress item of a sentence (type "grammar"). */
export const sentenceItemId = (id: number) => `sent:${id}`;
