import { useEffect, useState } from 'preact/hooks';
import { ErrorBox, Loading, Segmented } from '../../components/ui';
import { chaptersFor } from '../../data/chapters';
import { loadAllWords, type WordsMeta } from '../../data/words';
import { useAsync } from '../../lib/useAsync';
import { useSkillProgress, type SkillMaps } from '../../lib/useSkillProgress';
import { effectiveStage, isGolden, SKILL_LABEL } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Progress, Stage, Word } from '../../types';
import { pairOf } from '../../components/SkillStages';
import { bothSkills, DEX_VIEW_OPTIONS, viewSkill, type DexView } from '../dexView';
import { WordDetail } from '../dictionary/WordDetail';
import { HEAT_LABELS, percent, STAGE_NAMES } from '../kanadex/labels';
import { heatBucket } from '../kanadex/layout';

type View = DexView;
interface Prefs { level: number; view: View; }
const PREFS_KEY = 'wordsdex.prefs';

export function WordsdexPage() {
  const data = useAsync(loadAllWords, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <Wordsdex meta={data.value.meta} words={data.value.words} />;
}

function Wordsdex({ meta, words }: { meta: WordsMeta; words: Word[] }) {
  const [prefs, setPrefs] = useState<Prefs>({ level: meta.levels[0], view: 'dex' });
  const [open, setOpen] = useState<Set<number>>(new Set([1]));
  const [selected, setSelected] = useState<Word | null>(null);
  const maps = useSkillProgress('word');
  const skill = viewSkill(prefs.view);
  const progress = maps[skill];
  const now = Date.now();

  useEffect(() => {
    getValue<Partial<Prefs>>(PREFS_KEY, {}).then((p) => setPrefs((cur) => {
      const next = { ...cur, ...p };
      return (meta.levels as number[]).includes(next.level) ? next : { ...next, level: meta.levels[0] };
    }));
  }, []);
  const update = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    void setValue(PREFS_KEY, next);
    if (patch.level !== undefined) setOpen(new Set([1]));
  };

  const chapters = chaptersFor(words, prefs.level);
  const all = chapters.flatMap((c) => c.words);
  const counts: Record<Stage, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  let golden = 0;
  let seen = 0;
  let wrong = 0;
  for (const w of all) {
    const p = progress.get(w.id);
    counts[effectiveStage(p, now)]++;
    if (isGolden(p, now)) golden++;
    const both = bothSkills(maps, w.id);
    seen += both.seen;
    wrong += both.wrong;
  }
  const order: Stage[] = [4, 3, 2, 1];
  const toggle = (i: number) => setOpen((cur) => {
    const next = new Set(cur);
    if (next.has(i)) next.delete(i); else next.add(i);
    return next;
  });

  return (
    <>
      <div class="dex-controls">
        {meta.levels.length > 1 && (
          <Segmented<number> options={meta.levels.map((l) => ({ value: l, label: `N${l}` }))} value={prefs.level} onChange={(level) => update({ level })} />
        )}
        <Segmented<View>
          label="Anzeige"
          options={DEX_VIEW_OPTIONS}
          value={prefs.view}
          onChange={(view) => update({ view })}
        />
      </div>

      <div class="card dex-summary">
        {prefs.view !== 'heat' ? (
          <>
            <div class="dex-summary-head">
              <span><strong>{all.length - counts[0]}</strong> / {all.length} gesammelt</span>
              <span class="muted">{counts[2] + counts[3] + counts[4]} gelernt</span>
            </div>
            <div class="dex-bar" role="img" aria-label={order.map((s) => `${STAGE_NAMES[s]}: ${counts[s]}`).join(', ') + `, neu: ${counts[0]}`}>
              {order.filter((s) => counts[s] > 0).map((s) => (
                <span key={s} class={`dex-bar-seg stage-${s}`} style={{ flexGrow: counts[s] }} title={`${STAGE_NAMES[s]}: ${counts[s]}`} />
              ))}
              {counts[0] > 0 && <span class="dex-bar-rest" style={{ flexGrow: counts[0] }} title={`neu: ${counts[0]}`} />}
            </div>
            <ul class="dex-legend">
              {order.map((s) => <li key={s}><span class={`dex-swatch stage-${s}`} aria-hidden="true" />{STAGE_NAMES[s]} <strong>{counts[s]}</strong></li>)}
              <li><span class="dex-swatch stage-0" aria-hidden="true" />neu <strong>{counts[0]}</strong></li>
              {golden > 0 && <li><span class="dex-star-inline" aria-hidden="true">★</span>golden <strong>{golden}</strong></li>}
            </ul>
          </>
        ) : (
          <>
            <div class="dex-summary-head">
              <span>Fehlerquote gesamt <strong>{percent(wrong, seen)}</strong></span>
              <span class="muted">{all.length - counts[0]} / {all.length} geübt</span>
            </div>
            <ul class="dex-legend">
              <li><span class="dex-swatch heat-none" aria-hidden="true" />nicht geübt</li>
              {([0, 1, 2, 3, 4] as const).map((b) => <li key={b}><span class={`dex-swatch heat-${b}`} aria-hidden="true" />{HEAT_LABELS[b]}</li>)}
            </ul>
          </>
        )}
      </div>

      {chapters.map((c) => {
        const learned = c.words.filter((w) => effectiveStage(progress.get(w.id), now) >= 2).length;
        const isOpen = open.has(c.index);
        return (
          <section class="wd-chapter" key={`${prefs.level}-${c.index}`}>
            <button class="wd-chapter-head" aria-expanded={isOpen} onClick={() => toggle(c.index)}>
              <span class="wd-chevron" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
              <strong>Kapitel {c.index}</strong>
              <span class="level-bar" aria-hidden="true"><i style={{ transform: `scaleX(${learned / c.words.length})` }} /></span>
              <span class="small muted">{learned} / {c.words.length}</span>
            </button>
            {isOpen && (
              <div class="wd-grid">
                {c.words.map((w) => <WordTile key={w.id} w={w} maps={maps} view={prefs.view} now={now} onSelect={setSelected} />)}
              </div>
            )}
          </section>
        );
      })}

      {selected && <WordDetail w={selected} meta={meta} progress={pairOf(maps, selected.id)} onClose={() => setSelected(null)} />}
    </>
  );
}

function WordTile({ w, maps, view, now, onSelect }: { w: Word; maps: SkillMaps; view: View; now: number; onSelect: (w: Word) => void }) {
  const skill = viewSkill(view);
  const p: Progress | undefined = maps[skill].get(w.id);
  const heat = bothSkills(maps, w.id);
  const stage = effectiveStage(p, now);
  const golden = isGolden(p, now);
  const main = w.kanji && !w.usuallyKana ? w.kanji : w.kana;
  const sub = w.kanji && !w.usuallyKana ? w.kana : '';
  let cls: string;
  let label: string;
  if (view !== 'heat') {
    cls = `stage-${stage}${golden ? ' golden' : ''}`;
    label = `${main}, ${SKILL_LABEL[skill]} ${STAGE_NAMES[stage]}`;
  } else if (!heat.seen) {
    cls = 'heat-none';
    label = `${main}, noch nicht geübt`;
  } else {
    cls = `heat-${heatBucket(heat.wrong, heat.seen)}`;
    label = `${main}, Fehlerquote ${percent(heat.wrong, heat.seen)}`;
  }
  return (
    <button class={`dex-cell wd-tile ${cls}`} onClick={() => onSelect(w)} aria-label={label}>
      {golden && view !== 'heat' && <span class="dex-star" aria-hidden="true">★</span>}
      <span class="wd-main jp" lang="ja">{main}</span>
      <span class="dex-sub jp" lang="ja">{view === 'heat' && heat.seen ? percent(heat.wrong, heat.seen) : sub}</span>
    </button>
  );
}
