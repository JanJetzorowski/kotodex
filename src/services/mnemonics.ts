// "Meine Eselsbrücke": Jan's own story per kanji. Stored in the settings table (key "mnemonic:<kanji>"),
// so it is part of every backup; when merging two devices the newer text wins (see backup.ts).
import { db } from '../db';
import { useLiveQuery } from '../lib/useLiveQuery';

export const MNEMONIC_PREFIX = 'mnemonic:';
export interface Mnemonic { text: string; /** last change (ms) – the newer one wins when merging backups */ at: number; }

export const mnemonicKey = (char: string) => `${MNEMONIC_PREFIX}${char}`;

export function useMnemonic(char: string): Mnemonic | null {
  return useLiveQuery(async () => ((await db.settings.get(mnemonicKey(char)))?.value as Mnemonic | undefined) ?? null, [char], null);
}

/** Saves (or, if empty, deletes) the mnemonic of a kanji. */
export async function saveMnemonic(char: string, text: string): Promise<void> {
  const clean = text.trim();
  if (!clean) await db.settings.delete(mnemonicKey(char));
  else await db.settings.put({ key: mnemonicKey(char), value: { text: clean, at: Date.now() } satisfies Mnemonic });
}
