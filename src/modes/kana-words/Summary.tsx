import { MistakeList } from '../kana/MistakeList';
import { Headword } from '../../pages/dictionary/Ruby';
import { primaryDe } from '../../data/wordMeaning';
import { configLabel, type WordsConfig } from './config';
import type { WordsStats } from './Play';

interface Props { config: WordsConfig; stats: WordsStats; onAgain: () => void; onSetup: () => void; onExit: () => void; }

function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function Summary({ config, stats: s, onAgain, onSetup, onExit }: Props) {
  const total = s.correct + s.wrong;
  const unique = [...new Map(s.wordsWithErrors.map((w) => [w.id, w])).values()];
  return (
    <div class="ks-result">
      <p class="muted center small">{configLabel(config)}</p>
      <h1 class="center">Gut gelesen!</h1>

      <div class="big-score">
        <strong>{s.words}</strong>
        <span>{s.words === 1 ? 'Wort' : 'Wörter'}</span>
      </div>

      <div class="stat-grid">
        <div class="stat"><strong>{total ? Math.round((s.correct / total) * 100) : 0} %</strong><span>Trefferquote (Zeichen)</span></div>
        <div class="stat"><strong>{formatDuration(s.durationMs)}</strong><span>Dauer</span></div>
        <div class="stat"><strong>{s.bestStreak}</strong><span>Fehlerfrei in Folge</span></div>
        <div class="stat"><strong>{s.words - unique.length} / {s.words}</strong><span>Wörter ohne Fehler</span></div>
      </div>

      <div class="btn-col">
        <button class="btn btn-primary btn-big" onClick={onAgain}>Weiter lesen</button>
        <div class="btn-row">
          <button class="btn" onClick={onSetup}>Einstellungen</button>
          <button class="btn" onClick={onExit}>Zurück</button>
        </div>
      </div>

      {unique.length > 0 && (
        <>
          <h2 class="section-title">Wörter mit Fehlern</h2>
          <ul class="kw-list card">
            {unique.map((w) => (
              <li key={w.id}>
                <span class="kw-list-word"><Headword w={w} /></span>
                <span class="muted small">{primaryDe(w) ?? w.meaningsEn[0]}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <MistakeList mistakes={s.mistakes} />
    </div>
  );
}
