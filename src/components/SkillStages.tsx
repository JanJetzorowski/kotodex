import { percent, relativeDay, STAGE_NAMES } from '../pages/kanadex/labels';
import { effectiveStage, isGolden, SKILL_LABEL, SKILLS, type Skill } from '../services/progress';
import type { Progress } from '../types';
import type { SkillMaps } from '../lib/useSkillProgress';

/** Progress of one kanji or word in both skills. */
export type SkillPair = Partial<Record<Skill, Progress>>;

export const pairOf = (maps: SkillMaps, id: string): SkillPair => ({ meaning: maps.meaning.get(id), reading: maps.reading.get(id) });

/** Dex stage per skill (Bedeutung / Lesung) with practice stats – detail sheets of kanji and words. */
export function SkillStages({ progress }: { progress: SkillPair }) {
  const now = Date.now();
  return (
    <div class="word-progress skill-stages">
      {SKILLS.map((skill) => {
        const p = progress[skill];
        const stage = effectiveStage(p, now);
        return (
          <div class="skill-row" key={skill} data-skill={skill}>
            <span class={`dex-swatch stage-${stage}`} aria-hidden="true" />
            <span class="small skill-name">{SKILL_LABEL[skill]}</span>
            <span class="small">
              {p?.seen
                ? <><strong>{STAGE_NAMES[stage]}</strong>{isGolden(p, now) && ' ★'} · {p.seen}× geübt · Fehlerquote {percent(p.wrong, p.seen)} · zuletzt {relativeDay(p.lastSeen, now)}</>
                : <span class="muted">noch nicht geübt</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Setup hint: which Dex skill a direction trains. */
export function SkillHint({ skill }: { skill: Skill }) {
  return <p class="small muted skill-hint" data-skill={skill}>Zählt im Dex für die <strong>{SKILL_LABEL[skill]}</strong>.</p>;
}
