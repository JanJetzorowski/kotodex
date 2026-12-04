import { useEffect, useMemo, useState } from 'preact/hooks';
import { ErrorBox, Loading } from '../../components/ui';
import { loadSentences, loadSentencesMeta, type Sentence, type SentencesMeta } from '../../data/sentences';
import { db } from '../../db';
import { navigate } from '../../lib/router';
import { unlockAudio } from '../../lib/sound';
import { unlockSpeech } from '../../lib/speech';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { getValue, setValue } from '../../services/settings';
import type { Progress } from '../../types';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG, usableForTiles, type TilesConfig } from './config';
import { Play, type TilesStats } from './Play';
import { Setup } from './Setup';
import { Summary } from './Summary';

export function SentenceTilesPage() {
  const meta = useAsync(loadSentencesMeta, []);
  if (meta.status === 'loading') return <Loading />;
  if (meta.status === 'error') return <ErrorBox error={meta.error} />;
  return <SentenceTiles meta={meta.value} onExit={() => navigate('/grammar')} />;
}

type Phase = 'setup' | 'play' | 'summary';
interface Session { id: number; config: TilesConfig; sentences: Sentence[]; progress: Map<string, Progress>; }

function SentenceTiles({ meta, onExit }: { meta: SentencesMeta; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<TilesConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [summary, setSummary] = useState<{ config: TilesConfig; stats: TilesStats } | null>(null);
  const rows = useLiveQuery(() => db.progress.where('type').equals('grammar').toArray(), [], [] as Progress[]);
  const live = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);

  useEffect(() => {
    getValue<Partial<TilesConfig>>(CONFIG_STORAGE_KEY, {}).then((c) => {
      const merged = { ...DEFAULT_CONFIG, ...c };
      setConfig({ ...merged, level: meta.levels.includes(merged.level) ? merged.level : meta.levels[0] });
    });
  }, []);

  async function start(c: TilesConfig) {
    unlockAudio();
    unlockSpeech(); // inside the tap: iOS only speaks after a user gesture
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    const sentences = (await loadSentences(c.level)).filter(usableForTiles);
    setSession({ id: Date.now(), config: c, sentences, progress: new Map(live) });
    setPhase('play');
  }

  /** In-round switch (furigana): keep it for this session and the next setup. */
  function changeConfig(c: TilesConfig) {
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    setSession((s) => (s ? { ...s, config: c } : s));
  }

  function end(stats: TilesStats) {
    if (!session) return;
    if (stats.done === 0) { setPhase('setup'); return; }
    setSummary({ config: session.config, stats });
    setPhase('summary');
  }

  return (
    <div class="sentence-tiles">
      {phase === 'setup' && config && <Setup meta={meta} initial={config} onStart={start} onBack={onExit} />}
      {phase === 'play' && session && (
        <Play key={session.id} sentences={session.sentences} progress={session.progress} config={session.config} onConfigChange={changeConfig} onEnd={end} />
      )}
      {phase === 'summary' && summary && (
        <Summary stats={summary.stats} onAgain={() => start(summary.config)} onSetup={() => setPhase('setup')} onExit={onExit} />
      )}
    </div>
  );
}
