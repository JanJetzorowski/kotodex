import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Word } from '../../types';
import { contrastPools, longMarks, morae, traps } from './plan';

describe('morae and long vowels', () => {
  it('splits into morae', () => {
    expect(morae('きょうしつ')).toEqual(['きょ', 'う', 'し', 'つ']);
    expect(morae('がっこう')).toEqual(['が', 'っ', 'こ', 'う']);
  });
  it('finds the lengthening mora', () => {
    expect(longMarks(morae('おばあさん'))).toEqual([2]);
    expect(longMarks(morae('せんせい'))).toEqual([3]);
    expect(longMarks(morae('とおい'))).toEqual([1]);
    expect(longMarks(morae('ビール'))).toEqual([1]);
    expect(longMarks(morae('おばさん'))).toEqual([]);
  });
});

describe('traps', () => {
  it('shorten / remove っ', () => {
    expect(traps('おばあさん', 'long')).toEqual(['おばさん']);
    expect(traps('きって', 'tsu')).toEqual(['きて']);
    expect(traps('ビール', 'long')).toEqual(['ビル']);
    expect(traps('がっこう', 'long')).toEqual(['がっこ']);
  });
  it('lengthen / add っ (only where nothing is long or doubled yet)', () => {
    expect(traps('おばさん', 'short')).toContain('おばあさん');
    expect(traps('きて', 'no-tsu')).toEqual(['きって']);
    expect(traps('ビル', 'short')).toEqual(['ビール']);
    expect(traps('おばあさん', 'short')).toEqual([]);
    expect(traps('がっこう', 'no-tsu')).toEqual([]);
  });
  it('real N5 words: every contrast has many words, traps differ from the word', () => {
    const words: Word[] = JSON.parse(readFileSync('public/data/words-n5.json', 'utf8')).words;
    const pools = contrastPools(words, ['vowels', 'tsu']);
    for (const [c, list] of pools) {
      expect(list.length, c).toBeGreaterThan(30);
      for (const w of list) for (const t of traps(w.kana, c)) expect(t).not.toBe(w.kana);
    }
  });
});
