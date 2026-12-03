import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ErrorBox, Loading } from '../../components/ui';
import { loadKana } from '../../data/kana';
import { db } from '../../db';
import { navigate } from '../../lib/router';
import { unlockAudio } from '../../lib/sound';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { loadProgressMap } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Kana, Progress } from '../../types';
import { useKanaInput } from '../kana/useKanaInput';
import { buildPlan, CONFIG_STORAGE_KEY, DEFAULT_CONFIG, type WeakConfig, type WeakPlan } from './plan';
import { Play, type WeakStats } from './Play';
import { Setup } from './Setup';
import { Summary } from './Summary';

export function WeakTrainingPage({ route }: { route: string }) {
  const kana = useAsync(loadKana, []);
  const focusId = new URLSearchParams(route.split('?')[1] ?? '').get('k') ?? undefined;
  if (kana.status === 'loading') return <Loading />;
  if (kana.status === 'error') return <ErrorBox error={kana.error} />;
  return <WeakTraining key={focusId ?? 'all'} all={kana.value} focusId={focusId} onExit={() => navigate(focusId ? '/dex' : '/kana')} />;
}

type Phase = 'setup' | 'play' | 'summary';
interface Session { id: number; config: WeakConfig; plan: WeakPlan; progress: Map<string, Progress>; }

function WeakTraining({ all, focusId, onExit }: { all: Kana[]; focusId?: string; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<WeakConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [summary, setSummary] = useState<{ session: Session; stats: WeakStats } | null>(null);
  const endRef = useRef<(() => void) | null>(null);
  const input = useKanaInput({ active: phase === 'play', onEscape: () => endRef.current?.() });

  // Live progress for the setup preview (what would be trained right now).
  const rows = useLiveQuery(() => db.progress.where('type').equals('kana').toArray(), [], [] as Progress[]);
  const liveProgress = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);

  useEffect(() => {
    getValue<Partial<WeakConfig>>(CONFIG_STORAGE_KEY, {}).then((c) => setConfig({ ...DEFAULT_CONFIG, ...c }));
  }, []);

  async function start(c: WeakConfig) {
    // Must stay synchronous until focus() → keyboard opens on iOS.
    unlockAudio();
    input.focus();
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    const progress = await loadProgressMap(all.map((k) => k.id));
    const plan = buildPlan(all, progress, c.mode, focusId);
    if (!plan.pool.length) { input.blur(); setPhase('setup'); return; }
    setSession({ id: Date.now(), config: c, plan, progress });
    setPhase('play');
  }

  function end(stats: WeakStats) {
    input.blur();
    if (!session) return;
    if (stats.correct + stats.wrong === 0) { setPhase('setup'); return; }
    setSummary({ session, stats });
    setPhase('summary');
  }

  return (
    <div class="kana-weak">
      {phase === 'setup' && config && (
        <Setup all={all} progress={liveProgress} initial={config} focusId={focusId} onStart={start} onBack={onExit} />
      )}
      {phase === 'play' && session && (
        <Play
          key={session.id}
          all={all}
          plan={session.plan}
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
          plan={summary.session.plan}
          stats={summary.stats}
          onAgain={() => start(summary.session.config)}
          onSetup={() => setPhase('setup')}
          onExit={onExit}
        />
      )}
      {input.element}
    </div>
  );
}
