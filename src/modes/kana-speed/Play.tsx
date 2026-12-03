import { useEffect, useLayoutEffect, useReducer, useRef } from 'preact/hooks';
import { toKana, toKatakana } from 'wanakana';
import { sfx } from '../../lib/sound';
import { recordAnswer } from '../../services/progress';
import { createPicker, type Picker } from '../../services/selection';
import type { Kana, KanaScript, Progress } from '../../types';
import { multiplier, POINTS_PER_HIT, type KanaSpeedConfig } from './config';
import { createMatcher, normalizeInput } from './matcher';

export interface Mistake { kana: Kana; typed: string; given: Kana | null; }

export interface RunStats {
  score: number;
  correct: number;
  wrong: number;
  accuracy: number;
  perMinute: number;
  bestCombo: number;
  mistakes: Mistake[];
}

/** How long a wrong answer stays on screen when retype is off (the clock keeps running). */
const REVEAL_MS = 900;
const LOOKAHEAD = 2;
/** 3-2-1 before the clock starts; the kana stay hidden so nobody can read ahead. */
const COUNTDOWN_STEPS = 3;
const COUNTDOWN_STEP_MS = 700;

interface Game {
  /** reveal = timed pause after a mistake; retype = waiting for the correct reading. */
  phase: 'countdown' | 'running' | 'reveal' | 'retype' | 'done';
  countdown: number;
  queue: Kana[]; // [current, ...next]
  buffer: string;
  end: number;
  correct: number;
  wrong: number;
  combo: number;
  bestCombo: number;
  score: number;
  mistakes: Mistake[];
  reveal: Mistake | null;
  turn: number; // bumps on every new character (animation key)
  hits: number;
  shake: number; // bumps on a wrong retype attempt (animation key)
}

interface Props {
  all: Kana[];
  pool: Kana[];
  progress: Map<string, Progress>;
  config: KanaSpeedConfig;
  inputRef: { current: HTMLInputElement | null };
  handlerRef: { current: ((value: string) => void) | null };
  focused: boolean;
  onFocusRequest: () => void;
  onFinish: (stats: RunStats) => void;
  onAbort: () => void;
}

function displayKana(buffer: string, script: KanaScript): string {
  if (/[぀-ヿ]/.test(buffer)) return buffer;
  return script === 'kata' ? toKatakana(buffer, { IMEMode: true }) : toKana(buffer, { IMEMode: true });
}

export function Play(props: Props) {
  const { config, inputRef, focused, onFocusRequest, onAbort } = props;
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const latest = useRef(props);
  latest.current = props;

  // Lazy one-time init (a plain useRef(initial) would re-run picker.next() on every render).
  const engine = useRef<{ matcher: ReturnType<typeof createMatcher>; picker: Picker<Kana>; g: Game } | null>(null);
  if (!engine.current) {
    const picker = createPicker(props.pool, props.progress, { avoidRecent: Math.min(5, Math.floor(props.pool.length / 2)) });
    engine.current = {
      matcher: createMatcher(props.all),
      picker,
      g: {
        phase: 'countdown', countdown: COUNTDOWN_STEPS, queue: Array.from({ length: LOOKAHEAD + 1 }, () => picker.next()), buffer: '', end: 0,
        correct: 0, wrong: 0, combo: 0, bestCombo: 0, score: 0, mistakes: [], reveal: null, turn: 0, hits: 0, shake: 0,
      },
    };
  }
  const { matcher, picker, g } = engine.current;
  const timers = useRef<{ tick?: number; reveal?: number; countdown?: number }>({});

  function clearTimers() {
    clearInterval(timers.current.tick);
    clearTimeout(timers.current.reveal);
    clearInterval(timers.current.countdown);
  }

  // Countdown on mount, then the clock starts.
  useEffect(() => {
    sfx.countdown(false);
    timers.current.countdown = window.setInterval(() => {
      g.countdown--;
      if (g.countdown <= 0) {
        clearInterval(timers.current.countdown);
        sfx.countdown(true);
        startClock();
      } else {
        sfx.countdown(false);
      }
      rerender(0);
    }, COUNTDOWN_STEP_MS);
    return clearTimers;
  }, []);

  function advance() {
    g.queue.shift();
    g.queue.push(picker.next());
    g.turn++;
  }

  function record(target: Kana, correct: boolean, given?: string) {
    recordAnswer({ itemId: target.id, type: 'kana', correct, given })
      .then((p) => picker.update(p))
      .catch((e) => console.error('[progress]', e));
  }

  function finish() {
    if (g.phase === 'done') return;
    g.phase = 'done';
    clearTimers();
    const total = g.correct + g.wrong;
    latest.current.onFinish({
      score: g.score,
      correct: g.correct,
      wrong: g.wrong,
      accuracy: total ? g.correct / total : 0,
      perMinute: g.correct / (config.duration / 60),
      bestCombo: g.bestCombo,
      mistakes: g.mistakes,
    });
  }

  function startClock() {
    g.phase = 'running';
    g.end = performance.now() + config.duration * 1000;
    timers.current.tick = window.setInterval(() => {
      if (performance.now() >= g.end) finish();
      else rerender(0);
    }, 100);
  }

  function onInput(raw: string) {
    const input = inputRef.current;
    const clear = () => { if (input) input.value = ''; };
    if (g.phase === 'done' || g.phase === 'reveal' || g.phase === 'countdown') { clear(); return; }

    const target = g.queue[0];
    const res = matcher.evaluate(target, raw);

    if (res.status === 'pending') {
      g.buffer = normalizeInput(raw);
      rerender(0);
      return;
    }

    clear();
    g.buffer = '';

    // Retyping after a mistake: no points, no extra error – just get it right once.
    if (g.phase === 'retype') {
      if (res.status === 'correct') {
        g.reveal = null;
        g.phase = 'running';
        g.hits++;
        sfx.correct(0);
        advance();
      } else {
        g.shake++;
        sfx.wrong();
      }
      rerender(0);
      return;
    }

    if (res.status === 'correct') {
      g.correct++;
      g.combo++;
      g.hits++;
      g.bestCombo = Math.max(g.bestCombo, g.combo);
      g.score += POINTS_PER_HIT * multiplier(g.combo);
      if (g.combo % 10 === 0) sfx.milestone(); else sfx.correct(g.combo);
      record(target, true);
      advance();
    } else {
      const mistake: Mistake = { kana: target, typed: normalizeInput(raw), given: res.given };
      g.wrong++;
      g.combo = 0;
      g.mistakes.push(mistake);
      g.reveal = mistake;
      sfx.wrong();
      record(target, false, res.given?.id);
      if (config.retype) {
        g.phase = 'retype';
        rerender(0);
        return;
      }
      g.phase = 'reveal';
      timers.current.reveal = window.setTimeout(() => {
        if (g.phase !== 'reveal') return;
        g.reveal = null;
        g.phase = 'running';
        advance();
        rerender(0);
      }, REVEAL_MS);
    }
    rerender(0);
  }

  useLayoutEffect(() => {
    props.handlerRef.current = onInput;
  });
  useEffect(() => () => { props.handlerRef.current = null; }, []);

  const target = g.queue[0];
  const counting = g.phase === 'countdown';
  const remaining = counting ? config.duration : Math.max(0, (g.end - performance.now()) / 1000);
  const timeText = remaining >= 10 ? String(Math.ceil(remaining)) : remaining.toFixed(1);
  const mult = multiplier(g.combo);
  const running = g.phase === 'running' || g.phase === 'reveal' || g.phase === 'retype';
  const retyping = g.phase === 'retype';

  return (
    <div class={`ks-play ${g.reveal ? 'is-wrong' : ''}`}>
      <div class="ks-top">
        <button class="icon-btn" onClick={onAbort} aria-label="Abbrechen">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
        </button>
        <div class={`ks-timer ${running && remaining <= 5 ? 'urgent' : ''}`} aria-label="Restzeit">
          {timeText}<small>s</small>
        </div>
        <div class="ks-score"><strong>{g.score}</strong><small>Punkte</small></div>
      </div>
      <div class="ks-timebar" aria-hidden="true"><div style={{ transform: `scaleX(${remaining / config.duration})` }} /></div>

      <div class="ks-board" onClick={onFocusRequest}>
        <div class="ks-current-wrap">
          {counting ? (
            <div class="ks-countdown" key={`cd${g.countdown}`} aria-live="assertive">{g.countdown}</div>
          ) : (
            <>
              {g.hits > 0 && <div class="ks-flash" key={`f${g.hits}`} />}
              <div class="ks-current jp" key={`c${g.turn}`} lang="ja">{target.char}</div>
              {g.reveal && <div class="ks-solution">{target.romaji[0]}</div>}
            </>
          )}
        </div>
        <div class="ks-next" aria-label="Nächste Zeichen">
          {g.queue.slice(1).map((k, i) => (
            <span key={`${g.turn}-${i}-${counting}`} class="jp" lang="ja">{counting ? '' : k.char}</span>
          ))}
        </div>
      </div>

      {/* The solution is shown under the kana; this box only shows what you type
          (or, in the timed pause, your wrong answer crossed out). */}
      <div
        key={`a${g.shake}`}
        class={`ks-answer ${g.phase === 'reveal' ? 'bad locked' : ''} ${retyping && g.shake ? 'nudge' : ''} ${focused ? 'focused' : ''}`}
        onClick={onFocusRequest}
      >
        {g.phase === 'reveal' && g.reveal ? (
          <span class="ks-answer-reveal">
            <span class="jp" lang="ja">{g.reveal.given ? g.reveal.given.char : g.reveal.typed || '?'}</span>
            {g.reveal.given && <span class="muted">({g.reveal.given.romaji[0]})</span>}
          </span>
        ) : g.buffer ? (
          <span class="ks-answer-text jp" lang="ja">{displayKana(g.buffer, target.script)}</span>
        ) : (
          <span class="ks-placeholder">
            {counting ? 'Gleich geht’s los …' : retyping ? '' : 'Romaji tippen …'}
          </span>
        )}
      </div>

      <div class="ks-stats">
        <span class={`ks-combo ${g.combo >= 10 ? 'hot' : ''}`} key={`m${mult}`}>
          Combo <strong>{g.combo}</strong>{mult > 1 && <em>×{mult}</em>}
        </span>
        <span class="text-good">✓ {g.correct}</span>
        <span class="text-bad">✗ {g.wrong}</span>
      </div>

      {!focused && (
        <button class="ks-keyboard-hint" onClick={onFocusRequest}>Hier antippen, um die Tastatur zu öffnen</button>
      )}
    </div>
  );
}
