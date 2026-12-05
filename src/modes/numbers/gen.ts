// Tasks for "Zahlen & Zeit": a number, clock time or date with its accepted readings.
import { dateReadings, numberReadings, timeReadings } from '../../data/numbers';

export type NumKind = 'small' | 'medium' | 'large' | 'time' | 'date';
export const KIND_LABEL: Record<NumKind, string> = {
  small: 'bis 100', medium: 'bis 10.000', large: 'große Zahlen', time: 'Uhrzeit', date: 'Datum',
};

export interface NumTask {
  kind: NumKind;
  /** What is shown (reading direction): "347", "7:30", "3月14日". */
  shown: string;
  /** Accepted readings in hiragana, the first is spoken. */
  readings: string[];
  /** The numbers to type in the listening direction (e.g. [7, 30], [3, 14]). */
  values: number[];
}

const pick = <T,>(list: T[], rng: () => number) => list[Math.floor(rng() * list.length)];
const int = (lo: number, hi: number, rng: () => number) => lo + Math.floor(rng() * (hi - lo + 1));
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Days with irregular readings come up half of the time. */
const IRREGULAR_DAYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 20, 24];

export function makeNumTask(kind: NumKind, rng: () => number = Math.random): NumTask {
  if (kind === 'time') {
    const h = int(1, 12, rng);
    const m = rng() < 0.6 ? pick([0, 5, 10, 15, 20, 30, 30, 40, 45, 50], rng) : int(1, 59, rng);
    return { kind, shown: `${h}:${String(m).padStart(2, '0')}`, readings: timeReadings(h, m), values: m ? [h, m] : [h, 0] };
  }
  if (kind === 'date') {
    const month = int(1, 12, rng);
    const day = rng() < 0.5 ? pick(IRREGULAR_DAYS, rng) : int(1, DAYS[month - 1], rng);
    return { kind, shown: `${month}月${day}日`, readings: dateReadings(month, day), values: [month, day] };
  }
  let n: number;
  if (kind === 'small') n = rng() < 0.3 ? pick([4, 7, 9, 14, 17, 19, 40, 70, 90, 100], rng) : int(0, 100, rng);
  else if (kind === 'medium') {
    // Sound changes first: 300 / 600 / 800 / 3000 / 8000 …
    const special = pick([300, 600, 800, 1000, 3000, 8000, 6000], rng);
    n = rng() < 0.35 ? special + (rng() < 0.5 ? int(0, 99, rng) : 0) : int(101, 10000, rng);
  } else {
    const base = pick([10_000, 100_000, 1_000_000, 10_000_000], rng);
    n = Math.min(99_999_999, int(1, 9, rng) * base + (rng() < 0.5 ? int(1, 9, rng) * (base / 10) : 0));
  }
  return { kind, shown: n.toLocaleString('de-DE'), readings: numberReadings(n), values: [n] };
}

/** Numbers typed in the listening direction: any separators ("7:30", "7 30", "3/14", "1.000"). */
export function parseValues(input: string, kind: NumKind): number[] {
  if (kind === 'small' || kind === 'medium' || kind === 'large') {
    const digits = input.replace(/[.\s,]/g, '');
    return /^\d+$/.test(digits) ? [Number(digits)] : [];
  }
  return (input.match(/\d+/g) ?? []).map(Number);
}

export const numItemId = (k: NumKind) => `num:${k}`;
