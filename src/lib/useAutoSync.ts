// Automatic sync (if switched on in the settings): when the app opens and when it comes back to the foreground,
// at most every 5 minutes. Failures are recorded for the settings page, never shown as a popup.
import { useEffect } from 'preact/hooks';
import { getValue } from '../services/settings';
import { SYNC_KEYS, syncQuietly, type SyncStatus } from '../services/sync';

const MIN_GAP_MS = 5 * 60 * 1000;
let running = false;

async function maybeSync() {
  if (running || !navigator.onLine) return;
  const [auto, token, last] = await Promise.all([
    getValue<boolean>(SYNC_KEYS.auto, false),
    getValue<string>(SYNC_KEYS.token, ''),
    getValue<SyncStatus | null>(SYNC_KEYS.last, null),
  ]);
  if (!auto || !token || (last && Date.now() - last.at < MIN_GAP_MS)) return;
  running = true;
  try { await syncQuietly(); } finally { running = false; }
}

export function useAutoSync(): void {
  useEffect(() => {
    void maybeSync();
    const onVisible = () => { if (document.visibilityState === 'visible') void maybeSync(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
}
