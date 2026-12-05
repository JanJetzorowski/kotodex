// Kanji components (Bausteine) from KRADFILE, with real radical forms (data-manual/radical-forms.json),
// meanings and the kanji that contain them – built by scripts/build-kanji.ts.

export interface Part {
  /** The component as shown (亻, 氵, 口 …). */
  g: string;
  /** KRADFILE substitute kanji this component stands for (化 for 亻). */
  sub?: string[];
  /** Stroke count. */
  s?: number;
  en?: string;
  /** German meaning (translated, see data-manual). */
  de?: string;
  /** Where it sits / which part is meant ("links im Kanji", "nur das Dach oben"), or a shape description. */
  note?: string;
  /** The component is itself one of our kanji. */
  kanji?: boolean;
  /** Kanji that contain it: easiest level first, then most frequent. */
  k: string[];
}

let cache: Promise<Part[]> | null = null;
export function loadParts(): Promise<Part[]> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/parts.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`parts.json: HTTP ${r.status}`);
      return r.json() as Promise<{ parts: Part[] }>;
    })
    .then((f) => f.parts)
    .catch((e) => { cache = null; throw e; });
  return cache;
}

export const partHref = (g: string) => `/kanji/parts?p=${encodeURIComponent(g)}`;
