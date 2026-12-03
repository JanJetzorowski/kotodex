import { useMemo, useState } from 'preact/hooks';
import { PageHeader, Segmented, Toggle } from '../../components/ui';
import { useHighscore } from '../../services/highscores';
import { setSetting, useSettings } from '../../services/settings';
import type { Kana } from '../../types';
import { buildPool, configKey, DURATIONS, type Duration, type KanaSpeedConfig, type ScriptChoice } from './config';
import { examples } from './labels';

interface Props { all: Kana[]; initial: KanaSpeedConfig; onStart: (c: KanaSpeedConfig) => void; onBack: () => void; }

export function Setup({ all, initial, onStart, onBack }: Props) {
  const [c, setC] = useState(initial);
  const settings = useSettings();
  const pool = useMemo(() => buildPool(all, c), [all, c]);
  const best = useHighscore(configKey(c));
  const set = (patch: Partial<KanaSpeedConfig>) => setC({ ...c, ...patch });

  const ex = useMemo(() => ({
    hira: examples(all, 'hira', (k) => k.group === 'basic', 1),
    kata: examples(all, 'kata', (k) => k.group === 'basic', 1),
    dakuten: examples(all, c.script, (k) => (k.group === 'dakuten' || k.group === 'handakuten') && k.romaji[0].endsWith('a'), 5),
    yoon: examples(all, c.script, (k) => k.group === 'yoon' && k.romaji[0].endsWith('a'), 3),
  }), [all, c.script]);

  return (
    <div class="ks-setup">
      <PageHeader title="Kana-Speed" subtitle="Zeichen sehen, Romaji tippen – so viele wie möglich." onBack={onBack} />

      <div class="card stack">
        <Segmented<ScriptChoice>
          label="Schrift"
          options={[
            { value: 'hira', label: <><span class="jp seg-kana">{ex.hira}</span>Hiragana</> },
            { value: 'kata', label: <><span class="jp seg-kana">{ex.kata}</span>Katakana</> },
            { value: 'mixed', label: <><span class="jp seg-kana">{ex.hira}{ex.kata}</span>Gemischt</> },
          ]}
          value={c.script}
          onChange={(script) => set({ script })}
        />
        <div class="field">
          <div class="field-label">Extras</div>
          <Toggle label="Dakuten" hint={<span class="jp">{ex.dakuten}</span>} checked={c.dakuten} onChange={(dakuten) => set({ dakuten })} />
          <Toggle label="Yōon" hint={<span class="jp">{ex.yoon}</span>} checked={c.yoon} onChange={(yoon) => set({ yoon })} />
        </div>
        <div class="field">
          <div class="field-label">Bei Fehlern</div>
          <Toggle
            label="Fehler nachtippen"
            hint={c.retype ? 'Richtige Lesung selbst tippen, dann geht es weiter' : 'Lösung kurz zeigen, dann direkt weiter'}
            checked={c.retype}
            onChange={(retype) => set({ retype })}
          />
        </div>
        <Segmented<Duration>
          label="Zeit"
          options={DURATIONS.map((d) => ({ value: d, label: `${d} s` }))}
          value={c.duration}
          onChange={(duration) => set({ duration })}
        />
      </div>

      <div class="ks-setup-info">
        <span>{pool.length} Zeichen im Pool</span>
        <span>
          {best
            ? <>Rekord: <strong>{best.score}</strong> · {Math.round(best.accuracy * 100)} % · {best.perMinute.toFixed(0)}/min</>
            : 'Noch kein Rekord'}
        </span>
      </div>

      <button class="btn btn-primary btn-big" onClick={() => onStart(c)}>Start</button>

      <div class="card">
        <Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </div>

      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Tippe die Lesung in Romaji. Stimmt sie, geht es sofort weiter – ohne Enter.</li>
          <li>Nach dem Start zählt ein Countdown 3 – 2 – 1 herunter, erst dann erscheinen die Zeichen und die Zeit läuft.</li>
          <li>Falsch: Die Lösung wird gezeigt, die Combo ist weg. Mit „Fehler nachtippen“ tippst du sie einmal selbst (ohne Punkte), sonst geht es nach kurzer Pause weiter.</li>
          <li>Rekorde werden pro Einstellung gespeichert – auch getrennt nach „Fehler nachtippen“.</li>
          <li>Jeder Treffer = 10 Punkte × Combo-Bonus (×2 ab 10 in Folge, bis ×5).</li>
          <li>Varianten wie <em>si/shi</em>, <em>tu/tsu</em>, <em>hu/fu</em> zählen auch. Für <span class="jp">ん</span> reicht ein „n“.</li>
          <li>Zeichen, die du oft falsch hast, kommen häufiger dran.</li>
        </ul>
      </details>
    </div>
  );
}
