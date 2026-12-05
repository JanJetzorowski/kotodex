import { useEffect, useMemo, useState } from 'preact/hooks';
import { ErrorBox, Loading } from '../../components/ui';
import { normalizeScope } from '../../data/chapters';
import { loadAllWords } from '../../data/words';
import { db } from '../../db';
import { navigate } from '../../lib/router';
import { unlockAudio } from '../../lib/sound';
import { unlockSpeech } from '../../lib/speech';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { loadProgressMap } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Progress, Word } from '../../types';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG, isAudio, type Direction, type QuizConfig } from './config';
import { Play, type QuizStats } from './Play';
import { Setup } from './Setup';
import { Summary } from './Summary';

/** #/words/quiz?d=audio-kanji opens the quiz with that direction (Hör-Rätsel card in the Kanji tab). */
export function WordsQuizPage({ route = '' }: { route?: string }) {
  const preset = new URLSearchParams(route.split('?')[1] ?? '').get('d') as Direction | null;
  const data = useAsync(loadAllWords, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  const known = preset && (['jp-de', 'de-jp', 'audio', 'audio-kanji'] as Direction[]).includes(preset) ? preset : null;
  return <WordsQuiz words={data.value.words} levels={data.value.meta.levels} posTags={data.value.meta.posTags} preset={known} onExit={() => navigate(known === 'audio-kanji' ? '/kanji' : '/words')} />;
}

type Phase = 'setup' | 'play' | 'summary';
interface Session { id: number; config: QuizConfig; progress: Map<string, Progress>; }

function WordsQuiz({ words, levels, posTags, preset, onExit }: { words: Word[]; levels: number[]; posTags: Record<string, string>; preset: Direction | null; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<QuizConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [summary, setSummary] = useState<{ config: QuizConfig; stats: QuizStats } | null>(null);
  const rows = useLiveQuery(() => db.progress.where('type').equals('word').toArray(), [], [] as Progress[]);
  const live = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);

  useEffect(() => {
    getValue<Partial<QuizConfig>>(CONFIG_STORAGE_KEY, {}).then((c) => {
      const merged = { ...DEFAULT_CONFIG, ...c, ...(preset ? { direction: preset } : {}) };
      setConfig({ ...merged, scope: normalizeScope(merged.scope, words, levels) });
    });
  }, []);

  async function start(c: QuizConfig) {
    unlockAudio();
    if (isAudio(c.direction) || c.speakAfter) unlockSpeech();
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    const progress = await loadProgressMap(words.map((w) => w.id));
    setSession({ id: Date.now(), config: c, progress });
    setPhase('play');
  }

  /** In-round display switch: keep it for this session ("Nochmal") and the next setup. */
  function changeConfig(c: QuizConfig) {
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    setSession((s) => (s ? { ...s, config: c } : s));
  }

  function end(stats: QuizStats) {
    if (!session) return;
    if (stats.correct + stats.wrong === 0) { setPhase('setup'); return; }
    setSummary({ config: session.config, stats });
    setPhase('summary');
  }

  return (
    <div class="words-quiz">
      {phase === 'setup' && config && <Setup words={words} levels={levels} progress={live} initial={config} onStart={start} onBack={onExit} />}
      {phase === 'play' && session && (
        <Play key={session.id} words={words} posTags={posTags} progress={session.progress} config={session.config} onConfigChange={changeConfig} onEnd={end} />
      )}
      {phase === 'summary' && summary && (
        <Summary config={summary.config} stats={summary.stats} onAgain={() => start(summary.config)} onSetup={() => setPhase('setup')} onExit={onExit} />
      )}
    </div>
  );
}
