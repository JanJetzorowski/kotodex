import { useEffect, useReducer, useRef } from 'preact/hooks';
import { ReadingToggle, SpeakButton } from '../../components/QuizAudio';
import { SentenceText, Translation } from '../../components/SentenceText';
import { useCanSpeak } from '../../components/Sheet';
import { kanaReading } from '../../data/sentences';
import { sfx } from '../../lib/sound';
import { speak } from '../../lib/speech';
import { getValue, setValue } from '../../services/settings';
import { recordAnswer } from '../../services/progress';
import type { Progress } from '../../types';
import { CloseButton } from '../kana/KanaBoard';
import { REPORTS_KEY, type ParticleReport, type ParticlesConfig } from './config';
import { createGapPicker, optionsFor, particleItemId, type Gap, type Particle } from './plan';
import type { ParticleStats } from './Summary';

interface Props {
  gaps: Gap[];
  progress: Map<string, Progress>;
  config: ParticlesConfig;
  onConfigChange: (c: ParticlesConfig) => void;
  onEnd: (s: ParticleStats) => void;
}

interface Question { gap: Gap; options: Particle[]; answered: Particle | null; reported: boolean; }
interface State { q: Question; done: number; correct: number; streak: number; bestStreak: number; missed: Gap[]; startedAt: number; turn: number; ended: boolean; }

export function Play({ gaps, progress, config, onConfigChange, onEnd }: Props) {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const canSpeak = useCanSpeak();
  const latest = useRef({ onEnd, config });
  latest.current = { onEnd, config };
  const timer = useRef<number | undefined>(undefined);

  const engine = useRef<{ picker: ReturnType<typeof createGapPicker>; prog: Map<string, Progress>; s: State } | null>(null);
  if (!engine.current) {
    const prog = new Map(progress);
    const picker = createGapPicker(gaps, prog);
    const makeQ = (gap: Gap): Question => ({ gap, options: optionsFor(gap.particle, prog.get(particleItemId(gap.particle))), answered: null, reported: false });
    engine.current = { picker, prog, s: { q: makeQ(picker.next()), done: 0, correct: 0, streak: 0, bestStreak: 0, missed: [], startedAt: Date.now(), turn: 0, ended: false } };
  }
  const { picker, prog, s } = engine.current;

  function next() {
    clearTimeout(timer.current);
    if (s.ended) return;
    const gap = picker.next();
    s.q = { gap, options: optionsFor(gap.particle, prog.get(particleItemId(gap.particle))), answered: null, reported: false };
    s.turn++;
    rerender(0);
  }

  function choose(p: Particle) {
    const q = s.q;
    if (q.answered || s.ended) return;
    q.answered = p;
    const correct = p === q.gap.particle;
    s.done++;
    recordAnswer({ itemId: particleItemId(q.gap.particle), type: 'grammar', correct, given: correct ? undefined : p })
      .then((pr) => { prog.set(pr.itemId, pr); picker.update(pr); })
      .catch((e) => console.error('[progress]', e));
    if (latest.current.config.speak) void speak(kanaReading(q.gap.s));
    if (correct) {
      s.correct++;
      s.streak++;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
      if (s.streak % 10 === 0) sfx.milestone(); else sfx.correct(Math.min(s.streak, 20));
      timer.current = window.setTimeout(next, latest.current.config.speak ? 1800 : 900);
    } else {
      s.streak = 0;
      s.missed.push(q.gap);
      sfx.wrong();
    }
    rerender(0);
  }

  async function report() {
    const q = s.q;
    if (!q.answered || q.reported) return;
    q.reported = true;
    rerender(0);
    const list = await getValue<ParticleReport[]>(REPORTS_KEY, []);
    list.push({ id: q.gap.s.id, offset: q.gap.offset, expected: q.gap.particle, given: q.answered, at: Date.now() });
    await setValue(REPORTS_KEY, list);
  }

  function end() {
    if (s.ended) return;
    s.ended = true;
    clearTimeout(timer.current);
    latest.current.onEnd({ done: s.done, correct: s.correct, bestStreak: s.bestStreak, durationMs: Date.now() - s.startedAt, missed: s.missed });
  }

  // Desktop: 1–4 choose, Enter/Space next, R listen, Escape end.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { end(); return; }
      if (!s.q.answered && /^[1-4]$/.test(e.key)) { const p = s.q.options[Number(e.key) - 1]; if (p) choose(p); return; }
      if (s.q.answered && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next(); return; }
      if (e.key.toLowerCase() === 'r') void speak(kanaReading(s.q.gap.s));
    };
    addEventListener('keydown', onKey);
    return () => { removeEventListener('keydown', onKey); clearTimeout(timer.current); };
  }, []);

  const { q } = s;
  const { gap } = q;
  const end0 = gap.offset + [...gap.particle].length;
  const total = [...gap.s.jp].length;
  const right = q.answered === gap.particle;
  const optState = (p: Particle) => (!q.answered ? '' : p === gap.particle ? 'right' : p === q.answered ? 'wrong' : 'dim');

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

      <div class="wq-prompt with-toggle pg-prompt" key={`p${s.turn}`} data-target={`${gap.s.id}:${gap.offset}`}>
        <ReadingToggle on={config.furigana} onChange={(v) => onConfigChange({ ...config, furigana: v })} />
        <span class="pg-sentence">
          <SentenceText s={gap.s} from={0} to={gap.offset} furigana={config.furigana} />
          <span class={`pg-gap jp ${q.answered ? (right ? 'right' : 'wrong') : ''}`} lang="ja">
            {q.answered ? (right ? gap.particle : <><s>{q.answered}</s>{gap.particle}</>) : '？'}
          </span>
          <SentenceText s={gap.s} from={end0} to={total} furigana={config.furigana} />
        </span>
        <span class="pg-translation"><Translation s={gap.s} /></span>
      </div>

      <div class="wq-options pg-options">
        {q.options.map((p, i) => (
          <button key={`${s.turn}-${p}`} data-particle={p} class={`wq-option pg-option ${optState(p)}`} onClick={() => choose(p)} disabled={!!q.answered}>
            <span class="wq-key" aria-hidden="true">{i + 1}</span>
            <span class="jp" lang="ja">{p}</span>
          </button>
        ))}
      </div>

      {q.answered && !right && (
        <div class="wq-feedback">
          <div class="wq-solution wq-solution-row">
            <div class="wq-solution-text">
              <span class="st-solution"><SentenceText s={gap.s} /></span>
              <button class="link-btn small pg-report" onClick={report} disabled={q.reported}>
                {q.reported ? 'Gemeldet – danke, wird geprüft' : `Passt „${q.answered}“ hier auch? Melden`}
              </button>
            </div>
            {canSpeak && <SpeakButton text={kanaReading(gap.s)} label="Satz anhören" />}
          </div>
          <button class="btn btn-primary btn-big wq-next" onClick={next}>Weiter</button>
        </div>
      )}
      {q.answered && right && <p class="wq-right" aria-live="polite">Richtig!</p>}
    </div>
  );
}
