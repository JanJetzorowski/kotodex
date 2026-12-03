import type { Highscore } from '../../db';
import type { Kana } from '../../types';
import type { KanaSpeedConfig } from './config';
import { configLabel } from './labels';
import type { RunStats } from './Play';

export interface RunResult extends RunStats {
  config: KanaSpeedConfig;
  isRecord: boolean;
  previous?: Highscore;
}

interface Props { result: RunResult; onAgain: () => void; onSetup: () => void; onExit: () => void; }

interface MistakeGroup { kana: Kana; count: number; typed: Map<string, number>; }

function groupMistakes(r: RunResult): MistakeGroup[] {
  const groups = new Map<string, MistakeGroup>();
  for (const m of r.mistakes) {
    const g = groups.get(m.kana.id) ?? { kana: m.kana, count: 0, typed: new Map() };
    const label = m.given ? `${m.given.char} (${m.given.romaji[0]})` : m.typed || '–';
    g.count++;
    g.typed.set(label, (g.typed.get(label) ?? 0) + 1);
    groups.set(m.kana.id, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

export function Result({ result: r, onAgain, onSetup, onExit }: Props) {
  const mistakes = groupMistakes(r);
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

      <h2 class="section-title">{mistakes.length ? `Fehler (${r.wrong})` : 'Keine Fehler – stark!'}</h2>
      {mistakes.length > 0 && (
        <ul class="mistake-list card">
          {mistakes.map((m) => (
            <li key={m.kana.id}>
              <span class="mistake-char jp" lang="ja">{m.kana.char}</span>
              <span class="mistake-info">
                <strong>{m.kana.romaji[0]}</strong>
                <span class="muted small">
                  getippt: {[...m.typed.entries()].map(([t, n]) => (n > 1 ? `${t} ×${n}` : t)).join(', ')}
                </span>
              </span>
              {m.count > 1 && <span class="pill">{m.count}×</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
