import { useMemo, useState } from 'preact/hooks';
import { PageHeader, Segmented, Toggle } from '../../components/ui';
import { useCanSpeak } from '../../components/Sheet';
import { setSetting, useSettings } from '../../services/settings';
import type { Kana, Word } from '../../types';
import type { ScriptChoice } from '../kana/pool';
import { scriptFilter, type WordsConfig } from './config';
import { buildTasks } from './wordTrainer';

interface Props { all: Kana[]; words: Word[]; levels: number[]; initial: WordsConfig; onStart: (c: WordsConfig) => void; onBack: () => void; }

export function Setup({ all, words, levels, initial, onStart, onBack }: Props) {
  const [c, setC] = useState(initial);
  const settings = useSettings();
  const canSpeak = useCanSpeak();
  const counts = useMemo(() => {
    const lw = words.filter((w) => w.jlpt === c.level);
    return {
      hira: buildTasks(lw, all, scriptFilter('hira')).length,
      kata: buildTasks(lw, all, scriptFilter('kata')).length,
      mixed: buildTasks(lw, all, scriptFilter('mixed')).length,
    };
  }, [words, all, c.level]);

  return (
    <div class="ks-setup">
      <PageHeader title="Kana-Wörter" subtitle="Echte Wörter in Kana lesen und tippen." onBack={onBack} />

      <div class="card stack">
        {levels.length > 1 && (
          <Segmented<number>
            label="Level"
            options={levels.map((l) => ({ value: l, label: `N${l}` }))}
            value={c.level}
            onChange={(level) => setC({ ...c, level })}
          />
        )}
        <Segmented<ScriptChoice>
          label="Wörter"
          options={[
            { value: 'hira', label: <><span>Hiragana</span><span class="seg-count">{counts.hira}</span></> },
            { value: 'kata', label: <><span>Katakana</span><span class="seg-count">{counts.kata}</span></> },
            { value: 'mixed', label: <><span>Beides</span><span class="seg-count">{counts.mixed}</span></> },
          ]}
          value={c.script}
          onChange={(script) => setC({ ...c, script })}
        />
        {canSpeak && (
          <div class="field">
            <div class="field-label">Audio</div>
            <Toggle label="Wörter vorlesen" hint="Nach jedem gelösten Wort (japanische Stimme)" checked={c.speak} onChange={(speak) => setC({ ...c, speak })} />
          </div>
        )}
      </div>

      <div class="ks-setup-info"><span>{counts[c.script]} Wörter aus N{c.level}</span></div>

      <button class="btn btn-primary btn-big" disabled={counts[c.script] === 0} onClick={() => onStart(c)}>Start</button>

      <div class="card">
        <Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </div>

      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Tippe das Wort Zeichen für Zeichen in Romaji. Fertige Zeichen werden grün.</li>
          <li>Kleines っ: den folgenden Konsonanten verdoppeln (<em>kitte</em>). Langvokal ー: Vokal wiederholen oder „-“ (<em>koohii</em> / <em>ko-hi-</em>).</li>
          <li>ん: „n“ oder „nn“ – beides klappt.</li>
          <li>Falsch: Das Zeichen wird rot, die Lösung steht darunter – einmal richtig tippen, dann geht es weiter.</li>
          <li>Nach jedem Wort siehst du Bedeutung und Schreibung mit Kanji. Wörter mit deinen schwachen Kana kommen öfter.</li>
          <li>Kein Timer – mit ✕ (oder Esc) beenden.</li>
        </ul>
      </details>
    </div>
  );
}
