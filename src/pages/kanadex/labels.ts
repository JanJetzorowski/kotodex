import { DAY_MS, dayKey } from '../../lib/date';
import type { Stage } from '../../types';

export const STAGE_NAMES: Record<Stage, string> = { 0: 'neu', 1: 'gesehen', 2: 'gelernt', 3: 'sicher', 4: 'gemeistert' };

export const HEAT_LABELS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: '0 %', 1: 'bis 15 %', 2: 'bis 30 %', 3: 'bis 50 %', 4: 'über 50 %',
};

export function percent(part: number, total: number): string {
  return total ? `${Math.round((part / total) * 100)} %` : '–';
}

/** "heute", "gestern", "vor 3 Tagen", "vor 2 Wochen", … */
export function relativeDay(ts: number, now = Date.now()): string {
  if (!ts) return 'nie';
  if (dayKey(ts) === dayKey(now)) return 'heute';
  if (dayKey(ts) === dayKey(now - DAY_MS)) return 'gestern';
  const days = Math.max(2, Math.round((now - ts) / DAY_MS));
  if (days < 14) return `vor ${days} Tagen`;
  if (days < 60) return `vor ${Math.round(days / 7)} Wochen`;
  return `vor ${Math.round(days / 30)} Monaten`;
}
