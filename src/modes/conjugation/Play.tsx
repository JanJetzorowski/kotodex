import { useEffect, useLayoutEffect, useReducer, useRef } from 'preact/hooks';
import { toHiragana } from 'wanakana';
import { SpeakButton } from '../../components/QuizAudio';
import { useCanSpeak } from '../../components/Sheet';
import { CLASS_LABEL, conjugatedWord, FORM_LABEL, formEnding, ruleHint } from '../../data/conjugation';
import { primaryDe, primaryEn } from '../../data/wordMeaning';
import { sfx } from '../../lib/sound';
import { speak } from '../../lib/speech';
import { Headword } from '../../pages/dictionary/Ruby';
import { recordAnswer } from '../../services/progress';
import type { Kana, Progress, Word } from '../../types';
import { CloseButton, KeyboardHint } from '../kana/KanaBoard';
import { WordTrainer } from '../kana-words/wordTrainer';
import type { ConjConfig } from './config';
import { buildConjTasks, createConjPicker, type ConjTask } from './plan';

export interface ConjStats {
  done: number;
  perfect: number;
  wrongUnits: number;
  bestStreak: number;
  durationMs: number;
  missed: ConjTask[];
}

interface Props {
  all: Kana[];
  words: Word[];
  progress: Map<string, Progress>;
  config: ConjConfig;
  handlerRef: { current: ((value: string) => boolean) | null };
  keyRef: { current: ((e: KeyboardEvent) => void) | null };
  endRef: { current: (() => void) | null };
  focused: boolean;
  onFocusRequest: () => void;
  onEnd: (s: ConjStats) => void;
}

interface State { done: number; perfect: number; wrongUnits: number; streak: number; bestStreak: number; missed: ConjTask[]; startedAt: number; }

/** The conjugated form as a word, so <Headword> can put furigana over its kanji. */
export const answerWord = (t: ConjTask): Word => conjugatedWord(t.word, t.cls, t.form);

/** Two words with the same kana (いる = 居る / 要る): show the kanji spelling small, so they can be told apart. */
function KanjiNote({ w, ambiguous }: { w: Word; ambiguous: Set<string> }) {
  if (!w.usuallyKana || !w.kanji || !ambiguous.has(w.kana)) return null;
  return <span class="cj-kanji-note jp" lang="ja">（{w.kanji}）</span>;
}

export function Play(props: Props) {
  const { config, focused, onFocusRequest } = props;
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const canSpeak = useCanSpeak();
  const latest = useRef(props);
  latest.current = props;

  const engine = useRef<{ t: WordTrainer; s: State; ambiguous: Set<string> } | null>(null);
  if (!engine.current) {
    const s: State = { done: 0, perfect: 0, wrongUnits: 0, streak: 0, bestStreak: 0, missed: [], startedAt: Date.now() };
    const tasks = buildConjTasks(props.words, props.all, config);
    const seen = new Map<string, Set<string>>();
    for (const task of tasks) seen.set(task.word.kana, (seen.get(task.word.kana) ?? new Set()).add(task.word.id));
    const ambiguous = new Set([...seen].filter(([, ids]) => ids.size > 1).map(([k]) => k));
    const picker = createConjPicker(tasks, props.progress);
    const t = new WordTrainer(
      { all: props.all, tasks, progress: new Map(), recordUnits: false, nextTask: () => picker.next() },
      {
        onChange: () => rerender(0),
        onUnitCorrect: () => sfx.correct(Math.min(s.streak, 20)),
        onUnitWrong: () => { s.wrongUnits++; sfx.wrong(); },
        onRetypeMiss: () => sfx.wrong(),
        onWordDone: (task, errors) => {
          const ct = task as ConjTask;
          s.done++;
          if (errors === 0) {
            s.perfect++;
            s.streak++;
            s.bestStreak = Math.max(s.bestStreak, s.streak);
            if (s.streak % 10 === 0) sfx.milestone();
          } else {
            s.streak = 0;
            s.missed.push(ct);
          }
          if (latest.current.config.speak) void speak(ct.kana);
          recordAnswer({ itemId: ct.rule, type: 'grammar', correct: errors === 0 })
            .then((p) => picker.update(p))
            .catch((e) => console.error('[progress]', e));
        },
      },
    );
    engine.current = { t, s, ambiguous };
  }
  const { t, s, ambiguous } = engine.current;

  function end() {
    t.dispose();
    latest.current.onEnd({
      done: s.done, perfect: s.perfect, wrongUnits: s.wrongUnits, bestStreak: s.bestStreak,
      durationMs: Date.now() - s.startedAt, missed: s.missed,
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

  const task = t.task as ConjTask;
  const w = task.word;
  const last = t.last?.task as ConjTask | undefined;

  return (
    <div class={`ks-play ${t.unitError ? 'is-wrong' : ''}`}>
      <div class="ks-top">
        <CloseButton onClick={end} label="Beenden" />
        <div class="ks-accuracy"><strong>{s.done}</strong><small>Formen</small></div>
        <div class="ks-score"><strong>{s.streak}</strong><small>Serie</small></div>
      </div>

      <div class="kw-board wr-board cj-board" onClick={onFocusRequest} key={`w${t.turn}`} data-target={`${w.id}:${task.form}`}>
        <span class="cj-word"><Headword w={w} /><KanjiNote w={w} ambiguous={ambiguous} /></span>
        <span class="wr-hint">{primaryDe(w) ?? <><span class="tag-en">EN</span>{primaryEn(w)}</>}</span>
        {config.showClass && <span class="pill cj-class">{CLASS_LABEL[task.cls]}</span>}
        <span class="cj-form">
          <span>{FORM_LABEL[task.form]}</span>
          <span class="jp" lang="ja">{formEnding(task.cls, task.form)}</span>
        </span>
        <span class="wr-slots jp" lang="ja" aria-label={`${task.units.length} Kana`}>
          {task.units.map((u, i) => {
            const done = i < t.unitIndex;
            const current = i === t.unitIndex;
            const cls = done ? t.states[i] : current ? (t.unitError ? 'bad current' : 'current') : 'todo';
            return (
              <span key={i} class={`wr-slot ${cls}`}>
                <span>{done || (current && t.unitError) ? u.text : current && t.buffer ? toHiragana(t.buffer, { IMEMode: true }).replace(/[a-z]/g, '') || '・' : '・'}</span>
                <small>{current && t.unitError ? u.romaji || '–' : ' '}</small>
              </span>
            );
          })}
        </span>
      </div>

      <div key={`a${t.shake}`} class={`ks-answer ${t.unitError && t.shake ? 'nudge' : ''} ${focused ? 'focused' : ''}`} onClick={onFocusRequest}>
        {t.buffer
          ? <span class="ks-answer-text">{t.buffer}</span>
          : <span class="ks-placeholder">{t.unitError ? '' : 'Form in Romaji …'}</span>}
      </div>

      {last && t.last && (
        <div class={`kw-last cj-last ${t.last.errors ? 'had-errors' : ''}`} key={`l${t.turn}`}>
          <span class="cj-last-text">
            <span class="kw-last-word"><Headword w={answerWord(last)} /></span>
            <span class="small muted">{ruleHint(last.cls, last.form)}</span>
          </span>
          {canSpeak && <SpeakButton text={last.kana} label={`${last.kana} anhören`} onAfter={focused ? onFocusRequest : undefined} />}
        </div>
      )}

      <KeyboardHint focused={focused} onFocusRequest={onFocusRequest} />
    </div>
  );
}
