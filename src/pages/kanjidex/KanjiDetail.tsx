import { useEffect, useRef } from 'preact/hooks';
import { ExampleReadingTag, KanjiReadings } from '../../components/KanjiReadings';
import { Sheet, SheetClose, useCanSpeak } from '../../components/Sheet';
import { loadParts, partHref } from '../../data/parts';
import { MnemonicEditor } from '../../components/Mnemonic';
import { useAsync } from '../../lib/useAsync';
import { speak } from '../../lib/speech';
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
  /** Position in the list the sheet was opened from – enables previous/next. */
  nav?: { index: number; total: number; prev?: Kanji; next?: Kanji };
  onSelect: (k: Kanji) => void;
  onClose: () => void;
}

/** Kanji info sheet: readings, meanings, parts, example words from the JLPT word lists, own progress. */
export function KanjiDetail({ k, kanjiByChar, wordsById, progress: p, nav, onSelect, onClose }: Props) {
  const now = Date.now();
  const stage = effectiveStage(p, now);
  const de = kanjiGerman(k, wordsById);
  const examples = k.examples.map((id, i) => ({ w: wordsById.get(id), i })).filter((x): x is { w: Word; i: number } => !!x.w);
  const canSpeak = useCanSpeak();
  const top = useRef<HTMLDivElement>(null);
  const navRef = useRef(nav);
  navRef.current = nav;

  // New kanji → back to the top of the sheet; ←/→ browse on a keyboard.
  useEffect(() => { top.current?.closest('.sheet')?.scrollTo(0, 0); }, [k.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('textarea, input')) return; // typing the mnemonic
      const n = navRef.current;
      if (e.key === 'ArrowLeft' && n?.prev) onSelect(n.prev);
      if (e.key === 'ArrowRight' && n?.next) onSelect(n.next);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  // KRADFILE substitutes that stay visible but mean only a piece of that kanji (个 = the roof).
  const partsData = useAsync(loadParts, []);
  const pieceOnly = new Set(partsData.status === 'ok' ? partsData.value.filter((x) => x.sub?.includes(x.g)).map((x) => x.g) : []);
  const partsByGlyph = new Map(partsData.status === 'ok' ? partsData.value.map((x) => [x.g, x]) : []);
  const info = [
    k.jlpt ? `JLPT N${k.jlpt}` : 'Jōyō, kein JLPT-Level',
    `${k.strokes} Striche`,
    ...(k.grade ? [k.grade <= 6 ? `${k.grade}. Klasse` : k.grade === 8 ? 'Mittelschule' : 'Namens-Kanji'] : []),
    ...(k.freq ? [`Häufigkeit Platz ${k.freq}`] : []),
  ];

  return (
    <Sheet label={`Kanji ${k.char}`} onClose={onClose}>
      <div class="detail-head" ref={top}>
        <span class={`detail-char kd-char jp stage-${stage}${isGolden(p, now) ? ' golden' : ''}`} lang="ja">{k.char}</span>
        <div class="detail-title">
          <strong>{(k.meaningsDe.length ? k.meaningsDe : k.meaningsEn).slice(0, 3).join('; ')}</strong>
          <span class="muted small">{info.join(' · ')}</span>
        </div>
        <SheetClose onClose={onClose} />
      </div>

      {p?.seen ? (
        <div class="word-progress">
          <span class={`dex-swatch stage-${stage}`} aria-hidden="true" />
          <span class="small">Stufe <strong>{STAGE_NAMES[stage]}</strong> · {p.seen}× geübt · Fehlerquote {percent(p.wrong, p.seen)} · zuletzt {relativeDay(p.lastSeen, now)}</span>
        </div>
      ) : null}

      {nav && (
        <div class="kd-nav">
          <button class="btn btn-small" disabled={!nav.prev} onClick={() => nav.prev && onSelect(nav.prev)} aria-label="Vorheriges Kanji">
            ‹ <span class="jp" lang="ja">{nav.prev?.char ?? ''}</span>
          </button>
          <span class="small muted">{nav.index + 1} / {nav.total}</span>
          <button class="btn btn-small" disabled={!nav.next} onClick={() => nav.next && onSelect(nav.next)} aria-label="Nächstes Kanji">
            <span class="jp" lang="ja">{nav.next?.char ?? ''}</span> ›
          </button>
        </div>
      )}

      <h3 class="sub-title">Lesungen{canSpeak && <span class="muted small"> – antippen zum Anhören</span>}</h3>
      <KanjiReadings k={k} speakable={canSpeak} />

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
              // Parts that are kanji themselves open that kanji; radical forms (亻, 氵) and parts standing for only a
              // piece of a kanji (个 = the roof) open the Bausteine page.
              const known = kanjiByChar.get(part);
              return known && !pieceOnly.has(part)
                ? <button key={part} class="kd-part link jp" lang="ja" onClick={() => onSelect(known)} aria-label={`Kanji ${part} öffnen`}>{part}</button>
                : <a key={part} class="kd-part link part jp" lang="ja" href={`#${partHref(part)}`} aria-label={`Baustein ${part} öffnen`}>{part}</a>;
            })}
          </div>
        </>
      )}

      <h3 class="sub-title">Meine Eselsbrücke</h3>
      <MnemonicEditor k={k} parts={partsByGlyph} />

      <h3 class="sub-title">Beispielwörter</h3>
      {examples.length > 0 ? (
        <ul class="fc-list kd-examples">
          {examples.map(({ w, i }) => (
            <li key={w.id}>
              <span class="fc-list-word"><Headword w={w} /></span>
              <span class="fc-list-text small">
                {primaryDe(w) ?? primaryEn(w)} <span class="muted">· N{w.jlpt}</span>
                <br /><ExampleReadingTag k={k} index={i} />
              </span>
              {canSpeak && <button class="fc-speak" onClick={() => speak(w.kana)} aria-label={`${w.kana} anhören`}>🔊</button>}
            </li>
          ))}
        </ul>
      ) : (
        <p class="small muted">Kommt in keinem Wort der JLPT-Listen vor.</p>
      )}

      <p class="small muted word-source">Quelle: KANJIDIC2 und KRADFILE (EDRDG) · JLPT-Einstufung: J. Waller (inoffiziell) · Lesung der Beispielwörter: JmdictFurigana</p>
    </Sheet>
  );
}
