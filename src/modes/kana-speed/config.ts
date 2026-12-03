import type { Kana } from '../../types';

export type ScriptChoice = 'hira' | 'kata' | 'mixed';
export type Duration = 15 | 30 | 60 | 120;

export interface KanaSpeedConfig {
  script: ScriptChoice;
  dakuten: boolean; // includes handakuten (ぱ)
  yoon: boolean;
  duration: Duration;
  /** After a mistake the correct reading must be typed before moving on. */
  retype: boolean;
}

export const DURATIONS: Duration[] = [15, 30, 60, 120];
export const DEFAULT_CONFIG: KanaSpeedConfig = { script: 'hira', dakuten: false, yoon: false, duration: 60, retype: true };
export const CONFIG_STORAGE_KEY = 'kanaSpeed.lastConfig';
export const MODE_ID = 'kana-speed';

/** After NFD, voiced kana carry a combining (han)dakuten mark: が → か + ゙ */
export function hasVoicedMark(char: string): boolean {
  return /[゙゚]/.test(char.normalize('NFD'));
}

export function buildPool(all: Kana[], c: KanaSpeedConfig): Kana[] {
  return all.filter((k) => {
    if (c.script !== 'mixed' && k.script !== c.script) return false;
    switch (k.group) {
      case 'basic': return true;
      case 'dakuten':
      case 'handakuten': return c.dakuten;
      // ぎゃ/じゃ/びゃ/ぴゃ need both options
      case 'yoon': return c.yoon && (c.dakuten || !hasVoicedMark(k.char));
      default: return false;
    }
  });
}

/** Highscores are kept per setting (retype runs are slower, so they get their own records). */
export function configKey(c: KanaSpeedConfig): string {
  const base = `${MODE_ID}:${c.script}:${c.dakuten ? 'd' : '-'}${c.yoon ? 'y' : '-'}:${c.duration}`;
  return c.retype ? `${base}:retype` : base;
}

export const POINTS_PER_HIT = 10;

/** ×1 … ×5, one step per 10 hits in a row. */
export function multiplier(combo: number): number {
  return Math.min(5, 1 + Math.floor(combo / 10));
}
