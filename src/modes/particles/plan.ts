// Particle gaps: which particles of a sentence may be asked, and which wrong options are safe.
// Only clear cases: は/も are never asked or offered (they can replace almost any particle), and pairs that often both
// fit the same slot are never offered against each other.
import type { Sentence } from '../../data/sentences';
import { createPicker } from '../../services/selection';
import type { Progress } from '../../types';

export const PARTICLES = ['を', 'に', 'で', 'が', 'の', 'へ', 'と', 'から', 'まで'] as const;
export type Particle = (typeof PARTICLES)[number];

/** IPADIC sub-types we ask per particle (e.g. の only as noun link, not as subject marker in a relative clause). */
const KINDS: Record<Particle, string[]> = {
  を: ['格助詞'], に: ['格助詞'], で: ['格助詞'], が: ['格助詞'], の: ['連体化'], へ: ['格助詞'],
  と: ['格助詞', '並立助詞'], から: ['格助詞'], まで: ['副助詞'],
};

/** Pairs that often both fit (駅に/へ行く, 友達に/と会う, 先生に/から習う, 部屋を/から出る, 私が/の書いた本 …). */
const CONFLICTS: [Particle, Particle][] = [
  ['に', 'へ'], ['に', 'と'], ['に', 'から'], ['を', 'が'], ['を', 'から'], ['で', 'から'], ['まで', 'に'], ['まで', 'へ'], ['が', 'の'],
];

export function safeDistractors(target: Particle): Particle[] {
  const blocked = new Set(CONFLICTS.filter((p) => p.includes(target)).flat());
  return PARTICLES.filter((p) => p !== target && !blocked.has(p));
}

export interface Gap { s: Sentence; offset: number; particle: Particle; }

const PARTICLE_CHARS = /[はがをにでへとものからまでよりや]/;

/** All gaps of a sentence that are safe to ask. */
export function gapsOf(s: Sentence, asked: Particle[]): Gap[] {
  const chars = [...s.jp];
  return s.p.flatMap(([offset, text, kind]) => {
    const particle = text as Particle;
    if (!asked.includes(particle) || !KINDS[particle]?.includes(kind) || offset === 0) return [];
    const end = offset + [...text].length;
    // Double particles (には, では, への, までに …) are left out: the second one changes what fits.
    if (PARTICLE_CHARS.test(chars[offset - 1] ?? '') && s.p.some(([o, t]) => o + [...t].length === offset)) return [];
    if (s.p.some(([o]) => o === end)) return [];
    return [{ s, offset, particle }];
  });
}

export const particleItemId = (p: Particle) => `prt:${p}`;

/** Weighted by particle (weak ones more often), then a random sentence that was not used recently. */
export function createGapPicker(gaps: Gap[], progress: Map<string, Progress>, rng: () => number = Math.random) {
  const byParticle = new Map<Particle, Gap[]>();
  for (const g of gaps) byParticle.set(g.particle, [...(byParticle.get(g.particle) ?? []), g]);
  const items = [...byParticle.keys()].map((p) => ({ id: particleItemId(p), p }));
  const picker = createPicker(items, progress, { avoidRecent: 1, rng });
  const recent: number[] = [];
  return {
    next(): Gap {
      const list = byParticle.get(picker.next().p)!;
      const fresh = list.filter((g) => !recent.includes(g.s.id));
      const pool = fresh.length ? fresh : list;
      const gap = pool[Math.floor(rng() * pool.length)];
      recent.push(gap.s.id);
      if (recent.length > 15) recent.shift();
      return gap;
    },
    update: (p: Progress) => picker.update(p),
  };
}

/** Three wrong options: real confusions first (if safe), the rest random among the safe ones. */
export function optionsFor(target: Particle, progress: Progress | undefined, rng: () => number = Math.random): Particle[] {
  const safe = safeDistractors(target);
  const confused = Object.entries(progress?.confusions ?? {})
    .sort((a, b) => b[1] - a[1])
    .map(([p]) => p as Particle)
    .filter((p) => safe.includes(p));
  const rest = safe.filter((p) => !confused.includes(p)).sort(() => rng() - 0.5);
  const wrong = [...confused.slice(0, 1), ...rest].slice(0, 3);
  return [target, ...wrong].sort(() => rng() - 0.5);
}
