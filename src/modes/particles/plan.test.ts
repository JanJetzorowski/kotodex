import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Sentence } from '../../data/sentences';
import { emptyProgress } from '../../services/progress';
import { gapsOf, optionsFor, PARTICLES, safeDistractors } from './plan';

const S = (jp: string, p: [number, string, string][]): Sentence => ({ id: 1, jp, p, c: [0], t: 'e', f: [] });

describe('safe distractors', () => {
  it('never offers pairs that often both fit', () => {
    expect(safeDistractors('に')).toEqual(['を', 'で', 'が', 'の']);
    expect(safeDistractors('を')).not.toContain('が');
    expect(safeDistractors('まで')).not.toContain('に');
    for (const p of PARTICLES) expect(safeDistractors(p).length).toBeGreaterThanOrEqual(3);
  });
  it('options: target + 3 safe ones, a real confusion first', () => {
    const prog = emptyProgress('prt:に', 'grammar');
    prog.confusions = { で: 3, へ: 5 };
    const opts = optionsFor('に', prog);
    expect(opts).toHaveLength(4);
    expect(opts).toContain('に');
    expect(opts).toContain('で');
    expect(opts).not.toContain('へ');
  });
});

describe('gapsOf', () => {
  it('skips は/も, double particles, the subject の and sentence starts', () => {
    // 私は駅に行く。 / 部屋には誰もいない。
    expect(gapsOf(S('私は駅に行く。', [[1, 'は', '係助詞'], [3, 'に', '格助詞']]), [...PARTICLES]).map((g) => g.particle)).toEqual(['に']);
    expect(gapsOf(S('部屋には誰もいない。', [[2, 'に', '格助詞'], [3, 'は', '係助詞']]), [...PARTICLES])).toHaveLength(0);
    expect(gapsOf(S('私の書いた本', [[1, 'の', '格助詞']]), [...PARTICLES])).toHaveLength(0);
    expect(gapsOf(S('隣の部屋', [[1, 'の', '連体化']]), [...PARTICLES])).toHaveLength(1);
  });
  it('real N5 data has gaps for every particle', () => {
    const list: Sentence[] = JSON.parse(readFileSync('public/data/sentences-n5.json', 'utf8')).sentences;
    const gaps = list.flatMap((s) => gapsOf(s, [...PARTICLES]));
    const per = Object.fromEntries(PARTICLES.map((p) => [p, gaps.filter((g) => g.particle === p).length]));
    expect(gaps.length).toBeGreaterThan(200);
    for (const p of ['を', 'に', 'で', 'が', 'の'] as const) expect(per[p], p).toBeGreaterThan(10);
  });
});
