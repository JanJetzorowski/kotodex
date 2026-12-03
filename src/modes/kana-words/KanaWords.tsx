import { useEffect, useRef, useState } from 'preact/hooks';
import { ErrorBox, Loading } from '../../components/ui';
import { loadKana } from '../../data/kana';
import { loadAllWords } from '../../data/words';
import { navigate } from '../../lib/router';
import { unlockAudio } from '../../lib/sound';
import { useAsync } from '../../lib/useAsync';
import { loadProgressMap } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Kana, Progress, Word } from '../../types';
import { useKanaInput } from '../kana/useKanaInput';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG, scriptFilter, type WordsConfig } from './config';
import { Play, type WordsStats } from './Play';
import { Setup } from './Setup';
import { Summary } from './Summary';
import { buildTasks, type WordTask } from './wordTrainer';

export function KanaWordsPage() {
  const data = useAsync(async () => {
    const [kana, words] = await Promise.all([loadKana(), loadAllWords()]);
    return { kana, words: words.words, levels: words.meta.levels };
  }, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <KanaWords all={data.value.kana} words={data.value.words} levels={data.value.levels} onExit={() => navigate('/kana')} />;
}

type Phase = 'setup' | 'play' | 'summary';
interface Session { id: number; config: WordsConfig; tasks: WordTask[]; progress: Map<string, Progress>; }

function KanaWords({ all, words, levels, onExit }: { all: Kana[]; words: Word[]; levels: number[]; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<WordsConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [summary, setSummary] = useState<{ config: WordsConfig; stats: WordsStats } | null>(null);
  const endRef = useRef<(() => void) | null>(null);
  const input = useKanaInput({ active: phase === 'play', onEscape: () => endRef.current?.() });

  useEffect(() => {
    getValue<Partial<WordsConfig>>(CONFIG_STORAGE_KEY, {}).then((c) => {
      const merged = { ...DEFAULT_CONFIG, ...c };
      setConfig({ ...merged, level: levels.includes(merged.level) ? merged.level : levels[0] });
    });
  }, []);

  async function start(c: WordsConfig) {
    // Must stay synchronous until focus() → keyboard opens on iOS.
    unlockAudio();
    input.focus();
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    const tasks = buildTasks(words.filter((w) => w.jlpt === c.level), all, scriptFilter(c.script));
    const progress = await loadProgressMap(all.map((k) => k.id));
    setSession({ id: Date.now(), config: c, tasks, progress });
    setPhase('play');
  }

  function end(stats: WordsStats) {
    input.blur();
    if (!session) return;
    if (stats.words === 0 && stats.correct + stats.wrong === 0) { setPhase('setup'); return; }
    setSummary({ config: session.config, stats });
    setPhase('summary');
  }

  return (
    <div class="kana-words">
      {phase === 'setup' && config && <Setup all={all} words={words} levels={levels} initial={config} onStart={start} onBack={onExit} />}
      {phase === 'play' && session && (
        <Play
          key={session.id}
          all={all}
          tasks={session.tasks}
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
