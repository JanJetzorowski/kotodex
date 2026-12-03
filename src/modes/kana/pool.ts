// Which kana are in play – shared by all kana modes.
import type { Kana, KanaScript } from '../../types';

export type ScriptChoice = 'hira' | 'kata' | 'mixed';

export interface KanaPoolConfig {
  script: ScriptChoice;
  dakuten: boolean; // includes handakuten (ぱ)
  yoon: boolean;
}

export const SCRIPT_LABEL: Record<ScriptChoice, string> = { hira: 'Hiragana', kata: 'Katakana', mixed: 'Gemischt' };

/** After NFD, voiced kana carry a combining (han)dakuten mark: が → か + ゙ */
export function hasVoicedMark(char: string): boolean {
  return /[゙゚]/.test(char.normalize('NFD'));
}

export function buildPool(all: Kana[], c: KanaPoolConfig): Kana[] {
  return all.filter((k) => {
    if (c.script !== 'mixed' && k.script !== c.script) return false;
    switch (k.group) {
      case 'basic': return true;
      case 'dakuten':
      case 'handakuten': return c.dakuten;
      // ぎゃ/じゃ/びゃ/ぴゃ need both options
      case 'yoon': return c.yoon && (c.dakuten || !hasVoicedMark(k.char));
      default: return false;
    }
  });
}

/** "Hiragana · Dakuten + Yōon" */
export function poolLabel(c: KanaPoolConfig): string {
  const extras = [c.dakuten && 'Dakuten', c.yoon && 'Yōon'].filter(Boolean).join(' + ');
  return [SCRIPT_LABEL[c.script], extras].filter(Boolean).join(' · ');
}

/** Example characters for the option hints, taken from the data (no hard-coded kana). */
export function examples(all: Kana[], script: ScriptChoice, pick: (k: Kana) => boolean, n: number): string {
  const s: KanaScript = script === 'kata' ? 'kata' : 'hira';
  return all.filter((k) => k.script === s && pick(k)).slice(0, n).map((k) => k.char).join(' ');
}
