import { poolLabel, type KanaPoolConfig } from '../kana/pool';

export interface KanaEndlessConfig extends KanaPoolConfig {
  /** After a mistake the correct reading must be typed before moving on. */
  retype: boolean;
}

export const DEFAULT_CONFIG: KanaEndlessConfig = { script: 'hira', dakuten: false, yoon: false, retype: true };
export const CONFIG_STORAGE_KEY = 'kanaEndless.lastConfig';

export function configLabel(c: KanaEndlessConfig): string {
  return [poolLabel(c), c.retype && 'Nachtippen'].filter(Boolean).join(' · ');
}
