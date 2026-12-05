import { db, type Highscore, type SettingRow } from '../db';
import type { Progress } from '../types';
import { MNEMONIC_PREFIX } from './mnemonics';
import { REPORTS_KEY } from '../modes/particles/config';

export interface BackupFile {
  app: 'kotodex';
  version: 1;
  exportedAt: string;
  progress: Progress[];
  highscores: Highscore[];
  settings: SettingRow[];
}

/** Settings that belong to this device only and never leave it (sync token, gist id …). */
export const LOCAL_ONLY_PREFIX = 'sync.';
const shared = (s: SettingRow) => !s.key.startsWith(LOCAL_ONLY_PREFIX);

export async function createBackup(): Promise<BackupFile> {
  const [progress, highscores, settings] = await Promise.all([
    db.progress.toArray(), db.highscores.toArray(), db.settings.toArray(),
  ]);
  return { app: 'kotodex', version: 1, exportedAt: new Date().toISOString(), progress, highscores, settings: settings.filter(shared) };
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
  if (!b.highscores.every((h) => h && typeof h.key === 'string') || !b.settings.every((s) => s && typeof s.key === 'string')) {
    throw new Error('Die Sicherung enthält ungültige Rekorde oder Einstellungen.');
  }
  return b as BackupFile;
}

export interface LocalData { progress: Progress[]; highscores: Highscore[]; settings: SettingRow[]; }

export interface MergeSummary {
  /** Items only in the backup / newer in the backup / already up to date here (same or newer). */
  progress: { added: number; updated: number; unchanged: number };
  /** Records only in the backup / higher in the backup. */
  highscores: { added: number; improved: number };
  /** Settings this device did not have yet; mnemonics replaced by a newer version; merged report lists. */
  settings: { added: number; updated?: number };
}

export interface MergePlan { progress: Progress[]; highscores: Highscore[]; settings: SettingRow[]; summary: MergeSummary; }

/**
 * Combines local data with a backup (e.g. iPhone + PC). Pure – returns the rows to write.
 * - Progress: per item the later `lastSeen` wins as a whole (counters, stage, confusions stay consistent);
 *   `bestStreak` is the maximum of both. Summing counters would double-count shared history.
 * - Highscores: per key the higher score wins.
 * - Settings: this device keeps its own; keys it does not have yet are taken from the backup. Exceptions: own content
 *   – kanji mnemonics ("mnemonic:…", the newer text wins) and the particle reports (both lists are combined).
 */
export function planMerge(local: LocalData, incoming: BackupFile): MergePlan {
  const summary: MergeSummary = {
    progress: { added: 0, updated: 0, unchanged: 0 },
    highscores: { added: 0, improved: 0 },
    settings: { added: 0 },
  };
  const localProgress = new Map(local.progress.map((p) => [p.itemId, p]));
  const progress: Progress[] = [];
  for (const theirs of incoming.progress) {
    const mine = localProgress.get(theirs.itemId);
    if (!mine) {
      progress.push(theirs);
      summary.progress.added++;
      continue;
    }
    const bestStreak = Math.max(mine.bestStreak ?? 0, theirs.bestStreak ?? 0);
    if ((theirs.lastSeen ?? 0) > (mine.lastSeen ?? 0)) {
      progress.push({ ...theirs, bestStreak });
      summary.progress.updated++;
    } else {
      if (bestStreak > (mine.bestStreak ?? 0)) progress.push({ ...mine, bestStreak });
      summary.progress.unchanged++;
    }
  }

  const localScores = new Map(local.highscores.map((h) => [h.key, h]));
  const highscores: Highscore[] = [];
  for (const theirs of incoming.highscores) {
    const mine = localScores.get(theirs.key);
    if (!mine) {
      highscores.push(theirs);
      summary.highscores.added++;
    } else if ((theirs.score ?? 0) > (mine.score ?? 0)) {
      highscores.push(theirs);
      summary.highscores.improved++;
    }
  }

  const localSettings = new Map(local.settings.map((s) => [s.key, s]));
  const settings: SettingRow[] = [];
  let settingsUpdated = 0;
  for (const theirs of incoming.settings.filter(shared)) {
    const mine = localSettings.get(theirs.key);
    if (!mine) { settings.push(theirs); summary.settings.added++; continue; }
    if (theirs.key.startsWith(MNEMONIC_PREFIX)) {
      const at = (r: SettingRow) => (r.value as { at?: number } | null)?.at ?? 0;
      if (at(theirs) > at(mine)) { settings.push(theirs); settingsUpdated++; }
    } else if (theirs.key === REPORTS_KEY && Array.isArray(theirs.value) && Array.isArray(mine.value)) {
      const id = (r: { id: number; offset: number; given: string }) => `${r.id}:${r.offset}:${r.given}`;
      const known = new Set((mine.value as { id: number; offset: number; given: string }[]).map(id));
      const extra = (theirs.value as { id: number; offset: number; given: string }[]).filter((r) => !known.has(id(r)));
      if (extra.length) { settings.push({ key: REPORTS_KEY, value: [...mine.value, ...extra] }); settingsUpdated++; }
    }
  }
  if (settingsUpdated) summary.settings.updated = settingsUpdated;

  return { progress, highscores, settings, summary };
}

/** Merges the backup into the local data (one transaction – all or nothing). */
export async function mergeBackup(b: BackupFile): Promise<MergeSummary> {
  return db.transaction('rw', db.progress, db.highscores, db.settings, async () => {
    const [progress, highscores, settings] = await Promise.all([
      db.progress.toArray(), db.highscores.toArray(), db.settings.toArray(),
    ]);
    const plan = planMerge({ progress, highscores, settings }, b);
    await db.progress.bulkPut(plan.progress);
    await db.highscores.bulkPut(plan.highscores);
    await db.settings.bulkPut(plan.settings);
    return plan.summary;
  });
}

/** Replaces all local data with the backup (one transaction – all or nothing). */
export async function restoreBackup(b: BackupFile): Promise<void> {
  await db.transaction('rw', db.progress, db.highscores, db.settings, async () => {
    const keep = (await db.settings.toArray()).filter((s) => !shared(s)); // this device's sync settings stay
    await Promise.all([db.progress.clear(), db.highscores.clear(), db.settings.clear()]);
    await db.progress.bulkPut(b.progress);
    await db.highscores.bulkPut(b.highscores);
    await db.settings.bulkPut([...b.settings.filter(shared), ...keep]);
  });
}
