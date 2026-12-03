import { useEffect, useMemo, useState } from 'preact/hooks';
import { ErrorBox, Loading, PageHeader, Segmented } from '../../components/ui';
import { loadKana } from '../../data/kana';
import { db } from '../../db';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { effectiveStage, isGolden } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Kana, KanaScript, Progress, Stage } from '../../types';
import { KanaDetail } from './KanaDetail';
import { HEAT_LABELS, percent, STAGE_NAMES } from './labels';
import { buildSections, heatBucket } from './layout';

type View = 'dex' | 'heat';
interface Prefs { script: KanaScript; view: View; }
const PREFS_KEY = 'kanadex.prefs';

export function KanadexPage() {
  const kana = useAsync(loadKana, []);
  if (kana.status === 'loading') return <Loading />;
  if (kana.status === 'error') return <ErrorBox error={kana.error} />;
  return <Kanadex all={kana.value} />;
}

function Kanadex({ all }: { all: Kana[] }) {
  const [prefs, setPrefs] = useState<Prefs>({ script: 'hira', view: 'dex' });
  const [selected, setSelected] = useState<Kana | null>(null);
  const rows = useLiveQuery(() => db.progress.where('type').equals('kana').toArray(), [], [] as Progress[]);
  const progress = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);
  const now = Date.now();

  useEffect(() => { getValue<Partial<Prefs>>(PREFS_KEY, {}).then((p) => setPrefs((cur) => ({ ...cur, ...p }))); }, []);
  const update = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    void setValue(PREFS_KEY, next);
  };

  const sections = useMemo(() => buildSections(all, prefs.script), [all, prefs.script]);
  const items = useMemo(() => all.filter((k) => k.script === prefs.script), [all, prefs.script]);

  return (
    <>
      <PageHeader title="Kanadex" subtitle="Deine Kana-Sammlung. Antippen für Details." />
      <div class="dex-controls">
        <Segmented<KanaScript>
          options={[{ value: 'hira', label: 'Hiragana' }, { value: 'kata', label: 'Katakana' }]}
          value={prefs.script}
          onChange={(script) => update({ script })}
        />
        <Segmented<View>
          options={[{ value: 'dex', label: 'Dex-Stufen' }, { value: 'heat', label: 'Fehler-Heatmap' }]}
          value={prefs.view}
          onChange={(view) => update({ view })}
        />
      </div>

      {prefs.view === 'dex'
        ? <DexSummary items={items} progress={progress} now={now} />
        : <HeatSummary items={items} progress={progress} />}

      {sections.map((s) => (
        <section class="dex-section" key={s.id}>
          <h2 class="section-title">{s.title}</h2>
          <div class={`dex-grid cols-${s.columns}`} role="grid" aria-label={s.title}>
            {s.rows.flatMap((row, r) => row.map((k, c) => k
              ? <DexCell key={k.id} k={k} p={progress.get(k.id)} view={prefs.view} now={now} onSelect={setSelected} />
              : <div key={`${r}-${c}`} class="dex-cell empty" aria-hidden="true" />))}
          </div>
        </section>
      ))}

      <p class="muted small pad-top">Kanjidex und Wörterdex folgen in einer späteren Version.</p>

      {selected && (
        <KanaDetail k={selected} all={all} progress={progress} now={now} onClose={() => setSelected(null)} />
      )}
    </>
  );
}

function DexCell(props: { k: Kana; p: Progress | undefined; view: View; now: number; onSelect: (k: Kana) => void }) {
  const { k, p, view, now } = props;
  const stage = effectiveStage(p, now);
  const golden = isGolden(p, now);
  let cls: string;
  let sub: string;
  let label: string;
  if (view === 'dex') {
    cls = `stage-${stage}${golden ? ' golden' : ''}`;
    sub = k.romaji[0];
    label = `${k.char}, ${k.romaji[0]}, Stufe ${STAGE_NAMES[stage]}${golden ? ', golden' : ''}`;
  } else if (!p?.seen) {
    cls = 'heat-none';
    sub = '–';
    label = `${k.char}, ${k.romaji[0]}, noch nicht geübt`;
  } else {
    cls = `heat-${heatBucket(p.wrong, p.seen)}`;
    sub = percent(p.wrong, p.seen);
    label = `${k.char}, ${k.romaji[0]}, Fehlerquote ${sub}`;
  }
  return (
    <button class={`dex-cell ${cls}`} onClick={() => props.onSelect(k)} aria-label={label} role="gridcell">
      {golden && view === 'dex' && <span class="dex-star" aria-hidden="true">★</span>}
      <span class="dex-char jp" lang="ja">{k.char}</span>
      <span class="dex-sub">{sub}</span>
    </button>
  );
}

function DexSummary({ items, progress, now }: { items: Kana[]; progress: Map<string, Progress>; now: number }) {
  const counts: Record<Stage, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  let golden = 0;
  for (const k of items) {
    const p = progress.get(k.id);
    counts[effectiveStage(p, now)]++;
    if (isGolden(p, now)) golden++;
  }
  const total = items.length;
  const order: Stage[] = [4, 3, 2, 1];
  return (
    <div class="card dex-summary">
      <div class="dex-summary-head">
        <span><strong>{total - counts[0]}</strong> / {total} gesammelt</span>
        <span class="muted">{counts[4]} gemeistert</span>
      </div>
      <div class="dex-bar" role="img" aria-label={order.map((s) => `${STAGE_NAMES[s]}: ${counts[s]}`).join(', ') + `, neu: ${counts[0]}`}>
        {order.filter((s) => counts[s] > 0).map((s) => (
          <span key={s} class={`dex-bar-seg stage-${s}`} style={{ flexGrow: counts[s] }} title={`${STAGE_NAMES[s]}: ${counts[s]}`} />
        ))}
        {counts[0] > 0 && <span class="dex-bar-rest" style={{ flexGrow: counts[0] }} title={`neu: ${counts[0]}`} />}
      </div>
      <ul class="dex-legend">
        {order.map((s) => (
          <li key={s}><span class={`dex-swatch stage-${s}`} aria-hidden="true" />{STAGE_NAMES[s]} <strong>{counts[s]}</strong></li>
        ))}
        <li><span class="dex-swatch stage-0" aria-hidden="true" />neu <strong>{counts[0]}</strong></li>
        {golden > 0 && <li><span class="dex-star-inline" aria-hidden="true">★</span>golden <strong>{golden}</strong></li>}
      </ul>
    </div>
  );
}

function HeatSummary({ items, progress }: { items: Kana[]; progress: Map<string, Progress> }) {
  let seen = 0;
  let wrong = 0;
  let practiced = 0;
  for (const k of items) {
    const p = progress.get(k.id);
    if (!p?.seen) continue;
    practiced++;
    seen += p.seen;
    wrong += p.wrong;
  }
  return (
    <div class="card dex-summary">
      <div class="dex-summary-head">
        <span>Fehlerquote gesamt <strong>{percent(wrong, seen)}</strong></span>
        <span class="muted">{practiced} / {items.length} geübt</span>
      </div>
      <ul class="dex-legend">
        <li><span class="dex-swatch heat-none" aria-hidden="true" />nicht geübt</li>
        {([0, 1, 2, 3, 4] as const).map((b) => (
          <li key={b}><span class={`dex-swatch heat-${b}`} aria-hidden="true" />{HEAT_LABELS[b]}</li>
        ))}
      </ul>
    </div>
  );
}
