import type { Kana } from '../../types';
import type { Mistake } from './trainer';

interface MistakeGroup { kana: Kana; count: number; typed: Map<string, number>; }

function groupMistakes(mistakes: Mistake[]): MistakeGroup[] {
  const groups = new Map<string, MistakeGroup>();
  for (const m of mistakes) {
    const g = groups.get(m.kana.id) ?? { kana: m.kana, count: 0, typed: new Map() };
    const label = m.given ? `${m.given.char} (${m.given.romaji[0]})` : m.typed || '–';
    g.count++;
    g.typed.set(label, (g.typed.get(label) ?? 0) + 1);
    groups.set(m.kana.id, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

/**
 * Mistakes of a session, grouped by kana, most frequent first.
 * typosExcluded: the mode did not report typos to the Dex (Kana-Speed) – explain that below the list.
 */
export function MistakeList({ mistakes, typosExcluded = false }: { mistakes: Mistake[]; typosExcluded?: boolean }) {
  const groups = groupMistakes(mistakes);
  const typos = typosExcluded ? mistakes.filter((m) => !m.given).length : 0;
  return (
    <>
      <h2 class="section-title">{groups.length ? `Fehler (${mistakes.length})` : 'Keine Fehler – stark!'}</h2>
      {groups.length > 0 && (
        <ul class="mistake-list card">
          {groups.map((m) => (
            <li key={m.kana.id}>
              <span class="mistake-char jp" lang="ja">{m.kana.char}</span>
              <span class="mistake-info">
                <strong>{m.kana.romaji[0]}</strong>
                <span class="muted small">
                  getippt: {[...m.typed.entries()].map(([t, n]) => (n > 1 ? `${t} ×${n}` : t)).join(', ')}
                </span>
              </span>
              {m.count > 1 && <span class="pill">{m.count}×</span>}
            </li>
          ))}
        </ul>
      )}
      {typos > 0 && (
        <p class="muted small" role="note">
          {typos} Vertipper (Eingabe ohne passendes Zeichen) {typos === 1 ? 'zählt' : 'zählen'} nur für diese Runde,
          nicht für den Dex. Verwechslungen mit einem anderen Zeichen zählen weiter.
        </p>
      )}
    </>
  );
}
