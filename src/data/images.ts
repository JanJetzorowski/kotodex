// Emoji pictures for concrete words (public/data/images.json – chosen by Claude, see the note in the file).
// Only words with a picture take part in the picture quiz; abstract words never get one.
import type { Word } from '../types';

export interface ImagesFile { version: number; images: Record<string, string>; }

/**
 * The word for "spelling【reading】" or plain kana. Plain kana means a word written in kana: words without kanji
 * first, then words whose kanji spelling is rare (JMdict "uk").
 */
export function findImageWord(ref: string, words: Word[]): Word | undefined {
  const m = /^(.+)【(.+)】$/.exec(ref);
  if (m) return words.find((w) => w.kanji === m[1] && w.kana === m[2]);
  return words.find((w) => w.kana === ref && !w.kanji) ?? words.find((w) => w.kana === ref && w.usuallyKana);
}

/** Word ID → emoji. */
export function imageIndex(file: ImagesFile, words: Word[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const [ref, image] of Object.entries(file.images)) {
    const w = findImageWord(ref, words);
    if (w) out.set(w.id, image);
  }
  return out;
}

export const hasImage = (w: Word) => !!w.image;
