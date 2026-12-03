import { MistakeList } from '../kana/MistakeList';
import type { WeakPlan } from './plan';
import type { WeakStats } from './Play';

interface Props { plan: WeakPlan; stats: WeakStats; onAgain: () => void; onSetup: () => void; onExit: () => void; }

function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function Summary({ plan, stats: s, onAgain, onSetup, onExit }: Props) {
  const total = s.correct + s.wrong;
  const done = new Set(s.done);
  const title = plan.mode === 'items'
    ? (s.finished ? 'Alle geschafft!' : 'Training beendet')
    : (s.finished ? 'Runde geschafft!' : 'Runde beendet');

  return (
    <div class="ks-result">
      <p class="muted center small">{plan.focus ? `Fokus: ${plan.focus.char}` : plan.mode === 'items' ? 'Problemzeichen' : 'Verwechsler'}</p>
      <h1 class="center">{title}</h1>

      <div class="big-score">
        <strong>{Math.round((s.correct / total) * 100)} %</strong>
        <span>Trefferquote</span>
      </div>

      <div class="stat-grid">
        {plan.mode === 'items'
          ? <div class="stat"><strong>{done.size} / {plan.pool.length}</strong><span>geschafft</span></div>
          : <div class="stat"><strong>{total}</strong><span>Zeichen</span></div>}
        <div class="stat"><strong>{formatDuration(s.durationMs)}</strong><span>Dauer</span></div>
      </div>

      {plan.mode === 'items' ? (
        <>
          <h2 class="section-title">Zeichen</h2>
          <ul class="weak-chips result card">
            {plan.pool.map((k) => (
              <li key={k.id} class={done.has(k.id) ? 'done' : ''}>
                <span class="jp" lang="ja">{k.char}</span>
                <span class="small">{done.has(k.id) ? '✓ geschafft' : 'offen'}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <h2 class="section-title">Ergebnis pro Zeichen</h2>
          <ul class="weak-chips result card">
            {plan.pool.map((k) => {
              const [c, n] = s.perKana[k.id] ?? [0, 0];
              return (
                <li key={k.id} class={n > 0 && c === n ? 'done' : ''}>
                  <span class="jp" lang="ja">{k.char}</span>
                  <span class="small">{c} / {n}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div class="btn-col">
        <button class="btn btn-primary btn-big" onClick={onAgain}>Nochmal</button>
        <div class="btn-row">
          <button class="btn" onClick={onSetup}>Einstellungen</button>
          <button class="btn" onClick={onExit}>Zurück</button>
        </div>
      </div>

      <MistakeList mistakes={s.mistakes} />
    </div>
  );
}
