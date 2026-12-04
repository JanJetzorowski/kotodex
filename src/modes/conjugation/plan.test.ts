import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { conjClass, formsFor, VERB_FORMS, ADJ_FORMS } from '../../data/conjugation';
import { findWordRef, parseSentenceRef, type GrammarFile } from '../../data/grammar';
import { emptyProgress } from '../../services/progress';
import type { Kana, Progress, Word } from '../../types';
import { GROUP_LABEL, KIND_LABEL } from './config';
import { buildConjTasks, createConjPicker } from './plan';

const all: Kana[] = JSON.parse(readFileSync('public/data/kana.json', 'utf8')).kana;
const words: Word[] = [5, 4, 3, 2, 1].flatMap((l) => JSON.parse(readFileSync(`public/data/words-n${l}.json`, 'utf8')).words);
const grammar: GrammarFile = JSON.parse(readFileSync('public/data/grammar.json', 'utf8'));

describe('buildConjTasks', () => {
  it('N5 verbs, polite forms: 4 per verb, all typeable', () => {
    const tasks = buildConjTasks(words, all, { level: 5, kinds: ['verb'], forms: ['polite'] });
    const verbs = new Set(tasks.map((t) => t.word.id));
    expect(verbs.size).toBeGreaterThan(100);
    expect(tasks.length).toBe(verbs.size * 4);
    expect(tasks.every((t) => t.units.length >= 2)).toBe(true);
  });
  it('adjectives have no polite forms here; every level has tasks', () => {
    expect(buildConjTasks(words, all, { level: 5, kinds: ['adj-i', 'adj-na'], forms: ['polite'] })).toHaveLength(0);
    for (const level of [5, 4, 3, 2, 1]) {
      expect(buildConjTasks(words, all, { level, kinds: ['verb', 'adj-i', 'adj-na'], forms: ['te'] }).length).toBeGreaterThan(20);
    }
  });
});

describe('createConjPicker', () => {
  it('a weak rule comes up more often', () => {
    const tasks = buildConjTasks(words, all, { level: 5, kinds: ['verb'], forms: ['te'] });
    const weak = tasks.find((t) => t.cls === 'v5m')!.rule;
    const progress = new Map<string, Progress>();
    for (const rule of new Set(tasks.map((t) => t.rule))) {
      const p = emptyProgress(rule, 'grammar');
      Object.assign(p, rule === weak ? { seen: 20, wrong: 15, correct: 5 } : { seen: 20, wrong: 0, correct: 20, streak: 20, stage: 4 });
      p.lastSeen = p.lastCorrect = Date.now();
      progress.set(rule, p);
    }
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const picker = createConjPicker(tasks, progress, rng);
    const counts = new Map<string, number>();
    for (let i = 0; i < 600; i++) { const r = picker.next().rule; counts.set(r, (counts.get(r) ?? 0) + 1); }
    const others = [...counts].filter(([r]) => r !== weak).map(([, n]) => n);
    expect(counts.get(weak)!).toBeGreaterThan(Math.max(...others));
  });
  it('does not repeat a word right away', () => {
    const tasks = buildConjTasks(words, all, { level: 5, kinds: ['verb'], forms: ['polite'] });
    const picker = createConjPicker(tasks, new Map());
    let prev = '';
    for (let i = 0; i < 200; i++) {
      const id = picker.next().word.id;
      expect(id).not.toBe(prev);
      prev = id;
    }
  });
});

describe('grammar.json', () => {
  it('every example word exists, is conjugable and the forms fit its class', () => {
    for (const t of grammar.topics) {
      for (const b of t.blocks) {
        if (!('conj' in b)) continue;
        for (const ref of b.conj.words) {
          const w = findWordRef(ref, words);
          expect(w, `${t.id}: ${ref}`).toBeDefined();
          const c = conjClass(w!)!;
          for (const f of b.conj.forms) expect(formsFor(c), `${t.id}: ${ref} ${f}`).toContain(f);
        }
        for (const f of b.conj.forms) expect([...VERB_FORMS, ...ADJ_FORMS]).toContain(f);
      }
    }
  });
  it('words, kanji and sentences referenced in the cards exist', () => {
    const kanji = new Set([5, 4, 3, 2, 1].flatMap((l) => JSON.parse(readFileSync(`public/data/kanji-n${l}.json`, 'utf8')).kanji.map((k: { char: string }) => k.char)));
    const sentences = new Map([5, 4, 3, 2, 1].flatMap((l) => JSON.parse(readFileSync(`public/data/sentences-n${l}.json`, 'utf8')).sentences.map((s: { id: number }) => [`${l}:${s.id}`, s])));
    for (const t of grammar.topics) {
      for (const b of t.blocks) {
        if ('words' in b) for (const ref of b.words) expect(findWordRef(ref, words, false), `${t.id}: ${ref}`).toBeDefined();
        if ('kanji' in b) for (const ch of b.kanji) expect(kanji.has(ch), `${t.id}: ${ch}`).toBe(true);
        if ('sentences' in b) {
          for (const ref of b.sentences.refs) {
            const s = sentences.get(ref) as { p: [number, string, string][]; de?: string } | undefined;
            expect(s, `${t.id}: ${ref}`).toBeDefined();
            expect(parseSentenceRef(ref).id).toBeGreaterThan(0);
          }
          // every highlighted particle occurs in at least one of the sentences
          for (const m of b.sentences.mark ?? []) expect(b.sentences.refs.some((r) => (sentences.get(r) as { p: [number, string][] }).p.some(([, x]) => x === m)), `${t.id}: ${m}`).toBe(true);
        }
      }
    }
  });
  it('practice links, groups, Tae Kim links; ids are unique', () => {
    for (const t of grammar.topics) {
      expect(['basics', 'sentences', 'forms']).toContain(t.group);
      if (t.practice) {
        expect(t.practice.href).toMatch(/^#\/(kana|words|kanji|grammar)/);
        const q = new URLSearchParams(t.practice.href.split('?')[1] ?? '');
        for (const k of q.get('kinds')?.split(',') ?? []) expect(Object.keys(KIND_LABEL)).toContain(k);
        for (const f of q.get('forms')?.split(',') ?? []) expect(Object.keys(GROUP_LABEL)).toContain(f);
      }
      if (t.taeKim) expect(t.taeKim).toMatch(/^https:\/\/guidetojapanese\.org\/learn\/grammar\//);
    }
    expect(new Set(grammar.topics.map((t) => t.id)).size).toBe(grammar.topics.length);
  });
});
