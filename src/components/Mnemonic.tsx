// "Meine Eselsbrücke" – editor (Kanji detail) and read-only note (flashcards).
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Part } from '../data/parts';
import { saveMnemonic, useMnemonic } from '../services/mnemonics';
import type { Kanji } from '../types';

export function MnemonicEditor({ k, parts }: { k: Kanji; parts: Map<string, Part> }) {
  const saved = useMnemonic(k.char);
  const [text, setText] = useState<string | null>(null);
  const [status, setStatus] = useState<'' | 'saving' | 'saved'>('');
  const pending = useRef<{ char: string; text: string } | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const flush = () => {
    clearTimeout(timer.current);
    const p = pending.current;
    pending.current = null;
    if (p) void saveMnemonic(p.char, p.text).then(() => setStatus('saved'));
  };
  // Switching to another kanji (Vor/Zurück) or closing the sheet saves what was typed.
  useEffect(() => {
    setText(null);
    setStatus('');
    return flush;
  }, [k.char]);

  const onInput = (value: string) => {
    setText(value);
    setStatus('saving');
    pending.current = { char: k.char, text: value };
    clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 700);
  };

  const hint = k.parts?.map((g) => {
    const p = parts.get(g);
    const m = p?.de ?? p?.en ?? p?.note;
    return m ? `${g} ${m.split(/[,;/]/)[0].trim()}` : g;
  }).join(' · ');

  return (
    <div class="mnemonic">
      <textarea
        class="mnemonic-input"
        rows={3}
        placeholder="Deine eigene Geschichte zu diesem Kanji – z. B. aus seinen Bausteinen. Selbst ausgedacht merkt man sie sich am besten."
        value={text ?? saved?.text ?? ''}
        onInput={(e) => onInput(e.currentTarget.value)}
        onBlur={flush}
        aria-label={`Meine Eselsbrücke zu ${k.char}`}
      />
      <div class="mnemonic-foot small muted">
        <span>{hint ? <>Bausteine: <span class="jp" lang="ja">{hint}</span></> : ''}</span>
        <span class="mnemonic-status" aria-live="polite">{status === 'saving' ? '…' : status === 'saved' ? 'Gespeichert' : ''}</span>
      </div>
    </div>
  );
}

/** Shows the mnemonic if there is one (flashcards). */
export function MnemonicNote({ char }: { char: string }) {
  const m = useMnemonic(char);
  if (!m) return null;
  return <p class="mnemonic-note"><span class="pill">Deine Eselsbrücke</span> {m.text}</p>;
}
