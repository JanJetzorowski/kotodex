import { poolLabel, type KanaPoolConfig } from '../kana/pool';

export type Duration = 15 | 30 | 60 | 120;

export interface KanaSpeedConfig extends KanaPoolConfig {
  duration: Duration;
  /** After a mistake the correct reading must be typed before moving on. */
  retype: boolean;
}

export const DURATIONS: Duration[] = [15, 30, 60, 120];
export const DEFAULT_CONFIG: KanaSpeedConfig = { script: 'hira', dakuten: false, yoon: false, duration: 60, retype: true };
export const CONFIG_STORAGE_KEY = 'kanaSpeed.lastConfig';
export const MODE_ID = 'kana-speed';

/** Highscores are kept per setting (retype runs are slower, so they get their own records). */
export function configKey(c: KanaSpeedConfig): string {
  const base = `${MODE_ID}:${c.script}:${c.dakuten ? 'd' : '-'}${c.yoon ? 'y' : '-'}:${c.duration}`;
  return c.retype ? `${base}:retype` : base;
}

export function configLabel(c: KanaSpeedConfig): string {
  return [poolLabel(c), `${c.duration} s`, c.retype && 'Nachtippen'].filter(Boolean).join(' · ');
}

export const POINTS_PER_HIT = 10;

/** ×1 … ×5, one step per 10 hits in a row. */
export function multiplier(combo: number): number {
  return Math.min(5, 1 + Math.floor(combo / 10));
}
