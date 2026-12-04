import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { judgeOrder, kanaReading, rubyParts, tileTexts, type Sentence } from './sentences';

const S = (jp: string, c: number[], t: string, f: [number, number, string][] = []): Sentence => ({ id: 1, jp, c, t, f, p: [] });
// 私は | 今朝 | 7時に | 起きた。
const asa = S('私は今朝7時に起きた。', [0, 2, 4, 7], 'axae', [[0, 1, 'わたし'], [2, 2, 'けさ'], [5, 1, 'じ'], [7, 1, 'お']]);
// 私は | 新しい | 背広を | 買った。
const sebiro = S('私は新しい背広を買った。', [0, 2, 5, 8], 'amae');
// 私は | メガネが | なくては | 読めない。
const megane = S('私はメガネがなくては読めない。', [0, 2, 6, 10], 'aave');

describe('judgeOrder', () => {
  it('original order is exact', () => {
    expect(judgeOrder(asa, [0, 1, 2, 3])).toBe('exact');
  });
  it('parts with particles and time words may swap', () => {
    expect(judgeOrder(asa, [1, 0, 2, 3])).toBe('alt');
    expect(judgeOrder(asa, [2, 1, 0, 3])).toBe('alt');
  });
  it('the end stays the end', () => {
    expect(judgeOrder(asa, [3, 0, 1, 2])).toBe('wrong');
  });
  it('a modifier stays glued to its noun', () => {
    expect(judgeOrder(sebiro, [1, 2, 0, 3])).toBe('alt');
    expect(judgeOrder(sebiro, [1, 0, 2, 3])).toBe('wrong');
  });
  it('sentences with a clause only in the original order', () => {
    expect(judgeOrder(megane, [1, 0, 2, 3])).toBe('wrong');
    expect(judgeOrder(megane, [0, 1, 2, 3])).toBe('exact');
  });
  it('tiles with the same text are interchangeable', () => {
    const s = S('ねえねえ見て。', [0, 2, 4], 'xxe');
    expect(judgeOrder(s, [0, 1, 2])).toBe('exact');
    expect(judgeOrder(s, [1, 0, 2])).toBe('exact');
  });
});

describe('text helpers', () => {
  it('tiles, furigana parts and kana reading', () => {
    expect(tileTexts(asa)).toEqual(['私は', '今朝', '7時に', '起きた。']);
    expect(rubyParts(asa, 2, 4)).toEqual([{ text: '今朝', rt: 'けさ' }]);
    expect(kanaReading(asa)).toBe('わたしはけさ7じにおきた。');
  });
});

describe('generated data', () => {
  for (const level of [5, 4, 3, 2, 1]) {
    it(`N${level}: consistent tiles, types, furigana and particles`, () => {
      const list: Sentence[] = JSON.parse(readFileSync(`public/data/sentences-n${level}.json`, 'utf8')).sentences;
      expect(list.length).toBeGreaterThan(100);
      for (const s of list) {
        const len = [...s.jp].length;
        expect(s.c[0]).toBe(0);
        expect(s.t).toHaveLength(s.c.length);
        expect(s.t.endsWith('e')).toBe(true);
        expect(tileTexts(s).join('')).toBe(s.jp);
        expect(s.de ?? s.en).toBeTruthy();
        for (const [start, l] of s.f) expect(start + l).toBeLessThanOrEqual(len);
        for (const [off, prt] of s.p) expect([...s.jp].slice(off, off + [...prt].length).join('')).toBe(prt);
        expect(judgeOrder(s, s.c.map((_, i) => i))).toBe('exact');
      }
    });
  }
});
