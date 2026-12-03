import type { Kana } from '../types';

interface KanaFile { version: number; kana: Kana[]; }

let cache: Promise<Kana[]> | null = null;

/** Loads public/data/kana.json once (precached by the service worker → offline). */
export function loadKana(): Promise<Kana[]> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/kana.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`kana.json: HTTP ${r.status}`);
      return r.json() as Promise<KanaFile>;
    })
    .then((f) => f.kana)
    .catch((e) => {
      cache = null; // allow retry
      throw e;
    });
  return cache;
}
