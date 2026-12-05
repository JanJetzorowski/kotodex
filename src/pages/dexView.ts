// Dex views of kanji and words: the stages of one skill, or the error heatmap over both skills.
import type { SkillMaps } from '../lib/useSkillProgress';
import type { Skill } from '../services/progress';

/** 'dex' = stages of the meaning (stored name from before the split into skills). */
export type DexView = 'dex' | 'reading' | 'heat';

export const viewSkill = (v: DexView): Skill => (v === 'reading' ? 'reading' : 'meaning');

export const DEX_VIEW_OPTIONS: { value: DexView; label: string }[] = [
  { value: 'dex', label: 'Bedeutung' },
  { value: 'reading', label: 'Lesung' },
  { value: 'heat', label: 'Fehler' },
];

/** Answers and mistakes of an item over both skills (for the heatmap). */
export function bothSkills(maps: SkillMaps, id: string): { seen: number; wrong: number } {
  const m = maps.meaning.get(id);
  const r = maps.reading.get(id);
  return { seen: (m?.seen ?? 0) + (r?.seen ?? 0), wrong: (m?.wrong ?? 0) + (r?.wrong ?? 0) };
}
