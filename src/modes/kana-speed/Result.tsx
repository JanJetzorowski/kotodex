import type { Highscore } from '../../db';
import { MistakeList } from '../kana/MistakeList';
import { configLabel, type KanaSpeedConfig } from './config';
import type { RunStats } from './Play';

export interface RunResult extends RunStats {
  config: KanaSpeedConfig;
  isRecord: boolean;
  previous?: Highscore;
}

interface Props { result: RunResult; onAgain: () => void; onSetup: () => void; onExit: () => void; }

export function Result({ result: r, onAgain, onSetup, onExit }: Props) {
  return (
    <div class="ks-result">
      <p class="muted center small">{configLabel(r.config)}</p>
      <h1 class="center">Zeit um!</h1>
      {r.isRecord && <div class="record-badge">★ Neuer Rekord!</div>}

      <div class="big-score">
        <strong>{r.score}</strong>
        <span>Punkte</span>
      </div>
      {!r.isRecord && r.previous && <p class="center muted small">Rekord für diese Einstellung: {r.previous.score}</p>}
      {r.isRecord && r.previous && <p class="center muted small">Alter Rekord: {r.previous.score}</p>}

      <div class="stat-grid">
        <div class="stat"><strong>{Math.round(r.accuracy * 100)} %</strong><span>Trefferquote</span></div>
        <div class="stat"><strong>{r.perMinute.toFixed(1)}</strong><span>Zeichen / Min</span></div>
        <div class="stat"><strong>{r.bestCombo}</strong><span>Beste Combo</span></div>
        <div class="stat"><strong><span class="text-good">{r.correct}</span> / <span class="text-bad">{r.wrong}</span></strong><span>Richtig / Falsch</span></div>
      </div>

      <div class="btn-col">
        <button class="btn btn-primary btn-big" onClick={onAgain}>Nochmal</button>
        <div class="btn-row">
          <button class="btn" onClick={onSetup}>Einstellungen</button>
          <button class="btn" onClick={onExit}>Zurück</button>
        </div>
      </div>

      <MistakeList mistakes={r.mistakes} typosExcluded />
    </div>
  );
}
