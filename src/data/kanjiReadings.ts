// Which reading of a kanji does an example word use? (大学 → ダイ, 大切 → タイ, 大きい → おお, 大人 → special)
// Shared by the kanji pipeline (scripts/build-kanji.ts, which knows the per-kanji furigana of each
// word from JmdictFurigana) and the app (decoding for display). No imports on purpose.
//
// Stored per example word as a short code (kanji files: `exampleReadings`, parallel to `examples`):
//   "o2"            → on reading k.on[2]
//   "k0"            → kun reading k.kun[0]
//   "s|大人|おとな"  → special reading of a kanji group (jukujikun / ateji): 大人 is read おとな as a whole
//   "x|ぶ"          → reading in this word that matches none of the listed readings (irregular sound change)
//   ""              → unknown (word not in the furigana data)

export const toHiragana = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

const VOICED: Record<string, string> = {
  か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ',
  た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ',
};
const SEMI: Record<string, string> = { は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' };
const SAME: Record<string, string> = { ぢ: 'じ', づ: 'ず' };

/** Dictionary reading as it is pronounced inside a word: rendaku (か→が), h→p (本 → ぽん), gemination (学 → がっ). */
export function soundVariants(base: string): string[] {
  const out = new Set([base]);
  const first = base[0];
  const rest = base.slice(1);
  if (VOICED[first]) {
    out.add(VOICED[first] + rest);
    if (SAME[VOICED[first]]) out.add(SAME[VOICED[first]] + rest);
  }
  if (SEMI[first]) out.add(SEMI[first] + rest);
  for (const v of [...out]) {
    if (v.length > 1 && 'つくきち'.includes(v[v.length - 1])) out.add(v.slice(0, -1) + 'っ');
  }
  return [...out];
}

/** Kun reading without okurigana and affix markers: "み.る" → "み", "-び" → "び". */
export const kunStem = (kun: string) => kun.replace(/^-|-$/g, '').split('.')[0];

/**
 * Code for the reading `rt` (hiragana, as written over the kanji in the word). `after` = the kana that follow
 * the kanji in the word: among kun readings with the same stem, the one whose okurigana fits wins (大きい → おお.きい).
 */
export function classifyReading(rt: string, on: string[], kun: string[], after = ''): string {
  const r = toHiragana(rt);
  const o = on.findIndex((x) => soundVariants(toHiragana(x)).includes(r));
  if (o >= 0) return `o${o}`;
  let best = -1;
  let bestScore = -1;
  kun.forEach((x, i) => {
    const okurigana = x.includes('.') ? x.split('.')[1].replace(/-$/, '') : '';
    let score: number;
    if (soundVariants(kunStem(x)).includes(r)) {
      score = okurigana ? (after.startsWith(okurigana) ? 3 : 0) : /^-|-$/.test(x) ? 1 : 2;
    } else if (okurigana && okuriganaForms(okurigana).some((f) => soundVariants(kunStem(x) + f).includes(r))) {
      score = 3; // okurigana not written: 受付 うけつけ (う.ける), 乗換 のりかえ (の.る)
    } else {
      return;
    }
    if (score > bestScore) { best = i; bestScore = score; }
  });
  if (best >= 0) return `k${best}`;
  return `x|${r}`;
}

const MASU_STEM: Record<string, string> = { う: 'い', く: 'き', ぐ: 'ぎ', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', る: 'り' };

/** Okurigana as it can hide inside the furigana when it is not written: full, without the last kana
 * (ichidan stem 受け, adjective stem), or as godan masu stem (乗り, 落とし). */
function okuriganaForms(oku: string): string[] {
  const last = oku[oku.length - 1];
  return [oku, oku.slice(0, -1), ...(MASU_STEM[last] ? [oku.slice(0, -1) + MASU_STEM[last]] : [])];
}

export interface FuriganaPart { ruby: string; rt?: string; }

/** Reading code of `char` in a word, given the word's furigana parts (JmdictFurigana format). */
export function readingInWord(char: string, parts: FuriganaPart[], on: string[], kun: string[]): string {
  const i = parts.findIndex((p) => p.ruby.includes(char));
  const part = parts[i];
  if (!part?.rt) return '';
  if ([...part.ruby].length > 1) return `s|${part.ruby}|${part.rt}`;
  let after = '';
  for (const p of parts.slice(i + 1)) { if (p.rt) break; after += p.ruby; }
  return classifyReading(part.rt, on, kun, after);
}

export type ReadingKind = 'on' | 'kun' | 'special' | 'other';

export interface DecodedReading {
  kind: ReadingKind;
  /** On reading (katakana) / kun reading with okurigana in parentheses / special group reading. */
  label: string;
  /** For special readings: the kanji group that is read as a whole (大人). */
  group?: string;
}

/** "み.る" → "み(る)", "-び" → "～び" (same as formatKun in data/kanji.ts). */
const formatKun = (k: string) => k.replace(/^-/, '～').replace(/-$/, '～').replace(/\.(.+)$/, '($1)');

export function decodeReading(code: string | undefined, on: string[], kun: string[]): DecodedReading | null {
  if (!code) return null;
  if (code[0] === 'o' && on[Number(code.slice(1))]) return { kind: 'on', label: on[Number(code.slice(1))] };
  if (code[0] === 'k' && kun[Number(code.slice(1))]) return { kind: 'kun', label: formatKun(kun[Number(code.slice(1))]) };
  const [tag, a, b] = code.split('|');
  if (tag === 's' && a && b) return { kind: 'special', label: b, group: a };
  if (tag === 'x' && a) return { kind: 'other', label: a };
  return null;
}
