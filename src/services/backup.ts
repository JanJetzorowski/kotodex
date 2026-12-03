import { db, type Highscore, type SettingRow } from '../db';
import type { Progress } from '../types';

export interface BackupFile {
  app: 'kotodex';
  version: 1;
  exportedAt: string;
  progress: Progress[];
  highscores: Highscore[];
  settings: SettingRow[];
}

export async function createBackup(): Promise<BackupFile> {
  const [progress, highscores, settings] = await Promise.all([
    db.progress.toArray(), db.highscores.toArray(), db.settings.toArray(),
  ]);
  return { app: 'kotodex', version: 1, exportedAt: new Date().toISOString(), progress, highscores, settings };
}

export function backupFileName(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `kotodex-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

/** Saves the backup: share sheet on touch devices (→ "In Dateien sichern"), download elsewhere. */
export async function exportBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const data = await createBackup();
  const name = backupFileName();
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled';
      // fall through to download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

export interface BackupSummary { progress: number; highscores: number; exportedAt: string; }

export function parseBackup(text: string): BackupFile {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error('Die Datei ist kein gültiges JSON.'); }
  const b = data as Partial<BackupFile>;
  if (!b || b.app !== 'kotodex') throw new Error('Das ist keine kotodex-Sicherung.');
  if (b.version !== 1) throw new Error(`Unbekannte Backup-Version: ${String(b.version)}`);
  if (!Array.isArray(b.progress) || !Array.isArray(b.highscores) || !Array.isArray(b.settings)) {
    throw new Error('Die Sicherung ist unvollständig.');
  }
  if (!b.progress.every((p) => p && typeof p.itemId === 'string' && typeof p.type === 'string')) {
    throw new Error('Die Sicherung enthält ungültige Fortschrittsdaten.');
  }
  return b as BackupFile;
}

/** Replaces all local data with the backup (one transaction – all or nothing). */
export async function restoreBackup(b: BackupFile): Promise<void> {
  await db.transaction('rw', db.progress, db.highscores, db.settings, async () => {
    await Promise.all([db.progress.clear(), db.highscores.clear(), db.settings.clear()]);
    await db.progress.bulkPut(b.progress);
    await db.highscores.bulkPut(b.highscores);
    await db.settings.bulkPut(b.settings);
  });
}
