import { useEffect, useReducer, useRef } from 'preact/hooks';
import { wordsInScope } from '../../data/chapters';
import { ExampleReadingTag, KanjiReadingsInline } from '../../components/KanjiReadings';
import { ReadingToggle, SpeakButton } from '../../components/QuizAudio';
import { useCanSpeak } from '../../components/Sheet';
import { kanjiConflict, kanjiGerman, kanjiMeaningDe, kanjiMeaningEn, kanjiSimilarity } from '../../data/kanjiMeaning';
import { primaryDe, primaryEn } from '../../data/wordMeaning';
import { sfx } from '../../lib/sound';
import { speak } from '../../lib/speech';
import { useSettings } from '../../services/settings';
import { pickDistractors, shuffle } from '../../services/distractors';
import { createLearningPicker, type LearningPicker } from '../../services/learning';
import { effectiveStage, recordAnswer } from '../../services/progress';
import type { Kanji, Progress, Word } from '../../types';
import { CloseButton } from '../kana/KanaBoard';
import { Headword } from '../../pages/dictionary/Ruby';
import { canShowReadings, directionSkill, KANJI_CHAPTERS, type KanjiQuizConfig } from './config';

export interface KanjiQuizStats {
  correct: number;
  wrong: number;
  bestStreak: number;
  durationMs: number;
  newlyLearned: number;
  missed: Kanji[];
}

interface Question { target: Kanji; options: Kanji[]; isNew: boolean; }
interface State {
  q: Question;
  answered: { chosen: Kanji; correct: boolean } | null;
  correct: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  newlyLearned: Set<string>;
  missed: Kanji[];
  startedAt: number;
  turn: number;
  ended: boolean;
}

interface Props {
  kanji: Kanji[];
  wordsById: Map<string, Word>;
  progress: Map<string, Progress>;
  config: KanjiQuizConfig;
  /** Display options switched during the round (readings) – stored for the next round too. */
  onConfigChange: (c: KanjiQuizConfig) => void;
  onEnd: (s: KanjiQuizStats) => void;
}

export function KanjiMeaning({ k, wordsById, big }: { k: Kanji; wordsById: Map<string, Word>; big?: boolean }) {
  const { showEnglish } = useSettings();
  const de = kanjiMeaningDe(k);
  const word = kanjiGerman(k, wordsById);
  return (
    <span class={`wq-meaning ${big ? 'big' : ''}`}>
      {de
        ? <span class="wq-de">{de}</span>
        : <span class="wq-de"><span class="tag-en">EN</span>{kanjiMeaningEn(k)}</span>}
      {de && showEnglish && <span class="wq-en"><span class="tag-en">EN</span>{kanjiMeaningEn(k)}</span>}
      {!de && word && <span class="wq-en">als Wort <span class="jp" lang="ja">{word.word.kana}</span>: {word.de}</span>}
    </span>
  );
}

export function Play({ kanji, wordsById, progress, config, onConfigChange, onEnd }: Props) {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const canSpeak = useCanSpeak();
  const readingSwitch = canShowReadings(config.direction);
  const latest = useRef(onEnd);
  latest.current = onEnd;
  const timer = useRef<number | undefined>(undefined);
  const levelKanji = useRef(kanji.filter((k) => k.jlpt === config.scope.level)).current;

  const engine = useRef<{ picker: LearningPicker<Kanji>; prog: Map<string, Progress>; s: State } | null>(null);
  if (!engine.current) {
    const prog = new Map(progress);
    const picker = createLearningPicker(wordsInScope(kanji, config.scope, KANJI_CHAPTERS), prog, { maxLearning: 8 });
    const s: State = {
      q: makeQuestion(picker, prog), answered: null, correct: 0, wrong: 0, streak: 0, bestStreak: 0,
      newlyLearned: new Set(), missed: [], startedAt: Date.now(), turn: 0, ended: false,
    };
    engine.current = { picker, prog, s };
  }
  const { picker, prog, s } = engine.current;

  function makeQuestion(p: LearningPicker<Kanji>, pr: Map<string, Progress>): Question {
    const target = p.next();
    const distractors = pickDistractors(target, levelKanji, pr, 3, {
      conflicts: kanjiConflict,
      // Look-alikes matter when you pick the kanji; for meanings/readings plain variety is better.
      similarity: config.direction === 'm-k' ? kanjiSimilarity : undefined,
    });
    return { target, options: shuffle([target, ...distractors]), isNew: !(pr.get(target.id)?.seen) };
  }

  function next() {
    clearTimeout(timer.current);
    if (s.ended) return;
    s.q = makeQuestion(picker, prog);
    s.answered = null;
    s.turn++;
    rerender(0);
  }

  function choose(k: Kanji) {
    if (s.answered || s.ended) return;
    const target = s.q.target;
    const correct = k.id === target.id;
    s.answered = { chosen: k, correct };
    const before = effectiveStage(prog.get(target.id), Date.now());
    recordAnswer({ itemId: target.id, type: 'kanji', correct, given: correct ? undefined : k.id, skill: directionSkill(config.direction) })
      .then((p) => {
        prog.set(p.itemId, p);
        picker.update(p);
        if (before < 2 && effectiveStage(p, Date.now()) >= 2) s.newlyLearned.add(p.itemId);
      })
      .catch((e) => console.error('[progress]', e));
    if (config.speakAfter) {
      // The kanji's first example word in kana – never the bare kanji (TTS would guess a reading).
      const example = target.examples.map((id) => wordsById.get(id)).find((w) => !!w);
      if (example) void speak(example.kana);
    }
    if (correct) {
      s.correct++;
      s.streak++;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
      if (s.streak % 10 === 0) sfx.milestone(); else sfx.correct(Math.min(s.streak, 20));
      timer.current = window.setTimeout(next, 650);
    } else {
      s.wrong++;
      s.streak = 0;
      s.missed.push(target);
      sfx.wrong();
    }
    rerender(0);
  }

  function end() {
    if (s.ended) return;
    s.ended = true;
    clearTimeout(timer.current);
    latest.current({
      correct: s.correct, wrong: s.wrong, bestStreak: s.bestStreak, durationMs: Date.now() - s.startedAt,
      newlyLearned: s.newlyLearned.size, missed: s.missed,
    });
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { end(); return; }
      if (!s.answered && /^[1-4]$/.test(e.key)) { const k = s.q.options[Number(e.key) - 1]; if (k) choose(k); return; }
      if (s.answered && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next(); }
    };
    addEventListener('keydown', onKey);
    return () => { removeEventListener('keydown', onKey); clearTimeout(timer.current); };
  }, []);

  const { q, answered } = s;
  const total = s.correct + s.wrong;
  const optState = (k: Kanji) => {
    if (!answered) return '';
    if (k.id === q.target.id) return 'right';
    if (k.id === answered.chosen.id) return 'wrong';
    return 'dim';
  };
  const examples = q.target.examples
    .map((id, i) => ({ w: wordsById.get(id), i }))
    .filter((x): x is { w: Word; i: number } => !!x.w)
    .slice(0, 3);

  return (
    <div class="wq-play">
      <div class="ks-top">
        <CloseButton onClick={end} label="Beenden" />
        <div class="ks-accuracy">
          <strong>{total ? `${Math.round((s.correct / total) * 100)} %` : '–'}</strong>
          <small>Treffer</small>
        </div>
        <div class="ks-score"><strong>{s.streak}</strong><small>Serie</small></div>
      </div>

      <div class={`wq-prompt ${readingSwitch ? 'with-toggle' : ''}`} key={`p${s.turn}`} data-target={q.target.id}>
        {q.isNew && <span class="wq-new">Neues Kanji</span>}
        {readingSwitch && <ReadingToggle on={config.readings} onChange={(v) => onConfigChange({ ...config, readings: v })} />}
        {config.direction === 'm-k'
          ? <KanjiMeaning k={q.target} wordsById={wordsById} big />
          : <span class="kq-kanji jp" lang="ja">{q.target.char}</span>}
        {readingSwitch && config.readings && <span class="kq-prompt-readings"><KanjiReadingsInline k={q.target} /></span>}
      </div>

      <div class={`wq-options ${config.direction === 'm-k' ? 'kq-grid' : ''}`}>
        {q.options.map((k, i) => (
          <button key={`${s.turn}-${k.id}`} data-id={k.id} class={`wq-option ${optState(k)}`} onClick={() => choose(k)} disabled={!!answered}>
            <span class="wq-key" aria-hidden="true">{i + 1}</span>
            {config.direction === 'k-m' && <KanjiMeaning k={k} wordsById={wordsById} />}
            {config.direction === 'm-k' && <span class="kq-option-kanji jp" lang="ja">{k.char}</span>}
            {config.direction === 'k-r' && <span class="kq-reading"><KanjiReadingsInline k={k} /></span>}
          </button>
        ))}
      </div>

      {answered && !answered.correct && (
        <div class="wq-feedback">
          <div class="wq-solution kq-solution">
            <div class="kq-solution-head">
              <span class="kq-solution-kanji jp" lang="ja">{q.target.char}</span>
              <span class="kq-solution-text">
                <span class="small"><KanjiReadingsInline k={q.target} /></span>
                <KanjiMeaning k={q.target} wordsById={wordsById} />
              </span>
            </div>
            {examples.length > 0 && (
              <ul class="kq-examples">
                {examples.map(({ w, i }) => (
                  <li key={w.id}>
                    <span class="kq-example-word"><Headword w={w} /></span>
                    <span class="kq-example-text small">
                      <span class="kq-example-meaning">{primaryDe(w) ?? primaryEn(w)}</span>
                      <ExampleReadingTag k={q.target} index={i} />
                    </span>
                    {canSpeak && <SpeakButton text={w.kana} label={`${w.kana} anhören`} />}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button class="btn btn-primary btn-big wq-next" onClick={next}>Weiter</button>
        </div>
      )}
      {answered?.correct && <p class="wq-right" aria-live="polite">Richtig!</p>}
    </div>
  );
}
