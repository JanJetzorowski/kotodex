// Chapters: each JLPT level split into fixed chunks of 30 words. The order is mixed
// (by a hash of the word id, so word classes and sounds are spread out) but stable:
// the same word stays in the same chapter across sessions and devices, and a data
// update only moves the words around it.
export const CHAPTER_SIZE = 30;
export const KANJI_CHAPTER_SIZE = 20;

export interface Leveled { id: string; jlpt?: number; }
export interface ChapterOpts { size?: number; order?: 'hash' | 'given'; }
export interface Chapter<T extends Leveled = Leveled> { level: number; index: number; words: T[]; }
export interface Scope { level: number; chapter: number | 'all'; }

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

const cache = new WeakMap<object, Map<string, Chapter[]>>();

export function chaptersFor<T extends Leveled>(items: T[], level: number, opts: ChapterOpts = {}): Chapter<T>[] {
  const size = opts.size ?? CHAPTER_SIZE;
  const order = opts.order ?? 'hash';
  let byKey = cache.get(items);
  if (!byKey) { byKey = new Map(); cache.set(items, byKey); }
  const key = `${level}|${size}|${order}`;
  const hit = byKey.get(key);
  if (hit) return hit as Chapter<T>[];
  let list = items.filter((w) => w.jlpt === level);
  if (order === 'hash') {
    list = list.map((w) => ({ w, h: fnv1a(w.id) })).sort((a, b) => a.h - b.h || a.w.id.localeCompare(b.w.id)).map((x) => x.w);
  }
  const chapters: Chapter<T>[] = [];
  for (let i = 0; i < list.length; i += size) {
    chapters.push({ level, index: chapters.length + 1, words: list.slice(i, i + size) });
  }
  byKey.set(key, chapters);
  return chapters;
}

export function wordsInScope<T extends Leveled>(items: T[], scope: Scope, opts: ChapterOpts = {}): T[] {
  if (scope.chapter === 'all') return items.filter((w) => w.jlpt === scope.level);
  return chaptersFor(items, scope.level, opts)[scope.chapter - 1]?.words ?? [];
}

export function scopeLabel(scope: Scope): string {
  return scope.chapter === 'all' ? `N${scope.level} · alle Kapitel` : `N${scope.level} · Kapitel ${scope.chapter}`;
}

/** Keeps a stored scope valid when levels/chapters change. */
export function normalizeScope(scope: Scope, items: Leveled[], levels: number[], opts: ChapterOpts = {}): Scope {
  const level = levels.includes(scope.level) ? scope.level : levels[0];
  const count = chaptersFor(items, level, opts).length;
  const chapter = scope.chapter === 'all' || (scope.chapter >= 1 && scope.chapter <= count) ? scope.chapter : 'all';
  return { level, chapter };
}
