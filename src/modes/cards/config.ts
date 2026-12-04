import { scopeLabel, type ChapterOpts, type Scope } from '../../data/chapters';
import { KANJI_CHAPTERS } from '../kanji-quiz/config';

export type CardKind = 'kanji' | 'word';
/** browse = get to know the cards (no rating) · review = self-assessment that feeds the Dex. */
export type CardMode = 'browse' | 'review';
/** chapter = one chapter (or a whole level) · levels = several JLPT levels · joyo = all Jōyō kanji · all = every kanji (kanji only). */
export type CardSource = 'chapter' | 'levels' | 'joyo' | 'all';
/** freq = KANJIDIC2 newspaper frequency · strokes = stroke count (both kanji only) · chapter = level + chapter order · shuffle = random. */
export type CardOrder = 'freq' | 'strokes' | 'chapter' | 'shuffle';
/** Cards per review round; 0 = all of the selection. */
export type RoundSize = 10 | 20 | 50 | 0;

export interface CardsConfig {
  mode: CardMode;
  source: CardSource;
  scope: Scope;
  levels: number[];
  /** Browse order (review is always sorted by urgency). */
  order: CardOrder;
  roundSize: RoundSize;
  /** Browse: show the back right away instead of tapping each part. */
  revealAll: boolean;
}

export const ROUND_SIZES: RoundSize[] = [10, 20, 50, 0];

export function defaultConfig(kind: CardKind): CardsConfig {
  return {
    mode: 'browse',
    source: 'chapter',
    scope: { level: 5, chapter: 1 },
    levels: [5],
    order: kind === 'kanji' ? 'freq' : 'chapter',
    roundSize: 20,
    revealAll: false,
  };
}

export const storageKey = (kind: CardKind) => `cards.${kind}.lastConfig`;

/** Same chapters as the quizzes: kanji 20 per chapter by frequency, words 30 mixed. */
export const chapterOpts = (kind: CardKind): ChapterOpts => (kind === 'kanji' ? KANJI_CHAPTERS : {});

export const MODE_LABEL: Record<CardMode, string> = { browse: 'Durchblättern', review: 'Wiederholen' };

export function selectionLabel(c: CardsConfig): string {
  if (c.source === 'joyo') return 'Jōyō-Kanji';
  if (c.source === 'all') return 'Alle Kanji';
  if (c.source === 'levels') return [...c.levels].sort((a, b) => b - a).map((l) => `N${l}`).join(' + ');
  return scopeLabel(c.scope);
}
