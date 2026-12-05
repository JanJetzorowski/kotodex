// Kanjidex / Kanji-Übersicht: every kanji as a grid (kanji + meaning, coloured by Dex stage or error rate),
// by JLPT level, all Jōyō kanji or all kanji; grouped by chapter, frequency or stroke count.
// Tap → detail sheet with previous/next in the current order; "Lernkarten" starts the selection as flashcards.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { ErrorBox, Loading, Segmented } from '../../components/ui';
import { chaptersFor } from '../../data/chapters';
import { loadAllKanji } from '../../data/kanji';
import { loadAllWords } from '../../data/words';
import { navigate } from '../../lib/router';
import { useAsync } from '../../lib/useAsync';
import { useSkillProgress } from '../../lib/useSkillProgress';
import { BLOCK_SIZE, storageKey, type CardsConfig } from '../../modes/cards/config';
import { blockCount, frequencyBlock, isJoyo } from '../../modes/cards/deck';
import { KANJI_CHAPTERS } from '../../modes/kanji-quiz/config';
import { effectiveStage, isGolden, SKILL_LABEL } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Kanji, Stage, Word } from '../../types';
import { pairOf } from '../../components/SkillStages';
import { bothSkills, DEX_VIEW_OPTIONS, viewSkill, type DexView } from '../dexView';
import { HEAT_LABELS, percent, STAGE_NAMES } from '../kanadex/labels';
import { heatBucket } from '../kanadex/layout';
import { KanjiDetail } from './KanjiDetail';

type View = DexView;
export type Selection = number | 'joyo' | 'all';
export type Sort = 'chapter' | 'freq' | 'strokes';
interface Prefs { sel: Selection; sort: Sort; view: View; }
const PREFS_KEY = 'kanjidex.prefs';
const selectionLabel = (sel: Selection) => (sel === 'all' ? 'Alle Kanji' : sel === 'joyo' ? 'Jōyō' : `N${sel}`);

export interface Group { key: string; title: string; items: Kanji[]; }

/** Groups shown as collapsible sections, in display order (also the order for previous/next). */
export function buildGroups(kanji: Kanji[], levels: number[], sel: Selection, sort: Sort): Group[] {
  const pool = sel === 'all' ? kanji : sel === 'joyo' ? kanji.filter(isJoyo) : kanji.filter((k) => k.jlpt === sel);
  const out: Group[] = [];
  if (sort === 'chapter') {
    for (const l of typeof sel === 'number' ? [sel] : levels) {
      for (const c of chaptersFor(kanji, l, KANJI_CHAPTERS)) {
        const items = sel === 'joyo' ? c.words.filter(isJoyo) : c.words;
        if (items.length) out.push({ key: `c${l}-${c.index}`, title: typeof sel === 'number' ? `Kapitel ${c.index}` : `N${l} · Kapitel ${c.index}`, items });
      }
    }
    const extra = pool.filter((k) => !k.jlpt); // file order = most frequent first
    for (let i = 0; i < extra.length; i += KANJI_CHAPTERS.size) {
      out.push({ key: `x${i}`, title: `Ohne JLPT-Level · Teil ${i / KANJI_CHAPTERS.size + 1}`, items: extra.slice(i, i + KANJI_CHAPTERS.size) });
    }
    return out;
  }
  if (sort === 'freq') {
    // The same blocks of 20 as in the flashcards ("Häufigkeits-Block"), so both always match.
    for (let b = 1; b <= blockCount(pool.length); b++) {
      const items = frequencyBlock(pool, b);
      const from = (b - 1) * BLOCK_SIZE + 1;
      const range = `${from}–${from + items.length - 1}`;
      out.push({ key: `f${b}`, title: items.some((k) => k.freq) ? `Häufigste ${range}` : `Selten (ohne Häufigkeitsrang) ${range}`, items });
    }
    return out;
  }
  const byStrokes = new Map<number, Kanji[]>();
  for (const k of pool) byStrokes.set(k.strokes, [...(byStrokes.get(k.strokes) ?? []), k]);
  for (const n of [...byStrokes.keys()].sort((a, b) => a - b)) {
    out.push({ key: `s${n}`, title: `${n} ${n === 1 ? 'Strich' : 'Striche'}`, items: byStrokes.get(n)!.sort((a, b) => (a.freq ?? 1e9) - (b.freq ?? 1e9)) });
  }
  return out;
}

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
  const [prefs, setPrefs] = useState<Prefs>({ sel: focused ? (focused.jlpt ?? (isJoyo(focused) ? 'joyo' : 'all')) : levels[0], sort: 'chapter', view: 'dex' });
  const [selected, setSelected] = useState<Kanji | null>(focused ?? null);
  const maps = useSkillProgress('kanji');
  const skill = viewSkill(prefs.view);
  const progress = maps[skill];
  const now = Date.now();

  const groups = useMemo(() => buildGroups(kanji, levels, prefs.sel, prefs.sort), [kanji, levels, prefs.sel, prefs.sort]);
  const ordered = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const [open, setOpen] = useState<Set<string>>(new Set());
  // First group open; with a deep link the group of the focused kanji.
  useEffect(() => {
    const target = focused ? groups.find((g) => g.items.includes(focused)) : undefined;
    setOpen(new Set([(target ?? groups[0])?.key].filter(Boolean) as string[]));
  }, [groups]);

  useEffect(() => {
    if (focused) return; // a deep link decides the selection
    getValue<Partial<Prefs> & { level?: number }>(PREFS_KEY, {}).then((p) => setPrefs((cur) => {
      const sel = p.sel ?? p.level ?? cur.sel; // older versions stored { level }
      const valid = typeof sel === 'number' ? levels.includes(sel) : sel === 'all' || sel === 'joyo';
      return { sel: valid ? sel : levels[0], sort: p.sort ?? cur.sort, view: p.view ?? cur.view };
    }));
  }, []);
  const update = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    void setValue(PREFS_KEY, next);
  };

  /** Whole selection, or one group (exactly its kanji, whatever the grouping) → flashcard setup. */
  async function openCards(group?: Group) {
    const stored = await getValue<Partial<CardsConfig>>(storageKey('kanji'), {});
    const patch: Partial<CardsConfig> = group
      ? { source: 'custom', custom: { label: `${selectionLabel(prefs.sel)} · ${group.title}`, ids: group.items.map((k) => k.id) } }
      : typeof prefs.sel === 'number'
        ? { source: 'levels', levels: [prefs.sel] }
        : { source: prefs.sel, block: 'all' };
    await setValue(storageKey('kanji'), { ...stored, ...patch, order: prefs.sort, skill } satisfies Partial<CardsConfig>);
    navigate('/kanji/cards');
  }

  const counts: Record<Stage, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  let seen = 0;
  let wrong = 0;
  for (const k of ordered) {
    counts[effectiveStage(progress.get(k.id), now)]++;
    const both = bothSkills(maps, k.id);
    seen += both.seen;
    wrong += both.wrong;
  }
  const order: Stage[] = [4, 3, 2, 1];
  const toggle = (key: string) => setOpen((cur) => {
    const next = new Set(cur);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const pos = selected ? ordered.indexOf(selected) : -1;

  return (
    <>
      <div class="dex-controls">
        <Segmented<Selection>
          label="Auswahl"
          options={[...levels.map((l) => ({ value: l, label: `N${l}` })), { value: 'joyo' as const, label: 'Jōyō' }, { value: 'all' as const, label: 'Alle' }]}
          value={prefs.sel}
          onChange={(sel) => update({ sel })}
        />
        <Segmented<Sort>
          label="Sortierung"
          options={[{ value: 'chapter', label: 'Kapitel' }, { value: 'freq', label: 'Häufigkeit' }, { value: 'strokes', label: 'Striche' }]}
          value={prefs.sort}
          onChange={(sort) => update({ sort })}
        />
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
              <span><strong>{ordered.length - counts[0]}</strong> / {ordered.length} gesammelt</span>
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
              <span class="muted">{ordered.length - counts[0]} / {ordered.length} geübt</span>
            </div>
            <ul class="dex-legend">
              <li><span class="dex-swatch heat-none" aria-hidden="true" />nicht geübt</li>
              {([0, 1, 2, 3, 4] as const).map((b) => <li key={b}><span class={`dex-swatch heat-${b}`} aria-hidden="true" />{HEAT_LABELS[b]}</li>)}
            </ul>
          </>
        )}
        <button class="btn kd-cards-btn" onClick={() => openCards()} disabled={!ordered.length}>Alle {ordered.length} als Lernkarten</button>
      </div>

      {groups.map((g) => {
        const learned = g.items.filter((k) => effectiveStage(progress.get(k.id), now) >= 2).length;
        const isOpen = open.has(g.key);
        return (
          <section class="wd-chapter" key={g.key}>
            <button class="wd-chapter-head" aria-expanded={isOpen} onClick={() => toggle(g.key)}>
              <span class="wd-chevron" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
              <strong>{g.title}</strong>
              <span class="level-bar" aria-hidden="true"><i style={{ transform: `scaleX(${learned / g.items.length})` }} /></span>
              <span class="small muted">{learned} / {g.items.length}</span>
            </button>
            {isOpen && (
              <div class="dex-grid cols-5 kd-grid">
                {g.items.map((k) => {
                  const p = progress.get(k.id);
                  const stage = effectiveStage(p, now);
                  const golden = isGolden(p, now);
                  const heat = bothSkills(maps, k.id);
                  const cls = prefs.view !== 'heat' ? `stage-${stage}${golden ? ' golden' : ''}` : !heat.seen ? 'heat-none' : `heat-${heatBucket(heat.wrong, heat.seen)}`;
                  return (
                    <button key={k.id} class={`dex-cell kd-cell ${cls}`} onClick={() => setSelected(k)} aria-label={`${k.char}, ${k.meaningsDe[0] ?? k.meaningsEn[0] ?? ''}, ${SKILL_LABEL[skill]} ${STAGE_NAMES[stage]}`}>
                      {golden && prefs.view !== 'heat' && <span class="dex-star" aria-hidden="true">★</span>}
                      <span class="kd-cell-char jp" lang="ja">{k.char}</span>
                      <span class="dex-sub">{prefs.view === 'heat' && heat.seen ? percent(heat.wrong, heat.seen) : (k.meaningsDe[0] ?? k.meaningsEn[0] ?? '')}</span>
                    </button>
                  );
                })}
                <button class="btn btn-small kd-group-cards" onClick={() => openCards(g)}>Diese {g.items.length} als Lernkarten</button>
              </div>
            )}
          </section>
        );
      })}

      {selected && (
        <KanjiDetail
          k={selected}
          kanjiByChar={kanjiByChar}
          wordsById={wordsById}
          progress={pairOf(maps, selected.id)}
          skill={skill}
          nav={pos >= 0 ? { index: pos, total: ordered.length, prev: ordered[pos - 1], next: ordered[pos + 1] } : undefined}
          onSelect={setSelected}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
