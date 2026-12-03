import { useEffect, useState } from 'preact/hooks';

// Hash routing: works on GitHub Pages (no server rewrites) and offline.
export const DEFAULT_ROUTE = '/kana';

function current(): string {
  const h = location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : DEFAULT_ROUTE;
}

export function useRoute(): string {
  const [route, setRoute] = useState(current);
  useEffect(() => {
    const on = () => setRoute(current());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function navigate(path: string): void {
  location.hash = path;
}
