import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Word } from '../types';
import { findImageWord, imageIndex, type ImagesFile } from './images';

const words: Word[] = [5, 4, 3, 2, 1].flatMap((l) => JSON.parse(readFileSync(`public/data/words-n${l}.json`, 'utf8')).words);
const file: ImagesFile = JSON.parse(readFileSync('public/data/images.json', 'utf8'));

describe('images.json', () => {
  it('every reference names exactly one word', () => {
    const missing = Object.keys(file.images).filter((ref) => !findImageWord(ref, words));
    expect(missing).toEqual([]);
    expect(imageIndex(file, words).size).toBe(Object.keys(file.images).length);
  });
  it('every picture is used once', () => {
    const all = Object.values(file.images);
    expect(all.filter((img, i) => all.indexOf(img) !== i)).toEqual([]);
  });
  it('plain kana prefers the kana word over a rare kanji spelling of another level', () => {
    expect(findImageWord('おいしい', words)).toMatchObject({ jlpt: 5 });
    expect(findImageWord('おいしい', words)?.kanji).toBeUndefined();
  });
  it('enough pictures per level for 4 answers', () => {
    const index = imageIndex(file, words);
    for (const level of [5, 4, 3]) expect(words.filter((w) => w.jlpt === level && index.has(w.id)).length).toBeGreaterThan(20);
  });
});
