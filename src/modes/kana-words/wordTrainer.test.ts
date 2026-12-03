import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AnswerEvent } from '../../services/progress';
import type { Kana, Word } from '../../types';
import { buildTasks, tokenize, WordTrainer, type WordTask } from './wordTrainer';

const all: Kana[] = JSON.parse(readFileSync('public/data/kana.json', 'utf8')).kana;
const byChar = new Map(all.map((k) => [k.char, k]));
const units = (s: string) => tokenize(s, byChar)?.map((u) => `${u.text}:${u.kind === 'kana' ? u.romaji : u.accept.join('/')}`).join(' ');
const W = (kana: string): Word => ({ id: `t-${kana}`, kana, meaningsDe: [], meaningsEn: [], jlpt: 5, pos: [] });

describe('tokenize', () => {
  it('yoon, sokuon, long vowel, extended katakana', () => {
    expect(units('きって')).toBe('き:ki っ:t/xtu/ltu/xtsu/ltsu て:te');
    expect(units('コーヒー')).toBe('コ:ko ー:o/- ヒ:hi ー:i/-');
    expect(units('しゃしん')).toBe('しゃ:sha し:shi ん:n');
    expect(units('パーティー')).toBe('パ:pa ー:a/- ティ:ti ー:i/-');
    expect(units('まっちゃ')).toBe('ま:ma っ:c/t/xtu/ltu/xtsu/ltsu ちゃ:cha');
  });
  it('rejects unknown characters', () => {
    expect(tokenize('ゐ', byChar)).toBeNull();
  });
  it('all N5 words can be read', () => {
    const words: Word[] = JSON.parse(readFileSync('public/data/words-n5.json', 'utf8')).words;
    const tasks = buildTasks(words, all, () => true);
    expect(tasks.length).toBeGreaterThan(660);
  });
});

function run(reading: string, input: string[]) {
  const task: WordTask = { word: W(reading), units: tokenize(reading, byChar)! };
  const other: WordTask = { word: W('ねこ'), units: tokenize('ねこ', byChar)! };
  const recorded: AnswerEvent[] = [];
  const done: { word: string; errors: number }[] = [];
  let first = true;
  const t = new WordTrainer(
    { all, tasks: [task, other], progress: new Map(), record: async (e) => { recorded.push(e); }, rng: () => (first ? (first = false, 0) : 0.99) },
    { onChange: () => {}, onWordDone: (tk, errors) => done.push({ word: tk.word.kana, errors }) },
  );
  expect(t.task.word.kana).toBe(reading);
  for (const chunk of input) t.feed(chunk);
  return { t, recorded, done };
}

describe('WordTrainer', () => {
  it('types a word unit by unit and records each kana', () => {
    const { done, recorded } = run('さかな', ['s', 'a', 'k', 'a', 'n', 'a']);
    expect(done).toEqual([{ word: 'さかな', errors: 0 }]);
    expect(recorded.map((r) => r.itemId)).toEqual(['h-sa', 'h-ka', 'h-na']);
  });
  it('small っ by doubling the consonant', () => {
    expect(run('きって', ['kitte']).done).toEqual([{ word: 'きって', errors: 0 }]);
  });
  it('long vowel by vowel or dash', () => {
    expect(run('コーヒー', ['koohii']).done[0].errors).toBe(0);
    expect(run('コーヒー', ['ko-hi-']).done[0].errors).toBe(0);
  });
  it('ん with single or double n, also before な', () => {
    expect(run('おんな', ['onna']).done[0].errors).toBe(0);
    expect(run('おんな', ['onnna']).done[0].errors).toBe(0);
    expect(run('きんえん', ['kinnennn']).done[0]?.errors).toBe(0);
    expect(run('きんえん', ['kinen']).done[0]?.errors).toBe(0);
  });
  it('mistake: unit turns bad, has to be retyped, confusion recorded', () => {
    const { t, done, recorded } = run('つき', ['shi']);
    expect(t.unitError).toBe(true);
    expect(t.states[0]).toBe('bad');
    expect(recorded[0]).toMatchObject({ itemId: 'h-tsu', correct: false, given: 'h-shi' });
    t.feed('q'); // failed retype: no new record
    expect(t.shake).toBe(1);
    t.feed('tsuki');
    expect(done).toEqual([{ word: 'つき', errors: 1 }]);
    expect(recorded.filter((r) => !r.correct)).toHaveLength(1);
  });
  it('backspace removes the last typed letter', () => {
    const { t } = run('しゃしん', ['s', 'y']);
    expect(t.buffer).toBe('sy');
    t.feed('');
    expect(t.buffer).toBe('s');
  });
});
