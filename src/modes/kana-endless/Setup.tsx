import { useMemo, useState } from 'preact/hooks';
import { PageHeader, Toggle } from '../../components/ui';
import { setSetting, useSettings } from '../../services/settings';
import type { Kana } from '../../types';
import { buildPool } from '../kana/pool';
import { PoolFields, RetypeField } from '../kana/SetupFields';
import type { KanaEndlessConfig } from './config';

interface Props { all: Kana[]; initial: KanaEndlessConfig; onStart: (c: KanaEndlessConfig) => void; onBack: () => void; }

export function Setup({ all, initial, onStart, onBack }: Props) {
  const [c, setC] = useState(initial);
  const settings = useSettings();
  const pool = useMemo(() => buildPool(all, c), [all, c]);
  const set = (patch: Partial<KanaEndlessConfig>) => setC({ ...c, ...patch });

  return (
    <div class="ks-setup">
      <PageHeader title="Kana-Endlos" subtitle="Ohne Zeitdruck – so lange du willst." onBack={onBack} />

      <div class="card stack">
        <PoolFields all={all} value={c} onChange={set} />
        <RetypeField checked={c.retype} onChange={(retype) => set({ retype })} />
      </div>

      <div class="ks-setup-info">
        <span>{pool.length} Zeichen im Pool</span>
      </div>

      <button class="btn btn-primary btn-big" onClick={() => onStart(c)}>Start</button>

      <div class="card">
        <Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </div>

      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Tippe die Lesung in Romaji. Stimmt sie, geht es sofort weiter – ohne Enter.</li>
          <li>Kein Timer: Übe so lange du willst, mit ✕ (oder Esc) beendest du die Runde und siehst deine Auswertung.</li>
          <li>Oben siehst du die laufende Trefferquote, unten deine Serie richtiger Antworten.</li>
          <li>Zeichen, die du oft falsch hast, lange nicht hattest oder noch neu sind, kommen häufiger dran.</li>
          <li>Varianten wie <em>si/shi</em>, <em>tu/tsu</em>, <em>hu/fu</em> zählen auch. Für <span class="jp">ん</span> reicht ein „n“.</li>
        </ul>
      </details>
    </div>
  );
}
