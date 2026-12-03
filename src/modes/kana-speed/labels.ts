import type { Kana, KanaScript } from '../../types';
import type { KanaSpeedConfig, ScriptChoice } from './config';

export const SCRIPT_LABEL: Record<ScriptChoice, string> = { hira: 'Hiragana', kata: 'Katakana', mixed: 'Gemischt' };

export function configLabel(c: KanaSpeedConfig): string {
  const extras = [c.dakuten && 'Dakuten', c.yoon && 'Yōon'].filter(Boolean).join(' + ');
  return [SCRIPT_LABEL[c.script], extras, `${c.duration} s`, c.retype && 'Nachtippen'].filter(Boolean).join(' · ');
}

/** Example characters for the option hints, taken from the data (no hard-coded kana). */
export function examples(all: Kana[], script: ScriptChoice, pick: (k: Kana) => boolean, n: number): string {
  const s: KanaScript = script === 'kata' ? 'kata' : 'hira';
  return all.filter((k) => k.script === s && pick(k)).slice(0, n).map((k) => k.char).join(' ');
}
