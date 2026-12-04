// Card stacks: which cards a selection contains, in which order, and the review queue.
// Pure functions – the UI only renders what comes out of here.
import { chaptersFor, normalizeScope, wordsInScope, type Leveled } from '../../data/chapters';
import { byUrgency } from '../../services/selection';
import type { Progress } from '../../types';
import { chapterOpts, defaultConfig, ROUND_SIZES, type CardKind, type CardOrder, type CardsConfig, type RoundSize } from './config';

export interface CardItem extends Leveled { freq?: number; grade?: number; strokes?: number; }

/** Jōyō kanji = KANJIDIC2 grade 1–8 (grade 9/10 are name kanji). */
export const isJoyo = (it: CardItem) => !!it.grade && it.grade <= 8;

export function selectCards<T extends CardItem>(items: T[], c: CardsConfig, kind: CardKind): T[] {
  switch (c.source) {
    case 'chapter': return wordsInScope(items, c.scope, chapterOpts(kind));
    case 'levels': return items.filter((it) => it.jlpt !== undefined && c.levels.includes(it.jlpt));
    case 'joyo': return items.filter(isJoyo);
    case 'all': return items.slice();
  }
}

export interface ChapterPos { level: number; chapter: number; rank: number; }

/** id → JLPT level, chapter and a global rank (N5 chapter 1 first, then N4 …). */
export function chapterIndex<T extends CardItem>(items: T[], levels: number[], kind: CardKind): Map<string, ChapterPos> {
  const out = new Map<string, ChapterPos>();
  let rank = 0;
  for (const level of [...levels].sort((a, b) => b - a)) {
    for (const ch of chaptersFor(items, level, chapterOpts(kind))) {
      for (const it of ch.words) out.set(it.id, { level, chapter: ch.index, rank: rank++ });
    }
  }
  return out;
}

const cmp = (a: number, b: number) => (a < b ? -1 : a > b ? 1 : 0);

export function orderCards<T extends CardItem>(cards: T[], order: CardOrder, index: Map<string, ChapterPos>, rng = Math.random): T[] {
  const list = cards.slice();
  if (order === 'shuffle') {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  const rank = (it: T) => index.get(it.id)?.rank ?? Infinity;
  const freq = (it: T) => it.freq ?? Infinity; // kanji without a KANJIDIC2 frequency go last
  if (order === 'strokes') return list.sort((a, b) => cmp(a.strokes ?? Infinity, b.strokes ?? Infinity) || cmp(freq(a), freq(b)) || cmp(rank(a), rank(b)));
  return list.sort((a, b) => (order === 'freq' ? cmp(freq(a), freq(b)) : 0) || cmp(rank(a), rank(b)));
}

/** Review round: most urgent cards first (central weighting); new cards follow chapter order. */
export function reviewDeck<T extends CardItem>(
  cards: T[], index: Map<string, ChapterPos>, progress: Map<string, Progress>, size: RoundSize, now = Date.now(),
): T[] {
  const urgent = byUrgency(orderCards(cards, 'chapter', index), progress, now);
  return size ? urgent.slice(0, size) : urgent;
}

/** Keeps a stored config valid (levels and chapters change with the data, some options are kanji-only). */
export function normalizeConfig(stored: Partial<CardsConfig>, items: CardItem[], levels: number[], kind: CardKind): CardsConfig {
  const d = defaultConfig(kind);
  const c = { ...d, ...stored };
  const levelsOk = (c.levels ?? []).filter((l) => levels.includes(l));
  return {
    mode: c.mode === 'review' ? 'review' : 'browse',
    source: c.source === 'levels' || ((c.source === 'joyo' || c.source === 'all') && kind === 'kanji') ? c.source : 'chapter',
    scope: normalizeScope(c.scope ?? d.scope, items, levels, chapterOpts(kind)),
    levels: levelsOk.length ? levelsOk : [levels[0]],
    order: c.order === 'shuffle' || c.order === 'chapter' || ((c.order === 'freq' || c.order === 'strokes') && kind === 'kanji') ? c.order : d.order,
    roundSize: ROUND_SIZES.includes(c.roundSize) ? c.roundSize : d.roundSize,
    revealAll: !!c.revealAll,
  };
}

/** Cards that come back after "Nochmal" this many cards later (or at the end of a shorter stack). */
export const REQUEUE_GAP = 4;

/** Review stack: "Gewusst" removes the card, "Nochmal" puts it back a few cards later. */
export class ReviewQueue<T extends { id: string }> {
  private readonly queue: T[];
  readonly total: number;
  /** "Gewusst" answers. */
  known = 0;
  /** "Nochmal" answers. */
  again = 0;
  /** Cards rated "Nochmal" at least once (in order of the first miss). */
  readonly missed = new Map<string, T>();

  constructor(deck: T[], private readonly gap = REQUEUE_GAP) {
    this.queue = deck.slice();
    this.total = deck.length;
  }

  get current(): T | undefined {
    return this.queue[0];
  }

  /** Cards still in the stack (including the current one). */
  get remaining(): number {
    return this.queue.length;
  }

  answer(known: boolean): T | undefined {
    const card = this.queue.shift();
    if (!card) return undefined;
    if (known) {
      this.known++;
    } else {
      this.again++;
      if (!this.missed.has(card.id)) this.missed.set(card.id, card);
      this.queue.splice(Math.min(this.gap, this.queue.length), 0, card);
    }
    return card;
  }
}
