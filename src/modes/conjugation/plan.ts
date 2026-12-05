// Tasks for the conjugation trainer and their order: weak rules (e.g. う-verbs + て) come up more often.
import { conjClass, conjugateKana, conjugateWritten, formsFor, ruleId, supports, wordKind, type ConjClass, type Form } from '../../data/conjugation';
import { createPicker } from '../../services/selection';
import type { Kana, Progress, Word } from '../../types';
import { tokenize, type Unit } from '../kana-words/wordTrainer';
import { GROUP_FORMS, type ConjConfig } from './config';

export interface ConjTask {
  /** The verb / adjective (shown as the prompt). */
  word: Word;
  cls: ConjClass;
  form: Form;
  /** Progress item: all words that follow the same rule for this form. */
  rule: string;
  /** Expected answer in kana, split into typeable units. */
  kana: string;
  units: Unit[];
  /** How the answer is written (kanji kept). */
  written: string;
}

export function buildConjTasks(words: Word[], all: Kana[], c: Pick<ConjConfig, 'level' | 'kinds' | 'forms'>): ConjTask[] {
  const byChar = new Map(all.map((k) => [k.char, k]));
  const forms = new Set(c.forms.flatMap((g) => GROUP_FORMS[g]));
  const tasks: ConjTask[] = [];
  for (const word of words) {
    if (word.jlpt !== c.level) continue;
    const cls = conjClass(word);
    if (!cls || !c.kinds.includes(wordKind(cls))) continue;
    for (const form of formsFor(cls)) {
      if (!forms.has(form) || !supports(word, cls, form)) continue;
      const kana = conjugateKana(word.kana, cls, form);
      const units = tokenize(kana, byChar);
      if (!units) continue;
      tasks.push({ word, cls, form, rule: ruleId(cls, form), kana, units, written: conjugateWritten(word, cls, form) });
    }
  }
  return tasks;
}

export interface ConjPicker {
  next(): ConjTask;
  update(p: Progress): void;
}

/** Weighted by rule (central item weighting), then a random word of that rule that was not used recently. */
export function createConjPicker(tasks: ConjTask[], progress: Map<string, Progress>, rng: () => number = Math.random): ConjPicker {
  const byRule = new Map<string, ConjTask[]>();
  for (const t of tasks) byRule.set(t.rule, [...(byRule.get(t.rule) ?? []), t]);
  const rules = [...byRule.keys()].map((id) => ({ id }));
  const rulePicker = createPicker(rules, progress, { avoidRecent: Math.min(2, rules.length - 1), rng });
  const words = new Set(tasks.map((t) => t.word.id));
  const avoidWords = Math.min(8, Math.floor(words.size / 2));
  const recentWords: string[] = [];
  return {
    next() {
      // Rules with a single word (来る, する) would repeat it: then try another rule.
      let list = byRule.get(rulePicker.next().id)!;
      let fresh = list.filter((t) => !recentWords.includes(t.word.id));
      for (let i = 0; i < 6 && !fresh.length; i++) {
        list = byRule.get(rulePicker.next().id)!;
        fresh = list.filter((t) => !recentWords.includes(t.word.id));
      }
      // Still nothing new (only single-word rules came up): any task with a word that was not used recently.
      if (!fresh.length) fresh = tasks.filter((t) => !recentWords.includes(t.word.id));
      const pool = fresh.length ? fresh : list;
      const task = pool[Math.floor(rng() * pool.length)];
      recentWords.push(task.word.id);
      if (recentWords.length > avoidWords) recentWords.shift();
      return task;
    },
    update: (p) => rulePicker.update(p),
  };
}
