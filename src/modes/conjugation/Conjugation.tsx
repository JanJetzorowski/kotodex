import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ErrorBox, Loading } from '../../components/ui';
import { loadKana } from '../../data/kana';
import { loadAllWords } from '../../data/words';
import { db } from '../../db';
import { navigate } from '../../lib/router';
import { unlockAudio } from '../../lib/sound';
import { unlockSpeech } from '../../lib/speech';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { getValue, setValue } from '../../services/settings';
import type { Kana, Progress, Word } from '../../types';
import { useKanaInput } from '../kana/useKanaInput';
import type { WordKind } from '../../data/conjugation';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG, GROUP_LABEL, KIND_LABEL, type ConjConfig, type FormGroup } from './config';
import { Play, type ConjStats } from './Play';
import { Setup } from './Setup';
import { Summary } from './Summary';

/** Optional preset from an explanation card: #/grammar/conj?kinds=verb&forms=te,ta */
function presetFrom(route: string): Partial<ConjConfig> {
  const q = new URLSearchParams(route.split('?')[1] ?? '');
  const kinds = q.get('kinds')?.split(',').filter((k): k is WordKind => k in KIND_LABEL);
  const forms = q.get('forms')?.split(',').filter((f): f is FormGroup => f in GROUP_LABEL);
  return { ...(kinds?.length ? { kinds } : {}), ...(forms?.length ? { forms } : {}) };
}

export function ConjugationPage({ route }: { route: string }) {
  const data = useAsync(async () => {
    const [kana, words] = await Promise.all([loadKana(), loadAllWords()]);
    return { kana, words: words.words, levels: words.meta.levels };
  }, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <Conjugation all={data.value.kana} words={data.value.words} levels={data.value.levels} preset={presetFrom(route)} onExit={() => navigate('/grammar')} />;
}

type Phase = 'setup' | 'play' | 'summary';
interface Session { id: number; config: ConjConfig; progress: Map<string, Progress>; }

function Conjugation({ all, words, levels, preset, onExit }: { all: Kana[]; words: Word[]; levels: number[]; preset: Partial<ConjConfig>; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<ConjConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [summary, setSummary] = useState<{ config: ConjConfig; stats: ConjStats } | null>(null);
  const endRef = useRef<(() => void) | null>(null);
  const input = useKanaInput({ active: phase === 'play', onEscape: () => endRef.current?.() });
  const rows = useLiveQuery(() => db.progress.where('type').equals('grammar').toArray(), [], [] as Progress[]);
  const live = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);

  useEffect(() => {
    getValue<Partial<ConjConfig>>(CONFIG_STORAGE_KEY, {}).then((c) => {
      const merged = { ...DEFAULT_CONFIG, ...c, ...preset };
      setConfig({ ...merged, level: levels.includes(merged.level) ? merged.level : levels[0] });
    });
  }, []);

  function start(c: ConjConfig) {
    // Must stay synchronous until focus() → keyboard opens on iOS.
    unlockAudio();
    unlockSpeech();
    input.focus();
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    setSession({ id: Date.now(), config: c, progress: new Map(live) });
    setPhase('play');
  }

  function end(stats: ConjStats) {
    input.blur();
    if (!session) return;
    if (stats.done === 0 && stats.wrongUnits === 0) { setPhase('setup'); return; }
    setSummary({ config: session.config, stats });
    setPhase('summary');
  }

  return (
    <div class="conjugation">
      {phase === 'setup' && config && <Setup all={all} words={words} levels={levels} progress={live} initial={config} onStart={start} onBack={onExit} />}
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
        <Summary stats={summary.stats} onAgain={() => start(summary.config)} onSetup={() => setPhase('setup')} onExit={onExit} />
      )}
      {input.element}
    </div>
  );
}
