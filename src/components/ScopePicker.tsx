import { chaptersFor, type ChapterOpts, type Leveled, type Scope } from '../data/chapters';
import { effectiveStage } from '../services/progress';
import type { Progress } from '../types';
import { Segmented } from './ui';

interface Props<T extends Leveled> {
  words: T[];
  chapterOpts?: ChapterOpts;
  levels: number[];
  progress: Map<string, Progress>;
  value: Scope;
  onChange: (s: Scope) => void;
  /** Only count words matching this filter (e.g. words with kanji for reading practice). */
  filter?: (w: T) => boolean;
}

/** JLPT level + chapter choice with "x / 30 gelernt" per chapter. */
export function ScopePicker<T extends Leveled>({ words, chapterOpts, levels, progress, value, onChange, filter }: Props<T>) {
  const now = Date.now();
  const chapters = chaptersFor(words, value.level, chapterOpts);
  const learned = (list: T[]) => list.filter((w) => effectiveStage(progress.get(w.id), now) >= 2).length;
  const levelWords = chapters.flatMap((c) => c.words).filter((w) => !filter || filter(w));

  return (
    <div class="scope-picker">
      {levels.length > 1 && (
        <Segmented<number>
          label="Level"
          options={levels.map((l) => ({ value: l, label: `N${l}` }))}
          value={value.level}
          onChange={(level) => onChange({ level, chapter: 'all' })}
        />
      )}
      <div class="field">
        <div class="field-label">Kapitel</div>
        <div class="chapter-grid" role="radiogroup" aria-label="Kapitel">
          <button role="radio" aria-checked={value.chapter === 'all'} class={`chapter all ${value.chapter === 'all' ? 'active' : ''}`} onClick={() => onChange({ ...value, chapter: 'all' })}>
            <strong>Alle</strong>
            <span>{learned(levelWords)} / {levelWords.length}</span>
          </button>
          {chapters.map((c) => {
            const list = filter ? c.words.filter(filter) : c.words;
            const done = learned(list);
            const pct = list.length ? done / list.length : 0;
            return (
              <button
                key={c.index}
                role="radio"
                aria-checked={value.chapter === c.index}
                aria-label={`Kapitel ${c.index}: ${done} von ${list.length} gelernt`}
                class={`chapter ${value.chapter === c.index ? 'active' : ''} ${list.length && done === list.length ? 'complete' : ''}`}
                onClick={() => onChange({ ...value, chapter: c.index })}
                disabled={list.length === 0}
              >
                <strong>{c.index}</strong>
                <span>{done}/{list.length}</span>
                <i style={{ transform: `scaleX(${pct})` }} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
