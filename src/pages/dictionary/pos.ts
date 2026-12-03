// German labels for JMdict part-of-speech codes (UI text). Unknown codes fall back to
// JMdict's own English description from words-meta.json.
const POS_DE: Record<string, string> = {
  n: 'Nomen',
  'n-pref': 'Nomen (Präfix)',
  'n-suf': 'Nomen (Suffix)',
  pn: 'Pronomen',
  num: 'Zahlwort',
  ctr: 'Zähleinheitswort',
  'adj-i': 'i-Adjektiv',
  'adj-ix': 'i-Adjektiv (いい/よい)',
  'adj-na': 'na-Adjektiv',
  'adj-no': 'no-Adjektiv',
  'adj-pn': 'pränominales Adjektiv',
  'adj-f': 'pränominal',
  adv: 'Adverb',
  'adv-to': 'Adverb (mit と)',
  conj: 'Konjunktion',
  int: 'Interjektion',
  exp: 'Ausdruck',
  prt: 'Partikel',
  pref: 'Präfix',
  suf: 'Suffix',
  v1: 'Ichidan-Verb',
  vk: 'Verb くる (unregelmäßig)',
  vs: 'Nomen + する',
  'vs-i': 'する-Verb (unregelmäßig)',
  'v5k-s': 'Godan-Verb (行く, Sonderform)',
  'v5r-i': 'Godan-Verb (unregelmäßig)',
  vi: 'intransitiv',
  vt: 'transitiv',
};

export function posLabels(codes: string[], tags: Record<string, string>): string[] {
  const labels = codes.map((c) => POS_DE[c] ?? (/^v5[a-z]$/.test(c) ? 'Godan-Verb' : tags[c] ?? c));
  return [...new Set(labels)];
}
