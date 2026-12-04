import type { Form, WordKind } from '../../data/conjugation';

export type FormGroup = 'polite' | 'nai' | 'ta' | 'nakatta' | 'te';

export interface ConjConfig {
  /** JLPT level of the words. */
  level: number;
  kinds: WordKind[];
  forms: FormGroup[];
  /** Show "る-Verb / う-Verb / …" under the word. */
  showClass: boolean;
  /** Read the solved form aloud (only if a Japanese voice exists). */
  speak: boolean;
}

export const DEFAULT_CONFIG: ConjConfig = { level: 5, kinds: ['verb'], forms: ['polite'], showClass: true, speak: false };
export const CONFIG_STORAGE_KEY = 'conjugation.lastConfig';

export const GROUP_FORMS: Record<FormGroup, Form[]> = {
  polite: ['masu', 'masen', 'mashita', 'masendeshita'],
  nai: ['nai'],
  ta: ['ta'],
  nakatta: ['nakatta'],
  te: ['te'],
};

export const GROUP_LABEL: Record<FormGroup, { label: string; ending: string }> = {
  polite: { label: 'höflich', ending: 'ます' },
  nai: { label: 'verneint', ending: 'ない' },
  ta: { label: 'Vergangenheit', ending: 'た' },
  nakatta: { label: 'verneinte Verg.', ending: 'なかった' },
  te: { label: 'て-Form', ending: 'て' },
};

export const KIND_LABEL: Record<WordKind, string> = { verb: 'Verben', 'adj-i': 'い-Adjektive', 'adj-na': 'な-Adjektive' };
