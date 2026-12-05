import { useState } from 'preact/hooks';
import { useCanSpeak } from '../../components/Sheet';
import { PageHeader, Segmented, Toggle } from '../../components/ui';
import type { WordKind } from '../../data/conjugation';
import { setSetting, useSettings } from '../../services/settings';
import type { Kana, Progress, Word } from '../../types';
import { FORM_GROUPS, GROUP_LABEL, KIND_LABEL, type ConjConfig, type FormGroup } from './config';
import { buildConjTasks } from './plan';

interface Props {
  all: Kana[];
  words: Word[];
  levels: number[];
  progress: Map<string, Progress>;
  initial: ConjConfig;
  onStart: (c: ConjConfig) => void;
  onBack: () => void;
}

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function ChipSelect<T extends string>(props: { label: string; options: { value: T; label: preact.ComponentChildren }[]; value: T[]; onChange: (v: T[]) => void }) {
  return (
    <div class="field">
      <div class="field-label">{props.label}</div>
      <div class="chip-row cj-chips" role="group" aria-label={props.label}>
        {props.options.map((o) => (
          <button key={o.value} class={`chip ${props.value.includes(o.value) ? 'active' : ''}`} aria-pressed={props.value.includes(o.value)} onClick={() => props.onChange(toggle(props.value, o.value))}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Setup({ all, words, levels, initial, onStart, onBack }: Props) {
  const [c, setC] = useState(initial);
  const settings = useSettings();
  const canSpeak = useCanSpeak();
  const tasks = buildConjTasks(words, all, c);
  const wordCount = new Set(tasks.map((t) => t.word.id)).size;
  const verbOnly = (f: FormGroup) => f === 'polite' || f === 'teiru' || f === 'potential' || f === 'volitional';
  const adjOnlyVerbForms = tasks.length === 0 && c.forms.length > 0 && c.forms.every(verbOnly) && !c.kinds.includes('verb');
  const onlyN5N4 = c.level < 4 && c.kinds.includes('verb') && c.forms.some((f) => f === 'potential' || f === 'volitional');

  return (
    <div class="ks-setup">
      <PageHeader title="Konjugation" subtitle="Verben und Adjektive beugen – die Form in Romaji tippen." onBack={onBack} />

      <div class="card stack">
        <Segmented<number>
          label="Wörter aus"
          options={levels.map((l) => ({ value: l, label: `N${l}` }))}
          value={c.level}
          onChange={(level) => setC({ ...c, level })}
        />
        <ChipSelect<WordKind>
          label="Wortarten"
          options={(['verb', 'adj-i', 'adj-na'] as WordKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
          value={c.kinds}
          onChange={(kinds) => setC({ ...c, kinds })}
        />
        <ChipSelect<FormGroup>
          label="Formen"
          options={FORM_GROUPS.map((g) => ({
            value: g,
            label: <>{GROUP_LABEL[g].label} <span class="jp" lang="ja">{GROUP_LABEL[g].ending}</span></>,
          }))}
          value={c.forms}
          onChange={(forms) => setC({ ...c, forms })}
        />
      </div>

      <div class="card stack">
        <div class="field">
          <div class="field-label">Hilfe</div>
          <Toggle label="Wortgruppe zeigen" hint="る-Verb, う-Verb, unregelmäßig, い-/な-Adjektiv" checked={c.showClass} onChange={(showClass) => setC({ ...c, showClass })} />
        </div>
        {canSpeak && (
          <div class="field">
            <div class="field-label">Audio</div>
            <Toggle label="Form vorlesen" hint="Nach jeder gelösten Form (japanische Stimme)" checked={c.speak} onChange={(speak) => setC({ ...c, speak })} />
          </div>
        )}
      </div>

      <div class="ks-setup-info">
        {tasks.length > 0
          ? <span><strong>{wordCount}</strong> Wörter · {tasks.length} Formen</span>
          : <span>{adjOnlyVerbForms ? 'Diese Formen gibt es nur für Verben.' : onlyN5N4 ? 'Potential- und Willensform gibt es bisher nur für N5/N4-Verben.' : 'Wähle mindestens eine Wortart und eine Form.'}</span>}
        {tasks.length > 0 && onlyN5N4 && <span class="small muted">Potential- und Willensform nur bei N5/N4-Verben</span>}
      </div>

      <button class="btn btn-primary btn-big" disabled={tasks.length === 0} onClick={() => onStart(c)}>Start</button>

      <div class="card">
        <Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </div>

      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Oben steht das Wort in der Grundform, darunter die gesuchte Form. Tippe die ganze Form in Romaji, z. B. 書く → „kaite“ für 書いて.</li>
          <li>Die Formen werden nach festen Regeln aus den Wortarten im Wörterbuch (JMdict) gebildet – nicht von Hand eingetragen.</li>
          <li>Falsch: Das richtige Kana erscheint rot – einmal richtig tippen, dann weiter. Danach steht unten die Form mit der Regel.</li>
          <li>Regeln, bei denen du oft danebenliegst (z. B. う-Verben auf む mit て), kommen häufiger dran.</li>
          <li>Bei な-Adjektiven ist die Verneinung じゃない gefragt (ではない ist die förmlichere Variante).</li>
          <li>Verlaufsform = て-Form ＋ いる (食べている „isst gerade“), höflich ＋ います.</li>
          <li>Potentialform (können): る-Verben ＋ られる (食べられる – das kürzere 食べれる ist Umgangssprache und zählt hier nicht), う-Verben auf den e-Laut ＋ る (書ける), する → できる, 来る → 来られる.</li>
          <li>Willensform (lass uns …): る-Verben ＋ よう, う-Verben auf den o-Laut ＋ う (書こう), höflich ～ましょう. Beide Formen kommen nur bei Verben dran, die man absichtlich tut – nicht bei 咲く, 降る oder 分かる (Liste für N5/N4 von Hand geprüft).</li>
        </ul>
      </details>
    </div>
  );
}
