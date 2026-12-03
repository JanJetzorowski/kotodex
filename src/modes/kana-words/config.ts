import { SCRIPT_LABEL, type ScriptChoice } from '../kana/pool';

export interface WordsConfig {
  script: ScriptChoice;
  /** Read each solved word aloud (only if a Japanese voice exists). */
  speak: boolean;
  /** JLPT level of the words. */
  level: number;
}

export const DEFAULT_CONFIG: WordsConfig = { script: 'hira', speak: false, level: 5 };
export const CONFIG_STORAGE_KEY = 'kanaWords.lastConfig';

const HIRA = /^[぀-ゟー]+$/;
const KATA = /^[゠-ヿ]+$/;

/** Hiragana words = readings in hiragana only; katakana words = loanwords in katakana only. */
export function scriptFilter(script: ScriptChoice): (reading: string) => boolean {
  if (script === 'hira') return (r) => HIRA.test(r);
  if (script === 'kata') return (r) => KATA.test(r);
  return (r) => HIRA.test(r) || KATA.test(r);
}

export function configLabel(c: WordsConfig): string {
  return `N${c.level} · ` + `${SCRIPT_LABEL[c.script]}-Wörter`.replace('Gemischt-Wörter', 'Hiragana- & Katakana-Wörter');
}
