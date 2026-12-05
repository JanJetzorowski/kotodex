import type { SkillMaps } from '../lib/useSkillProgress';
import { effectiveStage } from '../services/progress';

export interface LevelRow { level: number; total: number; meaning: number; reading: number; }

/** Items per JLPT level with how many are "gelernt" (stage ≥ 2) in each skill. */
export function levelRows<T extends { id: string; jlpt?: number }>(items: T[], levels: number[], maps: SkillMaps, now = Date.now()): LevelRow[] {
  return levels.map((level) => {
    const list = items.filter((it) => it.jlpt === level);
    const learned = (m: SkillMaps['meaning']) => list.filter((it) => effectiveStage(m.get(it.id), now) >= 2).length;
    return { level, total: list.length, meaning: learned(maps.meaning), reading: learned(maps.reading) };
  });
}

/** Level overview of the Kanji and Wörter tabs: one bar for the meaning, one for the reading. */
export function LevelOverview({ rows, href, linkLabel }: { rows: LevelRow[]; href: string; linkLabel: string }) {
  const scale = (n: number, total: number) => ({ transform: `scaleX(${total ? n / total : 0})` });
  return (
    <div class="card level-overview">
      {rows.map((l) => (
        <div key={l.level} class="level-row" role="img" aria-label={`N${l.level}: Bedeutung ${l.meaning}, Lesung ${l.reading} von ${l.total} gelernt`}>
          <span class="pill">N{l.level}</span>
          <span class="level-bars" aria-hidden="true">
            <span class="level-bar"><i style={scale(l.meaning, l.total)} /></span>
            <span class="level-bar reading"><i style={scale(l.reading, l.total)} /></span>
          </span>
          <span class="small muted" aria-hidden="true">{l.meaning} · {l.reading} / {l.total}</span>
        </div>
      ))}
      <div class="level-legend small muted">
        <span><i class="lg-meaning" aria-hidden="true" />Bedeutung</span>
        <span><i class="lg-reading" aria-hidden="true" />Lesung</span>
        <span>gelernt</span>
        <a href={href}>{linkLabel}</a>
      </div>
    </div>
  );
}
