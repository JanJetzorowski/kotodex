import { scopeLabel } from '../../data/chapters';
import { primaryDe, primaryEn } from '../../data/wordMeaning';
import { Headword } from '../../pages/dictionary/Ruby';
import { DIRECTION_LABEL, type QuizConfig } from './config';
import type { QuizStats } from './Play';

interface Props { config: QuizConfig; stats: QuizStats; onAgain: () => void; onSetup: () => void; onExit: () => void; }

function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function Summary({ config, stats: s, onAgain, onSetup, onExit }: Props) {
  const total = s.correct + s.wrong;
  const missed = [...new Map(s.missed.map((w) => [w.id, w])).values()];
  return (
    <div class="ks-result">
      <p class="muted center small">{scopeLabel(config.scope)} · {DIRECTION_LABEL[config.direction]}</p>
      <h1 class="center">Gut geübt!</h1>

      <div class="big-score">
        <strong>{Math.round((s.correct / total) * 100)} %</strong>
        <span>Trefferquote</span>
      </div>

      <div class="stat-grid">
        <div class="stat"><strong>{total}</strong><span>Fragen</span></div>
        <div class="stat"><strong>{s.newlyLearned}</strong><span>neu gelernt</span></div>
        <div class="stat"><strong>{s.bestStreak}</strong><span>Beste Serie</span></div>
        <div class="stat"><strong>{formatDuration(s.durationMs)}</strong><span>Dauer</span></div>
      </div>

      <div class="btn-col">
        <button class="btn btn-primary btn-big" onClick={onAgain}>Weiter üben</button>
        <div class="btn-row">
          <button class="btn" onClick={onSetup}>Einstellungen</button>
          <button class="btn" onClick={onExit}>Zurück</button>
        </div>
      </div>

      <h2 class="section-title">{missed.length ? `Noch üben (${missed.length})` : 'Keine Fehler – stark!'}</h2>
      {missed.length > 0 && (
        <ul class="kw-list card">
          {missed.map((w) => (
            <li key={w.id}>
              <span class="kw-list-word"><Headword w={w} /></span>
              <span class="muted small">{primaryDe(w) ?? primaryEn(w)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
