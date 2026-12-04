import { useEffect, useLayoutEffect, useReducer, useRef } from 'preact/hooks';
import { toKana, toKatakana } from 'wanakana';
import { sfx } from '../../lib/sound';
import { speak } from '../../lib/speech';
import { SpeakButton } from '../../components/QuizAudio';
import { useCanSpeak } from '../../components/Sheet';
import type { Kana, Progress, Word } from '../../types';
import { CloseButton, KeyboardHint } from '../kana/KanaBoard';
import type { Mistake } from '../kana/trainer';
import { Headword } from '../../pages/dictionary/Ruby';
import { primaryDe } from '../../data/wordMeaning';
import type { WordsConfig } from './config';
import { WordTrainer, type WordTask } from './wordTrainer';

export interface WordsStats {
  words: number;
  correct: number;
  wrong: number;
  bestStreak: number;
  durationMs: number;
  mistakes: Mistake[];
  wordsWithErrors: Word[];
}

interface Props {
  all: Kana[];
  tasks: WordTask[];
  progress: Map<string, Progress>;
  config: WordsConfig;
  handlerRef: { current: ((value: string) => boolean) | null };
  keyRef: { current: ((e: KeyboardEvent) => void) | null };
  endRef: { current: (() => void) | null };
  focused: boolean;
  onFocusRequest: () => void;
  onEnd: (stats: WordsStats) => void;
}

interface State {
  words: number;
  correct: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  mistakes: Mistake[];
  wordsWithErrors: Word[];
  startedAt: number;
}

function liveKana(buffer: string, kata: boolean): string {
  if (!buffer || /-/.test(buffer)) return buffer;
  return kata ? toKatakana(buffer, { IMEMode: true }) : toKana(buffer, { IMEMode: true });
}

export function Play(props: Props) {
  const { focused, onFocusRequest } = props;
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const canSpeak = useCanSpeak();
  const latest = useRef(props);
  latest.current = props;

  const engine = useRef<{ t: WordTrainer; s: State } | null>(null);
  if (!engine.current) {
    const s: State = { words: 0, correct: 0, wrong: 0, streak: 0, bestStreak: 0, mistakes: [], wordsWithErrors: [], startedAt: Date.now() };
    const t = new WordTrainer(
      { all: props.all, tasks: props.tasks, progress: props.progress },
      {
        onChange: () => rerender(0),
        onUnitCorrect: (u) => { if (u.kana) s.correct++; sfx.correct(Math.min(s.streak, 20)); },
        onUnitWrong: (m) => { s.wrong++; if (m) s.mistakes.push(m); sfx.wrong(); },
        onRetypeMiss: () => sfx.wrong(),
        onWordDone: (task, errors) => {
          s.words++;
          if (errors === 0) {
            s.streak++;
            s.bestStreak = Math.max(s.bestStreak, s.streak);
            if (s.streak % 10 === 0) sfx.milestone();
          } else {
            s.streak = 0;
            s.wordsWithErrors.push(task.word);
          }
          if (latest.current.config.speak) void speak(task.word.kana);
        },
      },
    );
    engine.current = { t, s };
  }
  const { t, s } = engine.current;

  function end() {
    t.dispose();
    latest.current.onEnd({
      words: s.words, correct: s.correct, wrong: s.wrong, bestStreak: s.bestStreak,
      durationMs: Date.now() - s.startedAt, mistakes: s.mistakes, wordsWithErrors: s.wordsWithErrors,
    });
  }

  useLayoutEffect(() => {
    props.handlerRef.current = (value) => { t.feed(value); return true; };
    props.keyRef.current = (e) => { if (e.key === 'Backspace') { e.preventDefault(); t.feed(''); } };
    props.endRef.current = end;
  });
  useEffect(() => () => {
    t.dispose();
    props.handlerRef.current = null;
    props.keyRef.current = null;
    props.endRef.current = null;
  }, []);

  const units = t.task.units;
  const size = units.length <= 3 ? 'l' : units.length <= 5 ? 'm' : 's';
  const kata = /[゠-ヿ]/.test(t.task.word.kana);
  const total = s.correct + s.wrong;
  const last = t.last;

  return (
    <div class={`ks-play ${t.unitError ? 'is-wrong' : ''}`}>
      <div class="ks-top">
        <CloseButton onClick={end} label="Beenden" />
        <div class="ks-accuracy">
          <strong>{s.words}</strong>
          <small>Wörter</small>
        </div>
        <div class="ks-score"><strong>{total ? `${Math.round((s.correct / total) * 100)} %` : '–'}</strong><small>Treffer</small></div>
      </div>

      <div class={`kw-board size-${size}`} onClick={onFocusRequest} key={`w${t.turn}`}>
        <div class="kw-word jp" lang="ja" aria-label={t.task.word.kana}>
          {units.map((u, i) => {
            const state = i < t.unitIndex ? t.states[i] : i === t.unitIndex ? (t.unitError ? 'bad current' : 'current') : 'todo';
            return (
              <span key={i} class={`kw-unit ${state}`}>
                <span class="kw-char">{u.text}</span>
                <span class="kw-sol">{i === t.unitIndex && t.unitError ? u.romaji || '–' : ' '}</span>
              </span>
            );
          })}
        </div>
      </div>

      <div key={`a${t.shake}`} class={`ks-answer ${t.unitError && t.shake ? 'nudge' : ''} ${focused ? 'focused' : ''}`} onClick={onFocusRequest}>
        {t.buffer
          ? <span class="ks-answer-text jp" lang="ja">{liveKana(t.buffer, kata)}</span>
          : <span class="ks-placeholder">{t.unitError ? '' : 'Romaji tippen …'}</span>}
      </div>

      <div class="ks-stats">
        <span class={`ks-combo ${s.streak >= 10 ? 'hot' : ''}`}>Serie <strong>{s.streak}</strong></span>
        <span class="text-good">✓ {s.correct}</span>
        <span class="text-bad">✗ {s.wrong}</span>
      </div>

      {last && (
        <div class={`kw-last ${last.errors ? 'had-errors' : ''}`} key={`l${t.turn}`}>
          <span class="kw-last-word"><Headword w={last.task.word} /></span>
          <span class="kw-last-meaning">
            {primaryDe(last.task.word) ?? <><span class="tag-en">EN</span>{last.task.word.meaningsEn[0]}</>}
          </span>
          {canSpeak && (
            <SpeakButton text={last.task.word.kana} label={`${last.task.word.kana} anhören`} onAfter={focused ? onFocusRequest : undefined} />
          )}
        </div>
      )}

      <KeyboardHint focused={focused} onFocusRequest={onFocusRequest} />
    </div>
  );
}
