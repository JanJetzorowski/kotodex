// One grammar explanation card: short German text (manual) with examples from the real data:
// conjugation tables (engine), kanji with readings, words, Tatoeba sentences.
import { ExampleReadingTag, KanjiReadings } from '../../components/KanjiReadings';
import { SpeakButton } from '../../components/QuizAudio';
import { SentenceText, Translation } from '../../components/SentenceText';
import { useCanSpeak } from '../../components/Sheet';
import { Loading, PageHeader } from '../../components/ui';
import { conjClass, conjugatedWord, FORM_LABEL, type Form } from '../../data/conjugation';
import { findWordRef, parseSentenceRef, type GrammarBlock, type GrammarTopic } from '../../data/grammar';
import { loadAllKanji } from '../../data/kanji';
import { kanjiMeaningDe, kanjiMeaningEn } from '../../data/kanjiMeaning';
import { kanaReading, loadSentences, type Sentence } from '../../data/sentences';
import { primaryDe, primaryEn } from '../../data/wordMeaning';
import { loadAllWords } from '../../data/words';
import { navigate } from '../../lib/router';
import { useAsync } from '../../lib/useAsync';
import type { Kanji, Word } from '../../types';
import { Headword } from '../dictionary/Ruby';

const JP_RUN = /([ぁ-ゖァ-ヺー一-鿿々〆～・「」]+)/;

/** Inline text: **bold**, *emphasis*, Japanese runs get the Japanese font. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((part, i) => {
        const bold = part.startsWith('**') && part.endsWith('**');
        const em = !bold && part.startsWith('*') && part.endsWith('*') && part.length > 2;
        const inner = bold ? part.slice(2, -2) : em ? part.slice(1, -1) : part;
        const pieces = inner.split(JP_RUN).map((s, j) => (j % 2 ? <span key={j} class="jp" lang="ja">{s}</span> : s));
        return bold ? <strong key={i}>{pieces}</strong> : em ? <em key={i}>{pieces}</em> : <span key={i}>{pieces}</span>;
      })}
    </>
  );
}

function ConjTable({ refs, forms, words }: { refs: string[]; forms: Form[]; words: Word[] }) {
  const rows = refs.map((r) => findWordRef(r, words)).filter((w): w is Word => !!w);
  return (
    <div class="gt-table-wrap">
      <table class="gt-table">
        <thead>
          <tr><th>Grundform</th>{forms.map((f) => <th key={f}>{FORM_LABEL[f]}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((w) => {
            const c = conjClass(w)!;
            return (
              <tr key={w.id}>
                <td><Headword w={w} /></td>
                {forms.map((f) => <td key={f}><Headword w={conjugatedWord(w, c, f)} /></td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const meaning = (w: Word) => primaryDe(w) ?? primaryEn(w);

function WordList({ refs, words }: { refs: string[]; words: Word[] }) {
  const canSpeak = useCanSpeak();
  const list = refs.map((r) => findWordRef(r, words, false)).filter((w): w is Word => !!w);
  return (
    <ul class="fc-list gt-words">
      {list.map((w) => (
        <li key={w.id}>
          <span class="fc-list-word"><Headword w={w} /></span>
          <span class="fc-list-text small">{meaning(w)}</span>
          {canSpeak && <SpeakButton text={w.kana} label={`${w.kana} anhören`} />}
        </li>
      ))}
    </ul>
  );
}

function KanjiBlock({ chars, words }: { chars: string[]; words: Word[] }) {
  const kanji = useAsync(loadAllKanji, []);
  const canSpeak = useCanSpeak();
  if (kanji.status !== 'ok') return <Loading />;
  const byChar = new Map(kanji.value.kanji.map((k) => [k.char, k]));
  const wordsById = new Map(words.map((w) => [w.id, w]));
  return (
    <div class="gt-kanji">
      {chars.map((ch) => byChar.get(ch)).filter((k): k is Kanji => !!k).map((k) => {
        const examples = k.examples.map((id, i) => ({ w: wordsById.get(id), i })).filter((x): x is { w: Word; i: number } => !!x.w).slice(0, 3);
        return (
          <div key={k.id} class="gt-kanji-card" data-kanji={k.char}>
            <div class="gt-kanji-head">
              <span class="gt-kanji-char jp" lang="ja">{k.char}</span>
              <span class="small">{kanjiMeaningDe(k) ?? kanjiMeaningEn(k)}</span>
            </div>
            <KanjiReadings k={k} speakable={canSpeak} />
            <ul class="fc-list">
              {examples.map(({ w, i }) => (
                <li key={w.id}>
                  <span class="fc-list-word"><Headword w={w} /></span>
                  <span class="fc-list-text small">{meaning(w)}<br /><ExampleReadingTag k={k} index={i} /></span>
                  {canSpeak && <SpeakButton text={w.kana} label={`${w.kana} anhören`} />}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** A sentence with some particles highlighted. */
function MarkedSentence({ s, mark }: { s: Sentence; mark: string[] }) {
  const len = [...s.jp].length;
  const marks = s.p.filter(([, text]) => mark.includes(text)).map(([o, text]) => [o, o + [...text].length] as const).sort((a, b) => a[0] - b[0]);
  const pieces: { from: number; to: number; marked: boolean }[] = [];
  let at = 0;
  for (const [from, to] of marks) {
    if (from < at) continue;
    if (from > at) pieces.push({ from: at, to: from, marked: false });
    pieces.push({ from, to, marked: true });
    at = to;
  }
  if (at < len) pieces.push({ from: at, to: len, marked: false });
  return (
    <>
      {pieces.map((p, i) => (p.marked
        ? <mark key={i} class="gt-mark"><SentenceText s={s} from={p.from} to={p.to} /></mark>
        : <SentenceText key={i} s={s} from={p.from} to={p.to} />))}
    </>
  );
}

function SentenceBlock({ refs, mark = [] }: { refs: string[]; mark?: string[] }) {
  const canSpeak = useCanSpeak();
  const parsed = refs.map(parseSentenceRef);
  const levels = [...new Set(parsed.map((r) => r.level))];
  const data = useAsync(() => Promise.all(levels.map(loadSentences)).then((ls) => new Map(ls.flat().map((s) => [s.id, s]))), [refs.join()]);
  if (data.status !== 'ok') return <Loading />;
  const list = parsed.map((r) => data.value.get(r.id)).filter((s): s is Sentence => !!s);
  return (
    <ul class="fc-list gt-sentences">
      {list.map((s) => (
        <li key={s.id} data-sentence={s.id}>
          <span class="fc-list-text">
            <span class="st-solution"><MarkedSentence s={s} mark={mark} /></span>
            <span class="small muted gt-sentence-tr"><Translation s={s} /></span>
          </span>
          {canSpeak && <SpeakButton text={kanaReading(s)} label="Satz anhören" />}
        </li>
      ))}
    </ul>
  );
}

function Block({ b, words }: { b: GrammarBlock; words: Word[] | null }) {
  if ('p' in b) return <p><Rich text={b.p} /></p>;
  if ('list' in b) return <ul class="gt-list">{b.list.map((li, i) => <li key={i}><Rich text={li} /></li>)}</ul>;
  if ('sentences' in b) return <SentenceBlock refs={b.sentences.refs} mark={b.sentences.mark} />;
  if (!words) return <Loading />;
  if ('conj' in b) return <ConjTable refs={b.conj.words} forms={b.conj.forms} words={words} />;
  if ('kanji' in b) return <KanjiBlock chars={b.kanji} words={words} />;
  return <WordList refs={b.words} words={words} />;
}

export function TopicPage({ topic }: { topic: GrammarTopic }) {
  const words = useAsync(loadAllWords, []);
  const list = words.status === 'ok' ? words.value.words : null;
  return (
    <article class="grammar-topic" data-topic={topic.id}>
      <PageHeader title={topic.title} subtitle={topic.subtitle} onBack={() => navigate('/grammar')} />
      <div class="card gt-body">
        {topic.blocks.map((b, i) => <Block key={i} b={b} words={list} />)}
      </div>
      {topic.practice && <a class="btn btn-primary btn-big gt-practice" href={topic.practice.href}>{topic.practice.label}</a>}
      <p class="small muted grammar-note">
        Von Claude geschrieben – bitte bei Unklarheiten nachlesen.
        {topic.taeKim && <> <a href={topic.taeKim} target="_blank" rel="noopener">Mehr bei Tae Kim (Englisch) ↗</a></>}
      </p>
    </article>
  );
}
