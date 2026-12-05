import { primaryDe, primaryEn } from '../../data/wordMeaning';
import type { ListenTask } from './plan';

export interface ListenStats { done: number; correct: number; bestStreak: number; durationMs: number; missed: ListenTask[]; }
interface Props { stats: ListenStats; onAgain: () => void; onSetup: () => void; onExit: () => void; }

export function Summary({ stats: s, onAgain, onSetup, onExit }: Props) {
  const missed = [...new Map(s.missed.map((t) => [t.word.id, t])).values()];
  const secs = Math.round(s.durationMs / 1000);
  return (
    <div class="ks-result">
      <p class="muted center small">Lang oder kurz?</p>
      <h1 class="center">Gut gehört!</h1>
      <div class="big-score"><strong>{s.correct} / {s.done}</strong><span>richtig erkannt</span></div>
      <div class="stat-grid">
        <div class="stat"><strong>{s.bestStreak}</strong><span>Beste Serie</span></div>
        <div class="stat"><strong>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</strong><span>Dauer</span></div>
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
          {missed.map((t) => (
            <li key={t.word.id}>
              <span class="kw-list-word jp" lang="ja">{t.word.kana}</span>
              <span class="muted small">nicht <span class="jp" lang="ja">{t.trap}</span> · {primaryDe(t.word) ?? primaryEn(t.word)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
