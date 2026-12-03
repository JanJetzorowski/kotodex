import Dexie, { type EntityTable } from 'dexie';
import type { Progress } from './types';

export interface Highscore {
  /** Mode + settings, e.g. "kana-speed:hira:dy:60". */
  key: string;
  mode: string;
  score: number;
  correct: number;
  wrong: number;
  accuracy: number;
  perMinute: number;
  bestCombo: number;
  date: number;
}

export interface SettingRow {
  key: string;
  value: unknown;
}

export const db = new Dexie('kotodex') as Dexie & {
  progress: EntityTable<Progress, 'itemId'>;
  highscores: EntityTable<Highscore, 'key'>;
  settings: EntityTable<SettingRow, 'key'>;
};

db.version(1).stores({
  progress: 'itemId, type',
  highscores: 'key, mode',
  settings: 'key',
});
