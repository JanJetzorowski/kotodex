import { useEffect, useReducer, useRef } from 'preact/hooks';
import { ReadingToggle, SpeakButton } from '../../components/QuizAudio';
import { SentenceText, Translation } from '../../components/SentenceText';
import { useCanSpeak } from '../../components/Sheet';
import { judgeOrder, kanaReading, tileRanges, type OrderVerdict, type Sentence } from '../../data/sentences';
import { sfx } from '../../lib/sound';
import { speak } from '../../lib/speech';
import { recordAnswer } from '../../services/progress';
import { createPicker, type Picker } from '../../services/selection';
import type { Progress } from '../../types';
import { CloseButton } from '../kana/KanaBoard';
import { sentenceItemId, type TilesConfig } from './config';

export interface TilesStats { done: number; correct: number; bestStreak: number; durationMs: number; missed: Sentence[]; }

interface Props {
  sentences: Sentence[];
  progress: Map<string, Progress>;
  config: TilesConfig;
  onConfigChange: (c: TilesConfig) => void;
  onEnd: (s: TilesStats) => void;
}

interface Item { id: string; s: Sentence; }
interface Round { s: Sentence; pool: number[]; order: number[]; verdict: OrderVerdict | null; }
interface State { round: Round; done: number; correct: number; streak: number; bestStreak: number; missed: Sentence[]; startedAt: number; turn: number; ended: boolean; }

function shuffledTiles(n: number): number[] {
  const idx = [...Array(n).keys()];
  for (let tries = 0; tries < 10; tries++) {
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    if (n < 2 || idx.some((v, i) => v !== i)) break;
  }
  return idx;
}

export function Play({ sentences, progress, config, onConfigChange, onEnd }: Props) {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const canSpeak = useCanSpeak();
  const latest = useRef({ onEnd, config });
  latest.current = { onEnd, config };

  const engine = useRef<{ picker: Picker<Item>; s: State } | null>(null);
  if (!engine.current) {
    const picker = createPicker(sentences.map((s) => ({ id: sentenceItemId(s.id), s })), progress, { avoidRecent: 10 });
    const first = picker.next().s;
    engine.current = {
      picker,
      s: { round: { s: first, pool: shuffledTiles(first.c.length), order: [], verdict: null }, done: 0, correct: 0, streak: 0, bestStreak: 0, missed: [], startedAt: Date.now(), turn: 0, ended: false },
    };
  }
  const { picker, s } = engine.current;
  const { round } = s;
  const ranges = tileRanges(round.s);
  // Functions below read s.round at call time (the key handler is registered once).
  const sayIt = () => void speak(kanaReading(s.round.s));

  function judge() {
    const verdict = judgeOrder(s.round.s, s.round.order);
    s.round.verdict = verdict;
    const ok = verdict !== 'wrong';
    s.done++;
    if (ok) {
      s.correct++;
      s.streak++;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
      if (s.streak % 10 === 0) sfx.milestone(); else sfx.correct(Math.min(s.streak, 20));
    } else {
      s.streak = 0;
      s.missed.push(s.round.s);
      sfx.wrong();
    }
    if (latest.current.config.speak) void speak(kanaReading(s.round.s));
    recordAnswer({ itemId: sentenceItemId(s.round.s.id), type: 'grammar', correct: ok })
      .then((p) => picker.update(p))
      .catch((e) => console.error('[progress]', e));
  }

  function place(tile: number) {
    if (s.round.verdict || s.ended) return;
    s.round.pool = s.round.pool.filter((t) => t !== tile);
    s.round.order.push(tile);
    if (!s.round.pool.length) judge();
    rerender(0);
  }

  function unplace(tile: number) {
    if (s.round.verdict || s.ended) return;
    s.round.order = s.round.order.filter((t) => t !== tile);
    s.round.pool.push(tile);
    rerender(0);
  }

  function next() {
    if (s.ended || !s.round.verdict) return;
    const sentence = picker.next().s;
    s.round = { s: sentence, pool: shuffledTiles(sentence.c.length), order: [], verdict: null };
    s.turn++;
    rerender(0);
    if (latest.current.config.prompt === 'audio') void speak(kanaReading(sentence));
  }

  function end() {
    if (s.ended) return;
    s.ended = true;
    latest.current.onEnd({ done: s.done, correct: s.correct, bestStreak: s.bestStreak, durationMs: Date.now() - s.startedAt, missed: s.missed });
  }

  // Audio prompt: the first sentence is spoken right away (the Start tap unlocked speech on iOS).
  useEffect(() => { if (config.prompt === 'audio') sayIt(); }, []);

  // Desktop: 1–9 place a tile from the pool, Backspace takes the last one back, Enter = next, R = listen, Escape = end.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const r = engine.current!.s.round;
      if (e.key === 'Escape') { end(); return; }
      if (!r.verdict && /^[1-9]$/.test(e.key)) { const t = r.pool[Number(e.key) - 1]; if (t !== undefined) place(t); return; }
      if (!r.verdict && e.key === 'Backspace' && r.order.length) { e.preventDefault(); unplace(r.order[r.order.length - 1]); return; }
      if (r.verdict && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next(); return; }
      if (e.key.toLowerCase() === 'r') void speak(kanaReading(r.s));
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  const tile = (t: number, onClick: () => void, cls = '') => (
    <button key={t} class={`st-tile ${cls}`} data-tile={t} onClick={onClick} disabled={!!round.verdict}>
      <SentenceText s={round.s} from={ranges[t][0]} to={ranges[t][1]} furigana={config.furigana} />
    </button>
  );
  const verdictCls = round.verdict === 'wrong' ? 'wrong' : round.verdict ? 'right' : '';
  const showTranslation = config.prompt === 'translation' || !!round.verdict;

  return (
    <div class="wq-play st-play">
      <div class="ks-top">
        <CloseButton onClick={end} label="Beenden" />
        <div class="ks-accuracy">
          <strong>{s.done ? `${Math.round((s.correct / s.done) * 100)} %` : '–'}</strong>
          <small>Treffer</small>
        </div>
        <div class="ks-score"><strong>{s.streak}</strong><small>Serie</small></div>
      </div>

      <div class="wq-prompt with-toggle st-prompt" key={`p${s.turn}`} data-target={round.s.id}>
        <ReadingToggle on={config.furigana} onChange={(v) => onConfigChange({ ...config, furigana: v })} />
        {showTranslation && <span class="st-translation"><Translation s={round.s} /></span>}
        {config.prompt === 'audio' && !round.verdict && (
          <button class="wq-audio" onClick={sayIt} aria-label="Satz anhören"><span aria-hidden="true">🔊</span><small>Satz anhören</small></button>
        )}
      </div>

      <div class={`st-answer ${verdictCls}`} aria-label="Dein Satz">
        {round.order.length
          ? round.order.map((t) => tile(t, () => unplace(t), 'placed'))
          : <span class="st-placeholder">Kacheln in der richtigen Reihenfolge antippen</span>}
      </div>

      {!round.verdict && <div class="st-pool">{round.pool.map((t) => tile(t, () => place(t)))}</div>}

      {round.verdict && (
        <div class="wq-feedback">
          <div class="wq-solution wq-solution-row">
            <div class="wq-solution-text">
              <strong class={round.verdict === 'wrong' ? 'text-bad' : 'text-good'}>
                {round.verdict === 'exact' ? 'Richtig!' : round.verdict === 'alt' ? 'Auch richtig – im Original:' : 'Richtige Reihenfolge:'}
              </strong>
              <span class="st-solution"><SentenceText s={round.s} /></span>
            </div>
            {canSpeak && <SpeakButton text={kanaReading(round.s)} label="Satz anhören" />}
          </div>
          <button class="btn btn-primary btn-big wq-next" onClick={next}>Weiter</button>
        </div>
      )}
    </div>
  );
}
