import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Word } from '../types';
import { conjClass, conjugateKana, conjugateWritten, formEnding, formsFor, NOT_VOLITIONAL, ruleHint, ruleId, supports, VOLITIONAL_VI, type ConjClass, type Form } from './conjugation';

const w = (kanji: string | undefined, kana: string, pos: string[], usuallyKana = false): Word =>
  ({ id: kana, kanji, kana, pos, meaningsDe: [], meaningsEn: [], jlpt: 5, usuallyKana } as Word);

/** Textbook forms: [kana, class, form, expected kana]. */
const CASES: [string, ConjClass, Form, string][] = [
  ['たべる', 'v1', 'masu', 'たべます'], ['たべる', 'v1', 'masen', 'たべません'], ['たべる', 'v1', 'mashita', 'たべました'],
  ['たべる', 'v1', 'masendeshita', 'たべませんでした'], ['たべる', 'v1', 'nai', 'たべない'], ['たべる', 'v1', 'ta', 'たべた'],
  ['たべる', 'v1', 'nakatta', 'たべなかった'], ['たべる', 'v1', 'te', 'たべて'],
  ['みる', 'v1', 'te', 'みて'],
  ['かく', 'v5k', 'masu', 'かきます'], ['かく', 'v5k', 'nai', 'かかない'], ['かく', 'v5k', 'ta', 'かいた'], ['かく', 'v5k', 'te', 'かいて'],
  ['かく', 'v5k', 'nakatta', 'かかなかった'],
  ['およぐ', 'v5g', 'te', 'およいで'], ['およぐ', 'v5g', 'ta', 'およいだ'], ['およぐ', 'v5g', 'nai', 'およがない'],
  ['はなす', 'v5s', 'te', 'はなして'], ['はなす', 'v5s', 'nai', 'はなさない'], ['はなす', 'v5s', 'masu', 'はなします'],
  ['まつ', 'v5t', 'te', 'まって'], ['まつ', 'v5t', 'nai', 'またない'], ['まつ', 'v5t', 'masu', 'まちます'],
  ['しぬ', 'v5n', 'te', 'しんで'], ['しぬ', 'v5n', 'nai', 'しなない'], ['しぬ', 'v5n', 'masu', 'しにます'],
  ['あそぶ', 'v5b', 'te', 'あそんで'], ['あそぶ', 'v5b', 'ta', 'あそんだ'], ['あそぶ', 'v5b', 'nai', 'あそばない'],
  ['よむ', 'v5m', 'te', 'よんで'], ['よむ', 'v5m', 'nai', 'よまない'], ['よむ', 'v5m', 'masu', 'よみます'],
  ['かえる', 'v5r', 'te', 'かえって'], ['かえる', 'v5r', 'nai', 'かえらない'], ['かえる', 'v5r', 'masu', 'かえります'],
  ['かう', 'v5u', 'te', 'かって'], ['かう', 'v5u', 'ta', 'かった'], ['かう', 'v5u', 'nai', 'かわない'], ['かう', 'v5u', 'masu', 'かいます'],
  ['いく', 'v5k-s', 'te', 'いって'], ['いく', 'v5k-s', 'ta', 'いった'], ['いく', 'v5k-s', 'nai', 'いかない'], ['いく', 'v5k-s', 'masu', 'いきます'],
  ['ある', 'v5r-i', 'nai', 'ない'], ['ある', 'v5r-i', 'nakatta', 'なかった'], ['ある', 'v5r-i', 'masu', 'あります'], ['ある', 'v5r-i', 'te', 'あって'],
  ['くる', 'vk', 'nai', 'こない'], ['くる', 'vk', 'masu', 'きます'], ['くる', 'vk', 'te', 'きて'], ['くる', 'vk', 'ta', 'きた'],
  ['くる', 'vk', 'nakatta', 'こなかった'], ['くる', 'vk', 'masendeshita', 'きませんでした'],
  ['する', 'vs-i', 'nai', 'しない'], ['する', 'vs-i', 'masu', 'します'], ['する', 'vs-i', 'te', 'して'], ['する', 'vs-i', 'ta', 'した'],
  ['あたいする', 'vs-i', 'nai', 'あたいしない'],
  ['いらっしゃる', 'v5aru', 'masu', 'いらっしゃいます'], ['いらっしゃる', 'v5aru', 'nai', 'いらっしゃらない'], ['いらっしゃる', 'v5aru', 'te', 'いらっしゃって'],
  ['とう', 'v5u-s', 'te', 'とうて'], ['とう', 'v5u-s', 'ta', 'とうた'], ['とう', 'v5u-s', 'nai', 'とわない'], ['とう', 'v5u-s', 'masu', 'といます'],
  ['たかい', 'adj-i', 'nai', 'たかくない'], ['たかい', 'adj-i', 'ta', 'たかかった'], ['たかい', 'adj-i', 'nakatta', 'たかくなかった'], ['たかい', 'adj-i', 'te', 'たかくて'],
  ['いい', 'adj-ix', 'nai', 'よくない'], ['いい', 'adj-ix', 'ta', 'よかった'], ['いい', 'adj-ix', 'nakatta', 'よくなかった'], ['いい', 'adj-ix', 'te', 'よくて'],
  ['かっこいい', 'adj-ix', 'ta', 'かっこよかった'],
  ['しずか', 'adj-na', 'nai', 'しずかじゃない'], ['しずか', 'adj-na', 'ta', 'しずかだった'], ['しずか', 'adj-na', 'nakatta', 'しずかじゃなかった'], ['しずか', 'adj-na', 'te', 'しずかで'],
  ['きれい', 'adj-na', 'nai', 'きれいじゃない'],
  // ている (て-Form + いる/います)
  ['たべる', 'v1', 'teiru', 'たべている'], ['かく', 'v5k', 'teiru', 'かいている'], ['よむ', 'v5m', 'teiru', 'よんでいる'],
  ['いく', 'v5k-s', 'teiru', 'いっている'], ['くる', 'vk', 'teiru', 'きている'], ['する', 'vs-i', 'teimasu', 'しています'],
  ['およぐ', 'v5g', 'teimasu', 'およいでいます'],
  // Potentialform
  ['たべる', 'v1', 'pot', 'たべられる'], ['みる', 'v1', 'pot', 'みられる'], ['かく', 'v5k', 'pot', 'かける'], ['はなす', 'v5s', 'pot', 'はなせる'],
  ['かう', 'v5u', 'pot', 'かえる'], ['まつ', 'v5t', 'pot', 'まてる'], ['よむ', 'v5m', 'pot', 'よめる'], ['あそぶ', 'v5b', 'pot', 'あそべる'],
  ['かえる', 'v5r', 'pot', 'かえれる'], ['およぐ', 'v5g', 'pot', 'およげる'], ['いく', 'v5k-s', 'pot', 'いける'],
  ['くる', 'vk', 'pot', 'こられる'], ['する', 'vs-i', 'pot', 'できる'],
  // Willensform
  ['たべる', 'v1', 'vol', 'たべよう'], ['かく', 'v5k', 'vol', 'かこう'], ['かう', 'v5u', 'vol', 'かおう'], ['まつ', 'v5t', 'vol', 'まとう'],
  ['のむ', 'v5m', 'vol', 'のもう'], ['いく', 'v5k-s', 'vol', 'いこう'], ['くる', 'vk', 'vol', 'こよう'], ['する', 'vs-i', 'vol', 'しよう'],
  ['たべる', 'v1', 'mashou', 'たべましょう'], ['かく', 'v5k', 'mashou', 'かきましょう'], ['くる', 'vk', 'mashou', 'きましょう'], ['する', 'vs-i', 'mashou', 'しましょう'],
];

describe('conjugateKana', () => {
  it.each(CASES)('%s (%s, %s) → %s', (kana, c, form, expected) => {
    expect(conjugateKana(kana, c, form)).toBe(expected);
  });
});

describe('conjugateWritten', () => {
  it('keeps the kanji and swaps the okurigana', () => {
    expect(conjugateWritten(w('書く', 'かく', ['v5k']), 'v5k', 'te')).toBe('書いて');
    expect(conjugateWritten(w('食べる', 'たべる', ['v1']), 'v1', 'masen')).toBe('食べません');
    expect(conjugateWritten(w('静か', 'しずか', ['adj-na']), 'adj-na', 'nai')).toBe('静かじゃない');
    expect(conjugateWritten(w('値する', 'あたいする', ['vs-i']), 'vs-i', 'ta')).toBe('値した');
    expect(conjugateWritten(w('行く', 'いく', ['v5k-s']), 'v5k-s', 'te')).toBe('行って');
  });
  it('来る and 良い change the reading of the kanji, not the spelling', () => {
    expect(conjugateWritten(w('来る', 'くる', ['vk']), 'vk', 'nai')).toBe('来ない');
    expect(conjugateWritten(w('来る', 'くる', ['vk']), 'vk', 'masu')).toBe('来ます');
    expect(conjugateWritten(w('格好いい', 'かっこいい', ['adj-ix']), 'adj-ix', 'nai')).toBe('格好よくない');
  });
  it('new forms keep the kanji too', () => {
    expect(conjugateWritten(w('来る', 'くる', ['vk']), 'vk', 'pot')).toBe('来られる');
    expect(conjugateWritten(w('来る', 'くる', ['vk']), 'vk', 'teiru')).toBe('来ている');
    expect(conjugateWritten(w('来る', 'くる', ['vk']), 'vk', 'vol')).toBe('来よう');
    expect(conjugateWritten(w('書く', 'かく', ['v5k']), 'v5k', 'pot')).toBe('書ける');
    expect(conjugateWritten(w('食べる', 'たべる', ['v1']), 'v1', 'mashou')).toBe('食べましょう');
    expect(conjugateWritten(w('為る', 'する', ['vs-i'], true), 'vs-i', 'pot')).toBe('できる');
  });
  it('kana for words usually written in kana, and ある → ない', () => {
    expect(conjugateWritten(w('為る', 'する', ['vs-i'], true), 'vs-i', 'te')).toBe('して');
    expect(conjugateWritten(w('在る', 'ある', ['v5r-i']), 'v5r-i', 'nai')).toBe('ない');
  });
});

describe('conjClass', () => {
  it('reads the JMdict tag and checks the ending', () => {
    expect(conjClass(w('帰る', 'かえる', ['v5r', 'vi']))).toBe('v5r');
    expect(conjClass(w('呉れる', 'くれる', ['v1-s', 'vt']))).toBe('v1');
    expect(conjClass(w('綺麗', 'きれい', ['adj-na', 'n']))).toBe('adj-na');
    expect(conjClass(w('勉強', 'べんきょう', ['n', 'vs']))).toBeNull();
    expect(conjClass(w(undefined, 'たべる', ['v5k']))).toBeNull(); // ending does not fit the tag
  });
});

describe('rules', () => {
  it('hints name the rule', () => {
    expect(ruleHint('v5k', 'te')).toBe('う-Verb auf く: く → いて');
    expect(ruleHint('v5u', 'nai')).toBe('う-Verb: う → わ (nicht あ), ＋ない');
    expect(ruleHint('v1', 'masu')).toBe('る-Verb: る weg, ＋ます');
    expect(ruleHint('v5k-s', 'te')).toBe('行く ist die Ausnahme: く → って (nicht いて)');
    expect(ruleHint('v5k', 'pot')).toBe('う-Verb: く → け (e-Laut), ＋る');
    expect(ruleHint('v5k-s', 'vol')).toBe('う-Verb: く → こ (o-Laut), ＋う');
    expect(ruleHint('v1', 'pot')).toBe('る-Verb: る weg, ＋られる (nicht nur れる)');
    expect(ruleHint('vs-i', 'pot')).toBe('する → できる (ein eigenes Verb)');
    expect(ruleHint('v5m', 'teiru')).toBe('て-Form ＋ いる · う-Verb auf む: む → んで');
    expect(formEnding('v5k', 'pot')).toBe('～える (e-Laut ＋ る)');
    expect(formEnding('v1', 'vol')).toBe('～よう');
  });
  it('old rule IDs stay the same (stored progress)', () => {
    expect(ruleId('v5u', 'nai')).toBe('conj:nai:v5u');
    expect(ruleId('v5k', 'nai')).toBe('conj:nai:v5');
    expect(ruleId('v5u-s', 'nai')).toBe('conj:nai:v5u');
    expect(ruleId('v5u-s', 'masu')).toBe('conj:masu:v5');
    expect(ruleId('v5k-s', 'masu')).toBe('conj:masu:v5');
    expect(ruleId('v5k-s', 'te')).toBe('conj:te:v5k-s');
    expect(ruleId('v5r-i', 'te')).toBe('conj:te:v5-tsu');
    expect(ruleId('v5r-i', 'nai')).toBe('conj:nai:v5r-i');
    expect(ruleId('v5aru', 'masu')).toBe('conj:masu:v5aru');
  });
  it('new forms: ている follows the て rules, Potential/Willensform one rule for all う-verbs', () => {
    expect(ruleId('v5m', 'teiru')).toBe('conj:teiru:v5-nu');
    expect(ruleId('v5k-s', 'teiru')).toBe('conj:teiru:v5k-s');
    expect(ruleId('v5u', 'pot')).toBe(ruleId('v5k', 'pot'));
    expect(ruleId('v5k-s', 'vol')).toBe('conj:vol:v5');
    expect(ruleId('v1', 'pot')).toBe('conj:pot:v1');
  });
  it('Potential-/Willensform only where they make sense', () => {
    const at = (word: Word, jlpt: 5 | 4 | 3) => ({ ...word, jlpt });
    expect(supports(w('書く', 'かく', ['v5k', 'vt']), 'v5k', 'pot')).toBe(true);
    expect(supports(w('行く', 'いく', ['v5k-s', 'vi']), 'v5k-s', 'vol')).toBe(true);
    expect(supports(w('咲く', 'さく', ['v5k', 'vi']), 'v5k', 'pot')).toBe(false);
    expect(supports(w('分かる', 'わかる', ['v5r', 'vi']), 'v5r', 'vol')).toBe(false);
    expect(supports(w('知る', 'しる', ['v5r', 'vt']), 'v5r', 'pot')).toBe(false);
    expect(supports(w('知る', 'しる', ['v5r', 'vt']), 'v5r', 'vol')).toBe(true);
    expect(supports(w(undefined, 'する', ['vs-i']), 'vs-i', 'pot')).toBe(true);
    expect(supports(at(w('含む', 'ふくむ', ['v5m', 'vt']), 3), 'v5m', 'pot')).toBe(false); // N3+: not checked by hand
    expect(supports(w('在る', 'ある', ['v5r-i', 'vi']), 'v5r-i', 'teiru')).toBe(false);
    expect(supports(w('居る', 'いる', ['v1', 'vi']), 'v1', 'teiru')).toBe(false);
    expect(supports(w('居る', 'いる', ['v1', 'vi']), 'v1', 'vol')).toBe(true);
    expect(supports(w('分かる', 'わかる', ['v5r', 'vi']), 'v5r', 'teiru')).toBe(true);
    expect(supports(w('高い', 'たかい', ['adj-i']), 'adj-i', 'teiru')).toBe(false);
  });
  it('groups words that follow the same rule', () => {
    expect(ruleId('v5u', 'te')).toBe(ruleId('v5r', 'te'));
    expect(ruleId('v5m', 'te')).toBe(ruleId('v5b', 'te'));
    expect(ruleId('v5k', 'te')).not.toBe(ruleId('v5g', 'te'));
    expect(ruleId('v5k', 'masu')).toBe(ruleId('v5r', 'masu'));
    expect(ruleId('v5u', 'nai')).not.toBe(ruleId('v5k', 'nai'));
    expect(ruleId('v5k-s', 'te')).not.toBe(ruleId('v5k', 'te'));
  });
});

describe('real data (N5–N1)', () => {
  const words: Word[] = [5, 4, 3, 2, 1].flatMap((l) => JSON.parse(readFileSync(`public/data/words-n${l}.json`, 'utf8')).words);
  const conj = words.map((x) => ({ x, c: conjClass(x) })).filter((y) => y.c) as { x: Word; c: ConjClass }[];
  it('finds verbs and adjectives', () => {
    expect(conj.length).toBeGreaterThan(2000);
  });
  it('the hand-checked verb lists name real N5/N4 verbs of the right kind', () => {
    const ref = (x: Word) => (x.kanji ? `${x.kanji}【${x.kana}】` : x.kana);
    const byRef = new Map(conj.filter(({ x }) => x.jlpt >= 4).map((y) => [ref(y.x), y.x]));
    for (const r of VOLITIONAL_VI) expect(byRef.get(r)?.pos, r).toContain('vi');
    for (const r of NOT_VOLITIONAL) expect(byRef.get(r)?.pos, r).toContain('vt');
  });
  it('N5/N4: Potential-/Willensform for most verbs, ている for almost all', () => {
    const verbs = conj.filter(({ x, c }) => x.jlpt >= 4 && formsFor(c).includes('pot'));
    const pot = verbs.filter(({ x, c }) => supports(x, c, 'pot')).length;
    const teiru = verbs.filter(({ x, c }) => supports(x, c, 'teiru')).length;
    expect(pot / verbs.length).toBeGreaterThan(0.6);
    expect(teiru / verbs.length).toBeGreaterThan(0.9);
  });
  it('every form is kana, and the written form keeps the kanji stem', () => {
    for (const { x, c } of conj) {
      for (const form of formsFor(c)) {
        const kana = conjugateKana(x.kana, c, form);
        expect(kana, `${x.kana} ${form}`).toMatch(/^[ぁ-ゖァ-ヺー]+$/);
        const written = conjugateWritten(x, c, form);
        if (x.kanji && !x.usuallyKana && written !== kana) expect(written[0], `${x.kanji} ${form}`).toBe(x.kanji[0]);
      }
    }
  });
});
