import { useEffect, useRef, useState } from 'preact/hooks';
import { ErrorBox, Loading } from '../../components/ui';
import { loadKana } from '../../data/kana';
import { navigate } from '../../lib/router';
import { sfx, unlockAudio } from '../../lib/sound';
import { useAsync } from '../../lib/useAsync';
import { submitHighscore } from '../../services/highscores';
import { loadProgressMap } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Kana, Progress } from '../../types';
import { buildPool, CONFIG_STORAGE_KEY, configKey, DEFAULT_CONFIG, MODE_ID, type KanaSpeedConfig } from './config';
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
  const [focused, setFocused] = useState(false);

  // One input element lives for the whole mode. Focusing it synchronously inside the
  // "Start" tap is what makes iOS open the keyboard (focus after an async render would not).
  const inputRef = useRef<HTMLInputElement>(null);
  const handlerRef = useRef<((value: string) => void) | null>(null);

  useEffect(() => {
    getValue<Partial<KanaSpeedConfig>>(CONFIG_STORAGE_KEY, {}).then((c) => setConfig({ ...DEFAULT_CONFIG, ...c }));
  }, []);

  // Desktop: typing anywhere goes to the game input; Escape aborts.
  useEffect(() => {
    if (phase !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { abort(); return; }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && document.activeElement !== inputRef.current) {
        inputRef.current?.focus({ preventScroll: true });
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [phase]);

  function focusInput() {
    const el = inputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
  }

  async function start(c: KanaSpeedConfig) {
    // Must stay synchronous until focus() → keyboard opens on iOS.
    unlockAudio();
    if (inputRef.current) inputRef.current.value = '';
    focusInput();
    const pool = buildPool(all, c);
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    const progress = await loadProgressMap(pool.map((k) => k.id));
    setRun({ id: Date.now(), config: c, pool, progress });
    setResult(null);
    setPhase('play');
  }

  function abort() {
    inputRef.current?.blur();
    setRun(null);
    setPhase('setup');
  }

  async function finish(stats: RunStats) {
    if (!run) return;
    inputRef.current?.blur();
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
          inputRef={inputRef}
          handlerRef={handlerRef}
          focused={focused}
          onFocusRequest={focusInput}
          onFinish={finish}
          onAbort={abort}
        />
      )}
      {phase === 'result' && result && (
        <Result result={result} onAgain={() => start(result.config)} onSetup={() => setPhase('setup')} onExit={onExit} />
      )}
      <input
        ref={inputRef}
        class="ks-hidden-input"
        type="text"
        inputMode="text"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellcheck={false}
        enterKeyHint="next"
        aria-label="Antwort in Romaji"
        data-1p-ignore
        data-lpignore="true"
        onInput={(e) => handlerRef.current?.(e.currentTarget.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </div>
  );
}
