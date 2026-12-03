// Kana table layout, derived purely from the data (order + vowel of the canonical romaji),
// so no kana are hard-coded here.
import type { Kana, KanaScript } from '../../types';

export interface GridSection {
  id: 'basic' | 'voiced' | 'yoon' | 'extended';
  title: string;
  columns: number;
  rows: (Kana | null)[][];
}

const FIVE = ['a', 'i', 'u', 'e', 'o'];
const YOON = ['a', 'u', 'o'];

/**
 * Walks the kana in table order and puts each into the column of its vowel.
 * A new row starts whenever the column does not move right (か after お, や after ...),
 * kana without a vowel (ん) get a row of their own.
 */
export function layoutRows(items: Kana[], vowels: string[]): (Kana | null)[][] {
  const rows: (Kana | null)[][] = [];
  let row: (Kana | null)[] | null = null;
  let last = Infinity;
  for (const k of items) {
    const col = vowels.indexOf(k.romaji[0].slice(-1));
    if (col < 0) {
      rows.push([k, ...Array(vowels.length - 1).fill(null)]);
      row = null;
      last = Infinity;
      continue;
    }
    if (!row || col <= last) {
      row = Array(vowels.length).fill(null);
      rows.push(row);
    }
    row[col] = k;
    last = col;
  }
  return rows;
}

/** Plain rows of n in table order (for sets that do not fit the vowel grid). */
function flowRows(items: Kana[], n: number): (Kana | null)[][] {
  const rows: (Kana | null)[][] = [];
  for (let i = 0; i < items.length; i += n) {
    const row: (Kana | null)[] = items.slice(i, i + n);
    while (row.length < n) row.push(null);
    rows.push(row);
  }
  return rows;
}

export function buildSections(all: Kana[], script: KanaScript): GridSection[] {
  const of = (...groups: Kana['group'][]) => all.filter((k) => k.script === script && groups.includes(k.group));
  const sections: GridSection[] = [
    { id: 'basic', title: 'Grundzeichen', columns: 5, rows: layoutRows(of('basic'), FIVE) },
    { id: 'voiced', title: 'Dakuten & Handakuten', columns: 5, rows: layoutRows(of('dakuten', 'handakuten'), FIVE) },
    { id: 'yoon', title: 'Yōon', columns: 3, rows: layoutRows(of('yoon'), YOON) },
  ];
  const ext = of('extended');
  if (ext.length) sections.push({ id: 'extended', title: 'Erweiterte Katakana', columns: 5, rows: flowRows(ext, 5) });
  return sections;
}

/** Error-rate buckets for the heatmap: 0 = no mistakes yet, 1–4 = ≤15 %, ≤30 %, ≤50 %, >50 %. */
export function heatBucket(wrong: number, seen: number): 0 | 1 | 2 | 3 | 4 {
  if (!seen || !wrong) return 0;
  const rate = wrong / seen;
  if (rate <= 0.15) return 1;
  if (rate <= 0.3) return 2;
  if (rate <= 0.5) return 3;
  return 4;
}
