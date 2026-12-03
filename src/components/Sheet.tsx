import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { getJapaneseVoices } from '../lib/speech';
import { useAsync } from '../lib/useAsync';

/** Bottom sheet dialog: closes on backdrop tap and Escape, takes focus while open. */
export function Sheet(props: { label: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(props.onClose);
  closeRef.current = props.onClose;

  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  return (
    <div class="sheet-backdrop" onClick={props.onClose}>
      <div ref={ref} tabIndex={-1} class="sheet" role="dialog" aria-modal="true" aria-label={props.label} onClick={(e) => e.stopPropagation()}>
        <div class="sheet-handle" aria-hidden="true" />
        {props.children}
      </div>
    </div>
  );
}

export function SheetClose(props: { onClose: () => void }) {
  return (
    <button class="icon-btn" onClick={props.onClose} aria-label="Schließen">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
    </button>
  );
}

/** Audio buttons are only shown if a Japanese voice exists. */
export function useCanSpeak(): boolean {
  const voices = useAsync(() => getJapaneseVoices(), []);
  return voices.status === 'ok' && voices.value.length > 0;
}
