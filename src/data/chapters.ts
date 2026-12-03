// Chapters: each JLPT level split into fixed chunks of 30 words. The order is mixed
// (by a hash of the word id, so word classes and sounds are spread out) but stable:
// the same word stays in the same chapter across sessions and devices, and a data
// update only moves the words around it.
import type { Word } from '../types';

export const CHAPTER_SIZE = 30;

export interface Chapter { level: number; index: number; words: Word[]; }
export interface Scope { level: number; chapter: number | 'all'; }

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

const cache = new WeakMap<Word[], Map<number, Chapter[]>>();

export function chaptersFor(words: Word[], level: number): Chapter[] {
  let byLevel = cache.get(words);
  if (!byLevel) { byLevel = new Map(); cache.set(words, byLevel); }
  const hit = byLevel.get(level);
  if (hit) return hit;
  const list = words
    .filter((w) => w.jlpt === level)
    .map((w) => ({ w, h: fnv1a(w.id) }))
    .sort((a, b) => a.h - b.h || a.w.id.localeCompare(b.w.id))
    .map((x) => x.w);
  const chapters: Chapter[] = [];
  for (let i = 0; i < list.length; i += CHAPTER_SIZE) {
    chapters.push({ level, index: chapters.length + 1, words: list.slice(i, i + CHAPTER_SIZE) });
  }
  byLevel.set(level, chapters);
  return chapters;
}

export function wordsInScope(words: Word[], scope: Scope): Word[] {
  if (scope.chapter === 'all') return words.filter((w) => w.jlpt === scope.level);
  return chaptersFor(words, scope.level)[scope.chapter - 1]?.words ?? [];
}

export function scopeLabel(scope: Scope): string {
  return scope.chapter === 'all' ? `N${scope.level} · alle Kapitel` : `N${scope.level} · Kapitel ${scope.chapter}`;
}

/** Keeps a stored scope valid when levels/chapters change. */
export function normalizeScope(scope: Scope, words: Word[], levels: number[]): Scope {
  const level = levels.includes(scope.level) ? scope.level : levels[0];
  const count = chaptersFor(words, level).length;
  const chapter = scope.chapter === 'all' || (scope.chapter >= 1 && scope.chapter <= count) ? scope.chapter : 'all';
  return { level, chapter };
}
