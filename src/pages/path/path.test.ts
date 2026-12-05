import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Part } from '../../data/parts';
import type { Kanji, Word } from '../../types';
import { buildPath, pathOrder } from './path';

const kanji: Kanji[] = [5, 4, 3, 2, 1].flatMap((l) => JSON.parse(readFileSync(`public/data/kanji-n${l}.json`, 'utf8')).kanji);
const words: Word[] = [5, 4, 3, 2, 1].flatMap((l) => JSON.parse(readFileSync(`public/data/words-n${l}.json`, 'utf8')).words);
const parts: Part[] = JSON.parse(readFileSync('public/data/parts.json', 'utf8')).parts;
const KANJI = /[一-鿿々]/;

describe('pathOrder', () => {
  for (const upTo of [5, 4, 1]) {
    it(`N5–N${upTo}: every kanji comes after the kanji it is built from`, () => {
      const scope = kanji.filter((k) => k.jlpt! >= upTo);
      const inScope = new Set(scope.map((k) => k.char));
      const { order } = pathOrder(scope);
      expect(order.length).toBe(scope.length);
      const pos = new Map(order.map((k, i) => [k.char, i]));
      const late = order.filter((k) => (k.parts ?? []).some((p) => p !== k.char && inScope.has(p) && pos.get(p)! > pos.get(k.char)!));
      expect(late.map((k) => k.char)).toEqual([]);
    });
  }
  it('easier levels first; a part needed by an easier kanji is pulled forward', () => {
    const scope = kanji.filter((k) => k.jlpt! >= 4);
    const { order, pulled } = pathOrder(scope);
    const idx = (c: string) => order.findIndex((k) => k.char === c);
    expect(idx('木')).toBeLessThan(idx('休'));
    const lastN5 = Math.max(...order.map((k, i) => (k.jlpt === 5 ? i : -1)));
    const n4BeforeEnd = order.slice(0, lastN5).filter((k) => k.jlpt === 4);
    expect(n4BeforeEnd.every((k) => pulled.has(k.char))).toBe(true);
  });
});

describe('buildPath', () => {
  const path = buildPath(kanji, 5, parts, words);
  it('stages of 10 kanji', () => {
    expect(path.length).toBe(Math.ceil(kanji.filter((k) => k.jlpt === 5).length / 10));
    expect(path[0].kanji).toHaveLength(10);
  });
  it('words only from kanji known by then, each word once', () => {
    const known = new Set<string>();
    const seen = new Set<string>();
    for (const e of path) {
      e.kanji.forEach((x) => known.add(x.k.char));
      for (const w of e.words) {
        expect([...w.kanji!].filter((ch) => KANJI.test(ch)).every((ch) => known.has(ch)), w.kanji).toBe(true);
        expect(seen.has(w.id)).toBe(false);
        seen.add(w.id);
      }
    }
    expect(seen.size).toBeGreaterThan(40);
  });
  it('Bausteine: each once, no single strokes, kanji outside the path count as Bausteine', () => {
    const all = path.flatMap((e) => e.newParts.map((p) => p.g));
    expect(new Set(all).size).toBe(all.length);
    expect(all).not.toContain('ノ');
    expect(all).toContain('亻');
    const kyuu = path.flatMap((e) => e.kanji).find((x) => x.k.char === '休')!;
    expect(kyuu.parts).toEqual(['亻', '木']);
  });
});
