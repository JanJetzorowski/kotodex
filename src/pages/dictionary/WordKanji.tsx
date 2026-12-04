import { loadAllKanji, readingsText } from '../../data/kanji';
import { useAsync } from '../../lib/useAsync';
import type { Word } from '../../types';

/** The kanji of a word with meaning and readings; tap → Kanjidex. */
export function WordKanji({ w }: { w: Word }) {
  const data = useAsync(loadAllKanji, []);
  if (!w.kanji || data.status !== 'ok') return null;
  const byChar = new Map(data.value.kanji.map((k) => [k.char, k]));
  const list = [...new Set(w.kanji)].map((ch) => byChar.get(ch)).filter((k) => !!k);
  if (!list.length) return null;
  return (
    <>
      <h3 class="sub-title">Kanji in diesem Wort</h3>
      <ul class="kw-list word-kanji">
        {list.map((k) => (
          <li key={k!.id}>
            <a class="kw-list-word jp" lang="ja" href={`#/dex/kanji?k=${encodeURIComponent(k!.char)}`}>{k!.char}</a>
            <span class="small">
              {k!.meaningsDe.length ? k!.meaningsDe.slice(0, 3).join('; ') : <><span class="tag-en">EN</span>{k!.meaningsEn.slice(0, 3).join('; ')}</>}
              <br /><span class="muted jp" lang="ja">{readingsText(k!)}</span> <span class="muted">· {k!.jlpt ? `N${k!.jlpt}` : 'Jōyō'}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
