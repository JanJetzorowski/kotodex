// Finds what to train on purpose: weak items and confusion pairs – only from real answer data.
import type { Progress } from '../types';
import { effectiveStage } from './progress';

/** 0 = not weak. Error rate dominates; faded and low-stage items add; a fresh streak cools an item down. */
export function weakness(p: Progress | undefined, now: number): number {
  if (!p || p.seen === 0) return 0;
  const stage = effectiveStage(p, now);
  const faded = stage < p.stage;
  if (p.wrong === 0 && !faded) return 0;
  const errorRate = (p.wrong + 1) / (p.seen + 2);
  let w = errorRate * (p.wrong > 0 ? 1 : 0.3) + (faded ? 0.25 : 0) + (stage <= 1 ? 0.1 : 0);
  w /= 1 + p.streak / 3;
  return w;
}

export function weakestItems<T extends { id: string }>(items: T[], progress: Map<string, Progress>, n: number, now = Date.now()): T[] {
  return items
    .map((it) => ({ it, w: weakness(progress.get(it.id), now) }))
    .filter((x) => x.w > 0)
    .sort((a, b) => b.w - a.w)
    .slice(0, n)
    .map((x) => x.it);
}

export interface ConfusionPair { a: string; b: string; count: number; }

/** Symmetric pairs from the stored confusions (ツ→シ and シ→ツ count together), most frequent first. */
export function confusionPairs(progress: Map<string, Progress>, validIds?: Set<string>): ConfusionPair[] {
  const pairs = new Map<string, ConfusionPair>();
  for (const p of progress.values()) {
    for (const [given, n] of Object.entries(p.confusions)) {
      if (given === p.itemId || (validIds && (!validIds.has(given) || !validIds.has(p.itemId)))) continue;
      const [a, b] = [p.itemId, given].sort();
      const key = `${a}|${b}`;
      const pair = pairs.get(key) ?? { a, b, count: 0 };
      pair.count += n;
      pairs.set(key, pair);
    }
  }
  return [...pairs.values()].sort((x, y) => y.count - x.count || x.a.localeCompare(y.a));
}

/** Items this one was confused with, in either direction. */
export function confusionPartners(id: string, progress: Map<string, Progress>): string[] {
  return confusionPairs(progress).filter((p) => p.a === id || p.b === id).map((p) => (p.a === id ? p.b : p.a));
}
