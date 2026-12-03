import { useEffect } from 'preact/hooks';
import { useRegisterSW } from 'virtual:pwa-register/preact';

/** Asks before activating a new version, so a running game is never interrupted by a reload. */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    if (!offlineReady) return;
    const t = setTimeout(() => setOfflineReady(false), 3500);
    return () => clearTimeout(t);
  }, [offlineReady]);

  if (needRefresh) {
    return (
      <div class="banner" role="status">
        <span>Neue Version verfügbar.</span>
        <button class="btn btn-small btn-primary" onClick={() => updateServiceWorker(true)}>Aktualisieren</button>
        <button class="btn btn-small" onClick={() => setNeedRefresh(false)}>Später</button>
      </div>
    );
  }
  if (offlineReady) {
    return <div class="banner" role="status"><span>✓ Offline bereit – kotodex funktioniert jetzt ohne Internet.</span></div>;
  }
  return null;
}
