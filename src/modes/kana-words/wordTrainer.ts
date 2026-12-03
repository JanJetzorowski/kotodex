// Engine for reading real words written in kana: the word is split into units
// (kana from the table, small っ, long-vowel ー) that are typed one after another.
import { recordAnswer, type AnswerEvent } from '../../services/progress';
import { itemWeight } from '../../services/selection';
import type { Kana, Progress, Word } from '../../types';
import { createMatcher } from '../kana/matcher';
import type { Mistake } from '../kana/trainer';

export interface Unit {
  text: string;
  kind: 'kana' | 'sokuon' | 'long';
  kana: Kana | null;
  /** Accepted input for sokuon / long units (kana units use the matcher). */
  accept: string[];
  /** Canonical romaji shown as the solution. */
  romaji: string;
}

export interface WordTask { word: Word; units: Unit[]; }

const SMALL = /[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]/;
const SOKUON_IME = ['xtu', 'ltu', 'xtsu', 'ltsu'];

/** Splits a kana reading into typeable units; null if it contains something we cannot handle. */
export function tokenize(reading: string, byChar: Map<string, Kana>): Unit[] | null {
  const units: Unit[] = [];
  const chars = [...reading];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const two = ch + (chars[i + 1] ?? '');
    if (chars[i + 1] && SMALL.test(chars[i + 1]) && byChar.has(two)) {
      const k = byChar.get(two)!;
      units.push({ text: two, kind: 'kana', kana: k, accept: [], romaji: k.romaji[0] });
      i++;
    } else if (ch === 'っ' || ch === 'ッ') {
      units.push({ text: ch, kind: 'sokuon', kana: null, accept: [], romaji: '' });
    } else if (ch === 'ー') {
      units.push({ text: ch, kind: 'long', kana: null, accept: [], romaji: '' });
    } else if (byChar.has(ch)) {
      const k = byChar.get(ch)!;
      units.push({ text: ch, kind: 'kana', kana: k, accept: [], romaji: k.romaji[0] });
    } else {
      return null;
    }
  }
  // Fill in what っ and ー accept, based on their neighbours.
  units.forEach((u, i) => {
    if (u.kind === 'sokuon') {
      const next = units[i + 1];
      const starts = next?.kana ? [...new Set(next.kana.romaji.map((r) => r[0]).filter((c) => !'aiueon'.includes(c)))] : [];
      if (starts.includes('c') && !starts.includes('t')) starts.push('t'); // っち: Hepburn "tchi"
      u.accept = [...starts, ...SOKUON_IME];
      u.romaji = starts[0] ?? 'xtu';
    } else if (u.kind === 'long') {
      const vowel = units[i - 1]?.romaji.slice(-1);
      u.accept = vowel && 'aiueo'.includes(vowel) ? [vowel, '-'] : ['-'];
      u.romaji = u.accept[0];
    }
  });
  return units;
}

export function buildTasks(words: Word[], all: Kana[], filter: (reading: string) => boolean): WordTask[] {
  const byChar = new Map(all.map((k) => [k.char, k]));
  const tasks: WordTask[] = [];
  for (const word of words) {
    if (!filter(word.kana)) continue;
    const units = tokenize(word.kana, byChar);
    if (units && units.length >= 2) tasks.push({ word, units });
  }
  return tasks;
}

export type UnitState = 'todo' | 'ok' | 'bad';

export interface WordHooks {
  onChange(): void;
  onUnitCorrect?(unit: Unit): void;
  onUnitWrong?(mistake: Mistake | null): void;
  onRetypeMiss?(): void;
  onWordDone?(task: WordTask, errors: number): void;
}

export interface WordTrainerOptions {
  all: Kana[];
  tasks: WordTask[];
  progress: Map<string, Progress>;
  record?: (ev: AnswerEvent) => Promise<Progress | void>;
  rng?: () => number;
  /** Custom word order (default: words with weak kana more often). */
  nextTask?: () => WordTask;
  /** Record every typed kana as kana progress (default true; off when the kana are not shown). */
  recordUnits?: boolean;
}

export class WordTrainer {
  task: WordTask;
  unitIndex = 0;
  states: UnitState[];
  buffer = '';
  /** Current unit was answered wrong; it has to be typed correctly now. */
  unitError = false;
  errorsInWord = 0;
  last: { task: WordTask; errors: number } | null = null;
  locked = false;
  turn = 0;
  shake = 0;

  private readonly matcher;
  private readonly progress: Map<string, Progress>;
  private readonly record: (ev: AnswerEvent) => Promise<Progress | void>;
  private readonly rng: () => number;
  private readonly recent: string[] = [];
  /** After ん typed as "n": an extra "n" may still follow ("nn"). */
  private nPending = false;
  private nTentative = false;

  constructor(private readonly opts: WordTrainerOptions, private readonly hooks: WordHooks) {
    this.matcher = createMatcher(opts.all);
    this.progress = new Map(opts.progress);
    this.record = opts.record ?? recordAnswer;
    this.rng = opts.rng ?? Math.random;
    this.task = this.pick();
    this.states = this.task.units.map(() => 'todo');
  }

  get unit(): Unit {
    return this.task.units[this.unitIndex];
  }

  /** Value of the input field since it was last cleared ("" = backspace). The field is always cleared afterwards. */
  feed(raw: string): void {
    if (this.locked) return;
    if (raw === '') {
      this.buffer = this.buffer.slice(0, -1);
      this.hooks.onChange();
      return;
    }
    for (const ch of raw.toLowerCase().replace(/[^a-z-]/g, '')) {
      if (this.locked) break;
      this.step(ch);
    }
    this.hooks.onChange();
  }

  dispose(): void {
    this.locked = true;
  }

  private evaluate(unit: Unit, buf: string): 'correct' | 'pending' | { given: Kana | null } {
    if (unit.kind === 'kana') {
      const r = this.matcher.evaluate(unit.kana!, buf);
      return r.status === 'wrong' ? { given: r.given } : r.status;
    }
    if (unit.accept.includes(buf)) return 'correct';
    if (unit.accept.some((a) => a.startsWith(buf))) return 'pending';
    return { given: null };
  }

  private step(ch: string): void {
    const unit = this.unit;
    if (this.nPending) {
      this.nPending = false;
      if (ch === 'n' && this.buffer === '') {
        // Second "n" of "nn"? If the unit cannot start with n, swallow it; otherwise keep it tentatively.
        if (typeof this.evaluate(unit, 'n') === 'object') return;
        this.nTentative = true;
      }
    }
    let buf = this.buffer + ch;
    let r = this.evaluate(unit, buf);
    if (typeof r === 'object' && this.nTentative && buf.startsWith('n')) {
      this.nTentative = false;
      buf = buf.slice(1);
      r = buf ? this.evaluate(unit, buf) : 'pending';
    }
    if (r === 'pending') {
      this.buffer = buf;
      return;
    }
    this.nTentative = false;
    this.buffer = '';
    if (r === 'correct') {
      this.completeUnit(unit, buf);
      return;
    }
    if (this.unitError) {
      this.shake++;
      this.hooks.onRetypeMiss?.();
      return;
    }
    this.unitError = true;
    this.errorsInWord++;
    this.states[this.unitIndex] = 'bad';
    let mistake: Mistake | null = null;
    if (unit.kana) {
      mistake = { kana: unit.kana, typed: buf, given: r.given };
      this.save(unit.kana, false, r.given?.id);
    }
    this.hooks.onUnitWrong?.(mistake);
  }

  private completeUnit(unit: Unit, typed: string): void {
    if (!this.unitError) {
      this.states[this.unitIndex] = 'ok';
      if (unit.kana) this.save(unit.kana, true);
      this.hooks.onUnitCorrect?.(unit);
    }
    this.unitError = false;
    if (unit.kana && unit.kana.romaji.includes('n') && unit.kana.romaji[0] === 'n' && typed === 'n') this.nPending = true;
    this.unitIndex++;
    if (this.unitIndex >= this.task.units.length) {
      this.last = { task: this.task, errors: this.errorsInWord };
      this.hooks.onWordDone?.(this.task, this.errorsInWord);
      this.task = this.pick();
      this.states = this.task.units.map(() => 'todo');
      this.unitIndex = 0;
      this.errorsInWord = 0;
      this.turn++;
    }
  }

  /** Words with weak kana come up more often; the last few words are avoided. */
  private pick(): WordTask {
    if (this.opts.nextTask) return this.opts.nextTask();
    const now = Date.now();
    const avoid = Math.min(10, Math.floor(this.opts.tasks.length / 2));
    const candidates = this.opts.tasks.filter((t) => !this.recent.includes(t.word.id));
    const list = candidates.length ? candidates : this.opts.tasks;
    const weights = list.map((t) => {
      const ks = t.units.filter((u) => u.kana).map((u) => itemWeight(this.progress.get(u.kana!.id), now));
      return 0.5 + (ks.length ? ks.reduce((a, b) => a + b, 0) / ks.length : 1);
    });
    let r = this.rng() * weights.reduce((a, b) => a + b, 0);
    let chosen = list[list.length - 1];
    for (let i = 0; i < list.length; i++) { r -= weights[i]; if (r < 0) { chosen = list[i]; break; } }
    this.recent.push(chosen.word.id);
    if (this.recent.length > avoid) this.recent.shift();
    return chosen;
  }

  private save(kana: Kana, correct: boolean, given?: string): void {
    if (this.opts.recordUnits === false) return;
    this.record({ itemId: kana.id, type: 'kana', correct, given })
      .then((p) => { if (p) this.progress.set(p.itemId, p); })
      .catch((e) => console.error('[progress]', e));
  }
}
