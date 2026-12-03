// Furigana alignment derived from spelling + reading (no extra data source):
// kana inside the spelling (okurigana, お-prefix, …) must reappear in the reading;
// each kanji block gets the reading part between them. If that does not work out,
// the whole reading goes over the whole word.
import { toHiragana } from 'wanakana';

export interface RubySeg { text: string; rt?: string; }

const isKana = (ch: string) => /[぀-ゟ゠-ヿ]/.test(ch);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function alignFurigana(spelling: string, reading: string): RubySeg[] {
  const runs: { text: string; kana: boolean }[] = [];
  for (const ch of spelling) {
    const kana = isKana(ch);
    const last = runs[runs.length - 1];
    if (last && last.kana === kana) last.text += ch;
    else runs.push({ text: ch, kana });
  }
  if (!runs.some((r) => !r.kana)) return [{ text: spelling }];
  const pattern = runs.map((r) => (r.kana ? escape(toHiragana(r.text)) : '(.+?)')).join('');
  const m = new RegExp(`^${pattern}$`).exec(toHiragana(reading));
  if (!m) return [{ text: spelling, rt: reading }];
  let g = 1;
  return runs.map((r) => (r.kana ? { text: r.text } : { text: r.text, rt: m[g++] }));
}
