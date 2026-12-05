import { useEffect, useLayoutEffect, useReducer, useRef } from 'preact/hooks';
import { toHiragana } from 'wanakana';
import { wordsInScope } from '../../data/chapters';
import { primaryDe, primaryEn } from '../../data/wordMeaning';
import { sfx } from '../../lib/sound';
import { speak } from '../../lib/speech';
import { SpeakButton } from '../../components/QuizAudio';
import { useCanSpeak } from '../../components/Sheet';
import { createLearningPicker } from '../../services/learning';
import { recordAnswer } from '../../services/progress';
import type { Kana, Progress, Word } from '../../types';
import { CloseButton, KeyboardHint } from '../kana/KanaBoard';
import { Headword } from '../../pages/dictionary/Ruby';
import { buildTasks, WordTrainer, type WordTask } from '../kana-words/wordTrainer';
import { readable, type ReadingConfig } from './config';

export interface ReadingStats {
  words: number;
  wrongUnits: number;
  perfect: number;
  bestStreak: number;
  durationMs: number;
  missed: Word[];
}

interface Props {
  all: Kana[];
  words: Word[];
  progress: Map<string, Progress>;
  config: ReadingConfig;
  handlerRef: { current: ((value: string) => boolean) | null };
  keyRef: { current: ((e: KeyboardEvent) => void) | null };
  endRef: { current: (() => void) | null };
  focused: boolean;
  onFocusRequest: () => void;
  onEnd: (s: ReadingStats) => void;
}

interface State { words: number; wrongUnits: number; perfect: number; streak: number; bestStreak: number; missed: Word[]; startedAt: number; }

export function Play(props: Props) {
  const { config, focused, onFocusRequest } = props;
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const canSpeak = useCanSpeak();
  const latest = useRef(props);
  latest.current = props;

  const engine = useRef<{ t: WordTrainer; s: State } | null>(null);
  if (!engine.current) {
    const s: State = { words: 0, wrongUnits: 0, perfect: 0, streak: 0, bestStreak: 0, missed: [], startedAt: Date.now() };
    const scoped = wordsInScope(props.words, config.scope).filter(readable);
    const tasks = buildTasks(scoped, props.all, () => true);
    const byId = new Map(tasks.map((t) => [t.word.id, t]));
    const prog = new Map(props.progress);
    const picker = createLearningPicker(tasks.map((t) => t.word), prog, { maxLearning: 8 });
    const t = new WordTrainer(
      { all: props.all, tasks, progress: new Map(), recordUnits: false, nextTask: () => byId.get(picker.next().id) as WordTask },
      {
        onChange: () => rerender(0),
        onUnitCorrect: () => sfx.correct(Math.min(s.streak, 20)),
        onUnitWrong: () => { s.wrongUnits++; sfx.wrong(); },
        onRetypeMiss: () => sfx.wrong(),
        onWordDone: (task, errors) => {
          s.words++;
          if (errors === 0) {
            s.perfect++;
            s.streak++;
            s.bestStreak = Math.max(s.bestStreak, s.streak);
            if (s.streak % 10 === 0) sfx.milestone();
          } else {
            s.streak = 0;
            s.missed.push(task.word);
          }
          if (latest.current.config.speak) void speak(task.word.kana);
          recordAnswer({ itemId: task.word.id, type: 'word', correct: errors === 0, skill: 'reading' })
            .then((p) => { prog.set(p.itemId, p); picker.update(p); })
            .catch((e) => console.error('[progress]', e));
        },
      },
    );
    engine.current = { t, s };
  }
  const { t, s } = engine.current;

  function end() {
    t.dispose();
    latest.current.onEnd({
      words: s.words, wrongUnits: s.wrongUnits, perfect: s.perfect, bestStreak: s.bestStreak,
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

  const w = t.task.word;
  const de = primaryDe(w);

  return (
    <div class={`ks-play ${t.unitError ? 'is-wrong' : ''}`}>
      <div class="ks-top">
        <CloseButton onClick={end} label="Beenden" />
        <div class="ks-accuracy"><strong>{s.words}</strong><small>Wörter</small></div>
        <div class="ks-score"><strong>{s.streak}</strong><small>Serie</small></div>
      </div>

      <div class="kw-board wr-board" onClick={onFocusRequest} key={`w${t.turn}`} data-target={w.id}>
        <span class="wr-kanji"><Headword w={w} furigana={false} /></span>
        {config.hint && (
          <span class="wr-hint">{de ?? <><span class="tag-en">EN</span>{primaryEn(w)}</>}</span>
        )}
        <span class="wr-slots jp" lang="ja" aria-label={`${t.task.units.length} Kana`}>
          {t.task.units.map((u, i) => {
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
          : <span class="ks-placeholder">{t.unitError ? '' : 'Lesung in Romaji …'}</span>}
      </div>

      {t.last && (
        <div class={`kw-last ${t.last.errors ? 'had-errors' : ''}`} key={`l${t.turn}`}>
          <span class="kw-last-word"><Headword w={t.last.task.word} /></span>
          <span class="kw-last-meaning">{primaryDe(t.last.task.word) ?? primaryEn(t.last.task.word)}</span>
          {canSpeak && (
            <SpeakButton text={t.last.task.word.kana} label={`${t.last.task.word.kana} anhören`} onAfter={focused ? onFocusRequest : undefined} />
          )}
        </div>
      )}

      <KeyboardHint focused={focused} onFocusRequest={onFocusRequest} />
    </div>
  );
}
