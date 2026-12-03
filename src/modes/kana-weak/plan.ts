// What a weakness-training session consists of – built only from real answer data.
import type { Picker } from '../../services/selection';
import { confusionPairs, confusionPartners, weakestItems } from '../../services/weakness';
import type { Kana, Progress } from '../../types';

export type WeakMode = 'items' | 'pairs';

export interface WeakConfig {
  mode: WeakMode;
  retype: boolean;
}

export const DEFAULT_CONFIG: WeakConfig = { mode: 'items', retype: true };
export const CONFIG_STORAGE_KEY = 'kanaWeak.lastConfig';
/** How many weak kana one session works through. */
export const MAX_ITEMS = 12;
/** Correct answers in a row (within the session) until a kana counts as "geschafft". */
export const STREAK_GOAL = 3;
/** Kana per confusion round. */
export const PAIR_ROUND = 20;
export const MAX_PAIRS = 5;

export interface KanaPair { a: Kana; b: Kana; count: number; }

export interface WeakPlan {
  mode: WeakMode;
  pool: Kana[];
  pairs: KanaPair[];
  /** Started from the Kanadex "Üben" button. */
  focus?: Kana;
}

export function buildPlan(all: Kana[], progress: Map<string, Progress>, mode: WeakMode, focusId?: string): WeakPlan {
  const byId = new Map(all.map((k) => [k.id, k]));
  const focus = focusId ? byId.get(focusId) : undefined;
  if (focus) {
    const partners = confusionPartners(focus.id, progress).map((id) => byId.get(id)).filter((k): k is Kana => !!k);
    return { mode: 'items', pool: [focus, ...partners], pairs: [], focus };
  }
  if (mode === 'pairs') {
    const pairs = confusionPairs(progress, new Set(byId.keys()))
      .slice(0, MAX_PAIRS)
      .map((p) => ({ a: byId.get(p.a)!, b: byId.get(p.b)!, count: p.count }));
    const pool = [...new Map(pairs.flatMap((p) => [p.a, p.b]).map((k) => [k.id, k])).values()];
    return { mode, pool, pairs };
  }
  return { mode, pool: weakestItems(all, progress, MAX_ITEMS), pairs: [] };
}

/**
 * Keeps both kana of a pair close together so you have to tell them apart:
 * mostly stays on the current pair (weighted by how often you mixed it up),
 * never shows the same kana three times in a row.
 */
export function createPairPicker(pairs: KanaPair[], rng: () => number = Math.random): Picker<Kana> {
  const total = pairs.reduce((s, p) => s + p.count + 1, 0);
  const pickPair = () => {
    let r = rng() * total;
    for (const p of pairs) { r -= p.count + 1; if (r < 0) return p; }
    return pairs[pairs.length - 1];
  };
  let pair = pickPair();
  let last: Kana | null = null;
  let repeats = 0;
  return {
    next() {
      if (pairs.length > 1 && rng() < 0.35) pair = pickPair();
      let k = rng() < 0.5 ? pair.a : pair.b;
      if (last && k.id === last.id && repeats >= 1) k = k.id === pair.a.id ? pair.b : pair.a;
      repeats = last && k.id === last.id ? repeats + 1 : 0;
      last = k;
      return k;
    },
    update() { /* order is driven by the pairs, not by weights */ },
  };
}
