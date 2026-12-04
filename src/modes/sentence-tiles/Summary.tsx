import { SentenceText, Translation } from '../../components/SentenceText';
import { tatoebaUrl } from '../../data/sentences';
import type { TilesStats } from './Play';

interface Props { stats: TilesStats; onAgain: () => void; onSetup: () => void; onExit: () => void; }

function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function Summary({ stats: s, onAgain, onSetup, onExit }: Props) {
  const missed = [...new Map(s.missed.map((x) => [x.id, x])).values()];
  return (
    <div class="ks-result">
      <p class="muted center small">Satzbau</p>
      <h1 class="center">Gut gebaut!</h1>
      <div class="big-score"><strong>{s.correct} / {s.done}</strong><span>Sätze richtig</span></div>
      <div class="stat-grid">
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
        <ul class="kw-list card st-missed">
          {missed.map((x) => (
            <li key={x.id}>
              <span class="st-solution"><SentenceText s={x} /></span>
              <span class="muted small"><Translation s={x} /> · <a href={tatoebaUrl(x)} target="_blank" rel="noopener noreferrer">Tatoeba</a></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
