import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { wordsConflict, wordSimilarity } from '../data/wordMeaning';
import type { Progress, Word } from '../types';
import { pickDistractors } from './distractors';
import { createLearningPicker } from './learning';
import { applyAnswer } from './progress';

const NOW = new Date(2026, 5, 1, 12).getTime();
const items = Array.from({ length: 50 }, (_, i) => ({ id: `w${i}` }));

describe('learning picker', () => {
  it('introduces at most maxLearning new items while nothing is learned', () => {
    const progress = new Map<string, Progress>();
    const pick = createLearningPicker(items, progress, { maxLearning: 5, now: () => NOW });
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const it = pick.next();
      seen.add(it.id);
      // answer wrong every time → nothing ever reaches "gelernt"
      const p = applyAnswer(progress.get(it.id), { itemId: it.id, type: 'word', correct: false, at: NOW });
      progress.set(it.id, p);
      pick.update(p);
    }
    expect(seen.size).toBe(5);
    expect(pick.learningCount()).toBe(5);
  });

  it('lets new items in once old ones are learned', () => {
    const progress = new Map<string, Progress>();
    const pick = createLearningPicker(items, progress, { maxLearning: 5, now: () => NOW });
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const it = pick.next();
      seen.add(it.id);
      const p = applyAnswer(progress.get(it.id), { itemId: it.id, type: 'word', correct: true, at: NOW });
      progress.set(it.id, p);
      pick.update(p);
    }
    expect(seen.size).toBeGreaterThan(20);
  });
});

describe('distractors', () => {
  const words: Word[] = JSON.parse(readFileSync('public/data/words-n5.json', 'utf8')).words;
  const get = (k: string) => words.find((w) => w.kanji === k || w.kana === k)!;
  const opts = { conflicts: wordsConflict, similarity: wordSimilarity };

  it('never offers a second correct answer', () => {
    const ao = get('青');
    for (let i = 0; i < 50; i++) {
      const d = pickDistractors(ao, words, new Map(), 3, opts);
      expect(d).toHaveLength(3);
      expect(d.some((w) => w.kanji === '青い')).toBe(false); // also "blue"
    }
  });

  it('prefers real confusions and same word class', () => {
    const taberu = get('食べる');
    const nomu = get('飲む');
    const progress = new Map<string, Progress>([[taberu.id, { ...applyAnswer(undefined, { itemId: taberu.id, type: 'word', correct: false, at: NOW }), confusions: { [nomu.id]: 2 } }]]);
    const d = pickDistractors(taberu, words, progress, 3, opts);
    expect(d[0].id).toBe(nomu.id);
    expect(d.filter((w) => w.pos.some((p) => p.startsWith('v'))).length).toBeGreaterThanOrEqual(2);
  });
});
