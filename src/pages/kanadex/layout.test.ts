import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Kana } from '../../types';
import { buildSections, heatBucket } from './layout';

const all: Kana[] = JSON.parse(readFileSync('public/data/kana.json', 'utf8')).kana;
const chars = (row: (Kana | null)[]) => row.map((k) => k?.char ?? '·').join('');

describe('kana table layout', () => {
  const [basic, voiced, yoon] = buildSections(all, 'hira');

  it('basic table: 11 rows in gojuon shape', () => {
    expect(basic.rows).toHaveLength(11);
    expect(chars(basic.rows[0])).toBe('あいうえお');
    expect(chars(basic.rows[7])).toBe('や·ゆ·よ');
    expect(chars(basic.rows[9])).toBe('わ···を');
    expect(chars(basic.rows[10])).toBe('ん····');
  });

  it('voiced table keeps ぢ/づ in their columns', () => {
    expect(voiced.rows).toHaveLength(5);
    expect(chars(voiced.rows[2])).toBe('だぢづでど');
  });

  it('yoon table: 11 rows of ya/yu/yo', () => {
    expect(yoon.columns).toBe(3);
    expect(yoon.rows).toHaveLength(11);
    expect(chars(yoon.rows[0])).toBe('きゃきゅきょ');
  });

  it('every kana of a script appears exactly once', () => {
    for (const script of ['hira', 'kata'] as const) {
      const placed = buildSections(all, script).flatMap((s) => s.rows.flat()).filter(Boolean);
      expect(placed).toHaveLength(all.filter((k) => k.script === script).length);
    }
  });
});

describe('heat buckets', () => {
  it('maps error rates', () => {
    expect([[0, 0], [0, 5], [1, 10], [3, 10], [5, 10], [6, 10], [1, 1]].map(([w, s]) => heatBucket(w, s))).toEqual([0, 0, 1, 2, 3, 4, 4]);
  });
});
