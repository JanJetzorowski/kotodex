import { useEffect, useLayoutEffect, useReducer, useRef } from 'preact/hooks';
import { sfx } from '../../lib/sound';
import type { Kana, Progress } from '../../types';
import { AnswerBox, CloseButton, KanaBoard, KeyboardHint } from '../kana/KanaBoard';
import { KanaTrainer, type Mistake } from '../kana/trainer';
import type { KanaEndlessConfig } from './config';

export interface SessionStats {
  correct: number;
  wrong: number;
  bestStreak: number;
  durationMs: number;
  mistakes: Mistake[];
}

interface EndlessState {
  correct: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  mistakes: Mistake[];
  startedAt: number;
}

interface Props {
  all: Kana[];
  pool: Kana[];
  progress: Map<string, Progress>;
  config: KanaEndlessConfig;
  handlerRef: { current: ((value: string) => boolean) | null };
  endRef: { current: (() => void) | null };
  focused: boolean;
  onFocusRequest: () => void;
  onEnd: (stats: SessionStats) => void;
}

/** No clock, no score: just keep going. Running accuracy and streak on screen. */
export function Play(props: Props) {
  const { focused, onFocusRequest } = props;
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const latest = useRef(props);
  latest.current = props;

  const engine = useRef<{ t: KanaTrainer; s: EndlessState } | null>(null);
  if (!engine.current) {
    const s: EndlessState = { correct: 0, wrong: 0, streak: 0, bestStreak: 0, mistakes: [], startedAt: Date.now() };
    const t = new KanaTrainer(
      { all: props.all, pool: props.pool, progress: props.progress, retype: props.config.retype },
      {
        onChange: () => rerender(0),
        onCorrect: () => {
          s.correct++;
          s.streak++;
          s.bestStreak = Math.max(s.bestStreak, s.streak);
          if (s.streak % 10 === 0) sfx.milestone(); else sfx.correct(s.streak);
        },
        onWrong: (m) => {
          s.wrong++;
          s.streak = 0;
          s.mistakes.push(m);
          sfx.wrong();
        },
        onRetypeMiss: () => sfx.wrong(),
        onRetypeDone: () => sfx.correct(0),
      },
    );
    engine.current = { t, s };
  }
  const { t, s } = engine.current;

  function end() {
    t.dispose();
    latest.current.onEnd({
      correct: s.correct,
      wrong: s.wrong,
      bestStreak: s.bestStreak,
      durationMs: Date.now() - s.startedAt,
      mistakes: s.mistakes,
    });
  }

  useLayoutEffect(() => {
    props.handlerRef.current = (value) => t.input(value);
    props.endRef.current = end;
  });
  useEffect(() => () => {
    t.dispose();
    props.handlerRef.current = null;
    props.endRef.current = null;
  }, []);

  const total = s.correct + s.wrong;
  const accuracy = total ? `${Math.round((s.correct / total) * 100)} %` : '–';

  return (
    <div class={`ks-play ${t.reveal ? 'is-wrong' : ''}`}>
      <div class="ks-top">
        <CloseButton onClick={end} label="Beenden" />
        <div class="ks-accuracy" aria-label="Trefferquote">
          <strong>{accuracy}</strong>
          <small>Trefferquote</small>
        </div>
        <div class="ks-score"><strong>{total}</strong><small>Zeichen</small></div>
      </div>

      <KanaBoard t={t} onFocusRequest={onFocusRequest} />
      <AnswerBox t={t} focused={focused} placeholder="Romaji tippen …" onFocusRequest={onFocusRequest} />

      <div class="ks-stats">
        <span class={`ks-combo ${s.streak >= 10 ? 'hot' : ''}`}>
          Serie <strong>{s.streak}</strong>
        </span>
        <span class="text-good">✓ {s.correct}</span>
        <span class="text-bad">✗ {s.wrong}</span>
      </div>

      <KeyboardHint focused={focused} onFocusRequest={onFocusRequest} />
    </div>
  );
}
