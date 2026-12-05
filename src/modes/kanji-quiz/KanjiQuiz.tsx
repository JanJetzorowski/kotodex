import { useEffect, useMemo, useState } from 'preact/hooks';
import { ErrorBox, Loading } from '../../components/ui';
import { normalizeScope } from '../../data/chapters';
import { loadAllKanji } from '../../data/kanji';
import { loadAllWords } from '../../data/words';
import { navigate } from '../../lib/router';
import { unlockAudio } from '../../lib/sound';
import { unlockSpeech } from '../../lib/speech';
import { useAsync } from '../../lib/useAsync';
import { useSkillProgress } from '../../lib/useSkillProgress';
import { loadProgressMap } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Kanji, Progress, Word } from '../../types';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG, directionSkill, KANJI_CHAPTERS, type KanjiQuizConfig } from './config';
import { Play, type KanjiQuizStats } from './Play';
import { Setup } from './Setup';
import { Summary } from './Summary';


export function KanjiQuizPage() {
  const data = useAsync(async () => {
    const [k, w] = await Promise.all([loadAllKanji(), loadAllWords()]);
    return { kanji: k.kanji, levels: k.meta.levels, words: w.words };
  }, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <KanjiQuiz kanji={data.value.kanji} levels={data.value.levels} words={data.value.words} onExit={() => navigate('/kanji')} />;
}

type Phase = 'setup' | 'play' | 'summary';
interface Session { id: number; config: KanjiQuizConfig; progress: Map<string, Progress>; }

function KanjiQuiz({ kanji, levels, words, onExit }: { kanji: Kanji[]; levels: number[]; words: Word[]; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<KanjiQuizConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [summary, setSummary] = useState<{ config: KanjiQuizConfig; stats: KanjiQuizStats } | null>(null);
  const live = useSkillProgress('kanji');
  const wordsById = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);

  useEffect(() => {
    getValue<Partial<KanjiQuizConfig>>(CONFIG_STORAGE_KEY, {}).then((c) => {
      const merged = { ...DEFAULT_CONFIG, ...c };
      setConfig({ ...merged, scope: normalizeScope(merged.scope, kanji, levels, KANJI_CHAPTERS) });
    });
  }, []);

  async function start(c: KanjiQuizConfig) {
    unlockAudio();
    unlockSpeech();
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    const progress = await loadProgressMap(kanji.map((k) => k.id), directionSkill(c.direction));
    setSession({ id: Date.now(), config: c, progress });
    setPhase('play');
  }

  /** In-round display switch: keep it for this session ("Nochmal") and the next setup. */
  function changeConfig(c: KanjiQuizConfig) {
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    setSession((s) => (s ? { ...s, config: c } : s));
  }

  function end(stats: KanjiQuizStats) {
    if (!session) return;
    if (stats.correct + stats.wrong === 0) { setPhase('setup'); return; }
    setSummary({ config: session.config, stats });
    setPhase('summary');
  }

  return (
    <div class="kanji-quiz">
      {phase === 'setup' && config && <Setup kanji={kanji} levels={levels} progress={live} initial={config} onStart={start} onBack={onExit} />}
      {phase === 'play' && session && (
        <Play key={session.id} kanji={kanji} wordsById={wordsById} progress={session.progress} config={session.config} onConfigChange={changeConfig} onEnd={end} />
      )}
      {phase === 'summary' && summary && (
        <Summary config={summary.config} stats={summary.stats} wordsById={wordsById} onAgain={() => start(summary.config)} onSetup={() => setPhase('setup')} onExit={onExit} />
      )}
    </div>
  );
}
