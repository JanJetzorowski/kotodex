import { PageHeader, Segmented } from '../components/ui';
import { navigate } from '../lib/router';
import { KanadexPage } from './kanadex/Kanadex';
import { StatsPage } from './stats/StatsPage';
import { KanjidexPage } from './kanjidex/Kanjidex';
import { WordsdexPage } from './wordsdex/Wordsdex';

type Sub = 'kana' | 'words' | 'kanji' | 'stats';
const TITLES: Record<Sub, [string, string]> = {
  kana: ['Kanadex', 'Deine Kana-Sammlung. Antippen für Details.'],
  words: ['Wörterdex', 'Deine Vokabel-Sammlung, nach Kapiteln. Antippen für Details.'],
  kanji: ['Kanjidex', 'Alle Kanji – nach Kapitel, Häufigkeit oder Strichzahl. Antippen für Details.'],
  stats: ['Statistik', 'Was du schon kannst – ohne Tagesziele und Serien.'],
};

export function DexTab({ route }: { route: string }) {
  const path = route.split('?')[0];
  const sub: Sub = path.startsWith('/dex/words') ? 'words' : path.startsWith('/dex/kanji') ? 'kanji' : path.startsWith('/dex/stats') ? 'stats' : 'kana';
  const focus = new URLSearchParams(route.split('?')[1] ?? '').get('k') ?? undefined;
  return (
    <>
      <PageHeader title={TITLES[sub][0]} subtitle={TITLES[sub][1]} />
      <div class="dex-switch">
        <Segmented<Sub>
          options={[{ value: 'kana', label: 'Kana' }, { value: 'words', label: 'Wörter' }, { value: 'kanji', label: 'Kanji' }, { value: 'stats', label: 'Statistik' }]}
          value={sub}
          onChange={(v) => navigate(v === 'kana' ? '/dex' : `/dex/${v}`)}
        />
      </div>
      {sub === 'words' && <WordsdexPage />}
      {sub === 'kanji' && <KanjidexPage key={focus ?? 'all'} focus={focus} />}
      {sub === 'kana' && <KanadexPage />}
      {sub === 'stats' && <StatsPage />}
    </>
  );
}
