import { rubyParts, type Sentence } from '../data/sentences';
import { useSettings } from '../services/settings';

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

/** The translation: German (marked if Claude translated it), or English with an "EN" tag. */
export function Translation({ s }: { s: Sentence }) {
  const { showEnglish } = useSettings();
  if (!s.de) return <span><span class="tag-en">EN</span>{s.en}</span>;
  return (
    <span class="tr-de">
      <span>{s.de}</span>
      {s.dc && <span class="tag-tr" title="Von Claude übersetzt (Tatoeba hat keine deutsche Übersetzung)">übers.</span>}
      {s.dc && showEnglish && s.en && <span class="tr-en"><span class="tag-en">EN</span>{s.en}</span>}
    </span>
  );
}
