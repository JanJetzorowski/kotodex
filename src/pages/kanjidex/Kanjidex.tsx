import { useEffect, useMemo, useState } from 'preact/hooks';
import { ErrorBox, Loading, Segmented } from '../../components/ui';
import { chaptersFor } from '../../data/chapters';
import { loadAllKanji } from '../../data/kanji';
import { loadAllWords } from '../../data/words';
import { db } from '../../db';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { effectiveStage, isGolden } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Kanji, Progress, Stage, Word } from '../../types';
import { KANJI_CHAPTERS } from '../../modes/kanji-quiz/config';
import { HEAT_LABELS, percent, STAGE_NAMES } from '../kanadex/labels';
import { heatBucket } from '../kanadex/layout';
import { KanjiDetail } from './KanjiDetail';

type View = 'dex' | 'heat';
interface Prefs { level: number; view: View; }
const PREFS_KEY = 'kanjidex.prefs';

export function KanjidexPage({ focus }: { focus?: string }) {
  const data = useAsync(async () => {
    const [k, w] = await Promise.all([loadAllKanji(), loadAllWords()]);
    return { kanji: k.kanji, levels: k.meta.levels, words: w.words };
  }, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <Kanjidex kanji={data.value.kanji} levels={data.value.levels} words={data.value.words} focus={focus} />;
}

function Kanjidex({ kanji, levels, words, focus }: { kanji: Kanji[]; levels: number[]; words: Word[]; focus?: string }) {
  const kanjiByChar = useMemo(() => new Map(kanji.map((k) => [k.char, k])), [kanji]);
  const wordsById = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const focused = focus ? kanjiByChar.get(focus) : undefined;
  const [prefs, setPrefs] = useState<Prefs>({ level: focused?.jlpt ?? levels[0], view: 'dex' });
  const [open, setOpen] = useState<Set<number>>(new Set([1]));
  const [selected, setSelected] = useState<Kanji | null>(focused ?? null);
  const rows = useLiveQuery(() => db.progress.where('type').equals('kanji').toArray(), [], [] as Progress[]);
  const progress = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);
  const now = Date.now();

  useEffect(() => {
    if (focused) return; // a deep link decides the level
    getValue<Partial<Prefs>>(PREFS_KEY, {}).then((p) => setPrefs((cur) => {
      const next = { ...cur, ...p };
      return levels.includes(next.level) ? next : { ...next, level: levels[0] };
    }));
  }, []);
  const update = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    void setValue(PREFS_KEY, next);
    if (patch.level !== undefined) setOpen(new Set([1]));
  };

  const chapters = chaptersFor(kanji, prefs.level, KANJI_CHAPTERS);
  const all = chapters.flatMap((c) => c.words);
  const counts: Record<Stage, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  let seen = 0;
  let wrong = 0;
  for (const k of all) {
    const p = progress.get(k.id);
    counts[effectiveStage(p, now)]++;
    seen += p?.seen ?? 0;
    wrong += p?.wrong ?? 0;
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
        <Segmented<number> options={levels.map((l) => ({ value: l, label: `N${l}` }))} value={prefs.level} onChange={(level) => update({ level })} />
        <Segmented<View>
          options={[{ value: 'dex', label: 'Dex-Stufen' }, { value: 'heat', label: 'Fehler-Heatmap' }]}
          value={prefs.view}
          onChange={(view) => update({ view })}
        />
      </div>

      <div class="card dex-summary">
        {prefs.view === 'dex' ? (
          <>
            <div class="dex-summary-head">
              <span><strong>{all.length - counts[0]}</strong> / {all.length} gesammelt</span>
              <span class="muted">{counts[2] + counts[3] + counts[4]} gelernt</span>
            </div>
            <div class="dex-bar" role="img" aria-label={order.map((s) => `${STAGE_NAMES[s]}: ${counts[s]}`).join(', ') + `, neu: ${counts[0]}`}>
              {order.filter((s) => counts[s] > 0).map((s) => <span key={s} class={`dex-bar-seg stage-${s}`} style={{ flexGrow: counts[s] }} title={`${STAGE_NAMES[s]}: ${counts[s]}`} />)}
              {counts[0] > 0 && <span class="dex-bar-rest" style={{ flexGrow: counts[0] }} title={`neu: ${counts[0]}`} />}
            </div>
            <ul class="dex-legend">
              {order.map((s) => <li key={s}><span class={`dex-swatch stage-${s}`} aria-hidden="true" />{STAGE_NAMES[s]} <strong>{counts[s]}</strong></li>)}
              <li><span class="dex-swatch stage-0" aria-hidden="true" />neu <strong>{counts[0]}</strong></li>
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
        const learned = c.words.filter((k) => effectiveStage(progress.get(k.id), now) >= 2).length;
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
              <div class="dex-grid cols-5 kd-grid">
                {c.words.map((k) => {
                  const p = progress.get(k.id);
                  const stage = effectiveStage(p, now);
                  const golden = isGolden(p, now);
                  const cls = prefs.view === 'dex' ? `stage-${stage}${golden ? ' golden' : ''}` : !p?.seen ? 'heat-none' : `heat-${heatBucket(p.wrong, p.seen)}`;
                  return (
                    <button key={k.id} class={`dex-cell kd-cell ${cls}`} onClick={() => setSelected(k)} aria-label={`${k.char}, ${k.meaningsDe[0] ?? k.meaningsEn[0] ?? ''}, Stufe ${STAGE_NAMES[stage]}`}>
                      {golden && prefs.view === 'dex' && <span class="dex-star" aria-hidden="true">★</span>}
                      <span class="kd-cell-char jp" lang="ja">{k.char}</span>
                      <span class="dex-sub">{prefs.view === 'heat' && p?.seen ? percent(p.wrong, p.seen) : (k.meaningsDe[0] ?? k.meaningsEn[0] ?? '')}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}

      {selected && (
        <KanjiDetail k={selected} kanjiByChar={kanjiByChar} wordsById={wordsById} progress={progress.get(selected.id)} onSelect={setSelected} onClose={() => setSelected(null)} />
      )}
    </>
  );
}
