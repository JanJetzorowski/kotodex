import type { ComponentChildren } from 'preact';
import { toKana, toKatakana } from 'wanakana';
import type { KanaScript } from '../../types';
import type { KanaTrainer } from './trainer';

function displayKana(buffer: string, script: KanaScript): string {
  if (/[぀-ヿ]/.test(buffer)) return buffer;
  return script === 'kata' ? toKatakana(buffer, { IMEMode: true }) : toKana(buffer, { IMEMode: true });
}

/** Big current kana (solution underneath after a mistake) plus the next ones in a side strip. */
export function KanaBoard(props: { t: KanaTrainer; hidden?: boolean; overlay?: ComponentChildren; onFocusRequest: () => void }) {
  const { t, hidden } = props;
  return (
    <div class="ks-board" onClick={props.onFocusRequest}>
      <div class="ks-current-wrap">
        {hidden ? props.overlay : (
          <>
            {t.hits > 0 && <div class="ks-flash" key={`f${t.hits}`} />}
            <div class="ks-current jp" key={`c${t.turn}`} lang="ja">{t.current.char}</div>
            {t.reveal && <div class="ks-solution">{t.current.romaji[0]}</div>}
          </>
        )}
      </div>
      <div class="ks-next" aria-label="Nächste Zeichen">
        {t.preview.map((k, i) => (
          <span key={`${t.turn}-${i}-${!!hidden}`} class="jp" lang="ja">{hidden ? '' : k.char}</span>
        ))}
      </div>
    </div>
  );
}

/**
 * Shows what you type (live kana). The solution is shown under the kana, so after a
 * mistake this box stays a plain input (retype) or shows the wrong answer crossed out (timed pause).
 */
export function AnswerBox(props: { t: KanaTrainer; focused: boolean; placeholder: string; onFocusRequest: () => void }) {
  const { t } = props;
  const pause = t.phase === 'reveal' && t.reveal;
  return (
    <div
      key={`a${t.shake}`}
      class={`ks-answer ${pause ? 'bad locked' : ''} ${t.phase === 'retype' && t.shake ? 'nudge' : ''} ${props.focused ? 'focused' : ''}`}
      onClick={props.onFocusRequest}
    >
      {pause ? (
        <span class="ks-answer-reveal">
          <span class="jp" lang="ja">{pause.given ? pause.given.char : pause.typed || '?'}</span>
          {pause.given && <span class="muted">({pause.given.romaji[0]})</span>}
        </span>
      ) : t.buffer ? (
        <span class="ks-answer-text jp" lang="ja">{displayKana(t.buffer, t.current.script)}</span>
      ) : (
        <span class="ks-placeholder">{t.phase === 'retype' ? '' : props.placeholder}</span>
      )}
    </div>
  );
}

export function KeyboardHint(props: { focused: boolean; onFocusRequest: () => void }) {
  if (props.focused) return null;
  return <button class="ks-keyboard-hint" onClick={props.onFocusRequest}>Hier antippen, um die Tastatur zu öffnen</button>;
}

export function CloseButton(props: { onClick: () => void; label: string }) {
  return (
    <button class="icon-btn" onClick={props.onClick} aria-label={props.label}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
    </button>
  );
}
