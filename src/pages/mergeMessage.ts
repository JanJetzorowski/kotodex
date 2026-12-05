import type { MergeSummary } from '../services/backup';

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function mergeMessage({ progress: p, highscores: h, settings: st }: MergeSummary): string {
  const taken = p.added + p.updated;
  const parts = [
    taken
      ? `${plural(taken, 'Eintrag', 'Einträge')} aus der Sicherung übernommen (${p.added} neu, ${p.updated} aktueller)`
      : 'Keine neueren Einträge in der Sicherung',
    `${plural(p.unchanged, 'Eintrag war', 'Einträge waren')} hier schon aktuell`,
  ];
  const records = h.added + h.improved;
  if (records) parts.push(`${plural(records, 'Rekord', 'Rekorde')} übernommen`);
  if (st.updated) parts.push(`${plural(st.updated, 'Eselsbrücke/Liste', 'Eselsbrücken/Listen')} aktualisiert`);
  return `Zusammengeführt: ${parts.join(', ')}.`;
}
