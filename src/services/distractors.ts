// Wrong answers for multiple choice: first what you really confused before,
// then similar items – never items that would also be a correct answer.
import type { Progress } from '../types';

export interface DistractorOptions<T> {
  /** True if b would be ambiguous next to a (same meaning, same reading, …). */
  conflicts(a: T, b: T): boolean;
  /** Higher = more similar (preferred). */
  similarity?(a: T, b: T): number;
  rng?: () => number;
}

export function pickDistractors<T extends { id: string }>(
  target: T,
  pool: T[],
  progress: Map<string, Progress>,
  n: number,
  opts: DistractorOptions<T>,
): T[] {
  const rng = opts.rng ?? Math.random;
  const chosen: T[] = [];
  const ok = (c: T) => c.id !== target.id && !opts.conflicts(target, c) && chosen.every((x) => x.id !== c.id && !opts.conflicts(x, c));
  const byId = new Map(pool.map((it) => [it.id, it]));

  const confused = Object.entries(progress.get(target.id)?.confusions ?? {})
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => byId.get(id))
    .filter((x): x is T => !!x);
  for (const c of confused) {
    if (chosen.length >= Math.min(2, n)) break; // keep room for variety
    if (ok(c)) chosen.push(c);
  }

  const shuffled = pool.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  if (opts.similarity) {
    const sim = new Map(shuffled.map((c) => [c.id, opts.similarity!(target, c)]));
    shuffled.sort((a, b) => sim.get(b.id)! - sim.get(a.id)!);
  }
  for (const c of shuffled) {
    if (chosen.length >= n) break;
    if (ok(c)) chosen.push(c);
  }
  return chosen;
}

export function shuffle<T>(list: T[], rng: () => number = Math.random): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
