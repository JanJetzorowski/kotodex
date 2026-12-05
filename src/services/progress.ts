// Central progress service: every mode reports answers here.
// Stage rules (Dex): 0 new · 1 seen · 2 learned · 3 solid · 4 mastered.
import { db } from '../db';
import { DAY_MS, dayKey } from '../lib/date';
import type { ItemType, Progress, Stage } from '../types';

/**
 * Kanji and words are trained in two skills: the meaning (休 = „ausruhen“) and the reading (やすむ, キュウ).
 * Meaning keeps the plain item ID – all progress from before the split counts as meaning –, the reading is
 * stored as "<item ID>:r" with the same type. Modes only deal with item IDs: recordAnswer, loadProgressMap and
 * skillMap hand out progress keyed by the item ID (reading rows come back with itemId = the item ID).
 * Kana and grammar items have one skill only (always "meaning").
 */
export type Skill = 'meaning' | 'reading';
export const SKILLS: Skill[] = ['meaning', 'reading'];
export const SKILL_LABEL: Record<Skill, string> = { meaning: 'Bedeutung', reading: 'Lesung' };
const READING_SUFFIX = ':r';

/** ID of the stored progress row of an item's skill. */
export function progressId(itemId: string, skill: Skill = 'meaning'): string {
  return skill === 'reading' ? itemId + READING_SUFFIX : itemId;
}

/** Stored row ID → item ID + skill (only meaningful for kanji and word rows). */
export function splitProgressId(id: string): { itemId: string; skill: Skill } {
  return id.endsWith(READING_SUFFIX) ? { itemId: id.slice(0, -READING_SUFFIX.length), skill: 'reading' } : { itemId: id, skill: 'meaning' };
}

/** Rows of one skill keyed by item ID (rows of the other skill are left out). */
export function skillMap(rows: Progress[], skill: Skill = 'meaning'): Map<string, Progress> {
  const map = new Map<string, Progress>();
  for (const r of rows) {
    const s = splitProgressId(r.itemId);
    if (s.skill === skill) map.set(s.itemId, s.itemId === r.itemId ? r : { ...r, itemId: s.itemId });
  }
  return map;
}

export interface AnswerEvent {
  /** Item ID (without skill suffix). */
  itemId: string;
  type: ItemType;
  correct: boolean;
  /** Item ID of the (wrong) answer that was given, if it maps to a known item. */
  given?: string;
  at?: number;
  /** Kanji/words: which skill the answer shows (default meaning). */
  skill?: Skill;
}

/** Requirements to reach a stage: correct answers in a row + distinct days within that streak. */
export const STAGE_RULES: Record<2 | 3 | 4, { streak: number; days: number }> = {
  2: { streak: 3, days: 1 },
  3: { streak: 6, days: 2 },
  4: { streak: 10, days: 3 },
};

/** A stage fades by one step after this many days without a correct answer. */
export const FADE_DAYS: Record<2 | 3 | 4, number> = { 2: 7, 3: 14, 4: 30 };

/** Long error-free streak on a mastered item → golden entry. */
export const GOLDEN_STREAK = 20;

export function emptyProgress(itemId: string, type: ItemType): Progress {
  return {
    itemId, type, seen: 0, correct: 0, wrong: 0, streak: 0, bestStreak: 0,
    lastSeen: 0, lastCorrect: 0, stage: 0, confusions: {}, streakDays: 0,
  };
}

/** Stage after fading (items that were not answered correctly for a long time drop down). */
export function effectiveStage(p: Progress | undefined, now: number): Stage {
  if (!p) return 0;
  let stage = p.stage;
  const ref = p.lastCorrect || p.lastSeen;
  if (!ref) return stage;
  let elapsed = (now - ref) / DAY_MS;
  while (stage >= 2 && elapsed > FADE_DAYS[stage as 2 | 3 | 4]) {
    elapsed -= FADE_DAYS[stage as 2 | 3 | 4];
    stage = (stage - 1) as Stage;
  }
  return stage;
}

export function isGolden(p: Progress | undefined, now: number): boolean {
  return !!p && effectiveStage(p, now) === 4 && p.streak >= GOLDEN_STREAK;
}

function stageFromStreak(streak: number, days: number): Stage {
  for (const s of [4, 3, 2] as const) {
    if (streak >= STAGE_RULES[s].streak && days >= STAGE_RULES[s].days) return s;
  }
  return 1;
}

/** Pure state transition – easy to test, used by recordAnswer. */
export function applyAnswer(prev: Progress | undefined, ev: AnswerEvent, now = ev.at ?? Date.now()): Progress {
  const p: Progress = prev
    ? { ...prev, confusions: { ...prev.confusions } }
    : emptyProgress(ev.itemId, ev.type);
  const current = Math.max(1, effectiveStage(prev, now)) as Stage;

  p.seen += 1;
  p.lastSeen = now;

  if (ev.correct) {
    p.correct += 1;
    p.streak += 1;
    p.bestStreak = Math.max(p.bestStreak, p.streak);
    p.lastCorrect = now;
    const today = dayKey(now);
    if (p.lastStreakDay !== today) {
      p.streakDays = (p.streakDays ?? 0) + 1;
      p.lastStreakDay = today;
    }
    p.stage = Math.max(current, stageFromStreak(p.streak, p.streakDays ?? 0)) as Stage;
  } else {
    p.wrong += 1;
    p.streak = 0;
    p.streakDays = 0;
    p.lastStreakDay = undefined;
    p.stage = Math.max(1, current - 1) as Stage;
    if (ev.given && ev.given !== ev.itemId) {
      p.confusions[ev.given] = (p.confusions[ev.given] ?? 0) + 1;
    }
  }
  return p;
}

/**
 * Records one answer atomically (read-modify-write in a single transaction).
 * Returns the new progress keyed by the item ID (see Skill).
 */
export async function recordAnswer(ev: AnswerEvent): Promise<Progress> {
  const id = progressId(ev.itemId, ev.skill);
  const next = await db.transaction('rw', db.progress, async () => {
    const prev = await db.progress.get(id);
    const n = applyAnswer(prev, { ...ev, itemId: id });
    await db.progress.put(n);
    return n;
  });
  return id === ev.itemId ? next : { ...next, itemId: ev.itemId };
}

/** Progress of one skill for these items, keyed by item ID. */
export async function loadProgressMap(ids: string[], skill: Skill = 'meaning'): Promise<Map<string, Progress>> {
  const rows = await db.progress.bulkGet(ids.map((id) => progressId(id, skill)));
  const map = new Map<string, Progress>();
  rows.forEach((r, i) => r && map.set(ids[i], r.itemId === ids[i] ? r : { ...r, itemId: ids[i] }));
  return map;
}
