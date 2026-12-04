import { ErrorBox, Loading, PageHeader } from '../../components/ui';
import { GROUP_TITLE, loadGrammar, type GrammarGroup } from '../../data/grammar';
import { useAsync } from '../../lib/useAsync';
import { TopicPage } from './TopicPage';

const MODES = [
  { title: 'Satzbau', text: 'Echte Sätze aus Kacheln zusammensetzen – nach Übersetzung oder nach Gehör.', icon: '並', href: '#/grammar/tiles' },
  { title: 'Partikel', text: 'Die fehlende Partikel im echten Satz finden: を, に, で, が, の …', icon: 'を', href: '#/grammar/particles' },
  { title: 'Konjugation', text: 'Verben und Adjektive beugen: ます, ない, た, て … – Form in Romaji tippen.', icon: '活', href: '#/grammar/conj' },
];

export function GrammarTab({ route }: { route: string }) {
  const topicId = /^\/grammar\/t\/([\w-]+)/.exec(route)?.[1];
  const data = useAsync(loadGrammar, []);
  if (topicId) {
    if (data.status === 'loading') return <Loading />;
    if (data.status === 'error') return <ErrorBox error={data.error} />;
    const topic = data.value.topics.find((t) => t.id === topicId);
    return topic ? <TopicPage topic={topic} /> : <ErrorBox error={new Error(`Unbekanntes Thema: ${topicId}`)} />;
  }

  return (
    <>
      <PageHeader title="Grammatik" subtitle="Regeln verstehen und Formen üben – alles frei wählbar." />
      <div class="mode-list">
        {MODES.map((m) => (
          <a key={m.title} class="mode-card" href={m.href}>
            <span class="mode-icon" aria-hidden="true">{m.icon}</span>
            <span class="mode-text"><strong>{m.title}</strong><span>{m.text}</span></span>
            <span class="chevron" aria-hidden="true">›</span>
          </a>
        ))}
      </div>

      {data.status === 'loading' && <Loading />}
      {data.status === 'error' && <ErrorBox error={data.error} />}
      {data.status === 'ok' && (['basics', 'sentences', 'forms'] as GrammarGroup[]).map((group) => (
        <section key={group} class="topic-group" data-group={group}>
          <h2 class="section-title">{GROUP_TITLE[group]}</h2>
          <div class="card topic-list">
            {data.value.topics.filter((t) => t.group === group).map((t) => (
              <a key={t.id} class="topic-row" href={`#/grammar/t/${t.id}`} data-topic={t.id}>
                <span class="topic-text"><strong>{t.title}</strong><span class="small muted">{t.subtitle}</span></span>
                <span class="chevron" aria-hidden="true">›</span>
              </a>
            ))}
          </div>
        </section>
      ))}
      <p class="small muted grammar-note">
        Die Erklärungen hat Claude geschrieben (zum Abgleichen gibt es bei jedem Thema einen Link zu Tae Kims Grammatik-Guide).
        Die Beispielformen berechnet die App aus den Wortarten im Wörterbuch.
      </p>
    </>
  );
}
