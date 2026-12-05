import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../lib/date';
import { applyAnswer, effectiveStage, progressId, skillMap, splitProgressId } from './progress';
import { createPicker } from './selection';
import type { Progress } from '../types';

const T0 = new Date(2026, 0, 10, 12).getTime();
const ans = (correct: boolean, at: number, given?: string) => ({ itemId: 'h-tsu', type: 'kana' as const, correct, at, given });

function run(seq: Array<[boolean, number]>): Progress | undefined {
  let p: Progress | undefined;
  for (const [c, at] of seq) p = applyAnswer(p, ans(c, at));
  return p;
}

describe('progress stages', () => {
  it('first answer → seen', () => {
    expect(run([[false, T0]])!.stage).toBe(1);
    expect(run([[true, T0]])!.stage).toBe(1);
  });

  it('3 in a row → learned, but solid needs a second day', () => {
    const sameDay = run(Array.from({ length: 8 }, (_, i) => [true, T0 + i * 1000] as [boolean, number]))!;
    expect(sameDay.stage).toBe(2);
    const twoDays = run([
      ...Array.from({ length: 5 }, (_, i) => [true, T0 + i] as [boolean, number]),
      [true, T0 + DAY_MS],
    ])!;
    expect(twoDays.stage).toBe(3);
  });

  it('mistake drops one stage and records confusion', () => {
    let p = run([...Array.from({ length: 5 }, (_, i) => [true, T0 + i] as [boolean, number]), [true, T0 + DAY_MS]])!;
    p = applyAnswer(p, ans(false, T0 + DAY_MS + 1, 'h-shi'));
    expect(p.stage).toBe(2);
    expect(p.streak).toBe(0);
    expect(p.confusions).toEqual({ 'h-shi': 1 });
  });

  it('fades after a long pause', () => {
    const p = run(Array.from({ length: 3 }, (_, i) => [true, T0 + i] as [boolean, number]))!;
    expect(effectiveStage(p, T0 + 3 * DAY_MS)).toBe(2);
    expect(effectiveStage(p, T0 + 8 * DAY_MS)).toBe(1);
  });
});

describe('picker', () => {
  const pool = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  it('never repeats within the recent window', () => {
    const pick = createPicker(pool, new Map(), { avoidRecent: 3 });
    const seq = Array.from({ length: 200 }, () => pick.next().id);
    for (let i = 1; i < seq.length; i++) expect(seq.slice(Math.max(0, i - 3), i)).not.toContain(seq[i]);
  });
  it('prefers items with many mistakes', () => {
    const bad = applyAnswer(applyAnswer(undefined, { itemId: 'a', type: 'kana', correct: false, at: T0 }), { itemId: 'a', type: 'kana', correct: false, at: T0 });
    let good: Progress | undefined;
    for (let i = 0; i < 10; i++) good = applyAnswer(good, { itemId: 'b', type: 'kana', correct: true, at: T0 + i * DAY_MS });
    const pick = createPicker(pool.slice(0, 2), new Map([['a', bad], ['b', good!]]), { avoidRecent: 0, now: () => T0 + 10 * DAY_MS });
    const counts = { a: 0, b: 0 } as Record<string, number>;
    for (let i = 0; i < 2000; i++) counts[pick.next().id]++;
    expect(counts.a).toBeGreaterThan(counts.b * 2);
  });
});

describe('skills', () => {
  it('meaning keeps the item ID, reading gets its own row', () => {
    expect(progressId('kanji-休')).toBe('kanji-休');
    expect(progressId('kanji-休', 'reading')).toBe('kanji-休:r');
    expect(splitProgressId('kanji-休:r')).toEqual({ itemId: 'kanji-休', skill: 'reading' });
    expect(splitProgressId('jm-1234')).toEqual({ itemId: 'jm-1234', skill: 'meaning' });
  });
  it('skillMap splits rows and keys both skills by item ID', () => {
    const m = applyAnswer(undefined, { itemId: 'kanji-休', type: 'kanji', correct: true, at: T0 });
    const r = applyAnswer(undefined, { itemId: 'kanji-休:r', type: 'kanji', correct: false, at: T0 });
    const meaning = skillMap([m, r], 'meaning');
    const reading = skillMap([m, r], 'reading');
    expect([...meaning.keys()]).toEqual(['kanji-休']);
    expect(meaning.get('kanji-休')!.correct).toBe(1);
    expect([...reading.keys()]).toEqual(['kanji-休']);
    expect(reading.get('kanji-休')).toMatchObject({ itemId: 'kanji-休', wrong: 1 });
  });
});
