// Bausteine-Pfad: kanji in an order where every kanji is built from parts you met before (the idea behind
// "Remembering the Kanji" – own order and no Heisig keywords). Parts come from KRADFILE (parts.json).
import type { Part } from '../../data/parts';
import type { Kanji, Word } from '../../types';

export interface PathKanji {
  k: Kanji;
  /** Parts shown in the formula (休 = 亻 + 木): kanji of the path and other components, without single strokes. */
  parts: string[];
  /** Placed before its own level because an easier kanji is built from it (言 for 語). */
  pulled: boolean;
}

export interface Etappe {
  index: number;
  kanji: PathKanji[];
  /** Components that appear for the first time and are not kanji of the path themselves. */
  newParts: Part[];
  /** Example words whose kanji are all known by the end of this stage. */
  words: Word[];
}

export const ETAPPE_SIZE = 10;
const KANJI_CHAR = /[一-鿿々]/;

/** Single strokes (ノ, ｜, 丶 …) say nothing on their own – they stay out of formulas and Bausteine lists. */
const meaningful = (g: string, parts: Map<string, Part>, inPath: Set<string>) => inPath.has(g) || (parts.get(g)?.s ?? 2) > 1;

/**
 * Order: a kanji is ready once all its parts that are kanji of the path are placed. Among ready kanji the easiest
 * level comes first – a part needed by an easier kanji counts as that level – then the most frequent.
 */
export function pathOrder(kanji: Kanji[]): { order: Kanji[]; pulled: Set<string> } {
  const byChar = new Map(kanji.map((k) => [k.char, k]));
  const deps = new Map(kanji.map((k) => [k.char, [...new Set((k.parts ?? []).filter((p) => p !== k.char && byChar.has(p)))]]));
  const level = new Map(kanji.map((k) => [k.char, k.jlpt ?? 0]));
  // Pull parts forward to the level of the easiest kanji that needs them (repeat until stable – parts of parts).
  for (let changed = true; changed;) {
    changed = false;
    for (const [c, ds] of deps) {
      for (const d of ds) {
        if (level.get(c)! > level.get(d)!) { level.set(d, level.get(c)!); changed = true; }
      }
    }
  }
  const ranks = new Map(kanji.map((k) => [k, [-(level.get(k.char) ?? 0), k.freq ?? Infinity, k.strokes, k.char] as const]));
  const better = (a: Kanji, b: Kanji) => {
    const [x, y] = [ranks.get(a)!, ranks.get(b)!];
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i];
    return false;
  };
  const placed = new Set<string>();
  const order: Kanji[] = [];
  const left = new Set(kanji);
  while (left.size) {
    let best: Kanji | undefined;
    for (const k of left) if (deps.get(k.char)!.every((d) => placed.has(d)) && (!best || better(k, best))) best = k;
    // A cycle in the data (should not happen): take the best one anyway.
    if (!best) for (const k of left) if (!best || better(k, best)) best = k;
    left.delete(best!);
    placed.add(best!.char);
    order.push(best!);
  }
  const pulled = new Set(kanji.filter((k) => (level.get(k.char) ?? 0) > (k.jlpt ?? 0)).map((k) => k.char));
  return { order, pulled };
}

/** The path for all kanji from N5 up to `upTo`, cut into stages of ETAPPE_SIZE. */
export function buildPath(all: Kanji[], upTo: number, partList: Part[], words: Word[], size = ETAPPE_SIZE): Etappe[] {
  const kanji = all.filter((k) => k.jlpt !== undefined && k.jlpt >= upTo);
  const inPath = new Set(kanji.map((k) => k.char));
  const parts = new Map(partList.map((p) => [p.g, p]));
  const wordsById = new Map(words.map((w) => [w.id, w]));
  const { order, pulled } = pathOrder(kanji);
  const known = new Set<string>();
  const seenParts = new Set<string>();
  const shownWords = new Set<string>();
  /** One word per spelling (行く いく/ゆく, 四 よん/し): the first is enough here. */
  const shownSpellings = new Set<string>();
  const out: Etappe[] = [];
  for (let i = 0; i < order.length; i += size) {
    const chunk = order.slice(i, i + size);
    chunk.forEach((k) => known.add(k.char));
    const newParts: Part[] = [];
    const pk = chunk.map((k): PathKanji => {
      const ps = (k.parts ?? []).filter((p) => p !== k.char && meaningful(p, parts, inPath));
      for (const p of ps) {
        if (inPath.has(p) || seenParts.has(p)) continue;
        seenParts.add(p);
        const part = parts.get(p);
        if (part) newParts.push(part);
      }
      return { k, parts: ps, pulled: pulled.has(k.char) };
    });
    const stageWords: Word[] = [];
    for (const k of chunk) {
      let n = 0;
      for (const id of k.examples) {
        const w = wordsById.get(id);
        if (!w?.kanji || w.usuallyKana || w.jlpt < upTo || shownWords.has(w.id) || shownSpellings.has(w.kanji)) continue;
        if (![...w.kanji].every((ch) => !KANJI_CHAR.test(ch) || known.has(ch))) continue;
        shownWords.add(w.id);
        shownSpellings.add(w.kanji);
        stageWords.push(w);
        if (++n >= 2) break;
      }
    }
    out.push({ index: out.length + 1, kanji: pk, newParts, words: stageWords });
  }
  return out;
}
