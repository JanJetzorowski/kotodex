// Grammar explanation cards (public/data/grammar.json, written by hand = manual).
// Example tables reference real words as "spelling【reading】" (or just the kana) and are conjugated by the engine.
import type { Word } from '../types';
import { conjClass, type Form } from './conjugation';

export type GrammarBlock =
  | { p: string }
  | { list: string[] }
  /** Conjugation table, computed from real words ("書く【かく】"). */
  | { conj: { words: string[]; forms: Form[] } }
  /** Kanji with On/Kun and example words (from the kanji files). */
  | { kanji: string[] }
  /** Words with furigana, meaning and 🔊 ("切手【きって】" or just the kana). */
  | { words: string[] }
  /** Tatoeba sentences ("5:152773" = level:id), particles in `mark` highlighted. */
  | { sentences: { refs: string[]; mark?: string[] } };

export type GrammarGroup = 'basics' | 'sentences' | 'forms';
export const GROUP_TITLE: Record<GrammarGroup, string> = { basics: 'Grundlagen', sentences: 'Sätze & Partikeln', forms: 'Formen' };

export interface GrammarTopic {
  id: string;
  group: GrammarGroup;
  title: string;
  subtitle: string;
  taeKim?: string;
  practice?: { href: string; label: string };
  blocks: GrammarBlock[];
}

export interface GrammarFile { version: number; manual: boolean; topics: GrammarTopic[]; }

let cache: Promise<GrammarFile> | null = null;
export function loadGrammar(): Promise<GrammarFile> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/grammar.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`grammar.json: HTTP ${r.status}`);
      return r.json() as Promise<GrammarFile>;
    })
    .catch((e) => { cache = null; throw e; });
  return cache;
}

/** Finds the word for a reference like "書く【かく】" or "する" (lowest level first; conjugable words only by default). */
export function findWordRef(ref: string, words: Word[], conjugable = true): Word | undefined {
  const m = /^(.+)【(.+)】$/.exec(ref);
  const [kanji, kana] = m ? [m[1], m[2]] : [undefined, ref];
  return words.find((w) => w.kana === kana && (kanji === undefined || w.kanji === kanji) && (!conjugable || conjClass(w) !== null));
}

/** "5:152773" → level 5, Tatoeba id 152773. */
export function parseSentenceRef(ref: string): { level: number; id: number } {
  const [level, id] = ref.split(':').map(Number);
  return { level, id };
}
