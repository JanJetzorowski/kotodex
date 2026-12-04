import { useState } from 'preact/hooks';
import { ScopePicker } from '../../components/ScopePicker';
import { PageHeader, Segmented, Toggle } from '../../components/ui';
import { wordsInScope } from '../../data/chapters';
import { useCanSpeak } from '../../components/Sheet';
import { effectiveStage } from '../../services/progress';
import { setSetting, useSettings } from '../../services/settings';
import type { Progress, Word } from '../../types';
import { MAX_LEARNING, type Direction, type QuizConfig } from './config';

interface Props { words: Word[]; levels: number[]; progress: Map<string, Progress>; initial: QuizConfig; onStart: (c: QuizConfig) => void; onBack: () => void; }

export function Setup({ words, levels, progress, initial, onStart, onBack }: Props) {
  const canSpeak = useCanSpeak();
  const [c, setC] = useState<QuizConfig>(initial.direction === 'audio' && !canSpeak ? { ...initial, direction: 'jp-de' } : initial);
  const settings = useSettings();
  const now = Date.now();
  const scoped = wordsInScope(words, c.scope);
  let learned = 0;
  let learning = 0;
  for (const w of scoped) {
    const p = progress.get(w.id);
    if (!p?.seen) continue;
    if (effectiveStage(p, now) >= 2) learned++; else learning++;
  }
  const direction = c.direction === 'audio' && !canSpeak ? 'jp-de' : c.direction;

  return (
    <div class="ks-setup">
      <PageHeader title="Vokabel-Quiz" subtitle="Wort und Bedeutung zuordnen – 4 Antworten." onBack={onBack} />

      <div class="card stack">
        <ScopePicker words={words} levels={levels} progress={progress} value={c.scope} onChange={(scope) => setC({ ...c, scope })} />
      </div>

      <div class="card stack">
        <Segmented<Direction>
          label="Richtung"
          options={[
            { value: 'jp-de', label: <><span class="jp seg-kana">語</span>→ Deutsch</> },
            { value: 'de-jp', label: <><span class="seg-kana">De</span>→ 語</> },
            ...(canSpeak ? [{ value: 'audio' as const, label: <><span class="seg-kana">🔊</span>→ 語</> }] : []),
          ]}
          value={direction}
          onChange={(d) => setC({ ...c, direction: d })}
        />
        {direction !== 'audio' && (
          <div class="field">
            <div class="field-label">Anzeige</div>
            <Toggle label="Furigana zeigen" hint="Lesung in Kana über den Kanji – auch während der Runde umschaltbar" checked={c.furigana} onChange={(furigana) => setC({ ...c, furigana })} />
          </div>
        )}
        {direction !== 'audio' && canSpeak && (
          <div class="field">
            <div class="field-label">Audio</div>
            <Toggle label="Wort vorlesen" hint="Nach jeder Antwort (japanische Stimme)" checked={c.speakAfter} onChange={(speakAfter) => setC({ ...c, speakAfter })} />
          </div>
        )}
      </div>

      <div class="ks-setup-info">
        <span><strong>{learned}</strong> gelernt · <strong>{learning}</strong> in Arbeit · {scoped.length - learned - learning} neu</span>
      </div>

      <button class="btn btn-primary btn-big" disabled={scoped.length === 0} onClick={() => onStart({ ...c, direction })}>Start</button>

      <div class="card">
        <Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </div>

      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Neue Wörter kommen dosiert: höchstens {MAX_LEARNING} sind gleichzeitig „in Arbeit“. Erst wenn du welche kannst (3× in Folge richtig = gelernt), kommen neue dazu.</li>
          <li>Falsch geraten ist okay – dann siehst du die Lösung und lernst das Wort so kennen.</li>
          <li>Gelernte Wörter kommen zur Wiederholung, vor allem nach Fehlern oder langer Pause.</li>
          <li>Falsche Antworten kommen bevorzugt aus deinen echten Verwechslungen.</li>
          <li>Unter der deutschen Bedeutung steht klein das Englische (die deutschen Bedeutungen aus JMdict sind nicht immer nach Häufigkeit sortiert).</li>
          <li>Der Knopf „あ Lesung“ oben rechts blendet die Furigana auch mitten in der Runde ein oder aus. Bei „Hören → Wort“ gibt es keine Furigana – dort ist die Lesung die Antwort.</li>
          <li>Nach einer falschen Antwort kannst du das Wort mit 🔊 anhören.</li>
          <li>Am PC: Tasten 1–4 wählen, Enter für Weiter, R spielt das Wort noch einmal ab.</li>
        </ul>
      </details>
    </div>
  );
}
