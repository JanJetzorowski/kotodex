import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../lib/date';
import { emptyProgress } from '../../services/progress';
import type { ItemType, Progress } from '../../types';
import { areaOf, grammarName, hardest, overview, recordLabel, topConfusions } from './stats';

const NOW = new Date(2026, 11, 5, 12).getTime();
const row = (itemId: string, type: ItemType, o: Partial<Progress> = {}): Progress =>
  ({ ...emptyProgress(itemId, type), seen: 5, correct: 5, stage: 2, lastSeen: NOW, lastCorrect: NOW, ...o });

describe('overview', () => {
  const rows = [
    row('h-a', 'kana'),
    row('h-i', 'kana', { stage: 4, streak: 25, correct: 30, seen: 30 }),
    row('kanji-休', 'kanji'),
    row('kanji-休:r', 'kanji', { stage: 1, seen: 2, correct: 1, wrong: 1 }),
    row('jm-1', 'word', { stage: 3, lastSeen: NOW - 20 * DAY_MS, lastCorrect: NOW - 20 * DAY_MS }), // faded 3 → 2
    row('conj:te:v5k', 'grammar'),
    row('jm-2', 'word', { seen: 0, correct: 0, stage: 0 }),
  ];
  const o = overview(rows, NOW);
  const area = (id: string) => o.areas.find((a) => a.id === id)!;
  it('splits areas by type and skill', () => {
    expect(areaOf(rows[3])).toBe('kanji-r');
    expect(area('kanji-m').seen).toBe(1);
    expect(area('kanji-r')).toMatchObject({ seen: 1, learned: 0, answers: 2, correct: 1 });
    expect(area('kana')).toMatchObject({ seen: 2, learned: 2, golden: 1 });
    expect(area('word-m')).toMatchObject({ seen: 1, faded: 1, stages: { 1: 0, 2: 1, 3: 0, 4: 0 } });
    expect(area('grammar').seen).toBe(1);
  });
  it('totals and recent activity (distinct items, no streaks)', () => {
    expect(o.answers).toBe(5 + 30 + 5 + 2 + 5 + 5);
    expect(o.today).toBe(5);
    expect(o.week).toBe(5);
  });
});

describe('lists', () => {
  it('hardest: highest error rate with enough answers, no sentences', () => {
    const rows = [
      row('a', 'kana', { seen: 10, wrong: 6, correct: 4 }),
      row('b', 'kana', { seen: 10, wrong: 2, correct: 8 }),
      row('c', 'kana', { seen: 2, wrong: 2, correct: 0 }),
      row('sent:5', 'grammar', { seen: 10, wrong: 9, correct: 1 }),
    ];
    expect(hardest(rows, 5).map((p) => p.itemId)).toEqual(['a', 'b']);
  });
  it('confusions per area, reading rows keyed by item', () => {
    const rows = [
      row('h-tsu', 'kana', { confusions: { 'h-shi': 3 } }),
      row('h-shi', 'kana', { confusions: { 'h-tsu': 1 } }),
      row('jm-1:r', 'word', { confusions: { 'jm-2': 2 } }),
    ];
    const pairs = topConfusions(rows, 5);
    expect(pairs[0]).toMatchObject({ area: 'kana', count: 4 });
    expect(pairs[1]).toMatchObject({ area: 'word-r', a: 'jm-1', b: 'jm-2', count: 2 });
  });
  it('names grammar items', () => {
    expect(grammarName('conj:te:v5-nu')).toBe('て-Form · う-Verben auf む/ぶ/ぬ');
    expect(grammarName('prt:を')).toBe('Partikel を');
    expect(grammarName('hear:tsu')).toBe('Hören: kleines っ');
    expect(grammarName('num:time')).toBe('Zahlen: Uhrzeit');
  });
  it('names records', () => {
    expect(recordLabel('kana-speed:hira:dy:60:retype')).toBe('Kana-Speed · Hiragana · Dakuten · Yōon · 60 s · Nachtippen');
    expect(recordLabel('kana-speed:kata:--:30')).toBe('Kana-Speed · Katakana · 30 s');
    expect(recordLabel('speed-quiz:kanji:n5:60')).toBe('Kanji-Speed · N5 · 60 s');
  });
});
