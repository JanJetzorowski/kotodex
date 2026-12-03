// Decides – while the user is still typing – whether romaji input is
// correct, still on its way, or wrong (and if so, which kana was typed instead).
import type { Kana, KanaScript } from '../../types';

export type MatchResult =
  | { status: 'correct' }
  | { status: 'pending' }
  | { status: 'wrong'; given: Kana | null };

export function normalizeInput(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z぀-ヿ]/g, '');
}

const isKanaText = (s: string) => /[぀-ヿ]/.test(s);

export function createMatcher(allKana: Kana[]) {
  // romaji → kana per script. Canonical spellings win over variants
  // ("o" → お, not を; "ji" → じ, not ぢ), and regular kana win over extended
  // katakana ("ti" → チ, not ティ; "wo" → ヲ, not ウォ).
  const bySpelling: Record<KanaScript, Map<string, Kana>> = { hira: new Map(), kata: new Map() };
  const core = allKana.filter((k) => k.group !== 'extended');
  const extended = allKana.filter((k) => k.group === 'extended');
  const passes = [[core, 'canonical'], [core, 'variants'], [extended, 'canonical'], [extended, 'variants']] as const;
  for (const [list, pass] of passes) {
    for (const k of list) {
      const spellings = pass === 'canonical' ? k.romaji.slice(0, 1) : k.romaji.slice(1);
      for (const r of spellings) {
        if (!bySpelling[k.script].has(r)) bySpelling[k.script].set(r, k);
      }
    }
  }
  const byChar = new Map(allKana.map((k) => [k.char, k]));
  const prefixes = new Set<string>();
  for (const k of allKana) {
    for (const r of k.romaji) for (let i = 1; i < r.length; i++) prefixes.add(r.slice(0, i));
  }

  function evaluate(target: Kana, raw: string): MatchResult {
    const input = normalizeInput(raw);
    if (!input) return { status: 'pending' };

    // Direct kana input (Japanese keyboard)
    if (isKanaText(input)) {
      if (input === target.char) return { status: 'correct' };
      if (target.char.startsWith(input)) return { status: 'pending' };
      return { status: 'wrong', given: byChar.get(input) ?? null };
    }

    // ん special case is covered by its data: romaji ["n", "nn"] → "n" matches at once.
    if (target.romaji.includes(input)) return { status: 'correct' };
    if (target.romaji.some((r) => r.startsWith(input))) return { status: 'pending' };
    // Could still become another kana → wait, so we can record the confusion.
    if (prefixes.has(input)) return { status: 'pending' };
    const given = bySpelling[target.script].get(input);
    return { status: 'wrong', given: given ?? null };
  }

  return { evaluate };
}
