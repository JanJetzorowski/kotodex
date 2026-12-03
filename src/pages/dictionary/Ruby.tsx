import type { Word } from '../../types';
import { alignFurigana } from './furigana';

/** Headword with furigana over the kanji; words usually written in kana show the kana. */
export function Headword({ w, furigana = true }: { w: Word; furigana?: boolean }) {
  if (!w.kanji || w.usuallyKana) return <span class="jp" lang="ja">{w.kana}</span>;
  if (!furigana) return <span class="jp" lang="ja">{w.kanji}</span>;
  return (
    <span class="jp" lang="ja">
      {alignFurigana(w.kanji, w.kana).map((seg, i) => (seg.rt
        ? <ruby key={i}>{seg.text}<rt>{seg.rt}</rt></ruby>
        : <span key={i}>{seg.text}</span>))}
    </span>
  );
}
