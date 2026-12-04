import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../lib/date';
import { emptyProgress } from '../../services/progress';
import type { Progress } from '../../types';
import { defaultConfig, type CardsConfig } from './config';
import { chapterIndex, normalizeConfig, orderCards, ReviewQueue, reviewDeck, selectCards, type CardItem } from './deck';

// 45 "kanji": N5 k0–k24 (2 chapters of 20 + 5), N4 k25–k44. freq is a rank (1 = most frequent):
// N5 and N4 interleave (k0=1, k25=2, k1=3, …); every 10th kanji has none.
const items: (CardItem & { id: string })[] = Array.from({ length: 45 }, (_, i) => ({
  id: `k${i}`,
  jlpt: i < 25 ? 5 : 4,
  freq: i % 10 === 9 ? undefined : i < 25 ? i * 2 + 1 : (i - 25) * 2 + 2,
  grade: i % 3 === 0 ? 9 : 2,
}));
const levels = [5, 4];
const cfg = (patch: Partial<CardsConfig>): CardsConfig => ({ ...defaultConfig('kanji'), ...patch });
const ids = (list: { id: string }[]) => list.map((x) => x.id);
const NOW = new Date(2026, 11, 4, 12).getTime();

describe('selectCards', () => {
  it('chapter: kanji chapters of 20 in file order', () => {
    expect(ids(selectCards(items, cfg({ source: 'chapter', scope: { level: 5, chapter: 2 } }), 'kanji'))).toEqual(
      Array.from({ length: 5 }, (_, i) => `k${20 + i}`),
    );
    expect(selectCards(items, cfg({ source: 'chapter', scope: { level: 4, chapter: 'all' } }), 'kanji')).toHaveLength(20);
  });

  it('levels: several JLPT levels at once', () => {
    expect(selectCards(items, cfg({ source: 'levels', levels: [5, 4] }), 'kanji')).toHaveLength(45);
    expect(selectCards(items, cfg({ source: 'levels', levels: [4] }), 'kanji')).toHaveLength(20);
  });

  it('all: every item, or one frequency block of 20', () => {
    expect(selectCards(items, cfg({ source: 'all', block: 'all' }), 'kanji')).toHaveLength(45);
    const b1 = selectCards(items, cfg({ source: 'all', block: 1 }), 'kanji');
    expect(b1).toHaveLength(20);
    expect(ids(b1.slice(0, 4))).toEqual(['k0', 'k25', 'k1', 'k26']); // N5 and N4 mixed by frequency
    const b3 = selectCards(items, cfg({ source: 'all', block: 3 }), 'kanji');
    expect(new Set(ids(b3).slice(-4))).toEqual(new Set(['k9', 'k19', 'k29', 'k39'])); // without frequency rank: last
  });

  it('custom: the ids from the overview, in their order', () => {
    const c = cfg({ source: 'custom', custom: { label: 'N5 · 3 Striche', ids: ['k7', 'k2', 'gone', 'k30'] } });
    expect(ids(selectCards(items, c, 'kanji'))).toEqual(['k7', 'k2', 'k30']);
  });

  it('joyo: grade 1–8 only', () => {
    const joyo = selectCards(items, cfg({ source: 'joyo', block: 'all' }), 'kanji');
    expect(joyo).toHaveLength(30);
    expect(joyo.every((k) => k.grade === 2)).toBe(true);
  });
});

describe('orderCards', () => {
  const index = chapterIndex(items, levels, 'kanji');

  it('chapter index: N5 first, chapters numbered per level', () => {
    expect(index.get('k0')).toEqual({ level: 5, chapter: 1, rank: 0 });
    expect(index.get('k24')).toEqual({ level: 5, chapter: 2, rank: 24 });
    expect(index.get('k25')).toEqual({ level: 4, chapter: 1, rank: 25 });
  });

  it('chapter: level and chapter order, whatever the input order', () => {
    const mixed = items.slice().reverse();
    expect(ids(orderCards(mixed, 'chapter', index))).toEqual(ids(items));
  });

  it('freq: most frequent first, kanji without frequency at the end (in chapter order)', () => {
    const sorted = orderCards(items, 'freq', index);
    expect(ids(sorted.slice(0, 4))).toEqual(['k0', 'k25', 'k1', 'k26']);
    expect(ids(sorted.slice(-4))).toEqual(['k9', 'k19', 'k29', 'k39']);
    expect(sorted.filter((k) => k.freq !== undefined).every((k, i, a) => i === 0 || a[i - 1].freq! < k.freq!)).toBe(true);
  });

  it('strokes: fewest strokes first, ties by frequency', () => {
    const withStrokes = items.map((k, i) => ({ ...k, strokes: (i % 3) + 1 }));
    const sorted = orderCards(withStrokes, 'strokes', index);
    expect(sorted.map((k) => k.strokes)).toEqual([...sorted.map((k) => k.strokes)].sort((a, b) => a - b));
    expect(ids(sorted.slice(0, 3))).toEqual(['k0', 'k27', 'k3']); // 1 stroke: k0 (freq 1), k27 (freq 6), k3 (freq 7)
  });

  it('shuffle: same cards, other order', () => {
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const s = orderCards(items, 'shuffle', index, rng);
    expect(s).toHaveLength(items.length);
    expect(new Set(ids(s))).toEqual(new Set(ids(items)));
    expect(ids(s)).not.toEqual(ids(items));
  });
});

describe('reviewDeck', () => {
  const index = chapterIndex(items, levels, 'kanji');
  const prog = (id: string, patch: Partial<Progress>): [string, Progress] => [id, { ...emptyProgress(id, 'kanji'), ...patch }];

  it('most urgent first, new cards in chapter order, limited to the round size', () => {
    const progress = new Map([
      prog('k3', { seen: 3, correct: 1, wrong: 2, stage: 1, lastSeen: NOW - DAY_MS, lastCorrect: NOW - 2 * DAY_MS }),
      prog('k1', { seen: 12, correct: 12, streak: 12, stage: 4, streakDays: 4, lastSeen: NOW - DAY_MS, lastCorrect: NOW - DAY_MS }),
    ]);
    const deck = reviewDeck(items.slice(0, 20), index, progress, 10, NOW);
    expect(deck).toHaveLength(10);
    expect(deck[0].id).toBe('k3'); // mistakes → first
    expect(ids(deck.slice(1, 4))).toEqual(['k0', 'k2', 'k4']); // new ones in chapter order
    expect(ids(deck)).not.toContain('k1'); // mastered → not in this round
    expect(reviewDeck(items.slice(0, 20), index, progress, 0, NOW)).toHaveLength(20);
  });
});

describe('normalizeConfig', () => {
  it('drops kanji-only options for words and unknown levels', () => {
    const c = normalizeConfig({ source: 'joyo', order: 'strokes', levels: [3], roundSize: 7 as never }, items, levels, 'word');
    expect(c.source).toBe('chapter');
    expect(c.order).toBe('chapter');
    expect(c.levels).toEqual([5]);
    expect(c.roundSize).toBe(20);
  });

  it('frequency block within range, custom only with ids', () => {
    expect(normalizeConfig({ source: 'all', block: 3 }, items, levels, 'kanji').block).toBe(3);
    expect(normalizeConfig({ source: 'all', block: 4 }, items, levels, 'kanji').block).toBe(1); // 45 → 3 blocks
    expect(normalizeConfig({ source: 'joyo', block: 'all' }, items, levels, 'kanji').block).toBe('all');
    expect(normalizeConfig({ source: 'custom' }, items, levels, 'kanji').source).toBe('chapter');
    expect(normalizeConfig({ source: 'custom', custom: { label: 'x', ids: ['k1'] } }, items, levels, 'kanji').source).toBe('custom');
  });

  it('keeps valid choices and fixes chapters that no longer exist', () => {
    const c = normalizeConfig({ mode: 'review', source: 'joyo', levels: [4, 5], scope: { level: 5, chapter: 9 } }, items, levels, 'kanji');
    expect(c).toMatchObject({ mode: 'review', source: 'joyo', levels: [4, 5], scope: { level: 5, chapter: 'all' } });
  });
});

describe('ReviewQueue', () => {
  const deck = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id }));

  it('"Gewusst" removes the card, "Nochmal" brings it back 4 cards later', () => {
    const q = new ReviewQueue(deck);
    expect(q.answer(false)?.id).toBe('a');
    expect(q.remaining).toBe(6);
    const order: string[] = [];
    while (q.current) { order.push(q.current.id); q.answer(true); }
    expect(order).toEqual(['b', 'c', 'd', 'e', 'a', 'f']);
    expect(q).toMatchObject({ total: 6, known: 6, again: 1 });
    expect([...q.missed.keys()]).toEqual(['a']);
  });

  it('a short stack puts the card at the end', () => {
    const q = new ReviewQueue(deck.slice(0, 2));
    q.answer(false);
    expect(ids([q.current!])).toEqual(['b']);
    q.answer(true);
    expect(q.current?.id).toBe('a');
    q.answer(false); // last card: comes right back
    expect(q.current?.id).toBe('a');
    expect(q.missed.size).toBe(1);
  });
});
