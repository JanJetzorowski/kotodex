// Shared engine for "see a kana → type its reading" modes (Kana-Speed, Kana-Endlos, …).
// Owns the queue (current + preview), live input evaluation, mistake handling
// (timed reveal or retype) and reports every answer to the central progress service.
// Modes add their own rules (clock, score, streaks) through the hooks.
import { recordAnswer, type AnswerEvent } from '../../services/progress';
import { createPicker, type Picker } from '../../services/selection';
import type { Kana, Progress } from '../../types';
import { createMatcher, normalizeInput } from './matcher';

export interface Mistake { kana: Kana; typed: string; given: Kana | null; }

/** active = waiting for an answer; reveal = timed pause after a mistake; retype = waiting for the correct reading. */
export type TrainerPhase = 'active' | 'reveal' | 'retype';

export interface TrainerOptions {
  all: Kana[];
  pool: Kana[];
  progress: Map<string, Progress>;
  /** After a mistake the correct reading must be typed before moving on. */
  retype: boolean;
  revealMs?: number;
  lookahead?: number;
  record?: (ev: AnswerEvent) => Promise<Progress | void>;
  /** Custom selection strategy (default: central weighted picker over the pool). */
  picker?: Picker<Kana>;
  /**
   * Report typos (input that maps to no kana, e.g. "kq") to the progress service (default true).
   * Kana-Speed turns this off: under time pressure most of them are slips, not knowledge gaps.
   * Real confusions (ツ → "shi" = シ) are always reported.
   */
  recordTypos?: boolean;
}

export interface TrainerHooks {
  onChange(): void;
  /** Correct on the first try. */
  onCorrect?(kana: Kana): void;
  onWrong?(mistake: Mistake): void;
  onRetypeMiss?(): void;
  onRetypeDone?(kana: Kana): void;
}

export class KanaTrainer {
  readonly queue: Kana[];
  buffer = '';
  phase: TrainerPhase = 'active';
  reveal: Mistake | null = null;
  /** Ignore all input (e.g. during a countdown or after the end). */
  locked = false;
  /** Animation keys: new character / correct answer / failed retype. */
  turn = 0;
  hits = 0;
  shake = 0;

  private readonly matcher;
  private readonly picker: Picker<Kana>;
  private readonly revealMs: number;
  private readonly record: (ev: AnswerEvent) => Promise<Progress | void>;
  private revealTimer: ReturnType<typeof setTimeout> | undefined;
  /** ん was just answered with a single "n": a leading "n" on the next kana may be the second n of "nn". */
  private allowExtraN = false;

  constructor(private readonly opts: TrainerOptions, private readonly hooks: TrainerHooks) {
    this.matcher = createMatcher(opts.all);
    this.picker = opts.picker ?? createPicker(opts.pool, opts.progress, { avoidRecent: Math.min(5, Math.floor(opts.pool.length / 2)) });
    this.queue = Array.from({ length: (opts.lookahead ?? 2) + 1 }, () => this.picker.next());
    this.revealMs = opts.revealMs ?? 900;
    this.record = opts.record ?? recordAnswer;
  }

  get current(): Kana {
    return this.queue[0];
  }

  get preview(): Kana[] {
    return this.queue.slice(1);
  }

  /** Feed the raw value of the input field. Returns true if the field should be cleared. */
  input(raw: string): boolean {
    if (this.locked || this.phase === 'reveal') return true;
    const target = this.current;
    let value = normalizeInput(raw);
    if (this.allowExtraN && value.startsWith('n')) {
      const canStartWithN = target.romaji.some((r) => r.startsWith('n'));
      if (!canStartWithN || this.matcher.evaluate(target, value).status === 'wrong') value = value.slice(1);
      if (!value) {
        this.allowExtraN = false; // swallowed the extra n
        this.buffer = '';
        this.hooks.onChange();
        return true;
      }
    }
    const res = this.matcher.evaluate(target, value);

    if (res.status === 'pending') {
      this.buffer = value;
      this.hooks.onChange();
      return false;
    }
    this.buffer = '';
    this.allowExtraN = res.status === 'correct' && value === 'n' && target.romaji[0] === 'n';

    if (this.phase === 'retype') {
      // No points, no extra error – just get it right once.
      if (res.status === 'correct') {
        this.reveal = null;
        this.phase = 'active';
        this.hits++;
        this.hooks.onRetypeDone?.(target);
        this.advance();
      } else {
        this.shake++;
        this.hooks.onRetypeMiss?.();
      }
      this.hooks.onChange();
      return true;
    }

    if (res.status === 'correct') {
      this.hits++;
      this.save(target, true);
      this.hooks.onCorrect?.(target);
      this.advance();
    } else {
      const mistake: Mistake = { kana: target, typed: value, given: res.given };
      this.reveal = mistake;
      if (res.given || this.opts.recordTypos !== false) this.save(target, false, res.given?.id);
      this.hooks.onWrong?.(mistake);
      if (this.opts.retype) {
        this.phase = 'retype';
      } else {
        this.phase = 'reveal';
        this.revealTimer = setTimeout(() => {
          if (this.phase !== 'reveal') return;
          this.reveal = null;
          this.phase = 'active';
          this.advance();
          this.hooks.onChange();
        }, this.revealMs);
      }
    }
    this.hooks.onChange();
    return true;
  }

  /** Removes an item from the rest of the session; preview slots showing it get refilled. */
  exclude(id: string): void {
    this.picker.exclude?.(id);
    for (let i = 1; i < this.queue.length; i++) {
      if (this.queue[i].id === id) this.queue[i] = this.picker.next();
    }
  }

  dispose(): void {
    clearTimeout(this.revealTimer);
    this.locked = true;
  }

  private advance(): void {
    this.queue.shift();
    this.queue.push(this.picker.next());
    this.turn++;
  }

  private save(target: Kana, correct: boolean, given?: string): void {
    this.record({ itemId: target.id, type: 'kana', correct, given })
      .then((p) => p && this.picker.update(p))
      .catch((e) => console.error('[progress]', e));
  }
}
