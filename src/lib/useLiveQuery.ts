import { liveQuery } from 'dexie';
import { useEffect, useState } from 'preact/hooks';

/** Minimal Preact binding for Dexie's liveQuery: re-renders whenever the queried data changes. */
export function useLiveQuery<T>(query: () => Promise<T>, deps: unknown[], initial: T): T {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    const sub = liveQuery(query).subscribe({
      next: setValue,
      error: (e: unknown) => console.error('[liveQuery]', e),
    });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}
