import { db } from '../db';
import { useLiveQuery } from '../lib/useLiveQuery';

export type Theme = 'system' | 'dark' | 'light';

export interface Settings {
  sound: boolean;
  theme: Theme;
  /** Small English line under German meanings in quizzes (to compare with translations). */
  showEnglish: boolean;
}

export const DEFAULT_SETTINGS: Settings = { sound: true, theme: 'system', showEnglish: true };

const THEME_LS_KEY = 'kotodex.theme';

export async function getSetting<K extends keyof Settings>(key: K): Promise<Settings[K]> {
  const row = await db.settings.get(key);
  return (row?.value as Settings[K] | undefined) ?? DEFAULT_SETTINGS[key];
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await db.settings.put({ key, value });
  if (key === 'theme') applyTheme(value as Theme);
}

export function useSettings(): Settings {
  return useLiveQuery(
    async () => {
      const rows = await db.settings.bulkGet(Object.keys(DEFAULT_SETTINGS));
      const s = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
      rows.forEach((r) => r && (s[r.key] = r.value));
      return s as unknown as Settings;
    },
    [],
    DEFAULT_SETTINGS,
  );
}

/** Generic JSON-ish values for modes (e.g. last chosen setup). */
export async function getValue<T>(key: string, fallback: T): Promise<T> {
  return ((await db.settings.get(key))?.value as T | undefined) ?? fallback;
}
export async function setValue(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}

/** Theme is mirrored to localStorage so index.html can apply it before first paint. */
export function applyTheme(theme: Theme): void {
  try { localStorage.setItem(THEME_LS_KEY, theme); } catch { /* private mode */ }
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  const dark = theme === 'dark' || (theme === 'system' && !matchMedia('(prefers-color-scheme: light)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#121218' : '#f6f6f8');
}
