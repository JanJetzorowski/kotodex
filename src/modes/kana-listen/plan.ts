// "Lang oder kurz?": hear a real word, tell it apart from a variant that differs only in vowel length or small っ.
// The answer is always the real word from the lists; the trap is built by rule (lengthen/shorten a vowel,
// add/remove っ) and is only ever shown as a listening trap, never as a word with a meaning.
import { toRomaji } from 'wanakana';
import type { Word } from '../../types';

export type Contrast = 'long' | 'short' | 'tsu' | 'no-tsu';
/** long = the word has a long vowel (trap: shorter) … no-tsu = the word has no っ (trap: with っ). */
export const CONTRASTS: Contrast[] = ['long', 'short', 'tsu', 'no-tsu'];
export type ContrastGroup = 'vowels' | 'tsu';
export const groupOf = (c: Contrast): ContrastGroup => (c === 'long' || c === 'short' ? 'vowels' : 'tsu');

const SMALL = /^[ゃゅょぁぃぅぇぉャュョァィゥェォ]$/;
const isKata = (s: string) => /[ァ-ヺ]/.test(s);

/** Morae: a kana plus a following small kana (きょ), っ, ー and ん on their own. */
export function morae(kana: string): string[] {
  const out: string[] = [];
  for (const ch of kana) {
    if (SMALL.test(ch) && out.length) out[out.length - 1] += ch;
    else out.push(ch);
  }
  return out;
}

function vowelOf(m: string): string {
  if (m === 'ん' || m === 'ン' || m === 'っ' || m === 'ッ' || m === 'ー') return '';
  const r = toRomaji(m);
  const last = r.slice(-1);
  return 'aiueo'.includes(last) ? last : '';
}

const BARE: Record<string, string> = { あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', ア: 'a', イ: 'i', ウ: 'u', エ: 'e', オ: 'o' };

/** Index of the mora that lengthens the one before it (ー, or あ after a-row, い after i/e, う after u/o, え after e, お after o). */
export function longMarks(ms: string[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < ms.length; i++) {
    const v = vowelOf(ms[i - 1]);
    if (!v) continue;
    if (ms[i] === 'ー') { out.push(i); continue; }
    const b = BARE[ms[i]];
    if (!b) continue;
    if (b === v || (b === 'i' && v === 'e') || (b === 'u' && v === 'o')) out.push(i);
  }
  return out;
}

const tsuMarks = (ms: string[]) => ms.flatMap((m, i) => (m === 'っ' || m === 'ッ' ? [i] : []));

/** All traps of one kind for a word (as kana strings). */
export function traps(kana: string, c: Contrast): string[] {
  const ms = morae(kana);
  const kata = isKata(kana);
  const join = (list: string[]) => list.join('');
  const longs = longMarks(ms);
  const tsus = tsuMarks(ms);
  let out: string[] = [];
  if (c === 'long') out = longs.map((i) => join(ms.filter((_, j) => j !== i)));
  if (c === 'tsu') out = tsus.map((i) => join(ms.filter((_, j) => j !== i)));
  if (c === 'short' && !longs.length) {
    // Lengthen a mora that is not the last one: ー in katakana, あ/い/う/い/う (おう, えい) in hiragana.
    const ext: Record<string, string> = { a: 'あ', i: 'い', u: 'う', e: 'い', o: 'う' };
    for (let i = 0; i < ms.length - 1; i++) {
      const v = vowelOf(ms[i]);
      if (!v || BARE[ms[i + 1]] || ms[i + 1] === 'ー') continue;
      out.push(join([...ms.slice(0, i + 1), kata ? 'ー' : ext[v], ...ms.slice(i + 1)]));
    }
  }
  if (c === 'no-tsu' && !tsus.length) {
    // っ before a k/s/t/p sound, never at the start or after ん / a long vowel.
    for (let i = 1; i < ms.length; i++) {
      const prev = ms[i - 1];
      if (!vowelOf(prev) || longs.includes(i - 1)) continue;
      if (!/^(k|s|t|c|p)/.test(toRomaji(ms[i]))) continue;
      out.push(join([...ms.slice(0, i), kata ? 'ッ' : 'っ', ...ms.slice(i)]));
    }
  }
  return [...new Set(out)].filter((t) => t !== kana);
}

export const listenItemId = (c: Contrast) => `hear:${c}`;

export interface ListenTask { word: Word; contrast: Contrast; trap: string; }

const usable = (w: Word) => [...w.kana].length >= 2 && /^[ぁ-ゖァ-ヺー]+$/.test(w.kana);

/** Words per contrast (a word can serve several contrasts: がっこう = long + tsu). */
export function contrastPools(words: Word[], groups: ContrastGroup[]): Map<Contrast, Word[]> {
  const pools = new Map<Contrast, Word[]>();
  for (const c of CONTRASTS) {
    if (!groups.includes(groupOf(c))) continue;
    pools.set(c, words.filter((w) => usable(w) && traps(w.kana, c).length > 0));
  }
  return pools;
}

export function makeTask(word: Word, contrast: Contrast, rng: () => number = Math.random): ListenTask {
  const list = traps(word.kana, contrast);
  return { word, contrast, trap: list[Math.floor(rng() * list.length)] };
}
