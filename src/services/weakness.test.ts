import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../lib/date';
import type { Progress } from '../types';
import { confusionPairs, confusionPartners, weakestItems, weakness } from './weakness';

const NOW = new Date(2026, 5, 1, 12).getTime();
const P = (itemId: string, o: Partial<Progress> = {}): Progress => ({
  itemId, type: 'kana', seen: 10, correct: 10, wrong: 0, streak: 0, bestStreak: 0,
  lastSeen: NOW, lastCorrect: NOW, stage: 2, confusions: {}, ...o,
});

describe('weakness', () => {
  it('never-seen and flawless items are not weak', () => {
    expect(weakness(undefined, NOW)).toBe(0);
    expect(weakness(P('a'), NOW)).toBe(0);
  });
  it('more mistakes → weaker; a fresh streak cools down', () => {
    const bad = P('a', { seen: 10, correct: 5, wrong: 5 });
    const meh = P('b', { seen: 10, correct: 9, wrong: 1 });
    expect(weakness(bad, NOW)).toBeGreaterThan(weakness(meh, NOW));
    expect(weakness({ ...bad, streak: 3 }, NOW)).toBeLessThan(weakness(bad, NOW));
  });
  it('faded items count as weak even without mistakes', () => {
    const faded = P('a', { stage: 3, lastCorrect: NOW - 40 * DAY_MS, lastSeen: NOW - 40 * DAY_MS });
    expect(weakness(faded, NOW)).toBeGreaterThan(0);
  });
  it('weakestItems ranks and limits', () => {
    const items = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
    const map = new Map([
      ['a', P('a', { wrong: 1, correct: 9 })],
      ['b', P('b', { wrong: 6, correct: 4 })],
      ['c', P('c')],
    ]);
    expect(weakestItems(items, map, 5, NOW).map((x) => x.id)).toEqual(['b', 'a']);
    expect(weakestItems(items, map, 1, NOW).map((x) => x.id)).toEqual(['b']);
  });
});

describe('confusion pairs', () => {
  const map = new Map([
    ['k-tsu', P('k-tsu', { confusions: { 'k-shi': 3, 'k-so': 1 } })],
    ['k-shi', P('k-shi', { confusions: { 'k-tsu': 2 } })],
  ]);
  it('merges both directions and sorts by count', () => {
    expect(confusionPairs(map)).toEqual([
      { a: 'k-shi', b: 'k-tsu', count: 5 },
      { a: 'k-so', b: 'k-tsu', count: 1 },
    ]);
  });
  it('partners in either direction', () => {
    expect(confusionPartners('k-tsu', map).sort()).toEqual(['k-shi', 'k-so']);
    expect(confusionPartners('k-shi', map)).toEqual(['k-tsu']);
  });
  it('ignores ids outside the valid set', () => {
    expect(confusionPairs(map, new Set(['k-tsu', 'k-shi']))).toHaveLength(1);
  });
});
