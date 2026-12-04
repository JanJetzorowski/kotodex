// One grammar explanation card: short German text (manual), example table computed from real words.
import { PageHeader, Loading } from '../../components/ui';
import { conjClass, conjugatedWord, FORM_LABEL, type Form } from '../../data/conjugation';
import { findWordRef, type GrammarBlock, type GrammarTopic } from '../../data/grammar';
import { loadAllWords } from '../../data/words';
import { navigate } from '../../lib/router';
import { useAsync } from '../../lib/useAsync';
import type { Word } from '../../types';
import { Headword } from '../dictionary/Ruby';

const JP_RUN = /([ぁ-ゖァ-ヺー一-鿿々〆～・「」]+)/;

/** Inline text: **bold**, Japanese runs get the Japanese font. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/).map((part, i) => {
        const bold = part.startsWith('**') && part.endsWith('**');
        const inner = bold ? part.slice(2, -2) : part;
        const pieces = inner.split(JP_RUN).map((s, j) => (j % 2 ? <span key={j} class="jp" lang="ja">{s}</span> : s));
        return bold ? <strong key={i}>{pieces}</strong> : <span key={i}>{pieces}</span>;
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

function Block({ b, words }: { b: GrammarBlock; words: Word[] | null }) {
  if ('p' in b) return <p><Rich text={b.p} /></p>;
  if ('list' in b) return <ul class="gt-list">{b.list.map((li, i) => <li key={i}><Rich text={li} /></li>)}</ul>;
  return words ? <ConjTable refs={b.conj.words} forms={b.conj.forms} words={words} /> : <Loading />;
}

export function TopicPage({ topic }: { topic: GrammarTopic }) {
  const words = useAsync(loadAllWords, []);
  const list = words.status === 'ok' ? words.value.words : null;
  const practice = topic.practice && `#/grammar/conj?kinds=${topic.practice.kinds.join(',')}&forms=${topic.practice.forms.join(',')}`;
  return (
    <article class="grammar-topic" data-topic={topic.id}>
      <PageHeader title={topic.title} subtitle={topic.subtitle} onBack={() => navigate('/grammar')} />
      <div class="card gt-body">
        {topic.blocks.map((b, i) => <Block key={i} b={b} words={list} />)}
      </div>
      {practice && <a class="btn btn-primary btn-big gt-practice" href={practice}>Üben</a>}
      <p class="small muted grammar-note">
        Von Claude geschrieben – bitte bei Unklarheiten nachlesen.
        {topic.taeKim && <> <a href={topic.taeKim} target="_blank" rel="noopener">Mehr bei Tae Kim (Englisch) ↗</a></>}
      </p>
    </article>
  );
}
