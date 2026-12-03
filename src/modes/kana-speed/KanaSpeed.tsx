import { useEffect, useState } from 'preact/hooks';
import { ErrorBox, Loading } from '../../components/ui';
import { loadKana } from '../../data/kana';
import { navigate } from '../../lib/router';
import { sfx, unlockAudio } from '../../lib/sound';
import { useAsync } from '../../lib/useAsync';
import { submitHighscore } from '../../services/highscores';
import { loadProgressMap } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Kana, Progress } from '../../types';
import { buildPool } from '../kana/pool';
import { useKanaInput } from '../kana/useKanaInput';
import { CONFIG_STORAGE_KEY, configKey, DEFAULT_CONFIG, MODE_ID, type KanaSpeedConfig } from './config';
import { Play, type RunStats } from './Play';
import { Result, type RunResult } from './Result';
import { Setup } from './Setup';

export function KanaSpeedPage() {
  const kana = useAsync(loadKana, []);
  if (kana.status === 'loading') return <Loading />;
  if (kana.status === 'error') return <ErrorBox error={kana.error} />;
  return <KanaSpeed all={kana.value} onExit={() => navigate('/kana')} />;
}

type Phase = 'setup' | 'play' | 'result';
interface Run { id: number; config: KanaSpeedConfig; pool: Kana[]; progress: Map<string, Progress>; }

function KanaSpeed({ all, onExit }: { all: Kana[]; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<KanaSpeedConfig | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const input = useKanaInput({ active: phase === 'play', onEscape: abort });

  useEffect(() => {
    getValue<Partial<KanaSpeedConfig>>(CONFIG_STORAGE_KEY, {}).then((c) => setConfig({ ...DEFAULT_CONFIG, ...c }));
  }, []);

  async function start(c: KanaSpeedConfig) {
    // Must stay synchronous until focus() → keyboard opens on iOS.
    unlockAudio();
    input.focus();
    const pool = buildPool(all, c);
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    const progress = await loadProgressMap(pool.map((k) => k.id));
    setRun({ id: Date.now(), config: c, pool, progress });
    setResult(null);
    setPhase('play');
  }

  function abort() {
    input.blur();
    setRun(null);
    setPhase('setup');
  }

  async function finish(stats: RunStats) {
    if (!run) return;
    input.blur();
    const { isRecord, previous } = await submitHighscore(configKey(run.config), MODE_ID, {
      score: stats.score, correct: stats.correct, wrong: stats.wrong,
      accuracy: stats.accuracy, perMinute: stats.perMinute, bestCombo: stats.bestCombo,
    });
    if (isRecord) sfx.record(); else sfx.finish();
    setResult({ ...stats, config: run.config, isRecord, previous });
    setPhase('result');
  }

  return (
    <div class="kana-speed">
      {phase === 'setup' && config && <Setup all={all} initial={config} onStart={start} onBack={onExit} />}
      {phase === 'play' && run && (
        <Play
          key={run.id}
          all={all}
          pool={run.pool}
          progress={run.progress}
          config={run.config}
          handlerRef={input.handlerRef}
          focused={input.focused}
          onFocusRequest={input.focus}
          onFinish={finish}
          onAbort={abort}
        />
      )}
      {phase === 'result' && result && (
        <Result result={result} onAgain={() => start(result.config)} onSetup={() => setPhase('setup')} onExit={onExit} />
      )}
      {input.element}
    </div>
  );
}
