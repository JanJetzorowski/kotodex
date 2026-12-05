import { useState } from 'preact/hooks';
import { ScopePicker } from '../../components/ScopePicker';
import { useCanSpeak } from '../../components/Sheet';
import { PageHeader, Segmented, Toggle } from '../../components/ui';
import { wordsInScope } from '../../data/chapters';
import { effectiveStage } from '../../services/progress';
import { SkillHint } from '../../components/SkillStages';
import type { SkillMaps } from '../../lib/useSkillProgress';
import { setSetting, useSettings } from '../../services/settings';
import type { Kanji } from '../../types';
import { canShowReadings, directionSkill, KANJI_CHAPTERS, type KanjiDirection, type KanjiQuizConfig } from './config';

interface Props { kanji: Kanji[]; levels: number[]; progress: SkillMaps; initial: KanjiQuizConfig; onStart: (c: KanjiQuizConfig) => void; onBack: () => void; }

export function Setup({ kanji, levels, progress: maps, initial, onStart, onBack }: Props) {
  const [c, setC] = useState(initial);
  const progress = maps[directionSkill(c.direction)];
  const settings = useSettings();
  const canSpeak = useCanSpeak();
  const now = Date.now();
  const scoped = wordsInScope(kanji, c.scope, KANJI_CHAPTERS);
  let learned = 0;
  let learning = 0;
  for (const k of scoped) {
    const p = progress.get(k.id);
    if (!p?.seen) continue;
    if (effectiveStage(p, now) >= 2) learned++; else learning++;
  }

  return (
    <div class="ks-setup">
      <PageHeader title="Kanji-Quiz" subtitle="Kanji, Bedeutung und Lesung zuordnen – 4 Antworten." onBack={onBack} />

      <div class="card stack">
        <ScopePicker words={kanji} chapterOpts={KANJI_CHAPTERS} levels={levels} progress={progress} value={c.scope} onChange={(scope) => setC({ ...c, scope })} />
      </div>

      <div class="card stack">
        <Segmented<KanjiDirection>
          label="Richtung"
          options={[
            { value: 'k-m', label: <><span class="jp seg-kana">字</span>→ Bedeutung</> },
            { value: 'm-k', label: <><span class="seg-kana">Abc</span>→ 字</> },
            { value: 'k-r', label: <><span class="jp seg-kana">字</span>→ Lesung</> },
          ]}
          value={c.direction}
          onChange={(direction) => setC({ ...c, direction })}
        />
        <SkillHint skill={directionSkill(c.direction)} />
        {canShowReadings(c.direction) && (
          <div class="field">
            <div class="field-label">Anzeige</div>
            <Toggle label="Lesung zeigen" hint="On/Kun unter dem Kanji – auch während der Runde umschaltbar" checked={c.readings} onChange={(readings) => setC({ ...c, readings })} />
          </div>
        )}
        {canSpeak && (
          <div class="field">
            <div class="field-label">Audio</div>
            <Toggle label="Beispielwort vorlesen" hint="Nach jeder Antwort das erste Beispielwort (japanische Stimme)" checked={c.speakAfter} onChange={(speakAfter) => setC({ ...c, speakAfter })} />
          </div>
        )}
      </div>

      <div class="ks-setup-info">
        <span><strong>{learned}</strong> gelernt · <strong>{learning}</strong> in Arbeit · {scoped.length - learned - learning} neu</span>
      </div>

      <button class="btn btn-primary btn-big" disabled={scoped.length === 0} onClick={() => onStart(c)}>Start</button>

      <div class="card">
        <Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </div>

      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Kapitel à 20 Kanji, die häufigsten zuerst (nach Zeitungs-Häufigkeit).</li>
          <li>Neue Kanji kommen dosiert: höchstens 8 gleichzeitig „in Arbeit“, gelernt = 3× in Folge richtig.</li>
          <li>Bei „Bedeutung → Kanji“ sind die falschen Antworten bewusst ähnlich aussehende Kanji (gleiche Bausteine, ähnliche Strichzahl).</li>
          <li>Kanji-Bedeutungen gibt es in den Quelldaten nur auf Englisch. Ist ein Kanji allein auch ein Wort (水 → みず), steht die deutsche Wortbedeutung dabei.</li>
          <li>Lesungen: On-Lesung in Katakana, Kun-Lesung in Hiragana; in Klammern die Okurigana (み(る) = 見る).</li>
          <li>Bei „Kanji → Bedeutung“ blendet „あ Lesung“ oben rechts die Lesungen auch mitten in der Runde ein oder aus.</li>
          <li>Nach einer falschen Antwort kannst du die Beispielwörter mit 🔊 anhören – so hörst du die Lesungen im echten Wort.</li>
          <li>Bedeutung und Lesung haben im Kanjidex je eine eigene Stufe: „Kanji → Lesung“ zählt für die Lesung, die beiden anderen Richtungen für die Bedeutung. Auch „in Arbeit“ und „neu“ zählen je Fähigkeit.</li>
        </ul>
      </details>
    </div>
  );
}
