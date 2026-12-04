// Central weighted selection used by all modes: items with high error rate,
// low stage or a long pause come up more often.
import { DAY_MS } from '../lib/date';
import type { Progress } from '../types';
import { effectiveStage } from './progress';

export function itemWeight(p: Progress | undefined, now: number): number {
  if (!p || p.seen === 0) return 2.5; // new items show up fairly often
  const errorRate = (p.wrong + 1) / (p.seen + 2); // Laplace-smoothed
  const stage = effectiveStage(p, now);
  const daysAway = Math.min((now - p.lastSeen) / DAY_MS, 14);
  return 0.5 + errorRate * 6 + (4 - stage) * 0.6 + daysAway * 0.15;
}

/**
 * Deterministic variant of the weighting for card stacks: most urgent first (high error rate,
 * low stage, long pause). Stable – items with equal weight (e.g. all new) keep their given order.
 */
export function byUrgency<T extends { id: string }>(items: T[], progress: Map<string, Progress>, now = Date.now()): T[] {
  return items
    .map((it, i) => ({ it, i, w: itemWeight(progress.get(it.id), now) }))
    .sort((a, b) => b.w - a.w || a.i - b.i)
    .map((x) => x.it);
}

export interface Picker<T> {
  next(): T;
  /** Feed fresh progress back in, so in-session mistakes raise the weight immediately. */
  update(p: Progress): void;
  /** Take an item out of the running session (e.g. "done" in weakness training). */
  exclude?(id: string): void;
}

export function createPicker<T extends { id: string }>(
  pool: T[],
  progress: Map<string, Progress>,
  opts: { avoidRecent?: number; rng?: () => number; now?: () => number } = {},
): Picker<T> {
  if (pool.length === 0) throw new Error('createPicker: empty pool');
  const rng = opts.rng ?? Math.random;
  const now = opts.now ?? Date.now;
  const avoid = Math.min(opts.avoidRecent ?? 3, pool.length - 1);
  const recent: string[] = [];
  const excluded = new Set<string>();
  const prog = new Map(progress);

  return {
    next() {
      const t = now();
      let candidates = pool.filter((it) => !recent.includes(it.id) && !excluded.has(it.id));
      if (!candidates.length) candidates = pool.filter((it) => !excluded.has(it.id));
      if (!candidates.length) candidates = pool;
      const weights = candidates.map((it) => itemWeight(prog.get(it.id), t));
      const total = weights.reduce((a, b) => a + b, 0);
      let r = rng() * total;
      let pick = candidates[candidates.length - 1];
      for (let i = 0; i < candidates.length; i++) {
        r -= weights[i];
        if (r < 0) { pick = candidates[i]; break; }
      }
      recent.push(pick.id);
      if (recent.length > avoid) recent.shift();
      return pick;
    },
    update(p) {
      prog.set(p.itemId, p);
    },
    exclude(id) {
      excluded.add(id);
    },
  };
}
