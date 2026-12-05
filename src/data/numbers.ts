// Japanese readings of numbers, clock times and dates – rule-based (sound changes like さんびゃく, ろっぴゃく,
// いっぷん). Every function returns all accepted readings, the first one is the most common (used for audio).
// The irregular day-of-month readings are checked against JMdict entries in scripts/check-numbers.ts.

const DIGIT: string[][] = [[], ['いち'], ['に'], ['さん'], ['よん', 'し'], ['ご'], ['ろく'], ['なな', 'しち'], ['はち'], ['きゅう', 'く']];

const HUNDRED: Record<number, string[]> = {
  1: ['ひゃく'], 2: ['にひゃく'], 3: ['さんびゃく'], 4: ['よんひゃく'], 5: ['ごひゃく'],
  6: ['ろっぴゃく'], 7: ['ななひゃく'], 8: ['はっぴゃく'], 9: ['きゅうひゃく'],
};
const THOUSAND: Record<number, string[]> = {
  1: ['せん', 'いっせん'], 2: ['にせん'], 3: ['さんぜん'], 4: ['よんせん'], 5: ['ごせん'],
  6: ['ろくせん'], 7: ['ななせん'], 8: ['はっせん'], 9: ['きゅうせん'],
};

const cross = (a: string[], b: string[]) => a.flatMap((x) => b.map((y) => x + y));

/** 1–9999. In compounds 4 = よん, 7 = なな, 9 = きゅう are the usual forms (し/しち/く only as variants of the last digit). */
function below10000(n: number, standalone: boolean): string[] {
  const th = Math.floor(n / 1000), h = Math.floor((n % 1000) / 100), t = Math.floor((n % 100) / 10), o = n % 10;
  let out = [''];
  if (th) out = cross(out, standalone || th !== 1 ? THOUSAND[th] : ['いっせん', 'せん']);
  if (h) out = cross(out, HUNDRED[h]);
  if (t) out = cross(out, t === 1 ? ['じゅう'] : cross([DIGIT[t][0]], ['じゅう']));
  if (o) out = cross(out, DIGIT[o]);
  return out;
}

/** Readings of 0 … 99 999 999. */
export function numberReadings(n: number): string[] {
  if (!Number.isInteger(n) || n < 0 || n > 99_999_999) throw new Error(`out of range: ${n}`);
  if (n === 0) return ['ゼロ', 'れい'];
  const man = Math.floor(n / 10000), rest = n % 10000;
  let out = [''];
  if (man) out = cross(out, cross(below10000(man, false), ['まん']));
  if (rest) out = cross(out, below10000(rest, !man));
  return [...new Set(out)];
}

/** Hours 1–12 with 時: 4 = よじ, 7 = しちじ (also ななじ), 9 = くじ. */
const HOUR: Record<number, string[]> = {
  1: ['いちじ'], 2: ['にじ'], 3: ['さんじ'], 4: ['よじ'], 5: ['ごじ'], 6: ['ろくじ'],
  7: ['しちじ', 'ななじ'], 8: ['はちじ'], 9: ['くじ'], 10: ['じゅうじ'], 11: ['じゅういちじ'], 12: ['じゅうにじ'],
};

/** Minutes 1–9 (分 after the last digit): ふん/ぷん changes. */
const MINUTE: Record<number, string[]> = {
  1: ['いっぷん'], 2: ['にふん'], 3: ['さんぷん'], 4: ['よんぷん'], 5: ['ごふん'],
  6: ['ろっぷん'], 7: ['ななふん', 'しちふん'], 8: ['はっぷん', 'はちふん'], 9: ['きゅうふん'],
};
const TENS_MINUTE: Record<number, string[]> = {
  1: ['じゅっぷん', 'じっぷん'], 2: ['にじゅっぷん', 'にじっぷん'], 3: ['さんじゅっぷん', 'さんじっぷん'],
  4: ['よんじゅっぷん', 'よんじっぷん'], 5: ['ごじゅっぷん', 'ごじっぷん'],
};

export function minuteReadings(m: number): string[] {
  if (m < 1 || m > 59) throw new Error(`minute out of range: ${m}`);
  const t = Math.floor(m / 10), o = m % 10;
  if (!o) return TENS_MINUTE[t];
  const tens = t === 0 ? [''] : t === 1 ? ['じゅう'] : [`${DIGIT[t][0]}じゅう`];
  return cross(tens, MINUTE[o]);
}

/** "7:30" → しちじはん / しちじさんじゅっぷん …; minute 0 = just the hour. */
export function timeReadings(h: number, m: number): string[] {
  const hour = HOUR[h];
  if (!hour) throw new Error(`hour out of range: ${h}`);
  if (m === 0) return hour;
  const mins = minuteReadings(m);
  return [...cross(hour, m === 30 ? ['はん', ...mins] : mins)];
}

/** Months: 4 = しがつ, 7 = しちがつ, 9 = くがつ (fixed). */
export const MONTH: Record<number, string> = {
  1: 'いちがつ', 2: 'にがつ', 3: 'さんがつ', 4: 'しがつ', 5: 'ごがつ', 6: 'ろくがつ',
  7: 'しちがつ', 8: 'はちがつ', 9: 'くがつ', 10: 'じゅうがつ', 11: 'じゅういちがつ', 12: 'じゅうにがつ',
};

/** Days of the month: 1–10, 14, 20, 24 are irregular (checked against JMdict), the rest is number + にち. */
export const DAY_IRREGULAR: Record<number, string> = {
  1: 'ついたち', 2: 'ふつか', 3: 'みっか', 4: 'よっか', 5: 'いつか', 6: 'むいか', 7: 'なのか', 8: 'ようか', 9: 'ここのか',
  10: 'とおか', 14: 'じゅうよっか', 20: 'はつか', 24: 'にじゅうよっか',
};

export function dayReadings(d: number): string[] {
  if (d < 1 || d > 31) throw new Error(`day out of range: ${d}`);
  if (DAY_IRREGULAR[d]) return [DAY_IRREGULAR[d]];
  // 17 = じゅうしちにち (also じゅうななにち), 19 = じゅうくにち, 27/29 alike.
  const special: Record<number, string> = { 7: 'しち', 9: 'く' };
  const t = Math.floor(d / 10), o = d % 10;
  const tens = t === 1 ? 'じゅう' : t ? `${DIGIT[t][0]}じゅう` : '';
  const ones = o ? (special[o] ?? DIGIT[o][0]) : '';
  const main = `${tens}${ones}にち`;
  return o === 7 ? [main, `${tens}ななにち`] : [main];
}

export function dateReadings(month: number, day: number): string[] {
  return dayReadings(day).map((d) => MONTH[month] + d);
}
