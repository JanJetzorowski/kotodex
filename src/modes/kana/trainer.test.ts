import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerEvent } from '../../services/progress';
import type { Kana } from '../../types';
import { buildPool } from './pool';
import { KanaTrainer, type Mistake } from './trainer';

const all: Kana[] = JSON.parse(readFileSync('public/data/kana.json', 'utf8')).kana;
const pool = buildPool(all, { script: 'hira', dakuten: false, yoon: false });

function setup(retype: boolean, extra: { recordTypos?: boolean } = {}) {
  const recorded: AnswerEvent[] = [];
  const log = { correct: 0, wrong: [] as Mistake[], retypeMiss: 0, retypeDone: 0, changes: 0 };
  const t = new KanaTrainer(
    { all, pool, progress: new Map(), retype, revealMs: 900, record: async (ev) => { recorded.push(ev); }, ...extra },
    {
      onChange: () => log.changes++,
      onCorrect: () => log.correct++,
      onWrong: (m) => log.wrong.push(m),
      onRetypeMiss: () => log.retypeMiss++,
      onRetypeDone: () => log.retypeDone++,
    },
  );
  const wrongFor = (k: Kana) => (k.romaji.includes('shi') ? 'ka' : 'shi');
  return { t, recorded, log, wrongFor };
}

describe('KanaTrainer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('keeps a preview of the next kana', () => {
    const { t } = setup(true);
    expect(t.preview).toHaveLength(2);
  });

  it('correct answer: records, advances, clears the field', () => {
    const { t, recorded, log } = setup(true);
    const first = t.current;
    const next = t.preview[0];
    expect(t.input(first.romaji[0])).toBe(true);
    expect(log.correct).toBe(1);
    expect(recorded).toEqual([{ itemId: first.id, type: 'kana', correct: true, given: undefined }]);
    expect(t.current).toBe(next);
  });

  it('partial input is kept (field not cleared)', () => {
    const { t } = setup(true);
    const k = pool.find((x) => x.romaji[0] === 'shi')!;
    t.queue[0] = k;
    expect(t.input('sh')).toBe(false);
    expect(t.buffer).toBe('sh');
  });

  it('retype: mistake keeps the kana until it is typed correctly, without extra errors', () => {
    const { t, recorded, log, wrongFor } = setup(true);
    const k = t.current;
    t.input(wrongFor(k));
    expect(t.phase).toBe('retype');
    expect(t.reveal?.kana).toBe(k);
    expect(log.wrong).toHaveLength(1);
    t.input('q'); // failed retype
    expect(log.retypeMiss).toBe(1);
    expect(t.shake).toBe(1);
    expect(t.current).toBe(k);
    t.input(k.romaji[0]);
    expect(log.retypeDone).toBe(1);
    expect(log.correct).toBe(0); // retype gives no credit
    expect(t.phase).toBe('active');
    expect(t.current).not.toBe(k);
    expect(recorded.filter((r) => !r.correct)).toHaveLength(1);
  });

  it('records the confused kana', () => {
    const { t, recorded } = setup(true);
    const tsu = pool.find((x) => x.romaji[0] === 'tsu')!;
    t.queue[0] = tsu;
    t.input('shi');
    expect(recorded[0]).toMatchObject({ itemId: tsu.id, correct: false, given: 'h-shi' });
  });

  it('typos are recorded by default', () => {
    const { t, recorded, log } = setup(true);
    const k = t.current;
    t.input('kq');
    expect(log.wrong).toHaveLength(1);
    expect(log.wrong[0].given).toBeNull();
    expect(recorded).toEqual([{ itemId: k.id, type: 'kana', correct: false, given: undefined }]);
  });

  it('recordTypos: false skips typos for the progress service but keeps them in the run', () => {
    const { t, recorded, log } = setup(true, { recordTypos: false });
    const tsu = pool.find((x) => x.romaji[0] === 'tsu')!;
    const ka = pool.find((x) => x.romaji[0] === 'ka')!;
    t.queue[0] = tsu;
    t.queue[1] = ka;
    t.input('kq'); // typo → mistake in the run, nothing recorded
    expect(log.wrong).toHaveLength(1);
    expect(t.phase).toBe('retype');
    expect(recorded).toHaveLength(0);
    t.input('tsu'); // retype → next kana
    t.input('shi'); // real confusion (ka → し) is still recorded
    expect(log.wrong).toHaveLength(2);
    expect(recorded).toEqual([{ itemId: ka.id, type: 'kana', correct: false, given: 'h-shi' }]);
  });

  it('no retype: shows the solution, ignores input, then moves on by itself', () => {
    const { t, wrongFor } = setup(false);
    const k = t.current;
    t.input(wrongFor(k));
    expect(t.phase).toBe('reveal');
    expect(t.input(k.romaji[0])).toBe(true); // ignored during the pause
    expect(t.current).toBe(k);
    vi.advanceTimersByTime(900);
    expect(t.phase).toBe('active');
    expect(t.reveal).toBeNull();
    expect(t.current).not.toBe(k);
  });

  it('exclude removes an item from the preview and from future picks', () => {
    const { t } = setup(true);
    const target = t.preview[0];
    t.exclude(target.id);
    expect(t.preview.some((k) => k.id === target.id)).toBe(false);
    for (let i = 0; i < 60; i++) { t.input(t.current.romaji[0]); expect(t.current.id === target.id && i > 0).toBe(false); }
  });

  it('"nn" for ん does not spill into the next kana', () => {
    const n = pool.find((x) => x.romaji[0] === 'n')!;
    const to = pool.find((x) => x.romaji[0] === 'to')!;
    const na = pool.find((x) => x.romaji[0] === 'na')!;
    // Simulates the input field: keystrokes are appended, the field is cleared when input() says so.
    for (const [next, keys] of [[to, 'nnto'], [to, 'nto'], [na, 'nnna'], [na, 'nna']] as const) {
      const { t, log } = setup(true);
      t.queue[0] = n;
      t.queue[1] = next;
      let field = '';
      for (const ch of keys) { field += ch; if (t.input(field)) field = ''; }
      expect(field).toBe('');
      expect(log.wrong).toHaveLength(0);
      expect(log.correct).toBe(2);
    }
  });

  it('locked trainer ignores input', () => {
    const { t, recorded } = setup(true);
    t.locked = true;
    const k = t.current;
    t.input(k.romaji[0]);
    expect(t.current).toBe(k);
    expect(recorded).toHaveLength(0);
  });
});
