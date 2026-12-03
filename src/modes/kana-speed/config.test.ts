import { describe, expect, it } from 'vitest';
import { configKey, multiplier } from './config';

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
