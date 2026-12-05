import { useEffect, useReducer, useRef } from 'preact/hooks';
import { toRomaji } from 'wanakana';
import { wordsInScope } from '../../data/chapters';
import { primaryDe, primaryEn, sharedKanjiSimilarity, wordsConflict, wordSimilarity } from '../../data/wordMeaning';
import { sfx } from '../../lib/sound';
import { useSettings } from '../../services/settings';
import { speak } from '../../lib/speech';
import { ReadingToggle, SpeakButton } from '../../components/QuizAudio';
import { useCanSpeak } from '../../components/Sheet';
import { pickDistractors, shuffle } from '../../services/distractors';
import { createLearningPicker, type LearningPicker } from '../../services/learning';
import { effectiveStage, recordAnswer } from '../../services/progress';
import type { Progress, Word } from '../../types';
import { CloseButton } from '../kana/KanaBoard';
import { Headword } from '../../pages/dictionary/Ruby';
import { posLabels } from '../../pages/dictionary/pos';
import { directionSkill, isAudio, isPicture, MAX_LEARNING, poolFilter, riddlePool, showsFurigana, writtenWithKanji, type QuizConfig } from './config';

export interface QuizStats {
  correct: number;
  wrong: number;
  bestStreak: number;
  durationMs: number;
  newlyLearned: number;
  missed: Word[];
}

interface Question { target: Word; options: Word[]; isNew: boolean; }
interface State {
  q: Question;
  answered: { chosen: Word; correct: boolean } | null;
  correct: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  newlyLearned: Set<string>;
  missed: Word[];
  startedAt: number;
  turn: number;
  ended: boolean;
}

interface Props {
  words: Word[];
  posTags: Record<string, string>;
  progress: Map<string, Progress>;
  config: QuizConfig;
  /** Display options switched during the round (furigana) – stored for the next round too. */
  onConfigChange: (c: QuizConfig) => void;
  onEnd: (s: QuizStats) => void;
}

function Meaning({ w, big }: { w: Word; big?: boolean }) {
  const { showEnglish } = useSettings();
  const de = primaryDe(w);
  return (
    <span class={`wq-meaning ${big ? 'big' : ''}`}>
      {de ? <span class="wq-de">{de}</span> : <span class="wq-de"><span class="tag-en">EN</span>{primaryEn(w)}</span>}
      {de && showEnglish && <span class="wq-en"><span class="tag-en">EN</span>{primaryEn(w)}</span>}
    </span>
  );
}

export function Play({ words, posTags, progress, config, onConfigChange, onEnd }: Props) {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const canSpeak = useCanSpeak();
  const furigana = showsFurigana(config);
  const latest = useRef(onEnd);
  latest.current = onEnd;
  const timer = useRef<number | undefined>(undefined);
  const kanjiOnly = config.direction === 'audio-kanji';
  const picture = isPicture(config.direction);
  const pictureOptions = config.direction === 'audio-image';
  const fits = poolFilter(config.direction);
  const levelWords = useRef(words.filter((w) => w.jlpt === config.scope.level && fits(w))).current;
  const allKanjiWords = useRef(kanjiOnly ? words.filter(writtenWithKanji) : []).current;

  const engine = useRef<{ picker: LearningPicker<Word>; prog: Map<string, Progress>; s: State } | null>(null);
  if (!engine.current) {
    const prog = new Map(progress);
    const pool = wordsInScope(words, config.scope).filter(fits);
    const picker = createLearningPicker(pool, prog, { maxLearning: MAX_LEARNING });
    const s: State = {
      q: makeQuestion(picker, prog), answered: null, correct: 0, wrong: 0, streak: 0, bestStreak: 0,
      newlyLearned: new Set(), missed: [], startedAt: Date.now(), turn: 0, ended: false,
    };
    engine.current = { picker, prog, s };
  }
  const { picker, prog, s } = engine.current;

  function makeQuestion(p: LearningPicker<Word>, pr: Map<string, Progress>): Question {
    const target = p.next();
    const distractors = kanjiOnly
      ? pickDistractors(target, riddlePool(target, levelWords, allKanjiWords), pr, 3, { conflicts: wordsConflict, similarity: sharedKanjiSimilarity })
      : pickDistractors(target, levelWords, pr, 3, {
        // Pictures: two words with the same emoji would both be right.
        conflicts: picture ? (a, b) => wordsConflict(a, b) || a.image === b.image : wordsConflict,
        similarity: wordSimilarity,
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

  function choose(w: Word) {
    if (s.answered || s.ended) return;
    const target = s.q.target;
    const correct = w.id === target.id;
    s.answered = { chosen: w, correct };
    const before = effectiveStage(prog.get(target.id), Date.now());
    recordAnswer({ itemId: target.id, type: 'word', correct, given: correct ? undefined : w.id, skill: directionSkill(config.direction) })
      .then((p) => {
        prog.set(p.itemId, p);
        picker.update(p);
        if (before < 2 && effectiveStage(p, Date.now()) >= 2) s.newlyLearned.add(p.itemId);
      })
      .catch((e) => console.error('[progress]', e));
    if (config.speakAfter && !isAudio(config.direction)) void speak(target.kana);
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

  // Audio: speak the word when a question appears.
  useEffect(() => {
    if (isAudio(config.direction)) void speak(s.q.target.kana);
  }, [s.turn]);

  // Desktop keys: 1–4 choose, Enter/Space next, R replay, Escape end.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { end(); return; }
      if (!s.answered && /^[1-4]$/.test(e.key)) { const w = s.q.options[Number(e.key) - 1]; if (w) choose(w); return; }
      if (s.answered && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next(); return; }
      if (e.key.toLowerCase() === 'r') void speak(s.q.target.kana);
    };
    addEventListener('keydown', onKey);
    return () => { removeEventListener('keydown', onKey); clearTimeout(timer.current); };
  }, []);

  const { q, answered } = s;
  const total = s.correct + s.wrong;
  const optState = (w: Word) => {
    if (!answered) return '';
    if (w.id === q.target.id) return 'right';
    if (w.id === answered.chosen.id) return 'wrong';
    return 'dim';
  };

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

      <div class={`wq-prompt ${!isAudio(config.direction) ? 'with-toggle' : ''}`} key={`p${s.turn}`} data-target={q.target.id}>
        {q.isNew && <span class="wq-new">Neues Wort</span>}
        {!isAudio(config.direction) && (
          <ReadingToggle on={furigana} onChange={(v) => onConfigChange({ ...config, furigana: v })} />
        )}
        {config.direction === 'jp-de' && (
          <span class="wq-word"><Headword w={q.target} furigana={furigana} /></span>
        )}
        {config.direction === 'de-jp' && <Meaning w={q.target} big />}
        {config.direction === 'image' && <span class="wq-image" role="img" aria-label="Bild">{q.target.image}</span>}
        {isAudio(config.direction) && (
          <button class="wq-audio" onClick={() => speak(q.target.kana)} aria-label="Nochmal hören">
            <span aria-hidden="true">🔊</span>
            <small>Nochmal hören</small>
          </button>
        )}
      </div>

      <div class={`wq-options${pictureOptions ? ' pictures' : ''}`}>
        {q.options.map((w, i) => (
          <button key={`${s.turn}-${w.id}`} data-id={w.id} class={`wq-option ${optState(w)}`} onClick={() => choose(w)} disabled={!!answered}>
            <span class="wq-key" aria-hidden="true">{i + 1}</span>
            {config.direction === 'jp-de'
              ? <Meaning w={w} />
              : pictureOptions
                ? <span class="wq-option-image" role="img" aria-label={`Bild ${i + 1}`}>{w.image}</span>
                : <span class="wq-word small"><Headword w={w} furigana={furigana} /></span>}
          </button>
        ))}
      </div>

      {answered && !answered.correct && (
        <div class="wq-feedback">
          <div class="wq-solution wq-solution-row">
            <div class="wq-solution-text">
              <span class="wq-word small"><Headword w={q.target} /></span>
              <span class="muted small">{q.target.kana} · {toRomaji(q.target.kana)} · {posLabels(q.target.pos, posTags)[0] ?? ''}</span>
              <Meaning w={q.target} />
            </div>
            {canSpeak && <SpeakButton text={q.target.kana} label={`${q.target.kana} anhören`} />}
          </div>
          <button class="btn btn-primary btn-big wq-next" onClick={next}>Weiter</button>
        </div>
      )}
      {answered?.correct && <p class="wq-right" aria-live="polite">Richtig!</p>}
    </div>
  );
}
