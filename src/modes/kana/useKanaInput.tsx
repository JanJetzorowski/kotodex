import { useEffect, useRef, useState } from 'preact/hooks';

/**
 * One hidden input that lives for the whole mode (setup → play → result).
 * Focusing it synchronously inside the "Start" tap is what makes iOS open the
 * keyboard; a focus after an async render would not.
 */
export function useKanaInput(opts: { active: boolean; onEscape?: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  /** Receives the raw value; returns true if the field should be cleared. */
  const handlerRef = useRef<((value: string) => boolean) | null>(null);
  /** Optional raw key handler (e.g. Backspace on an empty field, which fires no input event). */
  const keyRef = useRef<((e: KeyboardEvent) => void) | null>(null);
  const escapeRef = useRef(opts.onEscape);
  escapeRef.current = opts.onEscape;
  const [focused, setFocused] = useState(false);

  // Desktop: typing anywhere goes to the input; Escape leaves.
  useEffect(() => {
    if (!opts.active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { escapeRef.current?.(); return; }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && document.activeElement !== inputRef.current) {
        inputRef.current?.focus({ preventScroll: true });
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [opts.active]);

  const focus = () => {
    const el = inputRef.current;
    if (!el) return;
    el.value = '';
    el.focus({ preventScroll: true });
  };
  const blur = () => inputRef.current?.blur();

  const element = (
    <input
      ref={inputRef}
      class="ks-hidden-input"
      type="text"
      inputMode="text"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="none"
      spellcheck={false}
      enterKeyHint="next"
      aria-label="Antwort in Romaji"
      data-1p-ignore
      data-lpignore="true"
      onInput={(e) => {
        const el = e.currentTarget;
        if (handlerRef.current?.(el.value)) el.value = '';
      }}
      onKeyDown={(e) => keyRef.current?.(e)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    />
  );

  return { handlerRef, keyRef, focused, focus, blur, element };
}
