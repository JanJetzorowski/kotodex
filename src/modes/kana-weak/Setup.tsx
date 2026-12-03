import { useMemo, useState } from 'preact/hooks';
import { PageHeader, Segmented, Toggle } from '../../components/ui';
import { setSetting, useSettings } from '../../services/settings';
import type { Kana, Progress } from '../../types';
import { RetypeField } from '../kana/SetupFields';
import { buildPlan, MAX_ITEMS, PAIR_ROUND, STREAK_GOAL, type WeakConfig, type WeakMode } from './plan';

interface Props {
  all: Kana[];
  progress: Map<string, Progress>;
  initial: WeakConfig;
  focusId?: string;
  onStart: (c: WeakConfig) => void;
  onBack: () => void;
}

const rate = (p: Progress | undefined) => (p?.seen ? `${Math.round((p.wrong / p.seen) * 100)} %` : '–');

export function Setup({ all, progress, initial, focusId, onStart, onBack }: Props) {
  const [c, setC] = useState(initial);
  const settings = useSettings();
  const plan = useMemo(() => buildPlan(all, progress, c.mode, focusId), [all, progress, c.mode, focusId]);
  const empty = plan.pool.length === 0;

  return (
    <div class="ks-setup">
      <PageHeader
        title="Schwächen-Training"
        subtitle={plan.focus ? `Fokus auf ${plan.focus.char} aus deinem Kanadex.` : 'Gezielt üben, was dir schwerfällt.'}
        onBack={onBack}
      />

      <div class="card stack">
        {!plan.focus && (
          <Segmented<WeakMode>
            options={[{ value: 'items', label: 'Problemzeichen' }, { value: 'pairs', label: 'Verwechsler' }]}
            value={c.mode}
            onChange={(mode) => setC({ ...c, mode })}
          />
        )}

        {plan.mode === 'items' && !empty && (
          <div class="field">
            <div class="field-label">
              {plan.focus ? 'Dieses Zeichen und seine Verwechsler' : `Deine ${plan.pool.length} schwächsten Zeichen`}
            </div>
            <ul class="weak-chips">
              {plan.pool.map((k) => (
                <li key={k.id}><span class="jp" lang="ja">{k.char}</span><span class="muted small">{rate(progress.get(k.id))}</span></li>
              ))}
            </ul>
            <p class="small muted">Jedes Zeichen {STREAK_GOAL}× in Folge richtig – dann ist es geschafft.</p>
          </div>
        )}
        {plan.mode === 'pairs' && !empty && (
          <div class="field">
            <div class="field-label">Deine häufigsten Verwechslungen</div>
            <ul class="weak-pairs">
              {plan.pairs.map((p) => (
                <li key={p.a.id + p.b.id}>
                  <span class="jp" lang="ja">{p.a.char}</span><span class="muted">↔</span><span class="jp" lang="ja">{p.b.char}</span>
                  <span class="pill">{p.count}×</span>
                </li>
              ))}
            </ul>
            <p class="small muted">Eine Runde: {PAIR_ROUND} Zeichen, die Paare kommen dicht hintereinander.</p>
          </div>
        )}
        {empty && (
          <p class="small" style={{ margin: 0 }}>
            {c.mode === 'pairs'
              ? 'Noch keine Verwechslungen gespeichert. Sie entstehen, wenn du in Kana-Speed oder Kana-Endlos ein anderes Zeichen tippst (z. B. „shi“ bei ツ).'
              : 'Noch keine Problemzeichen – spiel erst ein paar Runden Kana-Speed oder Kana-Endlos. Zeichen mit Fehlern landen dann hier.'}
          </p>
        )}

        <RetypeField checked={c.retype} onChange={(retype) => setC({ ...c, retype })} />
      </div>

      <button class="btn btn-primary btn-big" disabled={empty} onClick={() => onStart(c)}>Start</button>

      <div class="card">
        <Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </div>

      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Problemzeichen: bis zu {MAX_ITEMS} Zeichen mit der höchsten Fehlerquote, verblasste und neue Schwachstellen zuerst. Frisch korrigierte Zeichen rutschen nach hinten.</li>
          <li>Verwechsler: Paare aus deinen echten Fehlern (z. B. ツ ↔ シ). Beide Zeichen kommen abwechselnd, damit du sie auseinanderhalten lernst.</li>
          <li>Alles zählt wie in den anderen Modi für deinen Kanadex.</li>
          <li>Tipp: Im Kanadex bei jedem Zeichen auf „Üben“ tippen.</li>
        </ul>
      </details>
    </div>
  );
}
