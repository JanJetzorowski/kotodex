import { useState } from 'preact/hooks';
import { ScopePicker } from '../../components/ScopePicker';
import { useCanSpeak } from '../../components/Sheet';
import { PageHeader, Toggle } from '../../components/ui';
import { wordsInScope } from '../../data/chapters';
import { setSetting, useSettings } from '../../services/settings';
import type { Progress, Word } from '../../types';
import { readable, type ReadingConfig } from './config';
import { SkillHint } from '../../components/SkillStages';

interface Props { words: Word[]; levels: number[]; progress: Map<string, Progress>; initial: ReadingConfig; onStart: (c: ReadingConfig) => void; onBack: () => void; }

export function Setup({ words, levels, progress, initial, onStart, onBack }: Props) {
  const [c, setC] = useState(initial);
  const settings = useSettings();
  const canSpeak = useCanSpeak();
  const count = wordsInScope(words, c.scope).filter(readable).length;

  return (
    <div class="ks-setup">
      <PageHeader title="Lesung tippen" subtitle="Wort mit Kanji sehen, Lesung in Romaji tippen." onBack={onBack} />

      <div class="card stack">
        <ScopePicker words={words} levels={levels} progress={progress} value={c.scope} onChange={(scope) => setC({ ...c, scope })} filter={readable} />
        <SkillHint skill="reading" />
      </div>
      <div class="card stack">
        <div class="field">
          <div class="field-label">Hilfe</div>
          <Toggle label="Bedeutung zeigen" hint="Deutsche Bedeutung unter dem Wort" checked={c.hint} onChange={(hint) => setC({ ...c, hint })} />
        </div>
        {canSpeak && (
          <div class="field">
            <div class="field-label">Audio</div>
            <Toggle label="Wörter vorlesen" hint="Nach jedem gelösten Wort (japanische Stimme)" checked={c.speak} onChange={(speak) => setC({ ...c, speak })} />
          </div>
        )}
      </div>

      <div class="ks-setup-info"><span>{count} Wörter mit Kanji in dieser Auswahl</span></div>

      <button class="btn btn-primary btn-big" disabled={count === 0} onClick={() => onStart(c)}>Start</button>

      <div class="card">
        <Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </div>

      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Nur Wörter, die man mit Kanji schreibt – Wörter in Kana übst du in „Kana-Wörter“.</li>
          <li>Die Kästchen zeigen, wie viele Kana die Lesung hat; getippte Kana erscheinen darin.</li>
          <li>Falsch: Das richtige Kana und seine Romaji erscheinen rot – einmal richtig tippen, dann weiter.</li>
          <li>っ: Konsonant verdoppeln, ー: Vokal wiederholen, ん: „n“ oder „nn“.</li>
          <li>Neue Wörter kommen dosiert (wie im Vokabel-Quiz) und zählen für deinen Wörterdex.</li>
          <li>Das gelöste Wort steht danach unten mit Bedeutung – mit 🔊 kannst du es anhören.</li>
        </ul>
      </details>
    </div>
  );
}
