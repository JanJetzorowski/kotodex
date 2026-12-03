import { useMemo, useState } from 'preact/hooks';
import { db } from '../../db';
import { useLiveQuery } from '../../lib/useLiveQuery';
import type { Progress } from '../../types';
import { ErrorBox, Loading, PageHeader } from '../../components/ui';
import { loadAllWords, type WordsMeta } from '../../data/words';
import { useAsync } from '../../lib/useAsync';
import type { Word } from '../../types';
import { Headword } from './Ruby';
import { primaryDe } from '../../data/wordMeaning';
import { buildIndex, search, sortByReading } from './search';
import { WordDetail } from './WordDetail';

const PAGE = 50;

export function DictionaryPage() {
  const data = useAsync(loadAllWords, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <Dictionary meta={data.value.meta} words={data.value.words} />;
}

function Dictionary({ meta, words }: { meta: WordsMeta; words: Word[] }) {
  const [query, setQuery] = useState('');
  /** Selected JLPT levels; empty = all. */
  const [levels, setLevels] = useState<number[]>([]);
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<Word | null>(null);

  const index = useMemo(() => buildIndex(words), [words]);
  const progressRows = useLiveQuery(() => db.progress.where('type').equals('word').toArray(), [], [] as Progress[]);
  const progress = useMemo(() => new Map(progressRows.map((p) => [p.itemId, p])), [progressRows]);
  const all = useMemo(() => sortByReading(index), [index]);
  const results = useMemo(() => {
    const list = query.trim() ? search(index, query) : all;
    return levels.length ? list.filter((w) => levels.includes(w.jlpt)) : list;
  }, [index, all, query, levels]);
  const toggleLevel = (l: number) => {
    const next = levels.includes(l) ? levels.filter((x) => x !== l) : [...levels, l];
    setLevels(next.length === meta.levels.length ? [] : next); // every level picked = "Alle"
    setLimit(PAGE);
  };

  const levelText = meta.levels.map((l) => `N${l}`).join(', ');

  return (
    <>
      <PageHeader title="Wörterbuch" subtitle={`${levelText} · ${words.length} Wörter`} />

      <div class="dict-search">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2.2" /><path d="M20 20l-3.5-3.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellcheck={false}
          placeholder="taberu, たべる, 食べる, essen, eat …"
          aria-label="Suchen"
          value={query}
          onInput={(e) => { setQuery(e.currentTarget.value); setLimit(PAGE); }}
        />
        {query && (
          <button class="dict-clear" onClick={() => setQuery('')} aria-label="Suche löschen">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
          </button>
        )}
      </div>

      {meta.levels.length > 1 && (
        <div class="chip-row" role="group" aria-label="JLPT-Level (mehrere wählbar)">
          <button aria-pressed={!levels.length} class={`chip ${!levels.length ? 'active' : ''}`} onClick={() => { setLevels([]); setLimit(PAGE); }}>
            Alle
          </button>
          {meta.levels.map((l) => (
            <button key={l} aria-pressed={levels.includes(l)} class={`chip ${levels.includes(l) ? 'active' : ''}`} onClick={() => toggleLevel(l)}>
              N{l}
            </button>
          ))}
        </div>
      )}

      <p class="muted small dict-count" aria-live="polite">
        {query.trim()
          ? `${results.length} Treffer`
          : `${levels.length ? [...levels].sort((a, b) => b - a).map((l) => `N${l}`).join(' + ') : 'Alle Wörter'} (${results.length}), nach Lesung sortiert`}
      </p>

      {results.length === 0 && query.trim() && (
        <div class="card"><p class="small" style={{ margin: 0 }}>Nichts gefunden. Probier Romaji (z. B. „taberu“), Kana, Kanji oder ein deutsches/englisches Wort.</p></div>
      )}

      <ul class="dict-list">
        {results.slice(0, limit).map((w) => (
          <li key={w.id}>
            <button class="dict-item" onClick={() => setSelected(w)}>
              <span class="dict-head">
                <span class="dict-word"><Headword w={w} /></span>
                {w.kanji && w.usuallyKana && <span class="dict-alt jp" lang="ja">{w.kanji}</span>}
                <span class="pill">N{w.jlpt}</span>
              </span>
              <span class="dict-meaning">
                {primaryDe(w) ?? <><span class="tag-en">EN</span>{w.meaningsEn[0]}</>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {results.length > limit && (
        <button class="btn dict-more" onClick={() => setLimit(limit + PAGE)}>Mehr anzeigen ({results.length - limit} weitere)</button>
      )}

      {selected && <WordDetail w={selected} meta={meta} progress={progress.get(selected.id)} onClose={() => setSelected(null)} />}
    </>
  );
}
