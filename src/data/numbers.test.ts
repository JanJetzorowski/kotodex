import { describe, expect, it } from 'vitest';
import { dateReadings, dayReadings, minuteReadings, numberReadings, timeReadings } from './numbers';

describe('numberReadings', () => {
  it.each([
    [0, 'ゼロ'], [4, 'よん'], [7, 'なな'], [9, 'きゅう'], [10, 'じゅう'], [14, 'じゅうよん'], [40, 'よんじゅう'], [99, 'きゅうじゅうきゅう'],
    [100, 'ひゃく'], [300, 'さんびゃく'], [600, 'ろっぴゃく'], [800, 'はっぴゃく'], [1000, 'せん'], [3000, 'さんぜん'], [8000, 'はっせん'],
    [10000, 'いちまん'], [2026, 'にせんにじゅうろく'], [10_000_000, 'いっせんまん'], [123_456, 'じゅうにまんさんぜんよんひゃくごじゅうろく'],
  ])('%i → %s', (n, reading) => {
    expect(numberReadings(n)[0]).toBe(reading);
  });
  it('variants are accepted', () => {
    expect(numberReadings(4)).toEqual(['よん', 'し']);
    expect(numberReadings(17)).toContain('じゅうしち');
    expect(numberReadings(19)).toContain('じゅうく');
  });
});

describe('time and date', () => {
  it('minutes with ふん/ぷん', () => {
    expect(minuteReadings(1)).toEqual(['いっぷん']);
    expect(minuteReadings(10)).toEqual(['じゅっぷん', 'じっぷん']);
    expect(minuteReadings(15)).toEqual(['じゅうごふん']);
    expect(minuteReadings(46)).toEqual(['よんじゅうろっぷん']);
  });
  it('clock times', () => {
    expect(timeReadings(4, 0)).toEqual(['よじ']);
    expect(timeReadings(7, 30)[0]).toBe('しちじはん');
    expect(timeReadings(7, 30)).toContain('しちじさんじゅっぷん');
    expect(timeReadings(9, 5)).toEqual(['くじごふん']);
  });
  it('dates', () => {
    expect(dayReadings(1)).toEqual(['ついたち']);
    expect(dayReadings(20)).toEqual(['はつか']);
    expect(dayReadings(19)).toEqual(['じゅうくにち']);
    expect(dateReadings(4, 14)).toEqual(['しがつじゅうよっか']);
    expect(dateReadings(9, 3)).toEqual(['くがつみっか']);
  });
});
