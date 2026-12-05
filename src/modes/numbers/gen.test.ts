import { describe, expect, it } from 'vitest';
import { makeNumTask, parseValues, type NumKind } from './gen';

describe('makeNumTask', () => {
  it('every kind gives readings in hiragana and values', () => {
    for (const kind of ['small', 'medium', 'large', 'time', 'date'] as NumKind[]) {
      for (let i = 0; i < 300; i++) {
        const t = makeNumTask(kind);
        expect(t.readings.length).toBeGreaterThan(0);
        for (const r of t.readings) expect(r, t.shown).toMatch(/^[ぁ-ゖーゼロ]+$/);
        expect(t.values.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('parseValues', () => {
  it('accepts any separators', () => {
    expect(parseValues('1.000', 'medium')).toEqual([1000]);
    expect(parseValues('7:30', 'time')).toEqual([7, 30]);
    expect(parseValues('3/14', 'date')).toEqual([3, 14]);
    expect(parseValues('abc', 'small')).toEqual([]);
  });
});

import { readingMatches } from './NumbersPage';
describe('readingMatches', () => {
  it('romaji input, lenient about n / apostrophes', () => {
    expect(readingMatches('kyuujuuyon', ['きゅうじゅうよん'])).toBe(true);
    expect(readingMatches('senichi', ['せんいち'])).toBe(true);
    expect(readingMatches("sen'ichi", ['せんいち'])).toBe(true);
    expect(readingMatches('zero', ['ゼロ', 'れい'])).toBe(true);
    expect(readingMatches('sanhyaku', ['さんびゃく'])).toBe(false);
  });
});
