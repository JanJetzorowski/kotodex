import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Word } from '../types';
import { sharedKanjiSimilarity, wordsConflict } from './wordMeaning';
import { pickDistractors } from '../services/distractors';
import { riddlePool, writtenWithKanji } from '../modes/words-quiz/config';

const W = (kanji: string, kana: string): Word => ({ id: kanji, kanji, kana, meaningsDe: [kanji], meaningsEn: [kanji], jlpt: 5, pos: ['n'] });

describe('Hör-Rätsel distractors', () => {
  it('words sharing a kanji rank first', () => {
    const t = W('学校', 'がっこう');
    expect(sharedKanjiSimilarity(t, W('高校', 'こうこう'))).toBeGreaterThan(sharedKanjiSimilarity(t, W('電車', 'でんしゃ')));
  });
  it('homophones are never offered together (they cannot be told apart by ear)', () => {
    expect(wordsConflict(W('橋', 'はし'), W('箸', 'はし'))).toBe(true);
  });
  it('real N5 data: most targets get at least one trap with a shared kanji', () => {
    const all: Word[] = [5, 4, 3, 2, 1].flatMap((l) => JSON.parse(readFileSync(`public/data/words-n${l}.json`, 'utf8')).words).filter(writtenWithKanji);
    const words = all.filter((w) => w.jlpt === 5);
    let withTrap = 0;
    const sample = words.filter((w) => w.kanji!.length >= 2).slice(0, 80);
    for (const t of sample) {
      const opts = pickDistractors(t, riddlePool(t, words, all), new Map(), 3, { conflicts: wordsConflict, similarity: sharedKanjiSimilarity });
      expect(opts).toHaveLength(3);
      expect(opts.every((o) => o.kana !== t.kana)).toBe(true);
      if (opts.some((o) => [...t.kanji!].some((ch) => /[一-鿿]/.test(ch) && o.kanji!.includes(ch)))) withTrap++;
    }
    expect(withTrap / sample.length).toBeGreaterThan(0.6);
  });
});
