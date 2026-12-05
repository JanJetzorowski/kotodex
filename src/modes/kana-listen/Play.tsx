import { useEffect, useReducer, useRef } from 'preact/hooks';
import { primaryDe, primaryEn } from '../../data/wordMeaning';
import { sfx } from '../../lib/sound';
import { speak } from '../../lib/speech';
import { Headword } from '../../pages/dictionary/Ruby';
import { recordAnswer } from '../../services/progress';
import { createPicker } from '../../services/selection';
import type { Progress, Word } from '../../types';
import { CloseButton } from '../kana/KanaBoard';
import type { ListenConfig } from './config';
import { contrastPools, listenItemId, makeTask, type Contrast, type ListenTask } from './plan';
import type { ListenStats } from './Summary';

interface Props { words: Word[]; progress: Map<string, Progress>; config: ListenConfig; onEnd: (s: ListenStats) => void; }
interface Question { task: ListenTask; options: string[]; answered: string | null; }
interface State { q: Question; done: number; correct: number; streak: number; bestStreak: number; missed: ListenTask[]; startedAt: number; turn: number; ended: boolean; }

export function Play({ words, progress, config, onEnd }: Props) {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const latest = useRef(onEnd);
  latest.current = onEnd;
  const timer = useRef<number | undefined>(undefined);

  const engine = useRef<{ next: () => Question; update: (p: Progress) => void; s: State } | null>(null);
  if (!engine.current) {
    const pools = contrastPools(words.filter((w) => w.jlpt === config.level), config.groups);
    const items = [...pools.entries()].filter(([, l]) => l.length).map(([c]) => ({ id: listenItemId(c), c }));
    const picker = createPicker(items, progress, { avoidRecent: 1 });
    const recent: string[] = [];
    const next = (): Question => {
      const c: Contrast = picker.next().c;
      const list = pools.get(c)!;
      const fresh = list.filter((w) => !recent.includes(w.id));
      const word = (fresh.length ? fresh : list)[Math.floor(Math.random() * (fresh.length ? fresh : list).length)];
      recent.push(word.id);
      if (recent.length > 12) recent.shift();
      const task = makeTask(word, c);
      return { task, options: Math.random() < 0.5 ? [word.kana, task.trap] : [task.trap, word.kana], answered: null };
    };
    engine.current = { next, update: (p) => picker.update(p), s: { q: next(), done: 0, correct: 0, streak: 0, bestStreak: 0, missed: [], startedAt: Date.now(), turn: 0, ended: false } };
  }
  const { s } = engine.current;

  function nextQuestion() {
    clearTimeout(timer.current);
    if (s.ended) return;
    s.q = engine.current!.next();
    s.turn++;
    rerender(0);
  }

  function choose(option: string) {
    const q = s.q;
    if (q.answered || s.ended) return;
    q.answered = option;
    const ok = option === q.task.word.kana;
    s.done++;
    recordAnswer({ itemId: listenItemId(q.task.contrast), type: 'grammar', correct: ok })
      .then((p) => engine.current?.update(p))
      .catch((e) => console.error('[progress]', e));
    if (ok) {
      s.correct++;
      s.streak++;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
      if (s.streak % 10 === 0) sfx.milestone(); else sfx.correct(Math.min(s.streak, 20));
      timer.current = window.setTimeout(nextQuestion, 1300);
    } else {
      s.streak = 0;
      s.missed.push(q.task);
      sfx.wrong();
    }
    rerender(0);
  }

  function end() {
    if (s.ended) return;
    s.ended = true;
    clearTimeout(timer.current);
    latest.current({ done: s.done, correct: s.correct, bestStreak: s.bestStreak, durationMs: Date.now() - s.startedAt, missed: s.missed });
  }

  // Every new word is read aloud (the Start tap unlocked speech on iOS).
  useEffect(() => { void speak(s.q.task.word.kana); }, [s.turn]);

  // Desktop: 1/2 choose, R listen again, Enter next, Escape end.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { end(); return; }
      if (!s.q.answered && (e.key === '1' || e.key === '2')) { choose(s.q.options[Number(e.key) - 1]); return; }
      if (s.q.answered && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); nextQuestion(); return; }
      if (e.key.toLowerCase() === 'r') void speak(s.q.task.word.kana);
    };
    addEventListener('keydown', onKey);
    return () => { removeEventListener('keydown', onKey); clearTimeout(timer.current); };
  }, []);

  const { q } = s;
  const w = q.task.word;
  const right = q.answered === w.kana;
  const state = (o: string) => (!q.answered ? '' : o === w.kana ? 'right' : o === q.answered ? 'wrong' : 'dim');

  return (
    <div class="wq-play">
      <div class="ks-top">
        <CloseButton onClick={end} label="Beenden" />
        <div class="ks-accuracy">
          <strong>{s.done ? `${Math.round((s.correct / s.done) * 100)} %` : '–'}</strong>
          <small>Treffer</small>
        </div>
        <div class="ks-score"><strong>{s.streak}</strong><small>Serie</small></div>
      </div>

      <div class="wq-prompt" key={`p${s.turn}`} data-target={`${w.id}|${q.task.trap}`}>
        <button class="wq-audio" onClick={() => speak(w.kana)} aria-label="Nochmal hören">
          <span aria-hidden="true">🔊</span>
          <small>Nochmal hören</small>
        </button>
        {q.answered && (
          <span class="hl-meaning"><Headword w={w} /> · {primaryDe(w) ?? primaryEn(w)}</span>
        )}
      </div>

      <div class="hl-options">
        {q.options.map((o, i) => (
          <button key={`${s.turn}-${o}`} class={`wq-option hl-option ${state(o)}`} data-option={o} onClick={() => choose(o)} disabled={!!q.answered}>
            <span class="wq-key" aria-hidden="true">{i + 1}</span>
            <span class="jp" lang="ja">{o}</span>
          </button>
        ))}
      </div>

      {q.answered && !right && (
        <div class="wq-feedback">
          <div class="btn-row hl-compare">
            <button class="btn" onClick={() => speak(w.kana)}>🔊 <span class="jp" lang="ja">{w.kana}</span></button>
            <button class="btn" onClick={() => speak(q.answered!)}>🔊 <span class="jp" lang="ja">{q.answered}</span></button>
          </div>
          <button class="btn btn-primary btn-big wq-next" onClick={nextQuestion}>Weiter</button>
        </div>
      )}
      {q.answered && right && <p class="wq-right" aria-live="polite">Richtig!</p>}
    </div>
  );
}
