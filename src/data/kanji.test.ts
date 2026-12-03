import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pickDistractors } from '../services/distractors';
import type { Kanji, Word } from '../types';
import { formatKun, readingsText } from './kanji';
import { kanjiConflict, kanjiGerman, kanjiSimilarity } from './kanjiMeaning';

const kanji: Kanji[] = [5, 4, 3, 2, 1].flatMap((l) => JSON.parse(readFileSync(`public/data/kanji-n${l}.json`, 'utf8')).kanji);
const words: Word[] = [5, 4, 3, 2, 1].flatMap((l) => JSON.parse(readFileSync(`public/data/words-n${l}.json`, 'utf8')).words);
const get = (c: string) => kanji.find((k) => k.char === c)!;

describe('kanji data', () => {
  it('levels from the JLPT lists, readings and parts present', () => {
    expect(kanji.filter((k) => k.jlpt === 5)).toHaveLength(79);
    expect(get('日').on).toContain('ニチ');
    expect(get('語').parts).toEqual(expect.arrayContaining(['言', '口', '五']));
    expect(new Set(kanji.map((k) => k.id)).size).toBe(kanji.length);
  });
  it('formats kun readings', () => {
    expect(formatKun('み.る')).toBe('み(る)');
    expect(formatKun('-び')).toBe('～び');
    expect(formatKun('みず-')).toBe('みず～');
    expect(readingsText(get('水'))).toBe('スイ / みず・みず～');
  });
  it('German meaning via the word that is just this kanji', () => {
    const byId = new Map(words.map((w) => [w.id, w]));
    expect(kanjiGerman(get('水'), byId)?.de).toMatch(/Wasser/);
    expect(kanjiGerman(get('見'), byId)).toBeNull();
  });
});

describe('kanji distractors', () => {
  it('look-alikes share parts', () => {
    const target = get('晴');
    const pool = kanji.filter((k) => k.jlpt === target.jlpt);
    const d = pickDistractors(target, pool, new Map(), 3, { conflicts: kanjiConflict, similarity: kanjiSimilarity });
    expect(d).toHaveLength(3);
    expect(d.every((k) => kanjiSimilarity(target, k) >= 2)).toBe(true);
  });
  it('never two kanji with the same first meaning', () => {
    for (const c of ['日', '人', '大', '見']) {
      const target = get(c);
      const d = pickDistractors(target, kanji.filter((k) => k.jlpt === 5), new Map(), 3, { conflicts: kanjiConflict });
      expect(d.some((k) => kanjiConflict(target, k))).toBe(false);
    }
  });
});
