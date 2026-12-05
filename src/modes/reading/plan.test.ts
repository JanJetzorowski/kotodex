import { describe, expect, it } from 'vitest';
import type { Sentence } from '../../data/sentences';
import { emptyProgress } from '../../services/progress';
import type { Progress } from '../../types';
import { needsFurigana, readable, unknownWords } from './plan';

const learned = (id: string, stage: 0 | 1 | 2 | 3 | 4, type: 'word' | 'kanji' = 'word'): Progress => {
  const p = emptyProgress(id, type);
  return { ...p, seen: 5, correct: 5, stage, lastSeen: Date.now(), lastCorrect: Date.now() };
};
const s: Sentence = { id: 1, jp: '私は本を読む。', f: [], c: [0], p: [], t: 'e', w: [[0, 1, 'w-watashi'], [2, 1, 'w-hon'], [4, 2, 'w-yomu']] };

describe('readable', () => {
  const words = new Map([['w-watashi', learned('w-watashi', 2)], ['w-hon', learned('w-hon', 3)]]);
  it('known / one new / all', () => {
    expect(unknownWords(s, words)).toEqual(['w-yomu']);
    expect(readable(s, 'known', words)).toBe(false);
    expect(readable(s, 'one-new', words)).toBe(true);
    words.set('w-yomu', learned('w-yomu', 2));
    expect(readable(s, 'known', words)).toBe(true);
  });
});

describe('needsFurigana', () => {
  const kanji = new Map([['kanji-大', learned('kanji-大', 3, 'kanji')], ['kanji-人', learned('kanji-人', 3, 'kanji')], ['kanji-読', learned('kanji-読', 1, 'kanji')]]);
  it('outside known words: only over kanji whose reading is not "sicher" yet', () => {
    expect(needsFurigana('大', 'unsure', { kanji })).toBe(false);
    expect(needsFurigana('読', 'unsure', { kanji })).toBe(true);
    expect(needsFurigana('大', 'always', { kanji })).toBe(true);
    expect(needsFurigana('読', 'never', { kanji })).toBe(false);
  });
  it('inside a word the reading of the word decides', () => {
    expect(needsFurigana('大人', 'unsure', { inWord: true, word: undefined, kanji })).toBe(true);
    expect(needsFurigana('大人', 'unsure', { inWord: true, word: learned('w-otona', 2), kanji })).toBe(true);
    expect(needsFurigana('読', 'unsure', { inWord: true, word: learned('w-yomu', 3), kanji })).toBe(false);
  });
});
