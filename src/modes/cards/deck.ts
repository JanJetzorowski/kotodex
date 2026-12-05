// Card stacks: which cards a selection contains, in which order, and the review queue.
// Pure functions – the UI only renders what comes out of here.
import { chaptersFor, normalizeScope, wordsInScope, type Leveled } from '../../data/chapters';
import { byUrgency } from '../../services/selection';
import type { Progress, Word } from '../../types';
import { readable } from '../words-reading/config';
import { BLOCK_SIZE, chapterOpts, defaultConfig, ROUND_SIZES, type CardKind, type CardOrder, type CardsConfig, type RoundSize } from './config';

export interface CardItem extends Leveled { freq?: number; grade?: number; strokes?: number; }

/** Jōyō kanji = KANJIDIC2 grade 1–8 (grade 9/10 are name kanji). */
export const isJoyo = (it: CardItem) => !!it.grade && it.grade <= 8;

/** Most frequent first (KANJIDIC2 newspaper rank); kanji without a rank last, fewest strokes first. */
export function freqOrder<T extends CardItem>(items: T[]): T[] {
  const ranked = items.filter((it) => it.freq).sort((a, b) => a.freq! - b.freq!);
  const rest = items.filter((it) => !it.freq).sort((a, b) => (a.strokes ?? 0) - (b.strokes ?? 0) || a.id.localeCompare(b.id));
  return [...ranked, ...rest];
}

/** Number of frequency blocks of a selection. */
export const blockCount = (n: number) => Math.ceil(n / BLOCK_SIZE);

/** The items of frequency block b (1-based) of a selection. */
export const frequencyBlock = <T extends CardItem>(items: T[], b: number): T[] => freqOrder(items).slice((b - 1) * BLOCK_SIZE, b * BLOCK_SIZE);

/** joyo/all before a block is chosen. */
export function sourceItems<T extends CardItem>(items: T[], source: 'joyo' | 'all'): T[] {
  return source === 'joyo' ? items.filter(isJoyo) : items.slice();
}

export function selectCards<T extends CardItem>(items: T[], c: CardsConfig, kind: CardKind): T[] {
  const cards = selectSource(items, c, kind);
  // Reviewing the reading of a word only works if the front (kanji) does not show it already.
  return kind === 'word' && c.mode === 'review' && c.skill === 'reading' ? cards.filter((it) => readable(it as unknown as Word)) : cards;
}

function selectSource<T extends CardItem>(items: T[], c: CardsConfig, kind: CardKind): T[] {
  switch (c.source) {
    case 'chapter': return wordsInScope(items, c.scope, chapterOpts(kind));
    case 'levels': return items.filter((it) => it.jlpt !== undefined && c.levels.includes(it.jlpt));
    case 'joyo':
    case 'all': {
      const base = sourceItems(items, c.source);
      return c.block === 'all' ? base : frequencyBlock(base, c.block);
    }
    case 'custom': {
      const byId = new Map(items.map((it) => [it.id, it]));
      return (c.custom?.ids ?? []).map((id) => byId.get(id)).filter((it): it is T => !!it);
    }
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
  const custom = c.custom && typeof c.custom.label === 'string' && Array.isArray(c.custom.ids) && c.custom.ids.length ? c.custom : undefined;
  const source = c.source === 'levels' || ((c.source === 'joyo' || c.source === 'all') && kind === 'kanji') || (c.source === 'custom' && custom) ? c.source : 'chapter';
  const blocks = source === 'joyo' || source === 'all' ? blockCount(sourceItems(items, source).length) : 0;
  return {
    mode: c.mode === 'review' ? 'review' : 'browse',
    source,
    scope: normalizeScope(c.scope ?? d.scope, items, levels, chapterOpts(kind)),
    levels: levelsOk.length ? levelsOk : [levels[0]],
    order: c.order === 'shuffle' || c.order === 'chapter' || ((c.order === 'freq' || c.order === 'strokes') && kind === 'kanji') ? c.order : d.order,
    roundSize: ROUND_SIZES.includes(c.roundSize) ? c.roundSize : d.roundSize,
    revealAll: !!c.revealAll,
    block: c.block === 'all' || (Number.isInteger(c.block) && c.block >= 1 && c.block <= Math.max(1, blocks)) ? c.block : 1,
    skill: c.skill === 'reading' ? 'reading' : 'meaning',
    ...(custom ? { custom } : {}),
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
