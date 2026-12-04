import { rubyParts, type Sentence } from '../data/sentences';

/** Part of a sentence (characters [from, to)), with furigana over kanji if wanted. */
export function SentenceText({ s, from, to, furigana = true }: { s: Sentence; from?: number; to?: number; furigana?: boolean }) {
  return (
    <span class="jp" lang="ja">
      {rubyParts(s, from, to).map((p, i) => (p.rt && furigana
        ? <ruby key={i}>{p.text}<rt>{p.rt}</rt></ruby>
        : <span key={i}>{p.text}</span>))}
    </span>
  );
}

/** The translation (German, or English with an "EN" tag). */
export function Translation({ s }: { s: Sentence }) {
  return s.de ? <span>{s.de}</span> : <span><span class="tag-en">EN</span>{s.en}</span>;
}
