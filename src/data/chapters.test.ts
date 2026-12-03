import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Word } from '../types';
import { CHAPTER_SIZE, chaptersFor, normalizeScope, wordsInScope } from './chapters';

const words: Word[] = [5, 4].flatMap((l) => JSON.parse(readFileSync(`public/data/words-n${l}.json`, 'utf8')).words);

describe('chapters', () => {
  it('splits a level into chunks of 30, every word exactly once', () => {
    const ch = chaptersFor(words, 5);
    const n5 = words.filter((w) => w.jlpt === 5);
    expect(ch).toHaveLength(Math.ceil(n5.length / CHAPTER_SIZE));
    expect(ch.slice(0, -1).every((c) => c.words.length === CHAPTER_SIZE)).toBe(true);
    expect(new Set(ch.flatMap((c) => c.words.map((w) => w.id))).size).toBe(n5.length);
  });
  it('is stable and does not depend on the other levels', () => {
    const onlyN5 = words.filter((w) => w.jlpt === 5);
    expect(chaptersFor(onlyN5, 5)[0].words.map((w) => w.id)).toEqual(chaptersFor(words, 5)[0].words.map((w) => w.id));
  });
  it('mixes the reading order (not just あいうえお)', () => {
    const first = chaptersFor(words, 5)[0].words.map((w) => w.kana[0]);
    expect(new Set(first).size).toBeGreaterThan(10);
  });
  it('scope helpers', () => {
    expect(wordsInScope(words, { level: 5, chapter: 1 })).toHaveLength(CHAPTER_SIZE);
    expect(wordsInScope(words, { level: 4, chapter: 'all' })).toHaveLength(words.filter((w) => w.jlpt === 4).length);
    expect(normalizeScope({ level: 1, chapter: 99 }, words, [5, 4])).toEqual({ level: 5, chapter: 'all' });
  });
});
