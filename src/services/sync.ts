// Sync between devices (iPhone ↔ PC) through one secret GitHub gist: pull → merge (same rules as the backup
// import) → push. Each device stores its own token (classic token with only the "gist" scope) – the token and
// the gist id are local-only settings ("sync.*") and never end up in a backup or in the gist.
import { createBackup, mergeBackup, parseBackup, type BackupFile, type MergeSummary } from './backup';
import { getValue, setValue } from './settings';
import { db } from '../db';

const API = 'https://api.github.com';
export const SYNC_FILE = 'kotodex-sync.json';
export const SYNC_KEYS = { token: 'sync.token', gistId: 'sync.gistId', last: 'sync.last', auto: 'sync.auto' } as const;

export interface SyncResult { summary: MergeSummary | null; created: boolean; at: number; }
export interface SyncStatus { at: number; ok: boolean; message: string; }

export class SyncError extends Error {}

type Fetch = typeof fetch;

/** Storage used by the sync (replaceable in tests). */
export interface SyncDeps {
  get<T>(key: string, fallback: T): Promise<T>;
  set(key: string, value: unknown): Promise<void>;
  backup(): Promise<BackupFile>;
  merge(b: BackupFile): Promise<MergeSummary>;
}
const realDeps: SyncDeps = { get: getValue, set: setValue, backup: createBackup, merge: mergeBackup };

function errorText(status: number): string {
  if (status === 401) return 'GitHub lehnt den Token ab (abgelaufen oder falsch).';
  if (status === 403) return 'Der Token darf keine Gists bearbeiten (Recht „gist“ fehlt) oder GitHub bremst gerade.';
  if (status === 404) return 'Das Gist wurde nicht gefunden – wurde es gelöscht?';
  return `GitHub antwortet mit Fehler ${status}.`;
}

async function gh<T>(f: Fetch, token: string, path: string, init: RequestInit = {}): Promise<T> {
  let r: Response;
  try {
    r = await f(`${API}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  } catch {
    throw new SyncError('Keine Verbindung zu GitHub (offline?).');
  }
  if (!r.ok) throw new SyncError(errorText(r.status));
  return r.json() as Promise<T>;
}

interface GistFile { content?: string; truncated?: boolean; raw_url?: string }
interface Gist { id: string; files: Record<string, GistFile> }

/** The sync gist of this account (found by its file name), so the second device does not need the id. */
export async function findSyncGist(token: string, f: Fetch = fetch): Promise<string | null> {
  for (let page = 1; page <= 5; page++) {
    const list = await gh<Gist[]>(f, token, `/gists?per_page=100&page=${page}`);
    const hit = list.find((g) => g.files && SYNC_FILE in g.files);
    if (hit) return hit.id;
    if (list.length < 100) break;
  }
  return null;
}

/** Pull, merge, push. Creates the gist on the very first sync. */
export async function syncNow(f: Fetch = fetch, deps: SyncDeps = realDeps): Promise<SyncResult> {
  const token = (await deps.get<string>(SYNC_KEYS.token, '')).trim();
  if (!token) throw new SyncError('Noch kein Token eingetragen.');
  let gistId = await deps.get<string | null>(SYNC_KEYS.gistId, null);
  if (!gistId) gistId = await findSyncGist(token, f);

  let summary: MergeSummary | null = null;
  if (gistId) {
    const gist = await gh<Gist>(f, token, `/gists/${gistId}`);
    const file = gist.files[SYNC_FILE];
    if (file) {
      let text = file.content ?? '';
      if (file.truncated && file.raw_url) {
        const raw = await f(file.raw_url).catch(() => null);
        if (!raw?.ok) throw new SyncError('Die Daten im Gist konnten nicht geladen werden.');
        text = await raw.text();
      }
      if (text) summary = await deps.merge(parseBackup(text));
    }
  }

  const content = JSON.stringify(await deps.backup());
  const body = JSON.stringify({ files: { [SYNC_FILE]: { content } } });
  let created = false;
  if (gistId) {
    await gh<Gist>(f, token, `/gists/${gistId}`, { method: 'PATCH', body });
  } else {
    const g = await gh<Gist>(f, token, '/gists', {
      method: 'POST',
      body: JSON.stringify({ description: 'kotodex – Lernstand (Abgleich zwischen Geräten)', public: false, files: { [SYNC_FILE]: { content } } }),
    });
    gistId = g.id;
    created = true;
  }
  const at = Date.now();
  await deps.set(SYNC_KEYS.gistId, gistId);
  await deps.set(SYNC_KEYS.last, { at, ok: true, message: '' } satisfies SyncStatus);
  return { summary, created, at };
}

/** syncNow, but records failures for the settings page instead of throwing. */
export async function syncQuietly(f: Fetch = fetch): Promise<SyncResult | null> {
  try {
    return await syncNow(f);
  } catch (e) {
    await setValue(SYNC_KEYS.last, { at: Date.now(), ok: false, message: (e as Error).message } satisfies SyncStatus);
    return null;
  }
}

/** Forget the token and gist id on this device (the gist itself stays on GitHub). */
export async function disconnectSync(): Promise<void> {
  await db.settings.bulkDelete(Object.values(SYNC_KEYS));
}
