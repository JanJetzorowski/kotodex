import type { Kanji } from '../types';

export interface KanjiMeta {
  version: number;
  generatedAt: string;
  levels: number[];
  kanjidic: { source: string; release: string; version: string; dictDate: string };
  jlpt: { source: string; commit: string; origin: string };
  counts: Record<string, number>;
  /** Jōyō kanji without a JLPT level, in kanji-joyo.json (0/missing in older data). */
  joyoExtra?: number;
  furigana?: { source: string; release: string };
}

const base = () => import.meta.env.BASE_URL;

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(`${base()}${path}`);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

let cache: Promise<{ meta: KanjiMeta; kanji: Kanji[] }> | null = null;

/** All kanji of all available levels (N5 first, most frequent first within a level), then the Jōyō kanji without JLPT level. */
export function loadAllKanji(): Promise<{ meta: KanjiMeta; kanji: Kanji[] }> {
  cache ??= (async () => {
    const meta = await getJson<KanjiMeta>('data/kanji-meta.json');
    const files = [...meta.levels.map((l) => `data/kanji-n${l}.json`), ...(meta.joyoExtra ? ['data/kanji-joyo.json'] : [])];
    const lists = await Promise.all(files.map((f) => getJson<{ kanji: Kanji[] }>(f).then((x) => x.kanji)));
    return { meta, kanji: lists.flat() };
  })().catch((e) => { cache = null; throw e; });
  return cache;
}

/** "み.る" → "み(る)", "-び" → "～び", "みず-" → "みず～" */
export function formatKun(k: string): string {
  return k.replace(/^-/, '～').replace(/-$/, '～').replace(/\.(.+)$/, '($1)');
}

export function readingsText(k: Kanji): string {
  const on = k.on.join('・');
  const kun = [...new Set(k.kun.map(formatKun))].join('・');
  return [on, kun].filter(Boolean).join(' / ');
}
