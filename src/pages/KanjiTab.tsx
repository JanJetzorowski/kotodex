import { useMemo } from 'preact/hooks';
import { ErrorBox, Loading, PageHeader } from '../components/ui';
import { loadAllKanji } from '../data/kanji';
import { db } from '../db';
import { useAsync } from '../lib/useAsync';
import { useLiveQuery } from '../lib/useLiveQuery';
import { effectiveStage } from '../services/progress';
import type { Progress } from '../types';

const MODES = [
  { title: 'Lernkarten', text: 'Kanji kennenlernen und wiederholen: vorne das Kanji, Bedeutung, Lesung und Beispielwörter einzeln aufdecken.', icon: '覚', href: '#/kanji/cards' },
  { title: 'Kanji-Übersicht', text: 'Alle Kanji als Raster – nach Kapitel, Häufigkeit oder Strichzahl, auch alle Jōyō-Kanji. Details mit Lesungen, Beispielwörtern und Aussprache.', icon: '覧', href: '#/dex/kanji' },
  { title: 'Bausteine', text: 'Kanji aus Teilen verstehen: erst der Baustein (亻, 氵, 口 …), dann alle Kanji damit.', icon: '部', href: '#/kanji/parts' },
  { title: 'Hör-Rätsel', text: 'Wort hören und die richtige Kanji-Schreibweise wählen – die Fallen teilen sich oft ein Kanji.', icon: '聴', href: '#/words/quiz?d=audio-kanji' },
  { title: 'Kanji-Quiz', text: 'Kanji ↔ Bedeutung und Kanji → Lesung, 4 Antworten. Ähnlich aussehende Kanji als Falle.', icon: '字', href: '#/kanji/quiz' },
  { title: 'Kanji-Speed', text: 'Gegen die Uhr: Kanji sehen, Bedeutung antippen – Combo und Rekord wie bei Kana-Speed.', icon: '速', href: '#/kanji/speed' },
  { title: 'Lesung tippen', text: 'Wörter mit Kanji sehen und die Lesung tippen (im Wörter-Tab).', icon: '読', href: '#/words/reading' },
];

export function KanjiTab() {
  const data = useAsync(loadAllKanji, []);
  const rows = useLiveQuery(() => db.progress.where('type').equals('kanji').toArray(), [], [] as Progress[]);
  const progress = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);
  const perLevel = useMemo(() => {
    if (data.status !== 'ok') return [];
    const now = Date.now();
    return data.value.meta.levels.map((level) => {
      const list = data.value.kanji.filter((k) => k.jlpt === level);
      return { level, total: list.length, learned: list.filter((k) => effectiveStage(progress.get(k.id), now) >= 2).length };
    });
  }, [data, progress]);

  return (
    <>
      <PageHeader title="Kanji" subtitle="Nach Wallers JLPT-Listen, die häufigsten zuerst." />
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
          <a class="small" href="#/dex/kanji">Zum Kanjidex →</a>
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
      <p class="muted small pad-top">Später: Kanji nachzeichnen (Strichfolge), Merksätze, Kanji aus Bausteinen zusammensetzen.</p>
    </>
  );
}
