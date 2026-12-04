// Rule-based conjugation from JMdict part-of-speech tags – no conjugated forms are stored.
// The rules work on the kana reading; the written form keeps the kanji and swaps the okurigana.
import type { Word } from '../types';

export type ConjClass =
  | 'v1' | 'v5u' | 'v5k' | 'v5g' | 'v5s' | 'v5t' | 'v5n' | 'v5b' | 'v5m' | 'v5r'
  | 'v5k-s' | 'v5r-i' | 'v5u-s' | 'v5aru' | 'vk' | 'vs-i'
  | 'adj-i' | 'adj-ix' | 'adj-na';

export type Form = 'masu' | 'masen' | 'mashita' | 'masendeshita' | 'nai' | 'ta' | 'nakatta' | 'te';
export type WordKind = 'verb' | 'adj-i' | 'adj-na';

export const VERB_FORMS: Form[] = ['masu', 'masen', 'mashita', 'masendeshita', 'nai', 'ta', 'nakatta', 'te'];
export const ADJ_FORMS: Form[] = ['nai', 'ta', 'nakatta', 'te'];

/** Godan rows: a i u e o (う-verbs use わ for the a-row). */
const ROWS: Record<string, string> = {
  u: 'わいうえお', k: 'かきくけこ', g: 'がぎぐげご', s: 'さしすせそ', t: 'たちつてと',
  n: 'なにぬねの', b: 'ばびぶべぼ', m: 'まみむめも', r: 'らりるれろ',
};
const GODAN_KEY: Partial<Record<ConjClass, string>> = {
  v5u: 'u', v5k: 'k', v5g: 'g', v5s: 's', v5t: 't', v5n: 'n', v5b: 'b', v5m: 'm', v5r: 'r',
  'v5k-s': 'k', 'v5r-i': 'r', 'v5u-s': 'u', v5aru: 'r',
};
/** て / た after the sound change (音便). */
const TE_TA: Record<string, [string, string]> = {
  u: ['って', 'った'], t: ['って', 'った'], r: ['って', 'った'],
  n: ['んで', 'んだ'], b: ['んで', 'んだ'], m: ['んで', 'んだ'],
  k: ['いて', 'いた'], g: ['いで', 'いだ'], s: ['して', 'した'],
};
const MASU: Partial<Record<Form, string>> = { masu: 'ます', masen: 'ません', mashita: 'ました', masendeshita: 'ませんでした' };
const PLAIN: Partial<Record<Form, string>> = { nai: 'ない', nakatta: 'なかった' };

const ENDING: Record<ConjClass, RegExp> = {
  v1: /[いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ]る$/,
  v5u: /う$/, v5k: /く$/, v5g: /ぐ$/, v5s: /す$/, v5t: /つ$/, v5n: /ぬ$/, v5b: /ぶ$/, v5m: /む$/, v5r: /る$/,
  'v5k-s': /く$/, 'v5r-i': /^ある$/, 'v5u-s': /う$/, v5aru: /る$/, vk: /くる$/, 'vs-i': /する$/,
  'adj-i': /い$/, 'adj-ix': /いい$/, 'adj-na': /./,
};
const CLASSES = new Set(Object.keys(ENDING));

/** Conjugation class of a word, or null if it has none (or an ambiguous / unsupported one). */
export function conjClass(w: Word): ConjClass | null {
  const found = new Set(w.pos.map((p) => (p === 'v1-s' ? 'v1' : p)).filter((p) => CLASSES.has(p)));
  if (found.size !== 1) return null;
  const c = [...found][0] as ConjClass;
  return ENDING[c].test(w.kana) ? c : null;
}

export function wordKind(c: ConjClass): WordKind {
  if (c === 'adj-i' || c === 'adj-ix') return 'adj-i';
  if (c === 'adj-na') return 'adj-na';
  return 'verb';
}

export function formsFor(c: ConjClass): Form[] {
  return wordKind(c) === 'verb' ? VERB_FORMS : ADJ_FORMS;
}

/** The change to the kana reading: drop `cut` characters at the end, append `tail`. */
export interface Change { cut: number; tail: string; }

export function change(c: ConjClass, form: Form): Change {
  if (c === 'adj-na') return { cut: 0, tail: { nai: 'じゃない', ta: 'だった', nakatta: 'じゃなかった', te: 'で' }[form as 'nai'] };
  if (c === 'adj-i' || c === 'adj-ix') {
    const tail = { nai: 'くない', ta: 'かった', nakatta: 'くなかった', te: 'くて' }[form as 'nai'];
    return c === 'adj-i' ? { cut: 1, tail } : { cut: 2, tail: 'よ' + tail };
  }
  if (c === 'v1') {
    const ending = MASU[form] ?? PLAIN[form] ?? (form === 'ta' ? 'た' : 'て');
    return { cut: 1, tail: ending };
  }
  if (c === 'vk' || c === 'vs-i') {
    const [i, a] = c === 'vk' ? ['き', 'こ'] : ['し', 'し'];
    if (MASU[form]) return { cut: 2, tail: i + MASU[form] };
    if (PLAIN[form]) return { cut: 2, tail: a + PLAIN[form] };
    return { cut: 2, tail: i + (form === 'ta' ? 'た' : 'て') };
  }
  const key = GODAN_KEY[c]!;
  const row = ROWS[key];
  if (MASU[form]) return { cut: 1, tail: (c === 'v5aru' ? 'い' : row[1]) + MASU[form] };
  if (PLAIN[form]) return c === 'v5r-i' ? { cut: 2, tail: PLAIN[form]! } : { cut: 1, tail: row[0] + PLAIN[form] };
  const idx = form === 'ta' ? 1 : 0;
  if (c === 'v5k-s') return { cut: 1, tail: ['って', 'った'][idx] };
  if (c === 'v5u-s') return { cut: 1, tail: ['うて', 'うた'][idx] };
  return { cut: 1, tail: TE_TA[key][idx] };
}

const apply = (s: string, ch: Change) => s.slice(0, s.length - ch.cut) + ch.tail;

/** Conjugated reading in kana. */
export function conjugateKana(kana: string, c: ConjClass, form: Form): string {
  return apply(kana, change(c, form));
}

/** Number of trailing characters the kanji spelling shares with the reading (the okurigana). */
function okuriganaLength(kanji: string, kana: string): number {
  let n = 0;
  while (n < kanji.length && n < kana.length && kanji[kanji.length - 1 - n] === kana[kana.length - 1 - n]) n++;
  return n;
}

/** How the conjugated word is written: kanji kept, okurigana changed; kana for words usually written in kana. */
export function conjugateWritten(w: Word, c: ConjClass, form: Form): string {
  const ch = change(c, form);
  const kana = apply(w.kana, ch);
  if (!w.kanji || w.usuallyKana) return kana;
  if (c === 'v5r-i' && PLAIN[form]) return kana; // ある → ない has no kanji
  const L = okuriganaLength(w.kanji, w.kana);
  if (ch.cut <= L) return apply(w.kanji, ch);
  // 来る → 来ない (こない), 良い → 良くない (よくない): the last kanji changes its reading, not its spelling.
  if ((c === 'vk' || c === 'adj-ix') && ch.cut === L + 1) return w.kanji.slice(0, w.kanji.length - L) + ch.tail.slice(1);
  return kana;
}

// ---------- Labels and short rule hints (German UI) ----------

export const FORM_LABEL: Record<Form, string> = {
  masu: 'höflich',
  masen: 'höflich verneint',
  mashita: 'höflich Vergangenheit',
  masendeshita: 'höflich verneinte Vergangenheit',
  nai: 'verneint',
  ta: 'Vergangenheit',
  nakatta: 'verneinte Vergangenheit',
  te: 'て-Form',
};

/** Ending shown with the form name, so it is clear which variant is asked (じゃない, not ではない). */
export function formEnding(c: ConjClass, form: Form): string {
  if (c === 'adj-na') return { nai: '～じゃない', ta: '～だった', nakatta: '～じゃなかった', te: '～で' }[form as 'nai'];
  return { masu: '～ます', masen: '～ません', mashita: '～ました', masendeshita: '～ませんでした', nai: '～ない', ta: '～た', nakatta: '～なかった', te: '～て' }[form];
}

export const CLASS_LABEL: Record<ConjClass, string> = {
  v1: 'る-Verb', v5u: 'う-Verb', v5k: 'う-Verb', v5g: 'う-Verb', v5s: 'う-Verb', v5t: 'う-Verb',
  v5n: 'う-Verb', v5b: 'う-Verb', v5m: 'う-Verb', v5r: 'う-Verb',
  'v5k-s': 'う-Verb (Ausnahme 行く)', 'v5r-i': 'う-Verb (Ausnahme ある)', 'v5u-s': 'う-Verb (Sonderform)',
  v5aru: 'う-Verb (Höflichkeitsverb)', vk: 'unregelmäßig', 'vs-i': 'unregelmäßig',
  'adj-i': 'い-Adjektiv', 'adj-ix': 'い-Adjektiv (Ausnahme いい)', 'adj-na': 'な-Adjektiv',
};

/** One line explaining the rule that was applied, e.g. "う-Verb auf く: く → いて". */
export function ruleHint(c: ConjClass, form: Form): string {
  const ch = change(c, form);
  const plainMasu = MASU[form] ?? PLAIN[form];
  if (c === 'adj-na') return `な-Adjektiv: ＋${ch.tail}`;
  if (c === 'adj-i') return `い-Adjektiv: い → ${ch.tail}`;
  if (c === 'adj-ix') return `いい ist die Ausnahme: いい → ${ch.tail}`;
  if (c === 'v1') return `る-Verb: る weg, ＋${ch.tail}`;
  if (c === 'vk') return `来る ist unregelmäßig: くる → ${ch.tail}`;
  if (c === 'vs-i') return `する ist unregelmäßig: する → ${ch.tail}`;
  const u = ROWS[GODAN_KEY[c]!][2];
  if (c === 'v5r-i' && PLAIN[form]) return `ある ist die Ausnahme: ある → ${ch.tail}`;
  if (c === 'v5aru' && MASU[form]) return `Höflichkeitsverb: る → い (nicht り), ＋${MASU[form]}`;
  if (c === 'v5k-s' && !plainMasu) return `行く ist die Ausnahme: く → ${ch.tail} (nicht い${ch.tail.slice(1)})`;
  if (c === 'v5u-s' && !plainMasu) return `Sonderform: う → ${ch.tail}`;
  if (MASU[form]) return `う-Verb: ${u} → ${ch.tail.slice(0, 1)}, ＋${MASU[form]}`;
  if (PLAIN[form]) return `う-Verb: ${u} → ${ch.tail.slice(0, 1)}${u === 'う' ? ' (nicht あ)' : ''}, ＋${PLAIN[form]}`;
  return `う-Verb auf ${u}: ${u} → ${ch.tail}`;
}

/** Rule group for progress tracking: all words that follow the same rule for this form. */
export function ruleId(c: ConjClass, form: Form): string {
  let group: string = c;
  const key = GODAN_KEY[c];
  if (key && c !== 'v5k-s' && c !== 'v5u-s' && c !== 'v5r-i' && c !== 'v5aru') {
    if (form === 'te' || form === 'ta') group = { u: 'v5-tsu', t: 'v5-tsu', r: 'v5-tsu', n: 'v5-nu', b: 'v5-nu', m: 'v5-nu', k: 'v5k', g: 'v5g', s: 'v5s' }[key]!;
    else if (MASU[form]) group = 'v5';
    else group = key === 'u' ? 'v5u' : 'v5';
  }
  if ((c === 'v5r-i' || c === 'v5aru') && !(c === 'v5r-i' ? PLAIN[form] : MASU[form])) group = form === 'te' || form === 'ta' ? 'v5-tsu' : 'v5';
  if (c === 'v5k-s' && (MASU[form] || PLAIN[form])) group = 'v5';
  if (c === 'v5u-s' && (MASU[form] || PLAIN[form])) group = MASU[form] ? 'v5' : 'v5u';
  return `conj:${form}:${group}`;
}

/** The conjugated form as a Word (for <Headword>, which puts furigana over the kanji). */
export function conjugatedWord(w: Word, c: ConjClass, form: Form): Word {
  const kana = conjugateKana(w.kana, c, form);
  const written = conjugateWritten(w, c, form);
  return { ...w, kanji: written === kana ? undefined : written, kana, usuallyKana: false };
}
