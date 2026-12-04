import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ErrorBox, Loading } from '../../components/ui';
import { normalizeScope } from '../../data/chapters';
import { loadKana } from '../../data/kana';
import { loadAllWords } from '../../data/words';
import { db } from '../../db';
import { navigate } from '../../lib/router';
import { unlockAudio } from '../../lib/sound';
import { unlockSpeech } from '../../lib/speech';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { loadProgressMap } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Kana, Progress, Word } from '../../types';
import { useKanaInput } from '../kana/useKanaInput';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG, type ReadingConfig } from './config';
import { Play, type ReadingStats } from './Play';
import { Setup } from './Setup';
import { Summary } from './Summary';


export function WordsReadingPage() {
  const data = useAsync(async () => {
    const [kana, words] = await Promise.all([loadKana(), loadAllWords()]);
    return { kana, words: words.words, levels: words.meta.levels };
  }, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <WordsReading all={data.value.kana} words={data.value.words} levels={data.value.levels} onExit={() => navigate('/words')} />;
}

type Phase = 'setup' | 'play' | 'summary';
interface Session { id: number; config: ReadingConfig; progress: Map<string, Progress>; }

function WordsReading({ all, words, levels, onExit }: { all: Kana[]; words: Word[]; levels: number[]; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<ReadingConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [summary, setSummary] = useState<{ config: ReadingConfig; stats: ReadingStats } | null>(null);
  const endRef = useRef<(() => void) | null>(null);
  const input = useKanaInput({ active: phase === 'play', onEscape: () => endRef.current?.() });
  const rows = useLiveQuery(() => db.progress.where('type').equals('word').toArray(), [], [] as Progress[]);
  const live = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);

  useEffect(() => {
    getValue<Partial<ReadingConfig>>(CONFIG_STORAGE_KEY, {}).then((c) => {
      const merged = { ...DEFAULT_CONFIG, ...c };
      setConfig({ ...merged, scope: normalizeScope(merged.scope, words, levels) });
    });
  }, []);

  async function start(c: ReadingConfig) {
    // Must stay synchronous until focus() → keyboard opens on iOS.
    unlockAudio();
    unlockSpeech();
    input.focus();
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    const progress = await loadProgressMap(words.map((w) => w.id));
    setSession({ id: Date.now(), config: c, progress });
    setPhase('play');
  }

  function end(stats: ReadingStats) {
    input.blur();
    if (!session) return;
    if (stats.words === 0 && stats.wrongUnits === 0) { setPhase('setup'); return; }
    setSummary({ config: session.config, stats });
    setPhase('summary');
  }

  return (
    <div class="words-reading">
      {phase === 'setup' && config && <Setup words={words} levels={levels} progress={live} initial={config} onStart={start} onBack={onExit} />}
      {phase === 'play' && session && (
        <Play
          key={session.id}
          all={all}
          words={words}
          progress={session.progress}
          config={session.config}
          handlerRef={input.handlerRef}
          keyRef={input.keyRef}
          endRef={endRef}
          focused={input.focused}
          onFocusRequest={input.focus}
          onEnd={end}
        />
      )}
      {phase === 'summary' && summary && (
        <Summary config={summary.config} stats={summary.stats} onAgain={() => start(summary.config)} onSetup={() => setPhase('setup')} onExit={onExit} />
      )}
      {input.element}
    </div>
  );
}
