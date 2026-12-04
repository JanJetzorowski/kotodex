import { useEffect, useMemo, useState } from 'preact/hooks';
import { ErrorBox, Loading } from '../../components/ui';
import { loadSentences, loadSentencesMeta, type SentencesMeta } from '../../data/sentences';
import { db } from '../../db';
import { navigate } from '../../lib/router';
import { unlockAudio } from '../../lib/sound';
import { unlockSpeech } from '../../lib/speech';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { getValue, setValue } from '../../services/settings';
import type { Progress } from '../../types';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG, type ParticlesConfig } from './config';
import { Play } from './Play';
import { gapsOf, PARTICLES, type Gap } from './plan';
import { Setup } from './Setup';
import { Summary, type ParticleStats } from './Summary';

export function ParticlesPage() {
  const meta = useAsync(loadSentencesMeta, []);
  if (meta.status === 'loading') return <Loading />;
  if (meta.status === 'error') return <ErrorBox error={meta.error} />;
  return <Particles meta={meta.value} onExit={() => navigate('/grammar')} />;
}

type Phase = 'setup' | 'play' | 'summary';
interface Session { id: number; config: ParticlesConfig; gaps: Gap[]; progress: Map<string, Progress>; }

function Particles({ meta, onExit }: { meta: SentencesMeta; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<ParticlesConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [summary, setSummary] = useState<{ config: ParticlesConfig; stats: ParticleStats } | null>(null);
  const rows = useLiveQuery(() => db.progress.where('type').equals('grammar').toArray(), [], [] as Progress[]);
  const live = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);

  useEffect(() => {
    getValue<Partial<ParticlesConfig>>(CONFIG_STORAGE_KEY, {}).then((c) => {
      const merged = { ...DEFAULT_CONFIG, ...c };
      const particles = merged.particles.filter((p) => (PARTICLES as readonly string[]).includes(p));
      setConfig({ ...merged, particles: particles.length ? particles : [...PARTICLES], level: meta.levels.includes(merged.level) ? merged.level : meta.levels[0] });
    });
  }, []);

  async function start(c: ParticlesConfig) {
    unlockAudio();
    unlockSpeech(); // inside the tap: iOS only speaks after a user gesture
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    const gaps = (await loadSentences(c.level)).flatMap((s) => gapsOf(s, c.particles));
    setSession({ id: Date.now(), config: c, gaps, progress: new Map(live) });
    setPhase('play');
  }

  function changeConfig(c: ParticlesConfig) {
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    setSession((s) => (s ? { ...s, config: c } : s));
  }

  function end(stats: ParticleStats) {
    if (!session) return;
    if (stats.done === 0) { setPhase('setup'); return; }
    setSummary({ config: session.config, stats });
    setPhase('summary');
  }

  return (
    <div class="particles">
      {phase === 'setup' && config && <Setup meta={meta} initial={config} onStart={start} onBack={onExit} />}
      {phase === 'play' && session && (
        <Play key={session.id} gaps={session.gaps} progress={session.progress} config={session.config} onConfigChange={changeConfig} onEnd={end} />
      )}
      {phase === 'summary' && summary && (
        <Summary stats={summary.stats} onAgain={() => start(summary.config)} onSetup={() => setPhase('setup')} onExit={onExit} />
      )}
    </div>
  );
}
