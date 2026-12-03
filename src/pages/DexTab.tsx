import { PageHeader, Segmented } from '../components/ui';
import { navigate } from '../lib/router';
import { KanadexPage } from './kanadex/Kanadex';
import { WordsdexPage } from './wordsdex/Wordsdex';

export function DexTab({ route }: { route: string }) {
  const sub = route.startsWith('/dex/words') ? 'words' : 'kana';
  return (
    <>
      <PageHeader
        title={sub === 'words' ? 'Wörterdex' : 'Kanadex'}
        subtitle={sub === 'words' ? 'Deine Vokabel-Sammlung, nach Kapiteln. Antippen für Details.' : 'Deine Kana-Sammlung. Antippen für Details.'}
      />
      <div class="dex-switch">
        <Segmented<'kana' | 'words'>
          options={[{ value: 'kana', label: 'Kana' }, { value: 'words', label: 'Wörter' }]}
          value={sub}
          onChange={(v) => navigate(v === 'words' ? '/dex/words' : '/dex')}
        />
      </div>
      {sub === 'words' ? <WordsdexPage /> : <KanadexPage />}
    </>
  );
}
