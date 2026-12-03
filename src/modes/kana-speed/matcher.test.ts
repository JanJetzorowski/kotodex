import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Kana } from '../../types';
import { buildPool, configKey, DEFAULT_CONFIG, multiplier } from './config';
import { createMatcher } from './matcher';

const all: Kana[] = JSON.parse(readFileSync('public/data/kana.json', 'utf8')).kana;
const get = (char: string) => all.find((k) => k.char === char)!;
const { evaluate } = createMatcher(all);

describe('matcher', () => {
  it('accepts canonical and variant spellings', () => {
    expect(evaluate(get('し'), 'shi').status).toBe('correct');
    expect(evaluate(get('し'), 'si').status).toBe('correct');
    expect(evaluate(get('つ'), 'tu').status).toBe('correct');
    expect(evaluate(get('じゃ'), 'zya').status).toBe('correct');
    expect(evaluate(get('を'), 'o').status).toBe('correct');
    expect(evaluate(get('ぢ'), 'di').status).toBe('correct');
  });

  it('is case-insensitive', () => {
    expect(evaluate(get('か'), 'KA').status).toBe('correct');
  });

  it('accepts a single n for ん immediately', () => {
    expect(evaluate(get('ん'), 'n').status).toBe('correct');
    expect(evaluate(get('ン'), 'n').status).toBe('correct');
  });

  it('waits while input is on the way', () => {
    expect(evaluate(get('し'), 's').status).toBe('pending');
    expect(evaluate(get('し'), 'sh').status).toBe('pending');
    expect(evaluate(get('な'), 'n').status).toBe('pending');
    expect(evaluate(get('か'), 's').status).toBe('pending'); // might become さ → record confusion
  });

  it('reports the confused kana in the target script', () => {
    const r = evaluate(get('ツ'), 'shi');
    expect(r).toEqual({ status: 'wrong', given: get('シ') });
    const r2 = evaluate(get('あ'), 'o');
    expect(r2.status === 'wrong' && r2.given?.char).toBe('お');
  });

  it('flags impossible input right away', () => {
    expect(evaluate(get('か'), 'kq')).toEqual({ status: 'wrong', given: null });
  });

  it('handles direct kana input', () => {
    expect(evaluate(get('か'), 'か').status).toBe('correct');
    expect(evaluate(get('きゃ'), 'き').status).toBe('pending');
    expect(evaluate(get('か'), 'さ')).toEqual({ status: 'wrong', given: get('さ') });
  });
});

describe('pool', () => {
  it('basic hiragana = 46', () => {
    expect(buildPool(all, DEFAULT_CONFIG)).toHaveLength(46);
  });
  it('yoon without dakuten excludes voiced yoon', () => {
    const pool = buildPool(all, { ...DEFAULT_CONFIG, yoon: true });
    expect(pool).toHaveLength(46 + 21);
    expect(pool.some((k) => k.char === 'ぎゃ')).toBe(false);
  });
  it('mixed, all extras = 208', () => {
    expect(buildPool(all, { script: 'mixed', dakuten: true, yoon: true, duration: 60, retype: true })).toHaveLength(208);
  });
});

describe('config key', () => {
  it('keeps the old key for direct mode and separates retype records', () => {
    const c = { script: 'hira', dakuten: true, yoon: false, duration: 60 } as const;
    expect(configKey({ ...c, retype: false })).toBe('kana-speed:hira:d-:60');
    expect(configKey({ ...c, retype: true })).toBe('kana-speed:hira:d-:60:retype');
  });
});

describe('scoring', () => {
  it('multiplier steps every 10, capped at 5', () => {
    expect([0, 9, 10, 25, 40, 99].map(multiplier)).toEqual([1, 1, 2, 3, 5, 5]);
  });
});
