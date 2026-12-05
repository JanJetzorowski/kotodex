import { useState } from 'preact/hooks';
import { ScopePicker } from '../../components/ScopePicker';
import { PageHeader, Segmented, Toggle } from '../../components/ui';
import { wordsInScope } from '../../data/chapters';
import { useCanSpeak } from '../../components/Sheet';
import { effectiveStage } from '../../services/progress';
import { SkillHint } from '../../components/SkillStages';
import type { SkillMaps } from '../../lib/useSkillProgress';
import { setSetting, useSettings } from '../../services/settings';
import type { Word } from '../../types';
import { directionSkill, isAudio, isPicture, MAX_LEARNING, poolFilter, type Direction, type QuizConfig } from './config';

interface Props { words: Word[]; levels: number[]; progress: SkillMaps; initial: QuizConfig; onStart: (c: QuizConfig) => void; onBack: () => void; }

export function Setup({ words, levels, progress: maps, initial, onStart, onBack }: Props) {
  const canSpeak = useCanSpeak();
  // The voice check is async: keep the stored direction and only fall back while rendering.
  const [c, setC] = useState<QuizConfig>(initial);
  const settings = useSettings();
  const now = Date.now();
  const direction = isAudio(c.direction) && !canSpeak ? 'jp-de' : c.direction;
  const progress = maps[directionSkill(direction)];
  const scoped = wordsInScope(words, c.scope).filter(poolFilter(c.direction));
  let learned = 0;
  let learning = 0;
  for (const w of scoped) {
    const p = progress.get(w.id);
    if (!p?.seen) continue;
    if (effectiveStage(p, now) >= 2) learned++; else learning++;
  }
  const riddle = direction === 'audio-kanji';
  const picture = isPicture(direction);
  const title = riddle ? 'Hör-Rätsel' : picture ? 'Bilder-Quiz' : 'Vokabel-Quiz';
  const subtitle = riddle
    ? 'Wort hören, die richtige Kanji-Schreibweise wählen – 4 Antworten.'
    : direction === 'image' ? 'Bild sehen, das passende japanische Wort wählen – 4 Antworten.'
      : direction === 'audio-image' ? 'Wort hören, das passende Bild antippen – 4 Bilder.' : 'Wort und Bedeutung zuordnen – 4 Antworten.';

  return (
    <div class="ks-setup">
      <PageHeader
        title={title}
        subtitle={subtitle}
        onBack={onBack}
      />

      <div class="card stack">
        <ScopePicker words={words} levels={levels} progress={progress} value={c.scope} onChange={(scope) => setC({ ...c, scope })} filter={riddle || picture ? poolFilter(direction) : undefined} />
      </div>

      <div class="card stack">
        <Segmented<Direction>
          label="Richtung"
          options={[
            { value: 'jp-de', label: <><span class="jp seg-kana">語</span>→ Deutsch</> },
            { value: 'de-jp', label: <><span class="seg-kana">De</span>→ 語</> },
            ...(canSpeak ? [
              { value: 'audio' as const, label: <><span class="seg-kana">🔊</span>→ 語</> },
              { value: 'audio-kanji' as const, label: <><span class="seg-kana">🔊</span><span>→ <span class="jp">字</span></span></> },
            ] : []),
            { value: 'image', label: <><span class="seg-kana">🖼️</span>→ 語</> },
            ...(canSpeak ? [{ value: 'audio-image' as const, label: <><span class="seg-kana">🔊</span>→ 🖼️</> }] : []),
          ]}
          columns={3}
          value={direction}
          onChange={(d) => setC({ ...c, direction: d })}
        />
        <SkillHint skill={directionSkill(direction)} />
        {isAudio(c.direction) && !canSpeak && <p class="small text-bad">Für Hör-Aufgaben braucht es eine japanische Stimme (siehe Info-Seite).</p>}
        {!isAudio(direction) && (
          <div class="field">
            <div class="field-label">Anzeige</div>
            <Toggle label="Furigana zeigen" hint="Lesung in Kana über den Kanji – auch während der Runde umschaltbar" checked={c.furigana} onChange={(furigana) => setC({ ...c, furigana })} />
          </div>
        )}
        {!isAudio(direction) && canSpeak && (
          <div class="field">
            <div class="field-label">Audio</div>
            <Toggle label="Wort vorlesen" hint="Nach jeder Antwort (japanische Stimme)" checked={c.speakAfter} onChange={(speakAfter) => setC({ ...c, speakAfter })} />
          </div>
        )}
      </div>

      <div class="ks-setup-info">
        {picture && scoped.length === 0
          ? <span>Bilder gibt es bisher nur für konkrete Wörter aus N5–N3.</span>
          : <span><strong>{learned}</strong> gelernt · <strong>{learning}</strong> in Arbeit · {scoped.length - learned - learning} neu</span>}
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
          <li>Hör-Rätsel (🔊 → 字): Du hörst ein Wort und wählst, wie es mit Kanji geschrieben wird. Die falschen Antworten teilen sich oft ein Kanji mit der richtigen; gleich klingende Wörter kommen nie zusammen dran.</li>
          <li>Hören → Bild (🔊 → 🖼️): Du hörst ein Wort und tippst das passende Bild an – gut, um Wörter am Klang zu erkennen. Zählt wie alle Hör-Aufgaben für die Lesung.</li>
          <li>Bilder-Quiz (🖼️ → 語): nur Wörter, die sich eindeutig zeichnen lassen (Tiere, Essen, Dinge, Wetter …). Die Bilder sind Emoji, von Claude passend zugeordnet; falsche Antworten haben immer ein anderes Bild.</li>
          <li>Der Knopf „あ Lesung“ oben rechts blendet die Furigana auch mitten in der Runde ein oder aus. Bei „Hören → Wort“ gibt es keine Furigana – dort ist die Lesung die Antwort.</li>
          <li>Nach einer falschen Antwort kannst du das Wort mit 🔊 anhören.</li>
          <li>Bedeutung und Lesung haben im Wörterdex je eine eigene Stufe: Japanisch ↔ Deutsch zählt für die Bedeutung, Hören → Wort und das Hör-Rätsel für die Lesung.</li>
          <li>Am PC: Tasten 1–4 wählen, Enter für Weiter, R spielt das Wort noch einmal ab.</li>
        </ul>
      </details>
    </div>
  );
}
