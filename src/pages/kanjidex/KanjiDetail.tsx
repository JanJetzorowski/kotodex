import { Sheet, SheetClose } from '../../components/Sheet';
import { formatKun } from '../../data/kanji';
import { kanjiGerman } from '../../data/kanjiMeaning';
import { primaryDe, primaryEn } from '../../data/wordMeaning';
import { effectiveStage, isGolden } from '../../services/progress';
import type { Kanji, Progress, Word } from '../../types';
import { Headword } from '../dictionary/Ruby';
import { percent, relativeDay, STAGE_NAMES } from '../kanadex/labels';

interface Props {
  k: Kanji;
  kanjiByChar: Map<string, Kanji>;
  wordsById: Map<string, Word>;
  progress?: Progress;
  onSelect: (k: Kanji) => void;
  onClose: () => void;
}

/** Kanji info sheet: readings, meanings, parts, example words from the JLPT word lists, own progress. */
export function KanjiDetail({ k, kanjiByChar, wordsById, progress: p, onSelect, onClose }: Props) {
  const now = Date.now();
  const stage = effectiveStage(p, now);
  const de = kanjiGerman(k, wordsById);
  const examples = k.examples.map((id) => wordsById.get(id)).filter((w): w is Word => !!w);
  const kun = [...new Set(k.kun.map(formatKun))];

  return (
    <Sheet label={`Kanji ${k.char}`} onClose={onClose}>
      <div class="detail-head">
        <span class={`detail-char kd-char jp stage-${stage}${isGolden(p, now) ? ' golden' : ''}`} lang="ja">{k.char}</span>
        <div class="detail-title">
          <strong>{(k.meaningsDe.length ? k.meaningsDe : k.meaningsEn).slice(0, 3).join('; ')}</strong>
          <span class="muted small">JLPT N{k.jlpt} · {k.strokes} Striche{k.grade ? ` · ${k.grade <= 6 ? `${k.grade}. Klasse` : 'Mittelschule'}` : ''}</span>
        </div>
        <SheetClose onClose={onClose} />
      </div>

      {p?.seen ? (
        <div class="word-progress">
          <span class={`dex-swatch stage-${stage}`} aria-hidden="true" />
          <span class="small">Stufe <strong>{STAGE_NAMES[stage]}</strong> · {p.seen}× geübt · Fehlerquote {percent(p.wrong, p.seen)} · zuletzt {relativeDay(p.lastSeen, now)}</span>
        </div>
      ) : null}

      <h3 class="sub-title">Lesungen</h3>
      <div class="kd-readings">
        {k.on.length > 0 && <div><span class="pill">On</span> <span class="jp" lang="ja">{k.on.join('・')}</span></div>}
        {kun.length > 0 && <div><span class="pill">Kun</span> <span class="jp" lang="ja">{kun.join('・')}</span></div>}
      </div>

      <h3 class="sub-title">Bedeutung</h3>
      {k.meaningsDe.length > 0 && <p class="kd-meaning">{k.meaningsDe.join('; ')}</p>}
      <p class="small kd-meaning muted"><span class="tag-en">EN</span>{k.meaningsEn.join('; ')}</p>
      {k.deFromEn && <p class="small muted translated-note">Deutsch aus dem Englischen übersetzt (KANJIDIC2 hat kein Deutsch)</p>}
      {de && (
        <p class="small">Als eigenes Wort: <Headword w={de.word} /> – {de.de}</p>
      )}

      {k.parts && k.parts.length > 0 && (
        <>
          <h3 class="sub-title">Bausteine</h3>
          <div class="kd-parts">
            {k.parts.map((part) => {
              const known = kanjiByChar.get(part);
              return known
                ? <button key={part} class="kd-part link jp" lang="ja" onClick={() => onSelect(known)} aria-label={`Kanji ${part} öffnen`}>{part}</button>
                : <span key={part} class="kd-part jp" lang="ja">{part}</span>;
            })}
          </div>
        </>
      )}

      <h3 class="sub-title">Beispielwörter</h3>
      {examples.length > 0 ? (
        <ul class="kw-list kd-examples">
          {examples.map((w) => (
            <li key={w.id}>
              <span class="kw-list-word"><Headword w={w} /></span>
              <span class="muted small">N{w.jlpt} · {primaryDe(w) ?? primaryEn(w)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p class="small muted">Kommt in keinem Wort der JLPT-Listen vor.</p>
      )}

      <p class="small muted word-source">Quelle: KANJIDIC2 und KRADFILE (EDRDG) · JLPT-Einstufung: J. Waller (inoffiziell)</p>
    </Sheet>
  );
}
