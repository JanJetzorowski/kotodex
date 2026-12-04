import { useState } from 'preact/hooks';
import { useCanSpeak } from '../../components/Sheet';
import { PageHeader, Segmented, Toggle } from '../../components/ui';
import { loadSentences, type SentencesMeta } from '../../data/sentences';
import { useAsync } from '../../lib/useAsync';
import { setSetting, useSettings } from '../../services/settings';
import type { ParticlesConfig } from './config';
import { gapsOf, PARTICLES, type Particle } from './plan';

interface Props { meta: SentencesMeta; initial: ParticlesConfig; onStart: (c: ParticlesConfig) => void; onBack: () => void; }

export function Setup({ meta, initial, onStart, onBack }: Props) {
  const [c, setC] = useState(initial);
  const settings = useSettings();
  const canSpeak = useCanSpeak();
  const list = useAsync(() => loadSentences(c.level), [c.level]);
  const gaps = list.status === 'ok' ? list.value.flatMap((s) => gapsOf(s, c.particles)) : [];
  const toggle = (p: Particle) => setC({ ...c, particles: c.particles.includes(p) ? c.particles.filter((x) => x !== p) : PARTICLES.filter((x) => x === p || c.particles.includes(x)) });

  return (
    <div class="ks-setup">
      <PageHeader title="Partikel" subtitle="Die fehlende Partikel im echten Satz finden – 4 Antworten." onBack={onBack} />

      <div class="card stack">
        <Segmented<number>
          label="Sätze aus"
          options={meta.levels.map((l) => ({ value: l, label: `N${l}` }))}
          value={c.level}
          onChange={(level) => setC({ ...c, level })}
        />
        <div class="field">
          <div class="field-label">Partikeln</div>
          <div class="chip-row cj-chips" role="group" aria-label="Partikeln">
            {PARTICLES.map((p) => (
              <button key={p} class={`chip jp ${c.particles.includes(p) ? 'active' : ''}`} lang="ja" aria-pressed={c.particles.includes(p)} onClick={() => toggle(p)}>{p}</button>
            ))}
          </div>
        </div>
        <div class="field">
          <div class="field-label">Anzeige</div>
          <Toggle label="Furigana zeigen" hint="Lesung über den Kanji – auch während der Runde umschaltbar" checked={c.furigana} onChange={(furigana) => setC({ ...c, furigana })} />
          {canSpeak && <Toggle label="Satz vorlesen" hint="Nach jeder Antwort (japanische Stimme)" checked={c.speak} onChange={(speak) => setC({ ...c, speak })} />}
        </div>
      </div>

      <div class="ks-setup-info">
        {list.status === 'ok' && <span><strong>{gaps.length}</strong> Lücken in {new Set(gaps.map((g) => g.s.id)).size} Sätzen</span>}
      </div>

      <button class="btn btn-primary btn-big" disabled={gaps.length === 0} onClick={() => onStart(c)}>Start</button>

      <div class="card">
        <Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </div>

      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Im Satz fehlt eine Partikel – wähle die richtige. Die Übersetzung darunter hilft.</li>
          <li>Es kommen nur eindeutige Fälle dran: は und も nie (sie können fast jede Partikel ersetzen), und Paare, die oft beide passen (z. B. に/へ, に/と, を/が), werden nicht gegeneinander abgefragt.</li>
          <li>Glaubst du, deine Antwort passt auch? Tippe nach der Antwort auf „Melden“ – Claude prüft die gemeldeten Sätze später.</li>
          <li>Partikeln, bei denen du oft danebenliegst, kommen häufiger; deine echten Verwechslungen werden zu falschen Antworten.</li>
          <li>Die Sätze stammen von Tatoeba (tatoeba.org, CC BY 2.0 FR).</li>
          <li>Am PC: Tasten 1–4 wählen, Enter = weiter, R = anhören.</li>
        </ul>
      </details>
    </div>
  );
}
