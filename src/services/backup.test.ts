import { describe, expect, it } from 'vitest';
import type { Highscore, SettingRow } from '../db';
import type { Progress } from '../types';
import { parseBackup, planMerge, type BackupFile, type LocalData } from './backup';
import { emptyProgress } from './progress';

const prog = (itemId: string, patch: Partial<Progress>): Progress => ({ ...emptyProgress(itemId, 'kana'), ...patch });
const score = (key: string, s: number): Highscore => ({
  key, mode: 'kana-speed', score: s, correct: s / 10, wrong: 0, accuracy: 1, perMinute: 10, bestCombo: 5, date: 1,
});
const backup = (data: Partial<LocalData>): BackupFile => ({
  app: 'kotodex', version: 1, exportedAt: '2026-12-04T10:00:00.000Z',
  progress: data.progress ?? [], highscores: data.highscores ?? [], settings: data.settings ?? [],
});
const local = (data: Partial<LocalData>): LocalData => ({
  progress: data.progress ?? [], highscores: data.highscores ?? [], settings: data.settings ?? [],
});

describe('planMerge – progress', () => {
  it('takes items that only exist in the backup', () => {
    const a = prog('h-a', { seen: 3, lastSeen: 100 });
    const plan = planMerge(local({}), backup({ progress: [a] }));
    expect(plan.progress).toEqual([a]);
    expect(plan.summary.progress).toEqual({ added: 1, updated: 0, unchanged: 0 });
  });

  it('later lastSeen wins as a whole record', () => {
    const mine = prog('h-a', { seen: 5, correct: 5, stage: 2, lastSeen: 100, confusions: { 'h-o': 1 } });
    const theirs = prog('h-a', { seen: 9, correct: 7, wrong: 2, stage: 1, lastSeen: 200, confusions: { 'h-i': 2 } });
    const plan = planMerge(local({ progress: [mine] }), backup({ progress: [theirs] }));
    expect(plan.progress).toEqual([theirs]);
    expect(plan.summary.progress).toEqual({ added: 0, updated: 1, unchanged: 0 });
  });

  it('keeps the local record when it is newer or the same', () => {
    const mine = prog('h-a', { seen: 9, lastSeen: 300 });
    const same = prog('h-i', { seen: 2, lastSeen: 50 });
    const plan = planMerge(
      local({ progress: [mine, same] }),
      backup({ progress: [prog('h-a', { seen: 4, lastSeen: 200 }), prog('h-i', { seen: 2, lastSeen: 50 })] }),
    );
    expect(plan.progress).toEqual([]); // nothing to write
    expect(plan.summary.progress).toEqual({ added: 0, updated: 0, unchanged: 2 });
  });

  it('bestStreak is the maximum of both sides', () => {
    // backup newer, but the local device had the longer streak once
    const p1 = planMerge(
      local({ progress: [prog('h-a', { bestStreak: 12, lastSeen: 100 })] }),
      backup({ progress: [prog('h-a', { bestStreak: 4, streak: 4, lastSeen: 200 })] }),
    );
    expect(p1.progress[0]).toMatchObject({ bestStreak: 12, streak: 4, lastSeen: 200 });
    // local newer, backup had the longer streak → local record is rewritten with the higher bestStreak
    const p2 = planMerge(
      local({ progress: [prog('h-a', { bestStreak: 3, streak: 3, lastSeen: 300 })] }),
      backup({ progress: [prog('h-a', { bestStreak: 15, lastSeen: 200 })] }),
    );
    expect(p2.progress).toEqual([prog('h-a', { bestStreak: 15, streak: 3, lastSeen: 300 })]);
    expect(p2.summary.progress.unchanged).toBe(1);
  });

  it('local-only items are left alone', () => {
    const plan = planMerge(local({ progress: [prog('h-a', { lastSeen: 5 })] }), backup({}));
    expect(plan.progress).toEqual([]);
  });
});

describe('planMerge – highscores and settings', () => {
  it('higher score wins, new keys are added', () => {
    const plan = planMerge(
      local({ highscores: [score('a', 100), score('b', 300)] }),
      backup({ highscores: [score('a', 250), score('b', 200), score('c', 50)] }),
    );
    expect(plan.highscores.map((h) => `${h.key}=${h.score}`)).toEqual(['a=250', 'c=50']);
    expect(plan.summary.highscores).toEqual({ added: 1, improved: 1 });
  });

  it('keeps local settings, adds missing ones', () => {
    const mine: SettingRow[] = [{ key: 'sound', value: false }];
    const plan = planMerge(
      local({ settings: mine }),
      backup({ settings: [{ key: 'sound', value: true }, { key: 'theme', value: 'dark' }] }),
    );
    expect(plan.settings).toEqual([{ key: 'theme', value: 'dark' }]);
    expect(plan.summary.settings.added).toBe(1);
  });
});

describe('parseBackup', () => {
  it('accepts a valid file', () => {
    const b = backup({ progress: [prog('h-a', {})], highscores: [score('a', 10)], settings: [{ key: 'sound', value: true }] });
    expect(parseBackup(JSON.stringify(b))).toEqual(b);
  });

  it('rejects broken files', () => {
    expect(() => parseBackup('nope')).toThrow(/kein gültiges JSON/);
    expect(() => parseBackup('{"hello":1}')).toThrow(/keine kotodex-Sicherung/);
    expect(() => parseBackup(JSON.stringify({ ...backup({}), version: 2 }))).toThrow(/Backup-Version/);
    expect(() => parseBackup(JSON.stringify({ ...backup({}), highscores: [{ score: 1 }] }))).toThrow(/Rekorde/);
  });
});

describe('planMerge – own content in settings', () => {
  const base = (settings: { key: string; value: unknown }[]): LocalData => ({ progress: [], highscores: [], settings });
  const file = (settings: { key: string; value: unknown }[]): BackupFile => ({ app: 'kotodex', version: 1, exportedAt: '', progress: [], highscores: [], settings });
  it('the newer mnemonic wins, other settings stay local', () => {
    const plan = planMerge(
      base([{ key: 'mnemonic:日', value: { text: 'alt', at: 1 } }, { key: 'sound', value: true }, { key: 'mnemonic:月', value: { text: 'neu hier', at: 9 } }]),
      file([{ key: 'mnemonic:日', value: { text: 'neu', at: 5 } }, { key: 'sound', value: false }, { key: 'mnemonic:月', value: { text: 'alt dort', at: 2 } }, { key: 'mnemonic:木', value: { text: 'nur dort', at: 3 } }]),
    );
    expect(plan.settings.map((s) => s.key).sort()).toEqual(['mnemonic:日', 'mnemonic:木']);
    expect((plan.settings.find((s) => s.key === 'mnemonic:日')!.value as { text: string }).text).toBe('neu');
    expect(plan.summary.settings).toEqual({ added: 1, updated: 1 });
  });
  it('particle reports of both devices are combined', () => {
    const r = (id: number, given: string) => ({ id, offset: 2, expected: 'に', given, at: 1 });
    const plan = planMerge(base([{ key: 'particles.reports', value: [r(1, 'で')] }]), file([{ key: 'particles.reports', value: [r(1, 'で'), r(2, 'を')] }]));
    expect((plan.settings[0].value as unknown[]).length).toBe(2);
  });
});
