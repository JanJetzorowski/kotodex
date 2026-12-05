import type { Word } from '../types';
import { imageIndex, type ImagesFile } from './images';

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

let imagesCache: Promise<ImagesFile | null> | null = null;
/** Emoji pictures (optional – without the file there is just no picture quiz). */
function loadImages(): Promise<ImagesFile | null> {
  imagesCache ??= getJson<ImagesFile>('data/images.json').catch((e) => { console.warn('[images]', e); imagesCache = null; return null; });
  return imagesCache;
}

/** All words of all available levels (N5 first), with their emoji picture where there is one. */
export async function loadAllWords(): Promise<{ meta: WordsMeta; words: Word[] }> {
  const meta = await loadWordsMeta();
  const [lists, images] = await Promise.all([Promise.all(meta.levels.map(loadLevel)), loadImages()]);
  const words = lists.flat();
  if (images) {
    const byId = new Map(words.map((w) => [w.id, w]));
    for (const [id, image] of imageIndex(images, words)) byId.get(id)!.image = image;
  }
  return { meta, words };
}
