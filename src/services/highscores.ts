import { db, type Highscore } from '../db';
import { useLiveQuery } from '../lib/useLiveQuery';

export type HighscoreInput = Omit<Highscore, 'key' | 'mode' | 'date'>;

/** Saves the run if it beats the stored record. Returns the previous record. */
export async function submitHighscore(
  key: string, mode: string, run: HighscoreInput,
): Promise<{ isRecord: boolean; previous?: Highscore }> {
  return db.transaction('rw', db.highscores, async () => {
    const previous = await db.highscores.get(key);
    const isRecord = run.correct > 0 && (!previous || run.score > previous.score);
    if (isRecord) await db.highscores.put({ ...run, key, mode, date: Date.now() });
    return { isRecord, previous };
  });
}

export function useHighscore(key: string): Highscore | undefined {
  return useLiveQuery(() => db.highscores.get(key), [key], undefined);
}
