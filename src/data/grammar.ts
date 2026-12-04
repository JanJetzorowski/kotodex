// Grammar explanation cards (public/data/grammar.json, written by hand = manual).
// Example tables reference real words as "spelling【reading】" (or just the kana) and are conjugated by the engine.
import type { Word } from '../types';
import { conjClass, type Form, type WordKind } from './conjugation';
import type { FormGroup } from '../modes/conjugation/config';

export type GrammarBlock =
  | { p: string }
  | { list: string[] }
  | { conj: { words: string[]; forms: Form[] } };

export interface GrammarTopic {
  id: string;
  title: string;
  subtitle: string;
  taeKim?: string;
  practice?: { kinds: WordKind[]; forms: FormGroup[] };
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

/** Finds the word for a reference like "書く【かく】" or "する" (conjugable words only, lowest level first). */
export function findWordRef(ref: string, words: Word[]): Word | undefined {
  const m = /^(.+)【(.+)】$/.exec(ref);
  const [kanji, kana] = m ? [m[1], m[2]] : [undefined, ref];
  return words.find((w) => w.kana === kana && (kanji === undefined || w.kanji === kanji) && conjClass(w) !== null);
}
