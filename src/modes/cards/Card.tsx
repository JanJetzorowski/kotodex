// One flashcard: the front shows only the kanji / word; meaning, reading and examples
// are revealed one by one (or all at once by tapping the front).
import { toRomaji } from 'wanakana';
import { formatKun, readingsText } from '../../data/kanji';
import { kanjiMeaningDe, kanjiMeaningEn } from '../../data/kanjiMeaning';
import { primaryDe, primaryDeTranslated, primaryEn } from '../../data/wordMeaning';
import { speak } from '../../lib/speech';
import { Headword } from '../../pages/dictionary/Ruby';
import { posLabels } from '../../pages/dictionary/pos';
import { STAGE_NAMES } from '../../pages/kanadex/labels';
import { useSettings } from '../../services/settings';
import type { Kanji, Stage, Word } from '../../types';
import { KanjiMeaning } from '../kanji-quiz/Play';
import type { CardKind } from './config';
import type { ChapterPos } from './deck';

export type SectionId = 'meaning' | 'reading' | 'extra';

export interface CardCtx {
  wordsById: Map<string, Word>;
  kanjiByChar: Map<string, Kanji>;
  posTags: Record<string, string>;
  canSpeak: boolean;
}

/** Kanji that occur in a word and exist in our kanji data. */
function kanjiOfWord(w: Word, ctx: CardCtx): Kanji[] {
  if (!w.kanji) return [];
  return [...new Set(w.kanji)].map((ch) => ctx.kanjiByChar.get(ch)).filter((k): k is Kanji => !!k);
}

export function sectionsFor(kind: CardKind, item: Kanji | Word, ctx: CardCtx): { id: SectionId; label: string }[] {
  const list: { id: SectionId; label: string }[] = [{ id: 'meaning', label: 'Bedeutung' }, { id: 'reading', label: 'Lesung' }];
  if (kind === 'kanji') list.push({ id: 'extra', label: 'Beispielwörter' });
  else if (kanjiOfWord(item as Word, ctx).length) list.push({ id: 'extra', label: 'Kanji im Wort' });
  return list;
}

interface Props {
  kind: CardKind;
  item: Kanji | Word;
  ctx: CardCtx;
  revealed: Set<SectionId>;
  onReveal: (id: SectionId | 'all') => void;
  pos?: ChapterPos;
  stage?: Stage;
  isNew?: boolean;
}

export function Card({ kind, item, ctx, revealed, onReveal, pos, stage, isNew }: Props) {
  const sections = sectionsFor(kind, item, ctx);
  const all = sections.every((s) => revealed.has(s.id));
  return (
    <>
      <button
        class={`fc-card ${all ? 'open' : ''}`}
        onClick={() => onReveal('all')}
        data-card={item.id}
      >
        <span class="fc-meta">
          <span>{pos ? `N${pos.level} · Kapitel ${pos.chapter}` : item.jlpt ? `N${item.jlpt}` : ''}</span>
          {isNew ? <span class="wq-new fc-new">Neu</span> : stage !== undefined && stage > 0 ? <span>{STAGE_NAMES[stage]}</span> : null}
        </span>
        {kind === 'kanji'
          ? <span class="fc-front-kanji jp" lang="ja">{(item as Kanji).char}</span>
          : <WordFront w={item as Word} furigana={revealed.has('reading')} />}
        {!all && <span class="fc-tap-hint">antippen = alles aufdecken</span>}
      </button>

      <div class="fc-sections">
        {sections.map((s) => (revealed.has(s.id)
          ? (
            <section key={s.id} class="fc-section" data-section={s.id}>
              <h3>{s.label}</h3>
              {kind === 'kanji'
                ? <KanjiSection id={s.id} k={item as Kanji} ctx={ctx} />
                : <WordSection id={s.id} w={item as Word} ctx={ctx} />}
            </section>
          )
          : (
            <button key={s.id} class="fc-section fc-hidden" data-section={s.id} onClick={() => onReveal(s.id)}>
              <span>{s.label}</span><small>antippen</small>
            </button>
          )))}
      </div>
    </>
  );
}

function WordFront({ w, furigana }: { w: Word; furigana: boolean }) {
  const text = w.kanji && !w.usuallyKana ? w.kanji : w.kana;
  return (
    <span class={`fc-front-word ${text.length > 6 ? 'long' : ''}`}>
      {furigana ? <Headword w={w} /> : <span class="jp" lang="ja">{text}</span>}
    </span>
  );
}

function SpeakButton({ text, label, ctx }: { text: string; label: string; ctx: CardCtx }) {
  if (!ctx.canSpeak) return null;
  return <button class="fc-speak" onClick={() => speak(text)} aria-label={label}>🔊</button>;
}

// ---------- Kanji ----------

function KanjiSection({ id, k, ctx }: { id: SectionId; k: Kanji; ctx: CardCtx }) {
  if (id === 'meaning') {
    return (
      <>
        <KanjiMeaning k={k} wordsById={ctx.wordsById} big />
        {k.deFromEn && <p class="small muted translated-note">aus dem Englischen übersetzt</p>}
      </>
    );
  }
  if (id === 'reading') {
    // Speak the reading itself, never the bare kanji (TTS would guess one of its readings).
    const kun = [...new Map(k.kun.map((r) => [formatKun(r), r.replace(/[.-]/g, '')])).entries()];
    if (!k.on.length && !kun.length) return <p class="small muted">Keine Lesungen in KANJIDIC2.</p>;
    return (
      <div class="fc-readings">
        {k.on.length > 0 && (
          <div class="fc-reading-row"><span class="pill">On</span>{k.on.map((r) => <ReadingChip key={r} label={r} say={r} ctx={ctx} />)}</div>
        )}
        {kun.length > 0 && (
          <div class="fc-reading-row"><span class="pill">Kun</span>{kun.map(([label, say]) => <ReadingChip key={label} label={label} say={say} ctx={ctx} />)}</div>
        )}
      </div>
    );
  }
  const examples = k.examples.map((wid) => ctx.wordsById.get(wid)).filter((w): w is Word => !!w).slice(0, 4);
  if (!examples.length) return <p class="small muted">Kommt in keinem Wort der JLPT-Listen vor.</p>;
  return (
    <ul class="fc-list">
      {examples.map((w) => (
        <li key={w.id}>
          <span class="fc-list-word"><Headword w={w} /></span>
          <span class="fc-list-text small">{primaryDe(w) ?? primaryEn(w)} <span class="muted">· N{w.jlpt}</span></span>
          <SpeakButton text={w.kana} label={`${w.kana} anhören`} ctx={ctx} />
        </li>
      ))}
    </ul>
  );
}

function ReadingChip({ label, say, ctx }: { label: string; say: string; ctx: CardCtx }) {
  return ctx.canSpeak
    ? <button class="fc-chip jp" lang="ja" onClick={() => speak(say)} aria-label={`${label} anhören`}>{label}<small aria-hidden="true">🔊</small></button>
    : <span class="fc-chip jp" lang="ja">{label}</span>;
}

// ---------- Word ----------

function WordSection({ id, w, ctx }: { id: SectionId; w: Word; ctx: CardCtx }) {
  const { showEnglish } = useSettings();
  if (id === 'meaning') {
    const de = primaryDe(w);
    const more = w.meaningsDe.filter((m) => m !== de).slice(0, 2);
    return (
      <>
        {de
          ? <p class="fc-main">{de}</p>
          : <p class="fc-main"><span class="tag-en">EN</span>{primaryEn(w)}</p>}
        {de && primaryDeTranslated(w) && <p class="small muted translated-note">aus dem Englischen übersetzt</p>}
        {more.length > 0 && <ul class="fc-more small">{more.map((m, i) => <li key={i}>{m}</li>)}</ul>}
        {de && showEnglish && <p class="small muted fc-en"><span class="tag-en">EN</span>{primaryEn(w)}</p>}
        <p class="fc-pos">{posLabels(w.pos, ctx.posTags).map((p) => <span key={p} class="pill">{p}</span>)}</p>
      </>
    );
  }
  if (id === 'reading') {
    const showsKanji = !!w.kanji && !w.usuallyKana;
    return (
      <div class="fc-word-reading">
        <span class="fc-word-reading-text">
          {showsKanji && <span class="fc-kana jp" lang="ja">{w.kana}</span>}
          <span class="muted">{toRomaji(w.kana)}</span>
          {w.kanji && w.usuallyKana && <span class="small muted">Kanji: <span class="jp" lang="ja">{w.kanji}</span> · meist in Kana geschrieben</span>}
        </span>
        <SpeakButton text={w.kana} label="Aussprache anhören" ctx={ctx} />
      </div>
    );
  }
  return (
    <ul class="fc-list">
      {kanjiOfWord(w, ctx).map((k) => (
        <li key={k.id}>
          <span class="fc-list-word jp" lang="ja">{k.char}</span>
          <span class="fc-list-text small">
            {kanjiMeaningDe(k) ?? <><span class="tag-en">EN</span>{kanjiMeaningEn(k)}</>}
            <br /><span class="muted jp" lang="ja">{readingsText(k)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
