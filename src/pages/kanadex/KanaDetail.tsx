import { useEffect, useRef } from 'preact/hooks';
import { getJapaneseVoices, speak } from '../../lib/speech';
import { useAsync } from '../../lib/useAsync';
import { effectiveStage, GOLDEN_STREAK, isGolden, STAGE_RULES } from '../../services/progress';
import type { Kana, Progress, Stage } from '../../types';
import { percent, relativeDay, STAGE_NAMES } from './labels';

interface Props {
  k: Kana;
  all: Kana[];
  progress: Map<string, Progress>;
  now: number;
  onClose: () => void;
}

/** Bottom sheet with stats, next-stage goal and confusions for one kana. */
export function KanaDetail({ k, all, progress, now, onClose }: Props) {
  const p = progress.get(k.id);
  const stage = effectiveStage(p, now);
  const faded = !!p && stage < p.stage;
  const golden = isGolden(p, now);
  const voices = useAsync(() => getJapaneseVoices(), []);
  const canSpeak = voices.status === 'ok' && voices.value.length > 0;
  const sheetRef = useRef<HTMLDivElement>(null);
  const byId = new Map(all.map((x) => [x.id, x]));

  useEffect(() => {
    sheetRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // What you typed instead of this kana …
  const typedInstead = Object.entries(p?.confusions ?? {})
    .map(([id, n]) => ({ kana: byId.get(id), n }))
    .filter((x): x is { kana: Kana; n: number } => !!x.kana)
    .sort((a, b) => b.n - a.n);
  // … and where you typed this kana although another one was asked.
  const mistakenFor = [...progress.values()]
    .filter((o) => o.itemId !== k.id && o.confusions[k.id])
    .map((o) => ({ kana: byId.get(o.itemId), n: o.confusions[k.id] }))
    .filter((x): x is { kana: Kana; n: number } => !!x.kana)
    .sort((a, b) => b.n - a.n);

  const next = stage >= 1 && stage < 4 ? STAGE_RULES[(stage + 1) as 2 | 3 | 4] : null;

  return (
    <div class="sheet-backdrop" onClick={onClose}>
      <div ref={sheetRef} tabIndex={-1} class="sheet" role="dialog" aria-modal="true" aria-label={`Details zu ${k.char}`} onClick={(e) => e.stopPropagation()}>
        <div class="sheet-handle" aria-hidden="true" />
        <div class="detail-head">
          <span class={`detail-char jp stage-${stage}${golden ? ' golden' : ''}`} lang="ja">{k.char}</span>
          <div class="detail-title">
            <strong>{k.romaji.join(' · ')}</strong>
            <span class="muted small">
              {k.script === 'hira' ? 'Hiragana' : 'Katakana'}
              {canSpeak && (
                <button class="btn btn-small detail-audio" onClick={() => speak(k.char)} aria-label="Aussprechen">🔊 Anhören</button>
              )}
            </span>
          </div>
          <button class="icon-btn" onClick={onClose} aria-label="Schließen">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
          </button>
        </div>

        <div class="detail-stage">
          <StageSteps stage={stage} />
          <span>
            Stufe: <strong>{STAGE_NAMES[stage]}</strong>
            {golden && <span class="golden-badge">★ golden</span>}
          </span>
        </div>
        {faded && p && (
          <p class="small muted">Verblasst – lange nicht richtig beantwortet (vorher: {STAGE_NAMES[p.stage]}).</p>
        )}

        {!p?.seen ? (
          <p class="small">Noch nicht gesehen. Spiel Kana-Speed oder Kana-Endlos, um es zu sammeln.</p>
        ) : (
          <>
            <div class="stat-grid compact">
              <div class="stat"><strong>{p.seen}</strong><span>Gesehen</span></div>
              <div class="stat"><strong>{percent(p.wrong, p.seen)}</strong><span>Fehlerquote</span></div>
              <div class="stat"><strong><span class="text-good">{p.correct}</span> / <span class="text-bad">{p.wrong}</span></strong><span>Richtig / Falsch</span></div>
              <div class="stat"><strong>{p.streak}</strong><span>Serie (beste {p.bestStreak})</span></div>
            </div>
            <p class="small muted">
              Zuletzt geübt: {relativeDay(p.lastSeen, now)} · zuletzt richtig: {relativeDay(p.lastCorrect, now)}
            </p>
            {next && (
              <p class="small">
                Nächste Stufe „{STAGE_NAMES[(stage + 1) as Stage]}“: {next.streak} richtig in Folge
                {next.days > 1 ? ` an ${next.days} verschiedenen Tagen` : ''} – aktuell {p.streak}
                {next.days > 1 ? `, ${p.streakDays ?? 0} ${(p.streakDays ?? 0) === 1 ? 'Tag' : 'Tage'}` : ''}.
              </p>
            )}
            {stage === 4 && !golden && (
              <p class="small">Golden wird es nach {GOLDEN_STREAK} richtigen Antworten in Folge – aktuell {p.streak}.</p>
            )}
          </>
        )}

        <h3 class="sub-title">Verwechslungen</h3>
        {typedInstead.length === 0 && mistakenFor.length === 0 && <p class="small muted">Keine – sauber!</p>}
        {typedInstead.length > 0 && (
          <ConfusionList title={`Statt ${k.char} getippt`} items={typedInstead} />
        )}
        {mistakenFor.length > 0 && (
          <ConfusionList title={`${k.char} getippt statt`} items={mistakenFor} />
        )}
      </div>
    </div>
  );
}

function StageSteps({ stage }: { stage: Stage }) {
  return (
    <span class="stage-steps" aria-hidden="true">
      {([1, 2, 3, 4] as const).map((s) => <span key={s} class={s <= stage ? `on stage-${s}` : ''} />)}
    </span>
  );
}

function ConfusionList({ title, items }: { title: string; items: { kana: Kana; n: number }[] }) {
  return (
    <div class="confusions">
      <div class="small muted">{title}:</div>
      <ul>
        {items.map(({ kana, n }) => (
          <li key={kana.id}>
            <span class="jp" lang="ja">{kana.char}</span>
            <span class="muted small">{kana.romaji[0]}</span>
            <span class="pill">{n}×</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
