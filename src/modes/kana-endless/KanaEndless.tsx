import { useEffect, useRef, useState } from 'preact/hooks';
import { ErrorBox, Loading } from '../../components/ui';
import { loadKana } from '../../data/kana';
import { navigate } from '../../lib/router';
import { unlockAudio } from '../../lib/sound';
import { useAsync } from '../../lib/useAsync';
import { loadProgressMap } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Kana, Progress } from '../../types';
import { buildPool } from '../kana/pool';
import { useKanaInput } from '../kana/useKanaInput';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG, type KanaEndlessConfig } from './config';
import { Play, type SessionStats } from './Play';
import { Setup } from './Setup';
import { Summary } from './Summary';

export function KanaEndlessPage() {
  const kana = useAsync(loadKana, []);
  if (kana.status === 'loading') return <Loading />;
  if (kana.status === 'error') return <ErrorBox error={kana.error} />;
  return <KanaEndless all={kana.value} onExit={() => navigate('/kana')} />;
}

type Phase = 'setup' | 'play' | 'summary';
interface Session { id: number; config: KanaEndlessConfig; pool: Kana[]; progress: Map<string, Progress>; }

function KanaEndless({ all, onExit }: { all: Kana[]; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<KanaEndlessConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [summary, setSummary] = useState<{ config: KanaEndlessConfig; stats: SessionStats } | null>(null);
  /** Play registers its "end session" function here (used by the ✕ button and Escape). */
  const endRef = useRef<(() => void) | null>(null);
  const input = useKanaInput({ active: phase === 'play', onEscape: () => endRef.current?.() });

  useEffect(() => {
    getValue<Partial<KanaEndlessConfig>>(CONFIG_STORAGE_KEY, {}).then((c) => setConfig({ ...DEFAULT_CONFIG, ...c }));
  }, []);

  async function start(c: KanaEndlessConfig) {
    // Must stay synchronous until focus() → keyboard opens on iOS.
    unlockAudio();
    input.focus();
    const pool = buildPool(all, c);
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    const progress = await loadProgressMap(pool.map((k) => k.id));
    setSession({ id: Date.now(), config: c, pool, progress });
    setPhase('play');
  }

  function end(stats: SessionStats) {
    input.blur();
    if (!session) return;
    if (stats.correct + stats.wrong === 0) {
      setPhase('setup');
      return;
    }
    setSummary({ config: session.config, stats });
    setPhase('summary');
  }

  return (
    <div class="kana-endless">
      {phase === 'setup' && config && <Setup all={all} initial={config} onStart={start} onBack={onExit} />}
      {phase === 'play' && session && (
        <Play
          key={session.id}
          all={all}
          pool={session.pool}
          progress={session.progress}
          config={session.config}
          handlerRef={input.handlerRef}
          endRef={endRef}
          focused={input.focused}
          onFocusRequest={input.focus}
          onEnd={end}
        />
      )}
      {phase === 'summary' && summary && (
        <Summary
          config={summary.config}
          stats={summary.stats}
          onAgain={() => start(summary.config)}
          onSetup={() => setPhase('setup')}
          onExit={onExit}
        />
      )}
      {input.element}
    </div>
  );
}
