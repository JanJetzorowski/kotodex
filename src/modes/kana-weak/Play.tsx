import { useEffect, useLayoutEffect, useReducer, useRef } from 'preact/hooks';
import { sfx } from '../../lib/sound';
import type { Kana, Progress } from '../../types';
import { AnswerBox, CloseButton, KanaBoard, KeyboardHint } from '../kana/KanaBoard';
import { KanaTrainer, type Mistake } from '../kana/trainer';
import { createPairPicker, PAIR_ROUND, STREAK_GOAL, type WeakConfig, type WeakPlan } from './plan';

export interface WeakStats {
  correct: number;
  wrong: number;
  durationMs: number;
  mistakes: Mistake[];
  /** items mode: ids that reached the streak goal. */
  done: string[];
  /** pairs mode: per kana id → [correct, total]. */
  perKana: Record<string, [number, number]>;
  finished: boolean;
}

interface Props {
  all: Kana[];
  plan: WeakPlan;
  progress: Map<string, Progress>;
  config: WeakConfig;
  handlerRef: { current: ((value: string) => boolean) | null };
  endRef: { current: (() => void) | null };
  focused: boolean;
  onFocusRequest: () => void;
  onEnd: (stats: WeakStats) => void;
}

interface State {
  correct: number;
  wrong: number;
  answered: number;
  streak: Map<string, number>;
  done: Set<string>;
  perKana: Record<string, [number, number]>;
  mistakes: Mistake[];
  startedAt: number;
  ended: boolean;
}

export function Play(props: Props) {
  const { plan, focused, onFocusRequest } = props;
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const latest = useRef(props);
  latest.current = props;
  const goal = plan.mode === 'items' ? plan.pool.length : PAIR_ROUND;

  const engine = useRef<{ t: KanaTrainer; s: State } | null>(null);
  if (!engine.current) {
    const s: State = {
      correct: 0, wrong: 0, answered: 0, streak: new Map(), done: new Set(), perKana: {}, mistakes: [],
      startedAt: Date.now(), ended: false,
    };
    const count = (k: Kana, ok: boolean) => {
      const [c, n] = s.perKana[k.id] ?? [0, 0];
      s.perKana[k.id] = [c + (ok ? 1 : 0), n + 1];
    };
    const roundOver = () => plan.mode === 'pairs' && s.answered >= PAIR_ROUND;
    const t: KanaTrainer = new KanaTrainer(
      {
        all: props.all,
        pool: plan.pool,
        progress: props.progress,
        retype: props.config.retype,
        picker: plan.mode === 'pairs' ? createPairPicker(plan.pairs) : undefined,
      },
      {
        onChange: () => rerender(0),
        onCorrect: (k) => {
          s.correct++;
          s.answered++;
          count(k, true);
          if (plan.mode === 'items') {
            const st = (s.streak.get(k.id) ?? 0) + 1;
            s.streak.set(k.id, st);
            if (st >= STREAK_GOAL && !s.done.has(k.id)) {
              s.done.add(k.id);
              sfx.milestone();
              if (s.done.size >= plan.pool.length) { end(true); return; }
              t.exclude(k.id);
              return;
            }
          }
          sfx.correct(plan.mode === 'items' ? s.streak.get(k.id) ?? 0 : 0);
          if (roundOver()) end(true);
        },
        onWrong: (m) => {
          s.wrong++;
          s.answered++;
          count(m.kana, false);
          s.streak.set(m.kana.id, 0);
          s.mistakes.push(m);
          sfx.wrong();
          if (roundOver() && !props.config.retype) end(true);
        },
        onRetypeMiss: () => sfx.wrong(),
        onRetypeDone: () => {
          sfx.correct(0);
          if (roundOver()) end(true);
        },
      },
    );
    engine.current = { t, s };
  }
  const { t, s } = engine.current;

  function end(finished = false) {
    if (s.ended) return;
    s.ended = true;
    t.dispose();
    latest.current.onEnd({
      correct: s.correct,
      wrong: s.wrong,
      durationMs: Date.now() - s.startedAt,
      mistakes: s.mistakes,
      done: [...s.done],
      perKana: s.perKana,
      finished,
    });
  }

  useLayoutEffect(() => {
    props.handlerRef.current = (value) => t.input(value);
    props.endRef.current = () => end(false);
  });
  useEffect(() => () => {
    t.dispose();
    props.handlerRef.current = null;
    props.endRef.current = null;
  }, []);

  const progressCount = plan.mode === 'items' ? s.done.size : Math.min(s.answered, PAIR_ROUND);
  const curStreak = s.streak.get(t.current.id) ?? 0;

  return (
    <div class={`ks-play ${t.reveal ? 'is-wrong' : ''}`}>
      <div class="ks-top">
        <CloseButton onClick={() => end(false)} label="Beenden" />
        <div class="ks-accuracy" aria-label="Fortschritt">
          <strong>{progressCount} / {goal}</strong>
          <small>{plan.mode === 'items' ? 'geschafft' : 'Zeichen'}</small>
        </div>
        <div class="ks-score">
          <strong>{s.correct + s.wrong ? `${Math.round((s.correct / (s.correct + s.wrong)) * 100)} %` : '–'}</strong>
          <small>Treffer</small>
        </div>
      </div>
      <div class="ks-timebar goal" aria-hidden="true"><div style={{ transform: `scaleX(${progressCount / goal})` }} /></div>

      <KanaBoard t={t} onFocusRequest={onFocusRequest} />
      <AnswerBox t={t} focused={focused} placeholder="Romaji tippen …" onFocusRequest={onFocusRequest} />

      <div class="ks-stats">
        {plan.mode === 'items' ? (
          <span class="weak-streak" aria-label={`Dieses Zeichen: ${curStreak} von ${STREAK_GOAL} in Folge`}>
            {Array.from({ length: STREAK_GOAL }, (_, i) => <span key={i} class={i < curStreak ? 'on' : ''} />)}
          </span>
        ) : (
          <span class="muted small">Paare auseinanderhalten</span>
        )}
        <span class="text-good">✓ {s.correct}</span>
        <span class="text-bad">✗ {s.wrong}</span>
      </div>

      <KeyboardHint focused={focused} onFocusRequest={onFocusRequest} />
    </div>
  );
}
