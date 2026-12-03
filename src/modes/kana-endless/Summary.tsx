import { MistakeList } from '../kana/MistakeList';
import { configLabel, type KanaEndlessConfig } from './config';
import type { SessionStats } from './Play';

interface Props { config: KanaEndlessConfig; stats: SessionStats; onAgain: () => void; onSetup: () => void; onExit: () => void; }

function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function Summary({ config, stats: s, onAgain, onSetup, onExit }: Props) {
  const total = s.correct + s.wrong;
  return (
    <div class="ks-result">
      <p class="muted center small">{configLabel(config)}</p>
      <h1 class="center">Gut geübt!</h1>

      <div class="big-score">
        <strong>{Math.round((s.correct / total) * 100)} %</strong>
        <span>Trefferquote</span>
      </div>

      <div class="stat-grid">
        <div class="stat"><strong>{total}</strong><span>Zeichen</span></div>
        <div class="stat"><strong>{formatDuration(s.durationMs)}</strong><span>Dauer</span></div>
        <div class="stat"><strong>{s.bestStreak}</strong><span>Beste Serie</span></div>
        <div class="stat"><strong><span class="text-good">{s.correct}</span> / <span class="text-bad">{s.wrong}</span></strong><span>Richtig / Falsch</span></div>
      </div>

      <div class="btn-col">
        <button class="btn btn-primary btn-big" onClick={onAgain}>Weiter üben</button>
        <div class="btn-row">
          <button class="btn" onClick={onSetup}>Einstellungen</button>
          <button class="btn" onClick={onExit}>Zurück</button>
        </div>
      </div>

      <MistakeList mistakes={s.mistakes} />
    </div>
  );
}
