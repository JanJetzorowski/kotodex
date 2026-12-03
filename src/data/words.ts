import type { Word } from '../types';

export interface WordsMeta {
  version: number;
  generatedAt: string;
  /** Levels with a words-n{L}.json file, e.g. [5] – grows when the pipeline adds levels. */
  levels: Word['jlpt'][];
  jmdict: { source: string; release: string; version: string; dictDate: string };
  jlpt: { source: string; commit: string };
  /** JMdict part-of-speech code → English description. */
  posTags: Record<string, string>;
}

const base = () => import.meta.env.BASE_URL;

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(`${base()}${path}`);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

let metaCache: Promise<WordsMeta> | null = null;
export function loadWordsMeta(): Promise<WordsMeta> {
  metaCache ??= getJson<WordsMeta>('data/words-meta.json').catch((e) => { metaCache = null; throw e; });
  return metaCache;
}

const levelCache = new Map<number, Promise<Word[]>>();
function loadLevel(level: number): Promise<Word[]> {
  let p = levelCache.get(level);
  if (!p) {
    p = getJson<{ words: Word[] }>(`data/words-n${level}.json`)
      .then((f) => f.words)
      .catch((e) => { levelCache.delete(level); throw e; });
    levelCache.set(level, p);
  }
  return p;
}

/** All words of all available levels (N5 first). */
export async function loadAllWords(): Promise<{ meta: WordsMeta; words: Word[] }> {
  const meta = await loadWordsMeta();
  const lists = await Promise.all(meta.levels.map(loadLevel));
  return { meta, words: lists.flat() };
}
