// Example sentences from Tatoeba (CC BY 2.0 FR), prepared by scripts/build-sentences.ts:
// tiles (bunsetsu) with a type letter each, furigana ranges and particle positions.

export interface Sentence {
  /** Tatoeba sentence id (https://tatoeba.org/de/sentences/show/<id>). */
  id: number;
  jp: string;
  de?: string;
  /** German translated by Claude (Tatoeba has none); `en` is kept for comparison. */
  dc?: boolean;
  en?: string;
  /** Furigana: [start, length, reading] over jp (character offsets). */
  f: [number, number, string][];
  /** Character offsets where a tile starts. */
  c: number[];
  /** Particles: [offset, particle, IPADIC sub-type]. */
  p: [number, string, string][];
  /** Tile types: a = with case/topic particle, x = adverb/time, m = modifies the next tile, v = clause, e = end, o = other. */
  t: string;
  /** Words from our lists: [offset, length, word id] (tap to look up, "known words"). */
  w?: [number, number, string][];
}

export interface SentencesMeta {
  levels: number[];
  tatoeba: { source: string; license: string; downloaded: string };
  counts: Record<string, { sentences: number; german: number; translated?: number }>;
}

const base = () => import.meta.env.BASE_URL;
async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(`${base()}${path}`);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

let metaCache: Promise<SentencesMeta> | null = null;
export function loadSentencesMeta(): Promise<SentencesMeta> {
  metaCache ??= getJson<SentencesMeta>('data/sentences-meta.json').catch((e) => { metaCache = null; throw e; });
  return metaCache;
}

const levelCache = new Map<number, Promise<Sentence[]>>();
export function loadSentences(level: number): Promise<Sentence[]> {
  let p = levelCache.get(level);
  if (!p) {
    p = getJson<{ sentences: Sentence[] }>(`data/sentences-n${level}.json`)
      .then((f) => f.sentences)
      .catch((e) => { levelCache.delete(level); throw e; });
    levelCache.set(level, p);
  }
  return p;
}

export const tatoebaUrl = (s: Sentence) => `https://tatoeba.org/de/sentences/show/${s.id}`;

/** [start, end) character ranges of the tiles. */
export function tileRanges(s: Sentence): [number, number][] {
  const len = [...s.jp].length;
  return s.c.map((start, i) => [start, s.c[i + 1] ?? len]);
}

export function tileTexts(s: Sentence): string[] {
  const chars = [...s.jp];
  return tileRanges(s).map(([a, b]) => chars.slice(a, b).join(''));
}

export interface RubyPart { text: string; rt?: string; }

/** The characters [from, to) with furigana where the data has them (ranges crossing the border stay plain). */
export function rubyParts(s: Sentence, from = 0, to = [...s.jp].length): RubyPart[] {
  const chars = [...s.jp];
  const parts: RubyPart[] = [];
  let i = from;
  const ranges = s.f.filter(([start, len]) => start >= from && start + len <= to).sort((a, b) => a[0] - b[0]);
  for (const [start, len, rt] of ranges) {
    if (start > i) parts.push({ text: chars.slice(i, start).join('') });
    parts.push({ text: chars.slice(start, start + len).join(''), rt });
    i = start + len;
  }
  if (i < to) parts.push({ text: chars.slice(i, to).join('') });
  return parts;
}

/** Whole sentence in kana (for text-to-speech, so it does not guess kanji readings). */
export function kanaReading(s: Sentence): string {
  return rubyParts(s).map((p) => p.rt ?? p.text).join('');
}

export type OrderVerdict = 'exact' | 'alt' | 'wrong';

/**
 * Judges a tile order (indices into the tiles). Exact = the original sentence. "alt" = another order that Japanese
 * allows: only for sentences without clauses (no "v"), parts with a particle (a) and adverbs/time words (x) may swap
 * places; modifiers (m) stay right before their tile, everything else keeps its place, the end stays the end.
 */
export function judgeOrder(s: Sentence, order: number[]): OrderVerdict {
  const texts = tileTexts(s);
  if (order.map((i) => texts[i]).join('') === texts.join('')) return 'exact';
  const t = s.t;
  if (t.includes('v') || !t.endsWith('e') || order.length !== t.length) return 'wrong';
  // Tiles with the same text are interchangeable: number them in the order they were placed.
  const firstOfText = new Map<string, number[]>();
  texts.forEach((tx, i) => firstOfText.set(tx, [...(firstOfText.get(tx) ?? []), i]));
  const used = new Map<string, number>();
  const canon = order.map((i) => {
    const list = firstOfText.get(texts[i])!;
    const k = used.get(texts[i]) ?? 0;
    used.set(texts[i], k + 1);
    return list[k];
  });
  // Units: a modifier (m) is glued to the next tile.
  const units: number[][] = [];
  let cur: number[] = [];
  for (let i = 0; i < t.length; i++) {
    cur.push(i);
    if (t[i] !== 'm') { units.push(cur); cur = []; }
  }
  if (cur.length) units.push(cur);
  const unitStartingWith = new Map(units.map((u, k) => [u[0], k]));
  const placed: number[] = [];
  for (let p = 0; p < canon.length;) {
    const k = unitStartingWith.get(canon[p]);
    if (k === undefined) return 'wrong';
    const u = units[k];
    if (u.some((tile, j) => canon[p + j] !== tile)) return 'wrong';
    placed.push(k);
    p += u.length;
  }
  const movable = (k: number) => 'ax'.includes(t[units[k][units[k].length - 1]]);
  // Movable units fill the movable slots in any order; every other unit keeps its slot.
  return placed.every((k, pos) => (movable(k) ? movable(pos) : k === pos)) ? 'alt' : 'wrong';
}
