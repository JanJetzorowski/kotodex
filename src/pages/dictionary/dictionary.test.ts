import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Word } from '../../types';
import { alignFurigana } from './furigana';
import { buildIndex, looseRomaji, search, splitGlosses } from './search';

describe('furigana alignment', () => {
  const show = (s: string, r: string) => alignFurigana(s, r).map((x) => (x.rt ? `${x.text}(${x.rt})` : x.text)).join('');
  it('splits off okurigana and kana prefixes', () => {
    expect(show('会う', 'あう')).toBe('会(あ)う');
    expect(show('食べ物', 'たべもの')).toBe('食(た)べ物(もの)');
    expect(show('お酒', 'おさけ')).toBe('お酒(さけ)');
    expect(show('青い', 'あおい')).toBe('青(あお)い');
  });
  it('keeps compound readings on the whole block', () => {
    expect(show('大人', 'おとな')).toBe('大人(おとな)');
    expect(show('一人', 'ひとり')).toBe('一人(ひとり)');
  });
  it('no kanji → no ruby; mismatch → whole word', () => {
    expect(show('テレビ', 'テレビ')).toBe('テレビ');
    expect(show('会う', 'xyz')).toBe('会う(xyz)');
  });
});

describe('search', () => {
  const words: Word[] = JSON.parse(readFileSync('public/data/words-n5.json', 'utf8')).words;
  const index = buildIndex(words);
  const top = (q: string) => search(index, q)[0];

  it('romaji, also without long vowels', () => {
    expect(top('taberu')?.kanji).toBe('食べる');
    expect(looseRomaji('toukyou')).toBe('tokyo');
    expect(top('kohi')?.kana).toBe('コーヒー');
  });
  it('kana (hiragana and katakana) and kanji', () => {
    expect(top('たべる')?.kanji).toBe('食べる');
    expect(top('てれび')?.kana).toBe('テレビ');
    expect(top('食べる')?.kana).toBe('たべる');
  });
  it('German and English meanings', () => {
    expect(search(index, 'essen').slice(0, 3).map((w) => w.kanji)).toContain('食べる');
    expect(search(index, 'eat').slice(0, 3).map((w) => w.kanji)).toContain('食べる');
    expect(search(index, 'Teich').map((w) => w.kanji)).toContain('池');
  });
  it('splits glosses only at top-level semicolons', () => {
    expect(splitGlosses('a; b (x; y); c').map((s) => s.trim())).toEqual(['a', 'b (x; y)', 'c']);
  });
  it('nothing for garbage, nothing for empty', () => {
    expect(search(index, 'qqqqzz')).toHaveLength(0);
    expect(search(index, '   ')).toHaveLength(0);
  });
});
