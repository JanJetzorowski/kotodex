import { describe, expect, it } from 'vitest';
import { classifyReading, decodeReading, kunStem, readingInWord, soundVariants, toHiragana } from './kanjiReadings';

// Readings as in KANJIDIC2
const DAI = { on: ['ダイ', 'タイ'], kun: ['おお-', 'おお.きい', '-おお.いに'] };
const GAKU = { on: ['ガク'], kun: ['まな.ぶ'] };
const HON = { on: ['ホン'], kun: ['もと'] };
const ICHI = { on: ['イチ', 'イツ'], kun: ['ひと-', 'ひと.つ'] };

describe('readings in words', () => {
  it('helpers', () => {
    expect(toHiragana('ダイガク')).toBe('だいがく');
    expect(kunStem('おお.きい')).toBe('おお');
    expect(kunStem('-び')).toBe('び');
    expect(soundVariants('がく')).toEqual(expect.arrayContaining(['がく', 'がっ']));
    expect(soundVariants('ほん')).toEqual(expect.arrayContaining(['ぼん', 'ぽん']));
    expect(soundVariants('ち')).not.toContain('っ'); // one mora: no gemination (only rendaku ぢ/じ)
  });

  it('on / kun / sound changes', () => {
    expect(classifyReading('だい', DAI.on, DAI.kun)).toBe('o0'); // 大学
    expect(classifyReading('たい', DAI.on, DAI.kun)).toBe('o1'); // 大切
    expect(classifyReading('おお', DAI.on, DAI.kun, 'きい')).toBe('k1'); // 大きい: okurigana decides
    expect(classifyReading('おお', DAI.on, DAI.kun)).toBe('k0'); // 大勢 (おおぜい): no okurigana → plain/prefix form
    expect(classifyReading('がっ', GAKU.on, GAKU.kun)).toBe('o0'); // 学校
    expect(classifyReading('ぽん', HON.on, HON.kun)).toBe('o0'); // 一本
    expect(classifyReading('いっ', ICHI.on, ICHI.kun)).toBe('o0'); // 一緒
    expect(classifyReading('ひと', ICHI.on, ICHI.kun)).toBe('k0'); // 一つ
    expect(classifyReading('ついたち', ICHI.on, ICHI.kun)).toBe('x|ついたち');
  });

  it('special readings of kanji groups', () => {
    expect(readingInWord('大', [{ ruby: '大人', rt: 'おとな' }], DAI.on, DAI.kun)).toBe('s|大人|おとな');
    expect(readingInWord('大', [{ ruby: '大', rt: 'おお' }, { ruby: 'きい' }], DAI.on, DAI.kun)).toBe('k1');
    expect(readingInWord('大', [{ ruby: 'だいがく' }], DAI.on, DAI.kun)).toBe('');
  });

  it('decoding for display', () => {
    expect(decodeReading('o1', DAI.on, DAI.kun)).toEqual({ kind: 'on', label: 'タイ' });
    expect(decodeReading('k1', DAI.on, DAI.kun)).toEqual({ kind: 'kun', label: 'おお(きい)' });
    expect(decodeReading('s|大人|おとな', DAI.on, DAI.kun)).toEqual({ kind: 'special', label: 'おとな', group: '大人' });
    expect(decodeReading('x|ついたち', ICHI.on, ICHI.kun)).toEqual({ kind: 'other', label: 'ついたち' });
    expect(decodeReading('', DAI.on, DAI.kun)).toBeNull();
    expect(decodeReading('o9', DAI.on, DAI.kun)).toBeNull();
  });
});

describe('okurigana that is not written', () => {
  it('kun reading with okurigana inside the furigana', () => {
    const UKE = { on: ['ジュ'], kun: ['う.ける', '-う.け', 'う.かる'] };
    const NORU = { on: ['ジョウ', 'ショウ'], kun: ['の.る', '-の.り', 'の.せる'] };
    const HIKU = { on: ['イン'], kun: ['ひ.く', 'ひ.ける'] };
    expect(classifyReading('うけ', UKE.on, UKE.kun)).toBe('k0'); // 受付 うけつけ
    expect(classifyReading('のり', NORU.on, NORU.kun)).toBe('k0'); // 乗換 のりかえ
    expect(classifyReading('びき', HIKU.on, HIKU.kun)).toBe('k0'); // 字引 じびき (rendaku + masu stem)
  });
});
