// Small play-view controls shared by the quizzes: a 🔊 button and the in-round "Lesung" switch.
import { speak } from '../lib/speech';

/** 🔊 button that reads `text` (kana – never a bare kanji, TTS would guess a reading). */
export function SpeakButton({ text, label, onAfter }: { text: string; label: string; onAfter?: () => void }) {
  return (
    <button
      class="fc-speak"
      // Keep focus where it is (the hidden romaji input in typing modes).
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => { e.stopPropagation(); void speak(text); onAfter?.(); }}
      aria-label={label}
    >
      🔊
    </button>
  );
}

/** Switch in the corner of the prompt card: show the reading (furigana / On-Kun) during the round. */
export function ReadingToggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button class={`reading-toggle ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => onChange(!on)} title="Lesung zeigen">
      <span class="jp" lang="ja" aria-hidden="true">あ</span>
      <span>Lesung</span>
    </button>
  );
}
