import { FORM_LABEL, ruleHint } from '../../data/conjugation';
import { Headword } from '../../pages/dictionary/Ruby';
import { answerWord, type ConjStats } from './Play';

interface Props { stats: ConjStats; onAgain: () => void; onSetup: () => void; onExit: () => void; }

function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function Summary({ stats: s, onAgain, onSetup, onExit }: Props) {
  const missed = [...new Map(s.missed.map((t) => [`${t.word.id}:${t.form}`, t])).values()];
  return (
    <div class="ks-result">
      <p class="muted center small">Konjugation</p>
      <h1 class="center">Gut gebeugt!</h1>

      <div class="big-score">
        <strong>{s.perfect} / {s.done}</strong>
        <span>Formen ohne Fehler</span>
      </div>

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
        <ul class="kw-list card cj-missed">
          {missed.map((t) => (
            <li key={`${t.word.id}:${t.form}`}>
              <span class="cj-missed-pair">
                <span class="kw-list-word"><Headword w={t.word} /></span>
                <span class="muted" aria-hidden="true">→</span>
                <span class="kw-list-word"><Headword w={answerWord(t)} /></span>
              </span>
              <span class="muted small">{FORM_LABEL[t.form]} · {ruleHint(t.cls, t.form)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
