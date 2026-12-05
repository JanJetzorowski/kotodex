import { useMemo } from 'preact/hooks';
import { ErrorBox, Loading, PageHeader } from '../components/ui';
import { loadAllWords } from '../data/words';
import { db } from '../db';
import { useAsync } from '../lib/useAsync';
import { useLiveQuery } from '../lib/useLiveQuery';
import { effectiveStage } from '../services/progress';
import type { Progress } from '../types';

const MODES = [
  { title: 'Lernkarten', text: 'Wörter kennenlernen und wiederholen: vorne das Wort, Bedeutung, Lesung und Kanji einzeln aufdecken.', icon: '覚', href: '#/words/cards' },
  { title: 'Vokabel-Quiz', text: 'Wort ↔ Bedeutung mit 4 Antworten, auch per Hören. Neue Wörter kommen dosiert.', icon: '語', href: '#/words/quiz' },
  { title: 'Wörter-Speed', text: 'Gegen die Uhr: Wort sehen, Bedeutung antippen – Combo und Rekord wie bei Kana-Speed.', icon: '速', href: '#/words/speed' },
  { title: 'Lesung tippen', text: 'Wort mit Kanji sehen und die Lesung in Romaji tippen.', icon: '読', href: '#/words/reading' },
  { title: 'Lesesätze', text: 'Echte Sätze aus Wörtern lesen, die du schon kannst – Wörter antippen zum Nachschlagen.', icon: '話', href: '#/words/read' },
  { title: 'Zahlen & Zeit', text: 'Zahlen, Uhrzeiten und Daten lesen oder hören – mit allen Lautwechseln (さんびゃく, いっぷん, ついたち).', icon: '数', href: '#/words/numbers' },
  { title: 'Kana-Wörter', text: 'Wörter in Kana lesen (im Kana-Tab) – gut als Einstieg.', icon: 'か', href: '#/kana/words' },
];

export function WordsTab() {
  const data = useAsync(loadAllWords, []);
  const rows = useLiveQuery(() => db.progress.where('type').equals('word').toArray(), [], [] as Progress[]);
  const progress = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);

  const perLevel = useMemo(() => {
    if (data.status !== 'ok') return [];
    const now = Date.now();
    return data.value.meta.levels.map((level) => {
      const list = data.value.words.filter((w) => w.jlpt === level);
      const learned = list.filter((w) => effectiveStage(progress.get(w.id), now) >= 2).length;
      return { level, total: list.length, learned };
    });
  }, [data, progress]);

  return (
    <>
      <PageHeader title="Wörter" subtitle="Vokabeln lernen – in Kapiteln, ohne Tagesplan." />
      {data.status === 'loading' && <Loading />}
      {data.status === 'error' && <ErrorBox error={data.error} />}
      {perLevel.length > 0 && (
        <div class="card level-overview">
          {perLevel.map((l) => (
            <div key={l.level} class="level-row">
              <span class="pill">N{l.level}</span>
              <span class="level-bar" aria-hidden="true"><i style={{ transform: `scaleX(${l.total ? l.learned / l.total : 0})` }} /></span>
              <span class="small muted">{l.learned} / {l.total}</span>
            </div>
          ))}
          <a class="small" href="#/dex/words">Zum Wörterdex →</a>
        </div>
      )}
      <div class="mode-list">
        {MODES.map((m) => (
          <a key={m.title} class="mode-card" href={m.href}>
            <span class="mode-icon" aria-hidden="true">{m.icon}</span>
            <span class="mode-text"><strong>{m.title}</strong><span>{m.text}</span></span>
            <span class="chevron" aria-hidden="true">›</span>
          </a>
        ))}
      </div>
    </>
  );
}
