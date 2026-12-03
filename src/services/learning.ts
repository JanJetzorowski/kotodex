// Dosed learning: new items enter only while few items are still "being learned".
// Seen items are picked by the central weights (mistakes, low stage, long pause).
import type { Progress } from '../types';
import { effectiveStage } from './progress';
import { itemWeight, type Picker } from './selection';

export interface LearningPicker<T> extends Picker<T> {
  /** Seen items that are not "gelernt" (stage ≥ 2) yet. */
  learningCount(): number;
  /** Items never answered so far. */
  unseenCount(): number;
}

export function createLearningPicker<T extends { id: string }>(
  pool: T[],
  progress: Map<string, Progress>,
  opts: { maxLearning?: number; avoidRecent?: number; rng?: () => number; now?: () => number } = {},
): LearningPicker<T> {
  if (pool.length === 0) throw new Error('createLearningPicker: empty pool');
  const rng = opts.rng ?? Math.random;
  const now = opts.now ?? Date.now;
  const maxLearning = opts.maxLearning ?? 8;
  const avoid = Math.min(opts.avoidRecent ?? 4, Math.max(0, pool.length - 1));
  const prog = new Map(progress);
  const recent: string[] = [];
  // New items come in a fixed random order, so the "next new ones" stay stable during a session.
  const newOrder = pool.slice();
  for (let i = newOrder.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [newOrder[i], newOrder[j]] = [newOrder[j], newOrder[i]];
  }
  const seen = (it: T) => (prog.get(it.id)?.seen ?? 0) > 0;
  const learning = (t: number) => pool.filter((it) => seen(it) && effectiveStage(prog.get(it.id), t) < 2);

  return {
    next() {
      const t = now();
      const open = Math.max(0, maxLearning - learning(t).length);
      const fresh = newOrder.filter((it) => !seen(it)).slice(0, open);
      let candidates = pool.filter((it) => seen(it)).concat(fresh);
      if (!candidates.length) candidates = newOrder.slice(0, 1);
      const withoutRecent = candidates.filter((it) => !recent.includes(it.id));
      if (withoutRecent.length) candidates = withoutRecent;
      const weights = candidates.map((it) => itemWeight(prog.get(it.id), t));
      let r = rng() * weights.reduce((a, b) => a + b, 0);
      let pick = candidates[candidates.length - 1];
      for (let i = 0; i < candidates.length; i++) { r -= weights[i]; if (r < 0) { pick = candidates[i]; break; } }
      recent.push(pick.id);
      if (recent.length > avoid) recent.shift();
      return pick;
    },
    update(p) {
      prog.set(p.itemId, p);
    },
    learningCount() {
      return learning(now()).length;
    },
    unseenCount() {
      return pool.filter((it) => !seen(it)).length;
    },
  };
}
