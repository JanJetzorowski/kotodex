import { scopeLabel, type ChapterOpts, type Scope } from '../../data/chapters';
import { KANJI_CHAPTERS } from '../kanji-quiz/config';
import type { Skill } from '../../services/progress';

export type CardKind = 'kanji' | 'word';
/** browse = get to know the cards (no rating) · review = self-assessment that feeds the Dex. */
export type CardMode = 'browse' | 'review';
/**
 * chapter = one chapter (or a whole level) · levels = several JLPT levels · joyo = Jōyō kanji · all = every kanji
 * (joyo/all: optionally one frequency block of 20) · custom = a group picked in the Kanji-Übersicht.
 */
export type CardSource = 'chapter' | 'levels' | 'joyo' | 'all' | 'custom';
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
  /** joyo/all: frequency block (1 = the 20 most frequent, 2 = the next 20 …) or the whole selection. */
  block: number | 'all';
  /** source custom: the items of one group of the Kanji-Übersicht, in its order. */
  custom?: { label: string; ids: string[]; /** Where it came from, "dem Bausteine-Pfad" (default: der Kanji-Übersicht). */ from?: string };
  /** Review: which skill "Gewusst"/"Nochmal" rates (and whose urgency orders the round). */
  skill: Skill;
}

/** Size of a frequency block – the same as a kanji chapter. */
export const BLOCK_SIZE = 20;
export const blockLabel = (b: number) => `Häufigste ${(b - 1) * BLOCK_SIZE + 1}–${b * BLOCK_SIZE}`;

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
    block: 1,
    skill: 'meaning',
  };
}

export const storageKey = (kind: CardKind) => `cards.${kind}.lastConfig`;

/** Same chapters as the quizzes: kanji 20 per chapter by frequency, words 30 mixed. */
export const chapterOpts = (kind: CardKind): ChapterOpts => (kind === 'kanji' ? KANJI_CHAPTERS : {});

export const MODE_LABEL: Record<CardMode, string> = { browse: 'Durchblättern', review: 'Wiederholen' };

/** Skill whose progress the setup and the cards show: review = the rated skill, browse = meaning. */
export const shownSkill = (c: Pick<CardsConfig, 'mode' | 'skill'>): Skill => (c.mode === 'review' ? c.skill : 'meaning');

export function selectionLabel(c: CardsConfig): string {
  if (c.source === 'custom') return c.custom?.label ?? 'Auswahl aus der Übersicht';
  if (c.source === 'joyo' || c.source === 'all') {
    const base = c.source === 'joyo' ? 'Jōyō-Kanji' : 'Alle Kanji';
    return c.block === 'all' ? base : `${base} · ${blockLabel(c.block)}`;
  }
  if (c.source === 'levels') return [...c.levels].sort((a, b) => b - a).map((l) => `N${l}`).join(' + ');
  return scopeLabel(c.scope);
}
