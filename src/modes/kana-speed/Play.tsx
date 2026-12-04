import { useEffect, useLayoutEffect, useReducer, useRef } from 'preact/hooks';
import { sfx } from '../../lib/sound';
import type { Kana, Progress } from '../../types';
import { AnswerBox, CloseButton, KanaBoard, KeyboardHint } from '../kana/KanaBoard';
import { KanaTrainer, type Mistake } from '../kana/trainer';
import { multiplier, POINTS_PER_HIT, type KanaSpeedConfig } from './config';

export interface RunStats {
  score: number;
  correct: number;
  wrong: number;
  accuracy: number;
  perMinute: number;
  bestCombo: number;
  mistakes: Mistake[];
}

/** 3-2-1 before the clock starts; the kana stay hidden so nobody can read ahead. */
const COUNTDOWN_STEPS = 3;
const COUNTDOWN_STEP_MS = 700;

interface SpeedState {
  phase: 'countdown' | 'running' | 'done';
  countdown: number;
  end: number;
  correct: number;
  wrong: number;
  combo: number;
  bestCombo: number;
  score: number;
  mistakes: Mistake[];
}

interface Props {
  all: Kana[];
  pool: Kana[];
  progress: Map<string, Progress>;
  config: KanaSpeedConfig;
  handlerRef: { current: ((value: string) => boolean) | null };
  focused: boolean;
  onFocusRequest: () => void;
  onFinish: (stats: RunStats) => void;
  onAbort: () => void;
}

export function Play(props: Props) {
  const { config, focused, onFocusRequest, onAbort } = props;
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const latest = useRef(props);
  latest.current = props;

  // Lazy one-time init (useRef(initial) would rebuild the trainer on every render).
  const engine = useRef<{ t: KanaTrainer; s: SpeedState } | null>(null);
  if (!engine.current) {
    const s: SpeedState = {
      phase: 'countdown', countdown: COUNTDOWN_STEPS, end: 0,
      correct: 0, wrong: 0, combo: 0, bestCombo: 0, score: 0, mistakes: [],
    };
    const t = new KanaTrainer(
      // Typos only count for the run (score, combo, mistake list), not for the Dex.
      { all: props.all, pool: props.pool, progress: props.progress, retype: config.retype, recordTypos: false },
      {
        onChange: () => rerender(0),
        onCorrect: () => {
          s.correct++;
          s.combo++;
          s.bestCombo = Math.max(s.bestCombo, s.combo);
          s.score += POINTS_PER_HIT * multiplier(s.combo);
          if (s.combo % 10 === 0) sfx.milestone(); else sfx.correct(s.combo);
        },
        onWrong: (m) => {
          s.wrong++;
          s.combo = 0;
          s.mistakes.push(m);
          sfx.wrong();
        },
        onRetypeMiss: () => sfx.wrong(),
        onRetypeDone: () => sfx.correct(0),
      },
    );
    t.locked = true; // until the countdown is over
    engine.current = { t, s };
  }
  const { t, s } = engine.current;
  const timers = useRef<{ tick?: number; countdown?: number }>({});

  function clearTimers() {
    clearInterval(timers.current.tick);
    clearInterval(timers.current.countdown);
  }

  function finish() {
    if (s.phase === 'done') return;
    s.phase = 'done';
    clearTimers();
    t.dispose();
    const total = s.correct + s.wrong;
    latest.current.onFinish({
      score: s.score,
      correct: s.correct,
      wrong: s.wrong,
      accuracy: total ? s.correct / total : 0,
      perMinute: s.correct / (config.duration / 60),
      bestCombo: s.bestCombo,
      mistakes: s.mistakes,
    });
  }

  function startClock() {
    s.phase = 'running';
    s.end = performance.now() + config.duration * 1000;
    t.locked = false;
    timers.current.tick = window.setInterval(() => {
      if (performance.now() >= s.end) finish();
      else rerender(0);
    }, 100);
  }

  // Countdown on mount, then the clock starts.
  useEffect(() => {
    sfx.countdown(false);
    timers.current.countdown = window.setInterval(() => {
      s.countdown--;
      if (s.countdown <= 0) {
        clearInterval(timers.current.countdown);
        sfx.countdown(true);
        startClock();
      } else {
        sfx.countdown(false);
      }
      rerender(0);
    }, COUNTDOWN_STEP_MS);
    return () => {
      clearTimers();
      t.dispose();
    };
  }, []);

  useLayoutEffect(() => {
    props.handlerRef.current = (value) => t.input(value);
  });
  useEffect(() => () => { props.handlerRef.current = null; }, []);

  const counting = s.phase === 'countdown';
  const remaining = counting ? config.duration : Math.max(0, (s.end - performance.now()) / 1000);
  const timeText = remaining >= 10 ? String(Math.ceil(remaining)) : remaining.toFixed(1);
  const mult = multiplier(s.combo);

  return (
    <div class={`ks-play ${t.reveal ? 'is-wrong' : ''}`}>
      <div class="ks-top">
        <CloseButton onClick={onAbort} label="Abbrechen" />
        <div class={`ks-timer ${!counting && remaining <= 5 ? 'urgent' : ''}`} aria-label="Restzeit">
          {timeText}<small>s</small>
        </div>
        <div class="ks-score"><strong>{s.score}</strong><small>Punkte</small></div>
      </div>
      <div class="ks-timebar" aria-hidden="true"><div style={{ transform: `scaleX(${remaining / config.duration})` }} /></div>

      <KanaBoard
        t={t}
        hidden={counting}
        overlay={<div class="ks-countdown" key={`cd${s.countdown}`} aria-live="assertive">{s.countdown}</div>}
        onFocusRequest={onFocusRequest}
      />
      <AnswerBox t={t} focused={focused} placeholder={counting ? 'Gleich geht’s los …' : 'Romaji tippen …'} onFocusRequest={onFocusRequest} />

      <div class="ks-stats">
        <span class={`ks-combo ${s.combo >= 10 ? 'hot' : ''}`} key={`m${mult}`}>
          Combo <strong>{s.combo}</strong>{mult > 1 && <em>×{mult}</em>}
        </span>
        <span class="text-good">✓ {s.correct}</span>
        <span class="text-bad">✗ {s.wrong}</span>
      </div>

      <KeyboardHint focused={focused} onFocusRequest={onFocusRequest} />
    </div>
  );
}
