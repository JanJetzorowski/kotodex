import { useMemo } from 'preact/hooks';
import { ErrorBox, Loading, PageHeader } from '../components/ui';
import { loadAllWords } from '../data/words';
import { useAsync } from '../lib/useAsync';
import { useSkillProgress } from '../lib/useSkillProgress';
import { LevelOverview, levelRows } from '../components/LevelOverview';

const MODES = [
  { title: 'Lernkarten', text: 'Wörter kennenlernen und wiederholen: vorne das Wort, Bedeutung, Lesung und Kanji einzeln aufdecken.', icon: '覚', href: '#/words/cards' },
  { title: 'Vokabel-Quiz', text: 'Wort ↔ Bedeutung mit 4 Antworten, auch per Hören. Neue Wörter kommen dosiert.', icon: '語', href: '#/words/quiz' },
  { title: 'Wörter-Speed', text: 'Gegen die Uhr: Wort sehen, Bedeutung antippen – Combo und Rekord wie bei Kana-Speed.', icon: '速', href: '#/words/speed' },
  { title: 'Bilder-Quiz', text: 'Bild sehen und das japanische Wort wählen – oder Wort hören und das Bild antippen. Tiere, Essen, Dinge, Wetter (N5–N3).', icon: '絵', href: '#/words/quiz?d=image' },
  { title: 'Lesung tippen', text: 'Wort mit Kanji sehen und die Lesung in Romaji tippen.', icon: '読', href: '#/words/reading' },
  { title: 'Lesesätze', text: 'Echte Sätze aus Wörtern lesen, die du schon kannst – Wörter antippen zum Nachschlagen.', icon: '話', href: '#/words/read' },
  { title: 'Zahlen & Zeit', text: 'Zahlen, Uhrzeiten und Daten lesen oder hören – mit allen Lautwechseln (さんびゃく, いっぷん, ついたち).', icon: '数', href: '#/words/numbers' },
  { title: 'Kana-Wörter', text: 'Wörter in Kana lesen (im Kana-Tab) – gut als Einstieg.', icon: 'か', href: '#/kana/words' },
];

export function WordsTab() {
  const data = useAsync(loadAllWords, []);
  const maps = useSkillProgress('word');
  const perLevel = useMemo(
    () => (data.status === 'ok' ? levelRows(data.value.words, data.value.meta.levels, maps) : []),
    [data, maps],
  );

  return (
    <>
      <PageHeader title="Wörter" subtitle="Vokabeln lernen – in Kapiteln, ohne Tagesplan." />
      {data.status === 'loading' && <Loading />}
      {data.status === 'error' && <ErrorBox error={data.error} />}
      {perLevel.length > 0 && (
        <LevelOverview rows={perLevel} href="#/dex/words" linkLabel="Zum Wörterdex →" />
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
