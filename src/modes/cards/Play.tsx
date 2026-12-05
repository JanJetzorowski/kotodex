import { useEffect, useReducer, useRef } from 'preact/hooks';
import { sfx } from '../../lib/sound';
import { effectiveStage, recordAnswer } from '../../services/progress';
import type { Kanji, Progress, Word } from '../../types';
import { CloseButton } from '../kana/KanaBoard';
import { Card, sectionsFor, type CardCtx, type SectionId } from './Card';
import type { CardKind, CardsConfig } from './config';
import { ReviewQueue, type ChapterPos } from './deck';

type Item = Kanji | Word;

export interface CardsStats {
  mode: CardsConfig['mode'];
  /** Distinct cards looked at (browse) or rated (review). */
  cards: number;
  /** Size of the stack. */
  total: number;
  known: number;
  again: number;
  newlyLearned: number;
  missed: Item[];
  durationMs: number;
  /** Reached the end of the stack (vs. closed early). */
  completed: boolean;
}

interface Props {
  kind: CardKind;
  deck: Item[];
  config: CardsConfig;
  ctx: CardCtx;
  index: Map<string, ChapterPos>;
  progress: Map<string, Progress>;
  onEnd: (s: CardsStats) => void;
}

interface Engine {
  /** Browse position. */
  pos: number;
  visited: Set<string>;
  queue: ReviewQueue<Item> | null;
  rated: Set<string>;
  revealed: Set<SectionId>;
  prog: Map<string, Progress>;
  pending: Promise<unknown>[];
  newlyLearned: Set<string>;
  startedAt: number;
  /** Animation key: changes with every new card. */
  turn: number;
  ended: boolean;
}

const SWIPE_PX = 60;

export function Play({ kind, deck, config, ctx, index, progress, onEnd }: Props) {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const latest = useRef(onEnd);
  latest.current = onEnd;
  const review = config.mode === 'review';
  const freshReveal = () => new Set<SectionId>(!review && config.revealAll ? ['meaning', 'reading', 'extra'] : []);

  const engine = useRef<Engine | null>(null);
  if (!engine.current) {
    engine.current = {
      pos: 0, visited: new Set(deck[0] ? [deck[0].id] : []), queue: review ? new ReviewQueue(deck) : null,
      rated: new Set(), revealed: freshReveal(), prog: new Map(progress), pending: [], newlyLearned: new Set(),
      startedAt: Date.now(), turn: 0, ended: false,
    };
  }
  const s = engine.current;
  const q = s.queue;
  const current = q ? q.current : deck[s.pos];
  const sections = current ? sectionsFor(kind, current, ctx).map((x) => x.id) : [];
  const allOpen = sections.every((id) => s.revealed.has(id));

  function reveal(id: SectionId | 'all') {
    if (id === 'all') sections.forEach((x) => s.revealed.add(x));
    else s.revealed.add(id);
    rerender(0);
  }

  function go(delta: number) {
    if (review || s.ended) return;
    const next = s.pos + delta;
    if (next < 0) return;
    if (next >= deck.length) { void finish(true); return; }
    s.pos = next;
    s.visited.add(deck[next].id);
    s.revealed = freshReveal();
    s.turn++;
    rerender(0);
  }

  function rate(known: boolean) {
    const card = q?.current;
    if (!q || !card || s.ended || s.revealed.size === 0) return;
    const before = effectiveStage(s.prog.get(card.id), Date.now());
    s.pending.push(
      recordAnswer({ itemId: card.id, type: kind, correct: known, skill: config.skill })
        .then((p) => {
          s.prog.set(p.itemId, p);
          if (before < 2 && effectiveStage(p, Date.now()) >= 2) s.newlyLearned.add(p.itemId);
        })
        .catch((err) => console.error('[progress]', err)),
    );
    s.rated.add(card.id);
    q.answer(known);
    if (known) sfx.correct(0);
    s.revealed = freshReveal();
    s.turn++;
    if (!q.current) { void finish(true); return; }
    rerender(0);
  }

  async function finish(completed: boolean) {
    if (s.ended) return;
    s.ended = true;
    await Promise.allSettled(s.pending); // the last answer may still be on its way to IndexedDB
    latest.current({
      mode: config.mode,
      cards: review ? s.rated.size : s.visited.size,
      total: deck.length,
      known: q?.known ?? 0,
      again: q?.again ?? 0,
      newlyLearned: s.newlyLearned.size,
      missed: q ? [...q.missed.values()] : [],
      durationMs: Date.now() - s.startedAt,
      completed,
    });
  }

  // Keyboard (PC): Space/Enter = reveal, then next (browse); ←/→ = browse; 1/2 = Nochmal/Gewusst; Esc = end.
  const onKey = useRef<(e: KeyboardEvent) => void>(() => undefined);
  onKey.current = (e) => {
    if (e.key === 'Escape') { void finish(false); return; }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur(); // the focused button must not fire as well
      if (!allOpen) reveal('all');
      else if (!review) go(1);
      return;
    }
    if (!review && e.key === 'ArrowRight') go(1);
    if (!review && e.key === 'ArrowLeft') go(-1);
    if (review && s.revealed.size > 0 && (e.key === '1' || e.key === '2')) rate(e.key === '2');
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey.current(e);
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, []);

  // Swipe left/right to browse.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: TouchEvent) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; };
  const onTouchEnd = (e: TouchEvent) => {
    const t0 = touch.current;
    touch.current = null;
    if (!t0 || review) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - t0.x;
    const dy = t.clientY - t0.y;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy)) go(dx < 0 ? 1 : -1);
  };

  if (!current) return null;
  const p = s.prog.get(current.id);

  return (
    <div class="fc-play">
      <div class="ks-top">
        <CloseButton onClick={() => void finish(false)} label="Beenden" />
        <div class="ks-accuracy">
          {q
            ? <><strong>{q.remaining}</strong><small>{q.remaining === 1 ? 'Karte übrig' : 'Karten übrig'}</small></>
            : <><strong>{s.pos + 1} / {deck.length}</strong><small>Durchblättern</small></>}
        </div>
        <div class="ks-score">
          {q && <><strong class="text-good">✓ {q.known}</strong><small>Nochmal {q.again}</small></>}
        </div>
      </div>
      {!q && <div class="ks-timebar" aria-hidden="true"><div style={{ transform: `scaleX(${(s.pos + 1) / deck.length})` }} /></div>}

      <div class="fc-stage" key={`t${s.turn}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <Card
          kind={kind}
          item={current}
          ctx={ctx}
          revealed={s.revealed}
          onReveal={reveal}
          pos={index.get(current.id)}
          stage={effectiveStage(p, Date.now())}
          isNew={!p?.seen}
        />
      </div>

      <div class="fc-footer">
        {q ? (
          s.revealed.size === 0
            ? <button class="btn btn-primary" onClick={() => reveal('all')}>Aufdecken</button>
            : (
              <>
                <button class="btn btn-again" onClick={() => rate(false)}>Nochmal</button>
                <button class="btn btn-good" onClick={() => rate(true)}>Gewusst</button>
              </>
            )
        ) : (
          <>
            <button class="btn fc-prev" onClick={() => go(-1)} disabled={s.pos === 0} aria-label="Vorherige Karte">‹</button>
            <button class="btn btn-primary" onClick={() => go(1)}>{s.pos === deck.length - 1 ? 'Fertig' : 'Weiter ›'}</button>
          </>
        )}
      </div>
    </div>
  );
}
