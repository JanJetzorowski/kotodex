import { useEffect, useMemo, useState } from 'preact/hooks';
import { useCanSpeak } from '../../components/Sheet';
import { ErrorBox, Loading, PageHeader, Segmented, Toggle } from '../../components/ui';
import { loadAllWords } from '../../data/words';
import { db } from '../../db';
import { navigate } from '../../lib/router';
import { unlockAudio } from '../../lib/sound';
import { unlockSpeech } from '../../lib/speech';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { getValue, setSetting, setValue, useSettings } from '../../services/settings';
import type { Progress, Word } from '../../types';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG, GROUP_LABEL, type ListenConfig } from './config';
import { contrastPools, type ContrastGroup } from './plan';
import { Play } from './Play';
import { Summary, type ListenStats } from './Summary';

export function KanaListenPage() {
  const data = useAsync(loadAllWords, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <KanaListen words={data.value.words} levels={data.value.meta.levels} />;
}

type Phase = 'setup' | 'play' | 'summary';

function KanaListen({ words, levels }: { words: Word[]; levels: number[] }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<ListenConfig | null>(null);
  const [session, setSession] = useState<{ id: number; config: ListenConfig; progress: Map<string, Progress> } | null>(null);
  const [stats, setStats] = useState<ListenStats | null>(null);
  const rows = useLiveQuery(() => db.progress.where('type').equals('grammar').toArray(), [], [] as Progress[]);
  const live = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);

  useEffect(() => {
    getValue<Partial<ListenConfig>>(CONFIG_STORAGE_KEY, {}).then((c) => setConfig({ ...DEFAULT_CONFIG, ...c }));
  }, []);

  function start(c: ListenConfig) {
    unlockAudio();
    unlockSpeech(); // inside the tap: iOS only speaks after a user gesture
    setConfig(c);
    void setValue(CONFIG_STORAGE_KEY, c);
    setSession({ id: Date.now(), config: c, progress: new Map(live) });
    setPhase('play');
  }

  return (
    <div class="kana-listen">
      {phase === 'setup' && config && <Setup words={words} levels={levels} initial={config} onStart={start} />}
      {phase === 'play' && session && (
        <Play key={session.id} words={words} progress={session.progress} config={session.config} onEnd={(s) => { if (!s.done) { setPhase('setup'); return; } setStats(s); setPhase('summary'); }} />
      )}
      {phase === 'summary' && stats && session && (
        <Summary stats={stats} onAgain={() => start(session.config)} onSetup={() => setPhase('setup')} onExit={() => navigate('/kana')} />
      )}
    </div>
  );
}

function Setup({ words, levels, initial, onStart }: { words: Word[]; levels: number[]; initial: ListenConfig; onStart: (c: ListenConfig) => void }) {
  const [c, setC] = useState(initial);
  const canSpeak = useCanSpeak();
  const settings = useSettings();
  const pools = contrastPools(words.filter((w) => w.jlpt === c.level), c.groups);
  const count = new Set([...pools.values()].flat().map((w) => w.id)).size;
  const toggle = (g: ContrastGroup) => setC({ ...c, groups: c.groups.includes(g) ? c.groups.filter((x) => x !== g) : [...c.groups, g] });

  return (
    <div class="ks-setup">
      <PageHeader title="Lang oder kurz?" subtitle="Wort hören und die richtige Schreibweise wählen – おばさん oder おばあさん, きて oder きって." onBack={() => navigate('/kana')} />
      <div class="card stack">
        <Segmented<number> label="Wörter aus" options={levels.map((l) => ({ value: l, label: `N${l}` }))} value={c.level} onChange={(level) => setC({ ...c, level })} />
        <div class="field">
          <div class="field-label">Unterschied</div>
          <div class="chip-row cj-chips" role="group" aria-label="Unterschied">
            {(['vowels', 'tsu'] as ContrastGroup[]).map((g) => (
              <button key={g} class={`chip ${c.groups.includes(g) ? 'active' : ''}`} aria-pressed={c.groups.includes(g)} onClick={() => toggle(g)}>{GROUP_LABEL[g]}</button>
            ))}
          </div>
        </div>
      </div>
      <div class="ks-setup-info">
        {canSpeak ? <span><strong>{count}</strong> Wörter</span> : <span class="text-bad">Dafür braucht es eine japanische Stimme (siehe Info-Seite).</span>}
      </div>
      <button class="btn btn-primary btn-big" disabled={!canSpeak || count === 0} onClick={() => onStart(c)}>Start</button>
      <div class="card">
        <Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </div>
      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Du hörst ein echtes Wort aus den JLPT-Listen und wählst zwischen zwei Schreibweisen. Die andere unterscheidet sich nur in der Vokallänge oder im kleinen っ – sie ist absichtlich gebaut und oft kein echtes Wort.</li>
          <li>Lange Vokale: in Hiragana mit einem zusätzlichen Vokal (おばあさん, せんせい, とおい), in Katakana mit ー (ビール).</li>
          <li>Kleines っ: eine kurze Pause, der nächste Konsonant wird verdoppelt (きって).</li>
          <li>Nach einem Fehler kannst du beide Varianten nacheinander anhören.</li>
          <li>Am PC: Tasten 1/2 wählen, R = noch einmal hören, Enter = weiter.</li>
        </ul>
      </details>
    </div>
  );
}
