import { useMemo } from 'preact/hooks';
import { db } from '../db';
import { skillMap, type Skill } from '../services/progress';
import type { Progress } from '../types';
import { useLiveQuery } from './useLiveQuery';

export type SkillMaps = Record<Skill, Map<string, Progress>>;

/** Live progress of all kanji or words, split by skill (both maps keyed by item ID). */
export function useSkillProgress(type: 'kanji' | 'word'): SkillMaps {
  const rows = useLiveQuery(() => db.progress.where('type').equals(type).toArray(), [type], [] as Progress[]);
  return useMemo(() => ({ meaning: skillMap(rows, 'meaning'), reading: skillMap(rows, 'reading') }), [rows]);
}
