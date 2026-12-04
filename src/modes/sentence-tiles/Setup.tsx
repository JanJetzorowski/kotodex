import { useState } from 'preact/hooks';
import { useCanSpeak } from '../../components/Sheet';
import { PageHeader, Segmented, Toggle } from '../../components/ui';
import { loadSentences, type SentencesMeta } from '../../data/sentences';
import { useAsync } from '../../lib/useAsync';
import { setSetting, useSettings } from '../../services/settings';
import { usableForTiles, type TilesConfig, type TilesPrompt } from './config';

interface Props { meta: SentencesMeta; initial: TilesConfig; onStart: (c: TilesConfig) => void; onBack: () => void; }

export function Setup({ meta, initial, onStart, onBack }: Props) {
  const canSpeak = useCanSpeak();
  const [c, setC] = useState<TilesConfig>(initial);
  const settings = useSettings();
  const prompt: TilesPrompt = c.prompt === 'audio' && !canSpeak ? 'translation' : c.prompt;
  const list = useAsync(() => loadSentences(c.level), [c.level]);
  const usable = list.status === 'ok' ? list.value.filter(usableForTiles) : [];
  const german = usable.filter((s) => s.de).length;

  return (
    <div class="ks-setup">
      <PageHeader title="Satzbau" subtitle="Echte Sätze aus Teilen zusammensetzen – wie bei Kacheln." onBack={onBack} />

      <div class="card stack">
        <Segmented<number>
          label="Sätze aus"
          options={meta.levels.map((l) => ({ value: l, label: `N${l}` }))}
          value={c.level}
          onChange={(level) => setC({ ...c, level })}
        />
        <Segmented<TilesPrompt>
          label="Vorgabe"
          options={[
            { value: 'translation', label: 'Übersetzung' },
            ...(canSpeak ? [{ value: 'audio' as const, label: '🔊 Hören' }] : []),
          ]}
          value={prompt}
          onChange={(p) => setC({ ...c, prompt: p })}
        />
        <div class="field">
          <div class="field-label">Anzeige</div>
          <Toggle label="Furigana zeigen" hint="Lesung über den Kanji der Kacheln – auch während der Runde umschaltbar" checked={c.furigana} onChange={(furigana) => setC({ ...c, furigana })} />
          {canSpeak && prompt === 'translation' && (
            <Toggle label="Satz vorlesen" hint="Nach jeder Antwort (japanische Stimme)" checked={c.speak} onChange={(speak) => setC({ ...c, speak })} />
          )}
        </div>
      </div>

      <div class="ks-setup-info">
        {list.status === 'ok' && <span><strong>{usable.length}</strong> Sätze · {german} mit deutscher Übersetzung</span>}
      </div>

      <button class="btn btn-primary btn-big" disabled={!usable.length} onClick={() => onStart({ ...c, prompt })}>Start</button>

      <div class="card">
        <Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </div>

      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Oben steht, was der Satz bedeutet (oder du hörst ihn). Tippe die Kacheln in der richtigen Reihenfolge an; antippen in deinem Satz legt eine Kachel zurück.</li>
          <li>Im Japanischen steht das Verb am Ende. Teile mit Partikel (は, が, を, に …) dürfen ihren Platz oft tauschen – solche Reihenfolgen zählen als „auch richtig“, du siehst dann das Original.</li>
          <li>Sätze mit Nebensatz gelten nur in der Original-Reihenfolge.</li>
          <li>Das Level eines Satzes ist sein schwerstes Wort. Wörter außerhalb der JLPT-Listen sind nach ihren Kanji eingeschätzt.</li>
          <li>Die Sätze stammen von Tatoeba (tatoeba.org, CC BY 2.0 FR) – nur geprüfte Beispielsätze. Deutsch, wo es eine Übersetzung gibt, sonst Englisch.</li>
          <li>Am PC: Tasten 1–9 legen Kacheln, Rücktaste nimmt die letzte zurück, Enter = weiter, R = anhören.</li>
        </ul>
      </details>
    </div>
  );
}
